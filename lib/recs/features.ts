import { db } from "@/db";
import { titleFeatures } from "@/db/schema";
import { and, eq, inArray } from "drizzle-orm";
import { TMDB_GENRE_NAMES, type TmdbSearchResult } from "@/lib/tmdb";

// The title feature store.
//
// Every title the recommender touches is described by a bag of tokens:
//   g:Drama            genre (series genres like "Sci-Fi & Fantasy" split in two)
//   kw:4565            TMDB plot keyword ("dystopia")
//   dir:525            director, or a series' creator ("Christopher Nolan")
//   cast:6193          one of the top-billed cast
//   col:263            film franchise ("The Dark Knight Collection")
//   co:923             production company
//   net:49             series network
//   lang:ko            original language
//   dec:1990s          decade
//   type:tv            film or series
// Each token keeps a display label, so the engine can explain itself
// ("Because you like Denis Villeneuve").
//
// Full tokens need one TMDB details call per title, so results are kept in
// the title_features table and shared across users. Until a title has been
// fetched, a thinner set (genres, language, decade, type) is derived from
// the list result the title arrived in.

export type MediaType = "movie" | "tv";
export const keyOf = (mediaType: string, id: number) => `${mediaType}-${id}`;

// Enough to draw a deck card for a title that only arrived as an id
// (community picks come from other people's libraries, not TMDB lists).
export type Card = {
  title: string;
  poster_path: string | null;
  overview: string;
  date: string;
  genre_ids: number[];
  vote_average: number;
  vote_count: number;
  popularity: number;
};

export type TitleFeatures = {
  key: string;
  mediaType: MediaType;
  tmdbId: number;
  title: string;
  tokens: Map<string, string>; // token -> label
  card: Card | null;
  full: boolean; // fetched from TMDB details, not derived from a list row
};

const BASE_URL = process.env.TMDB_BASE_URL ?? "https://api.themoviedb.org/3";

// Refetch details after a while so new keywords and fresh ratings land.
const STALE_DAYS = 45;

const SPLIT_GENRES: Record<string, string[]> = {
  "Sci-Fi & Fantasy": ["Science Fiction", "Fantasy"],
  "Action & Adventure": ["Action", "Adventure"],
  "War & Politics": ["War"],
};

function genreTokens(names: string[], out: Map<string, string>) {
  for (const name of names) {
    for (const g of SPLIT_GENRES[name] ?? [name]) out.set(`g:${g}`, g);
  }
}

function decadeOf(date: string | undefined | null): string | null {
  const y = Number((date ?? "").slice(0, 4));
  if (!Number.isFinite(y) || y < 1900) return null;
  return y < 1960 ? "classic" : `${Math.floor(y / 10) * 10}s`;
}

function baseTokens(
  mediaType: MediaType,
  genreNames: string[],
  lang: string | undefined,
  date: string | undefined,
) {
  const t = new Map<string, string>();
  genreTokens(genreNames, t);
  if (lang) t.set(`lang:${lang}`, lang);
  const dec = decadeOf(date);
  if (dec) t.set(`dec:${dec}`, dec);
  t.set(`type:${mediaType}`, mediaType === "tv" ? "series" : "film");
  return t;
}

// Thin features from a TMDB list row, used until details are fetched.
export function featuresFromResult(
  r: TmdbSearchResult & { original_language?: string },
  mediaType: MediaType,
): TitleFeatures {
  const names = (r.genre_ids ?? []).map((g) => TMDB_GENRE_NAMES[g]).filter(Boolean);
  return {
    key: keyOf(mediaType, r.id),
    mediaType,
    tmdbId: r.id,
    title: r.title ?? r.name ?? "",
    tokens: baseTokens(mediaType, names, r.original_language, r.release_date ?? r.first_air_date),
    card: cardFromResult(r),
    full: false,
  };
}

export function cardFromResult(r: TmdbSearchResult): Card {
  return {
    title: r.title ?? r.name ?? "",
    poster_path: r.poster_path,
    overview: r.overview ?? "",
    date: r.release_date ?? r.first_air_date ?? "",
    genre_ids: r.genre_ids ?? [],
    vote_average: r.vote_average ?? 0,
    vote_count: r.vote_count ?? 0,
    popularity: r.popularity ?? 0,
  };
}

type Named = { id: number; name: string };
type Details = {
  id: number;
  title?: string;
  name?: string;
  overview?: string;
  poster_path?: string | null;
  release_date?: string;
  first_air_date?: string;
  original_language?: string;
  vote_average?: number;
  vote_count?: number;
  popularity?: number;
  genres?: Named[];
  belongs_to_collection?: Named | null;
  production_companies?: Named[];
  networks?: Named[];
  created_by?: Named[];
  keywords?: { keywords?: Named[]; results?: Named[] };
  credits?: {
    cast?: (Named & { order?: number })[];
    crew?: (Named & { job?: string })[];
  };
};

