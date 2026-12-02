import { getList, type TmdbSearchResult } from "@/lib/tmdb";

// The first-run picker's grid: well-known titles most people can say yes to,
// interleaving all-time favourites with what's popular and trending so the
// grid feels current without being only this month's releases.

export type PoolItem = {
  id: number;
  mediaType: "movie" | "tv";
  title: string;
  posterPath: string;
  year: string;
};

// Talk shows, reality, news and soaps don't belong in "what have you watched".
const SKIP_TV_GENRES = new Set([10763, 10764, 10766, 10767]);

const CACHE_MS = 6 * 60 * 60 * 1000;
const cache = new Map<string, { at: number; items: PoolItem[] }>();

function toItem(r: TmdbSearchResult, mediaType: "movie" | "tv"): PoolItem | null {
  if (!r.poster_path) return null;
  const title = mediaType === "movie" ? r.title : r.name;
  if (!title) return null;
  return {
    id: r.id,
    mediaType,
    title,
    posterPath: r.poster_path,
    year: (r.release_date ?? r.first_air_date ?? "").slice(0, 4),
  };
}

// Round-robin across the lists so neighbours in the grid differ in era.
function interleave<T>(lists: T[][]): T[] {
  const out: T[] = [];
  const longest = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < longest; i++) for (const l of lists) if (l[i]) out.push(l[i]);
  return out;
}

export async function getPickerPool(mediaType: "movie" | "tv"): Promise<PoolItem[]> {
  const hit = cache.get(mediaType);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.items;

  const paths =
    mediaType === "movie"
      ? [
          ["/movie/top_rated", 1],
          ["/movie/popular", 1],
          ["/trending/movie/week", 1],
          ["/movie/top_rated", 2],
          ["/movie/popular", 2],
        ]
      : [
          ["/tv/top_rated", 1],
          ["/tv/popular", 1],
          ["/trending/tv/week", 1],
          ["/tv/top_rated", 2],
          ["/tv/popular", 2],
        ];

  const lists = await Promise.all(
    paths.map(([path, page]) => getList(path as string, mediaType, page as number).catch(() => []))
  );

  const usable = lists.map((list) =>
    list
      .filter((r) => (r.vote_count ?? 0) >= 150)
      .filter((r) => mediaType === "movie" || !(r.genre_ids ?? []).some((g) => SKIP_TV_GENRES.has(g)))
      .map((r) => toItem(r, mediaType))
      .filter((r): r is PoolItem => r !== null)
  );

  const seen = new Set<number>();
  const items = interleave(usable).filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)));
  const capped = items.slice(0, 60);
  if (capped.length > 0) cache.set(mediaType, { at: Date.now(), items: capped });
  return capped;
}
