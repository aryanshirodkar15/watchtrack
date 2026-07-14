import { db } from "@/db";
import { seasons, watchedEpisodes } from "@/db/schema";
import { getSeasonDetail } from "@/lib/tmdb";
import { and, eq, gt } from "drizzle-orm";

// Mark the first `upTo` regular seasons of a series watched (or all of
// them), giving "watched up to season k" semantics: seasons beyond k are
// cleared. Real per-episode runtimes come from TMDB when reachable; the
// show's average runtime fills in otherwise. Specials (season 0) are never
// touched. Callers should run syncProgress(itemId) afterwards.
export async function setSeasonsWatched(
  itemId: string,
  tmdbId: number,
  avgRuntime: number,
  upTo: number | "all"
) {
  const seasonRows = await db
    .select()
    .from(seasons)
    .where(eq(seasons.libraryItemId, itemId))
    .all();

  const targets = seasonRows.filter(
    (s) => s.seasonNumber > 0 && (upTo === "all" || s.seasonNumber <= upTo)
  );

  await Promise.all(
    targets.map(async (s) => {
      let episodes: { episode_number: number; runtime: number | null }[] | null = null;
      try {
        episodes = (await getSeasonDetail(tmdbId, s.seasonNumber)).episodes ?? null;
      } catch {
        episodes = null; // fall back to the stored episode count below
      }
      const values =
        episodes && episodes.length > 0
          ? episodes.map((e) => ({
              libraryItemId: itemId,
              seasonNumber: s.seasonNumber,
              episodeNumber: e.episode_number,
              runtimeMinutes: e.runtime ?? avgRuntime,
            }))
          : Array.from({ length: s.episodeCount }, (_, i) => ({
              libraryItemId: itemId,
              seasonNumber: s.seasonNumber,
              episodeNumber: i + 1,
              runtimeMinutes: avgRuntime,
            }));
      if (values.length > 0) {
        await db.insert(watchedEpisodes).values(values).onConflictDoNothing();
      }
    })
  );

  if (upTo !== "all") {
    await db
      .delete(watchedEpisodes)
      .where(
        and(eq(watchedEpisodes.libraryItemId, itemId), gt(watchedEpisodes.seasonNumber, upTo))
      );
  }
}
