// Thin wrapper around TMDB's API. Requires a TMDB_API_KEY (v3 auth) in .env.local.
// Get a free key at https://www.themoviedb.org/settings/api

// Overridable so tests and local demos can point at a stub server.
const BASE_URL = process.env.TMDB_BASE_URL ?? "https://api.themoviedb.org/3";

function apiKeyParam() {
  const key = process.env.TMDB_API_KEY;
  if (!key) {
    throw new Error(
      "TMDB_API_KEY is not set. Add it to .env.local. Get a free key at https://www.themoviedb.org/settings/api"
    );
  }
  return `api_key=${key}`;
}

export type TmdbSearchResult = {
  id: number;
  media_type: "movie" | "tv";
  title?: string;
  name?: string;
  poster_path: string | null;
  release_date?: string;
  first_air_date?: string;
  overview: string;
  genre_ids: number[];
  vote_average?: number;
  vote_count?: number;
  popularity?: number;
};

// TMDB's stable numeric genre ids (movie + tv), so candidate genre_ids can
// be matched against the genre names stored on library rows.
export const TMDB_GENRE_NAMES: Record<number, string> = {
  28: "Action",
  12: "Adventure",
  16: "Animation",
  35: "Comedy",
  80: "Crime",
  99: "Documentary",
  18: "Drama",
  10751: "Family",
  14: "Fantasy",
  36: "History",
  27: "Horror",
  10402: "Music",
  9648: "Mystery",
  10749: "Romance",
  878: "Science Fiction",
  10770: "TV Movie",
  53: "Thriller",
  10752: "War",
  37: "Western",
  10759: "Action & Adventure",
  10762: "Kids",
  10763: "News",
  10764: "Reality",
  10765: "Sci-Fi & Fantasy",
  10766: "Soap",
  10767: "Talk",
  10768: "War & Politics",
};

export async function searchMulti(query: string) {
  const res = await fetch(
    `${BASE_URL}/search/multi?${apiKeyParam()}&query=${encodeURIComponent(
      query
    )}&include_adult=false`
  );
  if (!res.ok) throw new Error(`TMDB search failed: ${res.status}`);
  const data = await res.json();
  return (data.results as TmdbSearchResult[])
    .filter((r) => r.media_type === "movie" || r.media_type === "tv")
    .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));
}

export async function getDetails(tmdbId: number, mediaType: "movie" | "tv") {
  const res = await fetch(`${BASE_URL}/${mediaType}/${tmdbId}?${apiKeyParam()}`);
  if (!res.ok) throw new Error(`TMDB details failed: ${res.status}`);
  return res.json();
}

// Everything the title page needs in one request: details plus cast and
// (US) streaming providers.
export async function getFullDetails(tmdbId: number, mediaType: "movie" | "tv") {
  const res = await fetch(
    `${BASE_URL}/${mediaType}/${tmdbId}?${apiKeyParam()}&append_to_response=credits,watch/providers`
  );
  if (!res.ok) throw new Error(`TMDB details failed: ${res.status}`);
  return res.json();
}

async function fetchResults(url: string): Promise<TmdbSearchResult[]> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`TMDB request failed: ${res.status}`);
  const data = await res.json();
  return (data.results ?? []) as TmdbSearchResult[];
}

// Both candidate pools for one seed title. "recommendations" is TMDB's
// behavioral co-watch signal (stronger); "similar" is metadata-based
// (weaker but wider), so each seed contributes up to ~40 candidates.
export async function getCandidates(tmdbId: number, mediaType: "movie" | "tv") {
  const [recs, similar] = await Promise.all([
    fetchResults(`${BASE_URL}/${mediaType}/${tmdbId}/recommendations?${apiKeyParam()}`),
    fetchResults(`${BASE_URL}/${mediaType}/${tmdbId}/similar?${apiKeyParam()}`),
  ]);
  return { recs, similar };
}

// Top keyword ids for a plot term, e.g. "amnesia" -> TMDB keyword ids.
// Keywords are TMDB's plot tags, which is what makes plot search work.
export async function searchKeywordIds(term: string): Promise<number[]> {
  const res = await fetch(
    `${BASE_URL}/search/keyword?${apiKeyParam()}&query=${encodeURIComponent(term)}`
  );
  if (!res.ok) throw new Error(`TMDB keyword search failed: ${res.status}`);
  const data = await res.json();
  return ((data.results ?? []) as { id: number }[]).slice(0, 2).map((r) => r.id);
}

// Popular titles tagged with any of the given keywords.
export async function discoverByKeywords(
  type: "movie" | "tv",
  keywordIds: number[]
): Promise<TmdbSearchResult[]> {
  const res = await fetch(
    `${BASE_URL}/discover/${type}?${apiKeyParam()}&with_keywords=${keywordIds.join("|")}&sort_by=popularity.desc&include_adult=false`
  );
  if (!res.ok) throw new Error(`TMDB discover failed: ${res.status}`);
  const data = await res.json();
  return ((data.results ?? []) as TmdbSearchResult[]).map((r) => ({
    ...r,
    media_type: type,
  }));
}

export type TmdbPerson = { id: number; name: string; popularity?: number };

// People matching a name, most popular first.
export async function searchPeople(query: string): Promise<TmdbPerson[]> {
  const res = await fetch(
    `${BASE_URL}/search/person?${apiKeyParam()}&query=${encodeURIComponent(query)}&include_adult=false`
  );
  if (!res.ok) throw new Error(`TMDB person search failed: ${res.status}`);
  const data = await res.json();
  return ((data.results ?? []) as TmdbPerson[]).sort(
    (a, b) => (b.popularity ?? 0) - (a.popularity ?? 0)
  );
}

