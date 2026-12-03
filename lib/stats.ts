import type { InferSelectModel } from "drizzle-orm";
import type { libraryItems } from "@/db/schema";
import { genreList } from "@/lib/genres";
import { verdictOf } from "@/lib/verdict";

export type LibraryItem = InferSelectModel<typeof libraryItems>;

// Per-item totals derived from watched_episodes: real minutes and episode
// counts for series. Built by getWatchedTotals in lib/progress.ts.
export type WatchedTotals = Map<string, { minutes: number; episodes: number }>;

// Minutes watched for a single item. Movies count their full runtime once
// completed. Shows sum the actual runtimes of the episodes marked watched,
// so partially-watched series contribute honestly. Every rewatch counts the
// same minutes again: watched three times means three times the hours.
export function minutesWatched(item: LibraryItem, totals?: WatchedTotals): number {
  const times = 1 + (item.rewatches ?? 0);
  if (item.mediaType === "movie") {
    return item.status === "completed" ? item.runtimeMinutes * times : 0;
  }
  return (totals?.get(item.id)?.minutes ?? 0) * times;
}

export function summarize(items: LibraryItem[], totals?: WatchedTotals) {
  const totalMinutes = items.reduce((sum, i) => sum + minutesWatched(i, totals), 0);

  const completed = items.filter((i) => i.status === "completed");
  const watching = items.filter((i) => i.status === "watching");
  const watchlist = items.filter((i) => i.status === "watchlist");

  const episodeCount = (item: LibraryItem) =>
    totals?.get(item.id)?.episodes ?? item.episodesWatched;

  const genreMinutes = new Map<string, number>();
  for (const item of items) {
    const mins = minutesWatched(item, totals);
    if (mins === 0) continue;
    const genres = genreList(item.genres);
    for (const g of genres) {
      // Split an item's minutes evenly across its genres so a 3-genre film
      // doesn't triple-count into the totals.
      genreMinutes.set(g, (genreMinutes.get(g) ?? 0) + mins / genres.length);
    }
  }

  const topGenres = [...genreMinutes.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, mins]) => ({ name, minutes: Math.round(mins) }));

  // Ratings are verdicts now; the headline number is how many are musts.
  const mustWatchCount = items.filter((i) => verdictOf(i.rating) === "must").length;

  const longest = [...items]
    .filter((i) => minutesWatched(i, totals) > 0)
    .sort((a, b) => minutesWatched(b, totals) - minutesWatched(a, totals))[0];

  return {
    totalMinutes,
    totalHours: Math.floor(totalMinutes / 60),
    totalDays: +(totalMinutes / 1440).toFixed(1),
    completedCount: completed.length,
    watchingCount: watching.length,
    watchlistCount: watchlist.length,
    movieCount: completed.filter((i) => i.mediaType === "movie").length,
    tvCount: items.filter((i) => i.mediaType === "tv" && episodeCount(i) > 0).length,
    episodesWatched: items.reduce((s, i) => s + episodeCount(i), 0),
    topGenres,
    mustWatchCount,
    longest,
  };
}

export function formatHours(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h ${m}m`;
}
