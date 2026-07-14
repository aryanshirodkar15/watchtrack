// Thin wrapper around TMDB's API. Requires a TMDB_API_KEY (v3 auth) in .env.local.
// Get a free key at https://www.themoviedb.org/settings/api

// Overridable so tests and local demos can point at a stub server.
const BASE_URL = process.env.TMDB_BASE_URL ?? "https://api.themoviedb.org/3";

function apiKeyParam() {
  const key = process.env.TMDB_API_KEY;
  if (!key) {
    throw new Error(
      "TMDB_API_KEY is not set. Add it to .env.local — get a free key at https://www.themoviedb.org/settings/api"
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
};

export async function searchMulti(query: string) {
  const res = await fetch(
    `${BASE_URL}/search/multi?${apiKeyParam()}&query=${encodeURIComponent(
      query
    )}&include_adult=false`
  );
  if (!res.ok) throw new Error(`TMDB search failed: ${res.status}`);
  const data = await res.json();
  return (data.results as TmdbSearchResult[]).filter(
    (r) => r.media_type === "movie" || r.media_type === "tv"
  );
}

export async function getDetails(tmdbId: number, mediaType: "movie" | "tv") {
  const res = await fetch(`${BASE_URL}/${mediaType}/${tmdbId}?${apiKeyParam()}`);
  if (!res.ok) throw new Error(`TMDB details failed: ${res.status}`);
  return res.json();
}

export async function getSimilar(tmdbId: number, mediaType: "movie" | "tv") {
  const res = await fetch(
    `${BASE_URL}/${mediaType}/${tmdbId}/recommendations?${apiKeyParam()}`
  );
  if (!res.ok) throw new Error(`TMDB recommendations failed: ${res.status}`);
  const data = await res.json();
  return data.results as TmdbSearchResult[];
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
// (subscription, free, ads) — not rental or purchase.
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
