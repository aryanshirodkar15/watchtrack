import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { libraryItems, recPasses } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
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
// 4. Fill: if the pool is too thin for a few refreshes, top up with this
//    week's trending titles so the shelf is never empty.
// 5. Paging: ?offset=&limit= return a wrap-around window over the ranked
//    pool, so refresh buttons and different pages can rotate through it.
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;

  const url = new URL(req.url);
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 12, 1), 30);
  const offset = Math.max(Number(url.searchParams.get("offset")) || 0, 0);

  const items = await db
    .select()
    .from(libraryItems)
    .where(eq(libraryItems.userId, userId))
    .all();

  const libraryKeys = new Set(items.map((i) => `${i.mediaType}-${i.tmdbId}`));

  // Left-swipe memory. Two tiers so heavy swiping can't empty the deck:
  // the newest passes are always hidden, but older ones are allowed back
  // when excluding everything would leave the deck dry. Genres of passed
  // titles are cooled down either way.
  const passes = await db
    .select()
    .from(recPasses)
    .where(eq(recPasses.userId, userId))
    .orderBy(desc(recPasses.createdAt))
    .limit(300)
    .all();
  const allPassKeys = new Set(passes.map((p) => `${p.mediaType}-${p.tmdbId}`));
  const recentPassKeys = new Set(
    passes.slice(0, 40).map((p) => `${p.mediaType}-${p.tmdbId}`)
  );
  const genrePassCount = new Map<number, number>();
  let totalPasses = 0;
  for (const p of passes) {
    let gids: number[] = [];
    try {
      gids = JSON.parse(p.genreIds) as number[];
    } catch {}
    for (const gid of gids) {
      genrePassCount.set(gid, (genrePassCount.get(gid) ?? 0) + 1);
      totalPasses++;
    }
  }
  let tmdbFailed = false;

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
        tmdbFailed = true;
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
      // Down-rank genres the user keeps swiping away: multiplicative, so
      // it bites regardless of how strong the base score is.
      let passShare = 0;
      if (totalPasses > 0) {
        for (const gid of c.item.genre_ids ?? []) {
          passShare += (genrePassCount.get(gid) ?? 0) / totalPasses;
        }
      }
      const damp = 1 - 0.6 * Math.min(passShare, 1);
      return {
        item: c.item,
        final: (c.score + genreBoost * 0.9 + quality * 0.5) * damp,
      };
    })
    .sort((a, b) => b.final - a.final)
    .map((c) => c.item);

  // Tiered pass filtering: prefer hiding everything ever passed, but if
  // that starves the deck, let older passes resurface.
  const rkey = (r: RankedResult) => `${r.media_type}-${r.id}`;
  let results = ranked.filter((r) => !allPassKeys.has(rkey(r)));
  if (results.length < limit) {
    results = ranked.filter((r) => !recentPassKeys.has(rkey(r)));
  }
  results = results.slice(0, 100);

  // Thin pool (or brand new user): top up with trending so the shelf is
  // never empty and refreshes have somewhere to rotate.
  if (results.length < 40) {
    try {
      const trending = (await getTrending()).filter(
        (t) => t.poster_path && !libraryKeys.has(`${t.media_type}-${t.id}`)
      );
      const seen = new Set(results.map(rkey));
      let fill = trending.filter(
        (t) => !allPassKeys.has(`${t.media_type}-${t.id}`) && !seen.has(`${t.media_type}-${t.id}`)
      );
      if (results.length + fill.length < limit) {
        fill = trending.filter(
          (t) => !recentPassKeys.has(`${t.media_type}-${t.id}`) && !seen.has(`${t.media_type}-${t.id}`)
        );
      }
      for (const t of fill) {
        results.push({ ...t, media_type: t.media_type as "movie" | "tv", because: null });
      }
    } catch {
      // Trending is best-effort; personalized results still go out.
      tmdbFailed = true;
    }
  }

  if (results.length === 0) {
    return NextResponse.json({
      results: [],
      total: 0,
      note: tmdbFailed
        ? "Could not reach TMDB for recommendations. Try again in a minute."
        : "You've swiped through everything for now — log or rate a few more titles and fresh picks will appear.",
    });
  }

  // Stamp global ranks, then cut the requested wrap-around window.
  const pool = results.map((r, i) => ({ ...r, rank: i + 1 }));
  const total = pool.length;
  const start = offset % total;
  let page = pool.slice(start, start + limit);
  if (page.length < limit && total > limit) {
    page = page.concat(pool.slice(0, limit - page.length));
  }

  return NextResponse.json({ results: page, total });
}
