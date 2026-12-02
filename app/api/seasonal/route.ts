import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { libraryItems } from "@/db/schema";
import { eq } from "drizzle-orm";
import { seasonFor } from "@/lib/seasons";
import type { TmdbSearchResult } from "@/lib/tmdb";

const BASE_URL = process.env.TMDB_BASE_URL ?? "https://api.themoviedb.org/3";

async function tmdb<T>(path: string, params: string, revalidate: number): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}?api_key=${process.env.TMDB_API_KEY}${params}`, {
    next: { revalidate },
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw new Error(`TMDB ${path} failed: ${res.status}`);
  return res.json() as Promise<T>;
}

// A keyword name to its TMDB id, preferring an exact name match.
async function keywordId(name: string): Promise<number | null> {
  const d = await tmdb<{ results?: { id: number; name: string }[] }>(
    "/search/keyword",
    `&query=${encodeURIComponent(name)}`,
    7 * 86400,
  );
  const list = d.results ?? [];
  return (list.find((k) => k.name.toLowerCase() === name.toLowerCase()) ?? list[0])?.id ?? null;
}

// The current season's classics: well-loved, much-watched titles carrying
// the season's keywords, with what the user has already seen marked (and
// moved to the back) rather than hidden, since a seasonal rewatch is the
// point. ?date=YYYY-MM-DD is the user's local date.
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;

  const date = new URL(req.url).searchParams.get("date") ?? new Date().toISOString().slice(0, 10);
  const season = /^\d{4}-\d{2}-\d{2}$/.test(date) ? seasonFor(date) : null;
  if (!season) return NextResponse.json({ season: null, results: [] });

  try {
    const ids = (await Promise.all(season.keywords.map(keywordId))).filter((x): x is number => x != null);
    if (!ids.length) return NextResponse.json({ season: null, results: [] });
    const kw = ids.join("|");
    const [m1, m2, tv] = await Promise.all([
      tmdb<{ results: TmdbSearchResult[] }>("/discover/movie", `&with_keywords=${kw}&sort_by=vote_count.desc&vote_count.gte=250&include_adult=false`, 86400),
      tmdb<{ results: TmdbSearchResult[] }>("/discover/movie", `&with_keywords=${kw}&sort_by=vote_count.desc&vote_count.gte=250&include_adult=false&page=2`, 86400),
      tmdb<{ results: TmdbSearchResult[] }>("/discover/tv", `&with_keywords=${kw}&sort_by=vote_count.desc&vote_count.gte=80`, 86400),
    ]);

    const mine = await db
      .select({ tmdbId: libraryItems.tmdbId, mediaType: libraryItems.mediaType, status: libraryItems.status })
      .from(libraryItems)
      .where(eq(libraryItems.userId, userId))
      .all();
    const status = new Map(mine.map((i) => [`${i.mediaType}-${i.tmdbId}`, i.status]));

    // A classic is loved and widely seen: rating weighted by how many voted.
    const classic = (r: TmdbSearchResult) => (r.vote_average ?? 0) * Math.log10((r.vote_count ?? 0) + 10);
    const seen = new Set<string>();
    const results = [
      ...m1.results.map((r) => ({ ...r, media_type: "movie" as const })),
      ...m2.results.map((r) => ({ ...r, media_type: "movie" as const })),
      ...tv.results.slice(0, 6).map((r) => ({ ...r, media_type: "tv" as const })),
    ]
      .filter((r) => {
        const k = `${r.media_type}-${r.id}`;
        if (!r.poster_path || seen.has(k) || (r.vote_average ?? 0) < 6) return false;
        seen.add(k);
        return true;
      })
      .map((r) => ({ ...r, mine: status.get(`${r.media_type}-${r.id}`) ?? null }))
      .sort((a, b) => {
        const sa = a.mine === "completed" ? 1 : 0;
        const sb = b.mine === "completed" ? 1 : 0;
        return sa - sb || classic(b) - classic(a);
      })
      .slice(0, 24);

    const look = {
      id: season.id,
      title: season.title,
      subtitle: season.subtitle,
      colors: season.colors,
      accent: season.accent,
      particles: season.particles,
    };
    return NextResponse.json({ season: look, results });
  } catch {
    return NextResponse.json({ season: null, results: [] });
  }
}