async function fetchDetails(mediaType: MediaType, id: number): Promise<TitleFeatures | null> {
  const key = process.env.TMDB_API_KEY;
  if (!key) return null;
  const res = await fetch(
    `${BASE_URL}/${mediaType}/${id}?api_key=${key}&append_to_response=keywords,credits`,
    { signal: AbortSignal.timeout(4000) },
  );
  if (!res.ok) return null;
  const d = (await res.json()) as Details;
  const date = d.release_date ?? d.first_air_date ?? "";
  const t = baseTokens(mediaType, (d.genres ?? []).map((g) => g.name), d.original_language, date);

  const keywords = d.keywords?.keywords ?? d.keywords?.results ?? [];
  for (const k of keywords.slice(0, 20)) t.set(`kw:${k.id}`, k.name);

  const directors =
    mediaType === "tv"
      ? (d.created_by ?? [])
      : (d.credits?.crew ?? []).filter((c) => c.job === "Director");
  for (const p of directors.slice(0, 3)) t.set(`dir:${p.id}`, p.name);

  const cast = [...(d.credits?.cast ?? [])].sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
  for (const p of cast.slice(0, 6)) t.set(`cast:${p.id}`, p.name);

  if (d.belongs_to_collection) {
    t.set(`col:${d.belongs_to_collection.id}`, d.belongs_to_collection.name);
  }
  for (const c of (d.production_companies ?? []).slice(0, 2)) t.set(`co:${c.id}`, c.name);
  for (const n of (d.networks ?? []).slice(0, 1)) t.set(`net:${n.id}`, n.name);

  return {
    key: keyOf(mediaType, id),
    mediaType,
    tmdbId: id,
    title: d.title ?? d.name ?? "",
    tokens: t,
    card: {
      title: d.title ?? d.name ?? "",
      poster_path: d.poster_path ?? null,
      overview: d.overview ?? "",
      date,
      genre_ids: (d.genres ?? []).map((g) => g.id),
      vote_average: d.vote_average ?? 0,
      vote_count: d.vote_count ?? 0,
      popularity: d.popularity ?? 0,
    },
    full: true,
  };
}

function parseRow(row: typeof titleFeatures.$inferSelect): TitleFeatures | null {
  try {
    const data = JSON.parse(row.tokens) as { t?: Record<string, string>; card?: Card };
    return {
      key: keyOf(row.mediaType, row.tmdbId),
      mediaType: row.mediaType as MediaType,
      tmdbId: row.tmdbId,
      title: row.title,
      tokens: new Map(Object.entries(data.t ?? {})),
      card: data.card ?? null,
      full: true,
    };
  } catch {
    return null;
  }
}

function isStale(fetchedAt: string | null) {
  if (!fetchedAt) return true;
  const t = new Date(fetchedAt.replace(" ", "T") + "Z").getTime();
  return !Number.isFinite(t) || Date.now() - t > STALE_DAYS * 86400000;
}

async function save(f: TitleFeatures) {
  const tokens = JSON.stringify({ t: Object.fromEntries(f.tokens), card: f.card });
  await db
    .insert(titleFeatures)
    .values({ tmdbId: f.tmdbId, mediaType: f.mediaType, tokens, title: f.title })
    .onConflictDoUpdate({
      target: [titleFeatures.tmdbId, titleFeatures.mediaType],
      set: { tokens, title: f.title, fetchedAt: new Date().toISOString().replace("T", " ").slice(0, 19) },
    });
}

// Load features for a set of titles: cached rows first, then fetch missing
// or stale ones from TMDB in priority order (the order of `wanted`), up to
// `maxFetch` titles or until `budgetMs` runs out. Anything still missing
// falls back to `fallback` (thin features from a list row), if given.
export async function loadFeatures(
  wanted: { mediaType: MediaType; tmdbId: number }[],
  opts: { maxFetch: number; budgetMs: number; fallback?: Map<string, TitleFeatures> },
): Promise<Map<string, TitleFeatures>> {
  const out = new Map<string, TitleFeatures>();
  const stale = new Set<string>();
  for (const type of ["movie", "tv"] as const) {
    const ids = [...new Set(wanted.filter((w) => w.mediaType === type).map((w) => w.tmdbId))];
    for (let i = 0; i < ids.length; i += 400) {
      const rows = await db
        .select()
        .from(titleFeatures)
        .where(and(eq(titleFeatures.mediaType, type), inArray(titleFeatures.tmdbId, ids.slice(i, i + 400))))
        .all();
      for (const row of rows) {
        const f = parseRow(row);
        if (!f) continue;
        out.set(f.key, f);
        if (isStale(row.fetchedAt)) stale.add(f.key);
      }
    }
  }

  const toFetch: { mediaType: MediaType; tmdbId: number }[] = [];
  const queued = new Set<string>();
  for (const w of wanted) {
    const k = keyOf(w.mediaType, w.tmdbId);
    if ((out.has(k) && !stale.has(k)) || queued.has(k)) continue;
    queued.add(k);
    toFetch.push(w);
    if (toFetch.length >= opts.maxFetch) break;
  }

  const deadline = Date.now() + opts.budgetMs;
  let next = 0;
  const worker = async () => {
    while (next < toFetch.length && Date.now() < deadline) {
      const w = toFetch[next++];
      try {
        const f = await fetchDetails(w.mediaType, w.tmdbId);
        if (f) {
          out.set(f.key, f);
          await save(f);
        }
      } catch {
        // one title failing must not sink the batch
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(8, toFetch.length) }, worker));

  if (opts.fallback) {
    for (const [k, f] of opts.fallback) if (!out.has(k)) out.set(k, f);
  }
  return out;
}
