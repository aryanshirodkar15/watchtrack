import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { libraryItems } from "@/db/schema";
import { eq } from "drizzle-orm";
import {
  getCandidates,
  getTrending,
  TMDB_GENRE_NAMES,
  type TmdbSearchResult,
} from "@/lib/tmdb";

type RankedResult = TmdbSearchResult & {
  media_type: "movie" | "tv";
  // Which library title earned this recommendation; null for trending fill.
  because: string | null;
};

// Content-based recommender, v2.
//
// 1. Seeds: the user's top-rated completed/watching titles (up to 8),
//    weighted by their own rating.
// 2. Candidates: TMDB "recommendations" (co-watch data, weight 1.0) and
//    "similar" (metadata, weight 0.65) for every seed. A candidate pointed
//    at by several seeds accumulates score from each.
// 3. Ranking: seed score + genre affinity (how much of the user's watch
//    history shares the candidate's genres) + a popularity-damped TMDB
//    rating so obscure 10.0s don't outrank well-loved 8.5s.
// 4. Fill: if the library is too thin to produce a full shelf, top up with
//    this week's trending titles so the shelf is never empty.
export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;

  const items = await db
    .select()
    .from(libraryItems)
    .where(eq(libraryItems.userId, userId))
    .all();

  const libraryKeys = new Set(items.map((i) => `${i.mediaType}-${i.tmdbId}`));

  // Genre affinity: minutes-agnostic, rating-weighted share of each genre
  // across everything the user has filed.
  const genreWeight = new Map<string, number>();
  let genreTotal = 0;
  for (const item of items) {
    const w =
      item.status === "completed" || item.status === "watching"
        ? item.rating ?? 7
        : 3; // watchlist/dropped still hint at taste, faintly
    for (const g of item.genres.split(",").filter(Boolean)) {
      genreWeight.set(g, (genreWeight.get(g) ?? 0) + w);
      genreTotal += w;
    }
  }

  const seeds = items
    .filter((i) => i.status === "completed" || i.status === "watching")
    .sort(
      (a, b) =>
        (b.rating ?? 7) - (a.rating ?? 7) ||
        (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "")
    )
    .slice(0, 8);

  type Scored = {
    item: RankedResult;
    score: number;
    bestBase: number;
  };
  const scores = new Map<string, Scored>();

  await Promise.all(
    seeds.map(async (seed) => {
      const seedWeight = (seed.rating ?? 7.5) / 10;
      try {
        const { recs, similar } = await getCandidates(
          seed.tmdbId,
          seed.mediaType as "movie" | "tv"
        );
        const absorb = (list: TmdbSearchResult[], sourceWeight: number) => {
          for (const r of list) {
            const key = `${seed.mediaType}-${r.id}`;
            if (libraryKeys.has(key)) continue;
            if (!r.poster_path || (r.vote_count ?? 0) < 20) continue;
            const base = seedWeight * sourceWeight;
            const existing = scores.get(key);
            if (existing) {
              existing.score += base;
              if (base > existing.bestBase) {
                existing.bestBase = base;
                existing.item.because = seed.title;
              }
            } else {
              scores.set(key, {
                item: {
                  ...r,
                  media_type: seed.mediaType as "movie" | "tv",
                  because: seed.title,
                },
                score: base,
                bestBase: base,
              });
            }
          }
        };
        absorb(recs, 1);
        absorb(similar, 0.65);
      } catch {
        // Skip a seed if TMDB fails for it; don't fail the whole request.
      }
    })
  );

  const ranked = [...scores.values()]
    .map((c) => {
      let genreBoost = 0;
      if (genreTotal > 0) {
        for (const gid of c.item.genre_ids ?? []) {
          const name = TMDB_GENRE_NAMES[gid];
          if (name) genreBoost += (genreWeight.get(name) ?? 0) / genreTotal;
        }
      }
      const quality =
        ((c.item.vote_average ?? 0) / 10) *
        Math.min((c.item.vote_count ?? 0) / 300, 1);
      return { item: c.item, final: c.score + genreBoost * 0.9 + quality * 0.5 };
    })
    .sort((a, b) => b.final - a.final)
    .slice(0, 30)
    .map((c) => c.item);

  const results: RankedResult[] = ranked;

  // Thin library (or brand new user): top up with trending so the shelf
  // is always worth scrolling.
  if (results.length < 12) {
    try {
      const trending = await getTrending();
      const seen = new Set(results.map((r) => `${r.media_type}-${r.id}`));
      for (const t of trending) {
        const key = `${t.media_type}-${t.id}`;
        if (libraryKeys.has(key) || seen.has(key) || !t.poster_path) continue;
        results.push({ ...t, media_type: t.media_type as "movie" | "tv", because: null });
        if (results.length >= 18) break;
      }
    } catch {
      // Trending is best-effort; personalized results still go out.
    }
  }

  if (results.length === 0) {
    return NextResponse.json({
      results: [],
      note: "Could not reach TMDB for recommendations. Try again in a minute.",
    });
  }

  return NextResponse.json({ results });
}
