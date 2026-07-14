// One-time migration from the old flat episodes_watched counter to real
// per-episode rows in watched_episodes.
//
// For every TV item with episodesWatched > 0 and no per-episode rows yet,
// this marks that many episodes watched in season order (season 1 episode 1
// onward, skipping specials) using each episode's real TMDB runtime.
// Items that already have watched_episodes rows are left untouched, so the
// script is safe to re-run.
//
// Run from the project root (needs TMDB_API_KEY in .env.local):
//   npx tsx scripts/migrate-seasons.ts
import fs from "fs";
import path from "path";
import { and, asc, eq, gt, sql } from "drizzle-orm";
import { db } from "../db";
import { libraryItems, seasons, watchedEpisodes } from "../db/schema";
import { getDetails, getSeasonDetail } from "../lib/tmdb";

// Load .env.local ourselves: outside `next dev` nothing else does it.
function loadEnvLocal() {
  const file = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (match && !(match[1] in process.env)) {
      process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
    }
  }
}

async function migrateItem(item: typeof libraryItems.$inferSelect) {
  const alreadyMigrated =
    ((await db
      .select({ n: sql<number>`count(*)` })
      .from(watchedEpisodes)
      .where(eq(watchedEpisodes.libraryItemId, item.id))
      .get())?.n ?? 0) > 0;
  if (alreadyMigrated) {
    console.log(`- ${item.title}: already has per-episode rows, skipping`);
    return;
  }

  // Older rows predate season tracking, so back-fill the season structure.
  let seasonRows = await db
    .select()
    .from(seasons)
    .where(eq(seasons.libraryItemId, item.id))
    .orderBy(asc(seasons.seasonNumber))
    .all();
  if (seasonRows.length === 0) {
    const details = await getDetails(item.tmdbId, "tv");
    const tmdbSeasons = (details.seasons ?? []) as {
      season_number: number;
      name: string;
      episode_count: number;
      air_date: string | null;
    }[];
    if (tmdbSeasons.length > 0) {
      await db
        .insert(seasons)
        .values(
          tmdbSeasons.map((s) => ({
            libraryItemId: item.id,
            seasonNumber: s.season_number,
            name: s.name ?? `Season ${s.season_number}`,
            episodeCount: s.episode_count ?? 0,
            airDate: s.air_date,
          }))
        )
        .onConflictDoNothing();
      seasonRows = await db
        .select()
        .from(seasons)
        .where(eq(seasons.libraryItemId, item.id))
        .orderBy(asc(seasons.seasonNumber))
        .all();
    }
  }

  // Walk regular seasons in order, fetching episode lists only until the
  // old counter is used up, and record each episode with its real runtime.
  let remaining = item.episodesWatched;
  let marked = 0;
  for (const season of seasonRows) {
    if (remaining <= 0) break;
    if (season.seasonNumber === 0) continue; // specials never counted in the flat counter

    const detail = await getSeasonDetail(item.tmdbId, season.seasonNumber);
    const episodes = [...(detail.episodes ?? [])].sort(
      (a, b) => a.episode_number - b.episode_number
    );
    const take = episodes.slice(0, remaining);
    if (take.length === 0) continue;

    await db
      .insert(watchedEpisodes)
      .values(
        take.map((e) => ({
          libraryItemId: item.id,
          seasonNumber: season.seasonNumber,
          episodeNumber: e.episode_number,
          runtimeMinutes: e.runtime ?? item.runtimeMinutes,
        }))
      )
      .onConflictDoNothing();
    remaining -= take.length;
    marked += take.length;
  }

  // Keep the denormalized counter honest if TMDB knows fewer episodes than
  // the old counter claimed. Status is deliberately left alone: the old
  // counter carried no per-episode truth, so we don't second-guess it.
  if (marked !== item.episodesWatched) {
    await db
      .update(libraryItems)
      .set({ episodesWatched: marked, updatedAt: new Date().toISOString() })
      .where(eq(libraryItems.id, item.id));
  }

  console.log(
    `- ${item.title}: marked ${marked}/${item.episodesWatched} episodes watched` +
      (remaining > 0 ? ` (${remaining} beyond what TMDB lists)` : "")
  );
}

async function main() {
  loadEnvLocal();

  const items = await db
    .select()
    .from(libraryItems)
    .where(and(eq(libraryItems.mediaType, "tv"), gt(libraryItems.episodesWatched, 0)))
    .all();

  if (items.length === 0) {
    console.log("No TV items with episode progress to migrate.");
    return;
  }

  console.log(`Migrating ${items.length} TV item(s)...`);
  for (const item of items) {
    try {
      await migrateItem(item);
    } catch (err) {
      console.error(`- ${item.title}: FAILED —`, err instanceof Error ? err.message : err);
      process.exitCode = 1;
    }
  }
  console.log("Done.");
}

main();
