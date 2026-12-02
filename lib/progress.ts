import { db } from "@/db";
import { libraryItems, seasons, watchedEpisodes } from "@/db/schema";
import { and, eq, gt, inArray, sql } from "drizzle-orm";
import type { WatchedTotals } from "@/lib/stats";

// Real watched minutes and episode counts per library item, summed from
// watched_episodes, for one user's items. Feeds lib/stats.ts.
export async function getWatchedTotals(userId: string): Promise<WatchedTotals> {
  const itemIds = (
    await db
      .select({ id: libraryItems.id })
      .from(libraryItems)
      .where(eq(libraryItems.userId, userId))
      .all()
  ).map((r) => r.id);

  const totals: WatchedTotals = new Map();
  if (itemIds.length === 0) return totals;

  const rows = await db
    .select({
      itemId: watchedEpisodes.libraryItemId,
      minutes: sql<number>`coalesce(sum(${watchedEpisodes.runtimeMinutes}), 0)`,
      episodes: sql<number>`count(*)`,
    })
    .from(watchedEpisodes)
    .where(inArray(watchedEpisodes.libraryItemId, itemIds))
    .groupBy(watchedEpisodes.libraryItemId)
    .all();

  for (const row of rows) {
    totals.set(row.itemId, { minutes: row.minutes, episodes: row.episodes });
  }
  return totals;
}

// Recompute an item's derived progress after watched_episodes changes:
// refresh the denormalized episodesWatched counter, and flip status to
// completed once every regular season is fully watched. Specials (season 0)
// are tracked but never required for completion, matching how TMDB's own
// number_of_episodes excludes them.
export async function syncProgress(itemId: string) {
  const regularTotal =
    (await db
      .select({ n: sql<number>`coalesce(sum(${seasons.episodeCount}), 0)` })
      .from(seasons)
      .where(and(eq(seasons.libraryItemId, itemId), gt(seasons.seasonNumber, 0)))
      .get())?.n ?? 0;

  const regularWatched =
    (await db
      .select({ n: sql<number>`count(*)` })
      .from(watchedEpisodes)
      .where(
        and(
          eq(watchedEpisodes.libraryItemId, itemId),
          gt(watchedEpisodes.seasonNumber, 0)
        )
      )
      .get())?.n ?? 0;

  const complete = regularTotal > 0 && regularWatched >= regularTotal;

  // The visible "X of Y episodes" counts regular episodes only, the same
  // way TMDB's number_of_episodes (Y) does. Specials still count toward
  // hours through getWatchedTotals; they just never push X past Y.
  const changes: {
    episodesWatched: number;
    updatedAt: string;
    status?: string;
    watchedOn?: ReturnType<typeof sql<string>>;
  } = {
    episodesWatched: regularWatched,
    updatedAt: new Date().toISOString(),
  };
  if (complete) {
    changes.status = "completed";
    // Finishing the last episode counts as "watched recently", but never
    // overwrite a date the user set by hand.
    changes.watchedOn = sql<string>`coalesce(${libraryItems.watchedOn}, ${new Date()
      .toISOString()
      .slice(0, 10)})`;
  }

  await db.update(libraryItems).set(changes).where(eq(libraryItems.id, itemId));

  return { episodesWatched: regularWatched, completed: complete };
}