// Everything a person is credited on, films and series together: what they
// acted in, plus what they directed or wrote, so searching a director like
// "Christopher Nolan" finds his films and not just his rare cameos.
const AUTHOR_JOBS = new Set(["Director", "Writer", "Screenplay", "Creator"]);

export async function getPersonCredits(personId: number): Promise<TmdbSearchResult[]> {
  const res = await fetch(
    `${BASE_URL}/person/${personId}/combined_credits?${apiKeyParam()}`
  );
  if (!res.ok) throw new Error(`TMDB credits failed: ${res.status}`);
  const data = await res.json();

  const cast = (data.cast ?? []) as TmdbSearchResult[];
  const crew = ((data.crew ?? []) as (TmdbSearchResult & { job?: string })[]).filter(
    (c) => c.job && AUTHOR_JOBS.has(c.job)
  );

  // One entry per title; a person credited twice on the same film (say,
  // writer and director) should not appear twice.
  const byKey = new Map<string, TmdbSearchResult>();
  for (const c of [...crew, ...cast]) {
    if (c.media_type !== "movie" && c.media_type !== "tv") continue;
    const key = `${c.media_type}-${c.id}`;
    if (!byKey.has(key)) byKey.set(key, c);
  }
  return [...byKey.values()].sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));
}

// Films with a release date still ahead, and series currently going out.
export async function getUpcoming(): Promise<TmdbSearchResult[]> {
  const today = new Date().toISOString().slice(0, 10);
  const [movies, shows] = await Promise.all([
    fetchResults(`${BASE_URL}/movie/upcoming?${apiKeyParam()}&region=US`).catch(() => []),
    fetchResults(`${BASE_URL}/tv/on_the_air?${apiKeyParam()}`).catch(() => []),
  ]);

  const films = movies
    .map((r) => ({ ...r, media_type: "movie" as const }))
    .filter((r) => (r.release_date ?? "") >= today);
  const series = shows.map((r) => ({ ...r, media_type: "tv" as const }));

  return [...films, ...series].filter((r) => r.poster_path);
}

// Pick the person whose name actually lines up with what was typed, so a
// stray match on an unrelated query doesn't drag in a filmography.
export function matchingPerson(people: TmdbPerson[], query: string): TmdbPerson | null {
  const q = query.trim().toLowerCase();
  if (q.length < 3) return null;
  return (
    people.find((p) => {
      const name = p.name.toLowerCase();
      return name.includes(q) || q.includes(name);
    }) ?? null
  );
}

// This week's trending films and series, for backfilling thin libraries.
export async function getTrending(): Promise<TmdbSearchResult[]> {
  const results = await fetchResults(`${BASE_URL}/trending/all/week?${apiKeyParam()}`);
  return results.filter((r) => r.media_type === "movie" || r.media_type === "tv");
}

// One page of a typed TMDB list ("/movie/top_rated", "/tv/popular",
// "/trending/movie/week"...), stamped with its media type since typed
// endpoints leave it out.
export async function getList(
  path: string,
  mediaType: "movie" | "tv",
  page = 1
): Promise<TmdbSearchResult[]> {
  const results = await fetchResults(`${BASE_URL}${path}?${apiKeyParam()}&page=${page}`);
  return results.map((r) => ({ ...r, media_type: mediaType }));
}

export type TmdbEpisode = {
  episode_number: number;
  name: string;
  runtime: number | null; // minutes; null for unaired/unknown
  air_date: string | null;
};

export type TmdbSeasonDetail = {
  season_number: number;
  name: string;
  episodes: TmdbEpisode[];
};

// Season detail is re-read on every episode toggle, so keep a short
// in-process cache to avoid hammering TMDB with one request per checkbox.
const seasonCache = new Map<string, { at: number; data: TmdbSeasonDetail }>();
const SEASON_CACHE_MS = 10 * 60 * 1000;

export async function getSeasonDetail(tvId: number, seasonNumber: number) {
  const key = `${tvId}:${seasonNumber}`;
  const hit = seasonCache.get(key);
  if (hit && Date.now() - hit.at < SEASON_CACHE_MS) return hit.data;

  const res = await fetch(
    `${BASE_URL}/tv/${tvId}/season/${seasonNumber}?${apiKeyParam()}`
  );
  if (!res.ok) throw new Error(`TMDB season detail failed: ${res.status}`);
  const data = (await res.json()) as TmdbSeasonDetail;
  seasonCache.set(key, { at: Date.now(), data });
  return data;
}

export type TmdbProvider = {
  provider_id: number;
  provider_name: string;
  logo_path: string | null;
};

// US watch providers for a title. Streaming-style availability only
// (subscription, free, ads), not rental or purchase.
export async function getWatchProviders(tmdbId: number, mediaType: "movie" | "tv") {
  const res = await fetch(
    `${BASE_URL}/${mediaType}/${tmdbId}/watch/providers?${apiKeyParam()}`
  );
  if (!res.ok) throw new Error(`TMDB watch providers failed: ${res.status}`);
  const data = await res.json();
  const us = data.results?.US ?? {};
  const seen = new Set<number>();
  const providers: TmdbProvider[] = [];
  for (const list of [us.flatrate, us.free, us.ads]) {
    for (const p of list ?? []) {
      if (seen.has(p.provider_id)) continue;
      seen.add(p.provider_id);
      providers.push({
        provider_id: p.provider_id,
        provider_name: p.provider_name,
        logo_path: p.logo_path ?? null,
      });
    }
  }
  return providers;
}

export function posterUrl(path: string | null, size: "w200" | "w342" | "w500" = "w342") {
  if (!path) return null;
  return `https://image.tmdb.org/t/p/${size}${path}`;
}
