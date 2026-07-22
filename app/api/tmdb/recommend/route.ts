import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { libraryItems, recPasses, swipeEvents } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import {
  getCandidates,
  getTrending,
  TMDB_GENRE_NAMES,
  type TmdbSearchResult,
} from "@/lib/tmdb";
import {
  featurize,
  genreNamesFromIds,
  predict,
  timeDecay,
  trainPreferenceModel,
  type Example,
} from "@/lib/recModel";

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

  // Learned preference model. It learns signed genre / era / quality weights
  // from real swipe signals in both directions, replacing the hand-tuned
  // genre affinity + pass damping once there is enough to fit.
  //
  // Two training sources, and a run uses one or the other so its features
  // stay homogeneous. The richer source is the logged swipe deck itself:
  // every left and right swipe records the card's genres, era, rating, and
  // popularity, so the model can learn more than genre. Until enough of those
  // exist, it falls back to the library (kept titles as likes, dropped as
  // dislikes) plus passes, over genres alone.
  const swipes = await db
    .select()
    .from(swipeEvents)
    .where(eq(swipeEvents.userId, userId))
    .orderBy(desc(swipeEvents.createdAt))
    .limit(600)
    .all();

  const richExamples: Example[] = swipes.map((s) => {
    let gids: number[] = [];
    try {
      gids = JSON.parse(s.genreIds) as number[];
    } catch {}
    return {
      features: featurize(genreNamesFromIds(gids), s.mediaType === "tv", {
        year: s.year,
        voteAverage: s.voteAverage,
        voteCount: s.voteCount,
      }),
      label: (s.liked ? 1 : 0) as 0 | 1,
      weight: timeDecay(s.createdAt),
    };
  });

  const genreExamples: Example[] = [];
  for (const item of items) {
    const isTv = item.mediaType === "tv";
    const feats = featurize(item.genres.split(",").filter(Boolean), isTv);
    const decay = timeDecay(item.updatedAt);
    let label: 0 | 1 | null = null;
    let weight = 1;
    if (item.status === "completed") {
      if (item.rating != null && item.rating <= 4) {
        label = 0;
      } else if (item.rating != null && item.rating >= 7) {
        label = 1;
        weight = 1.1;
      } else {
        label = 1;
        weight = 0.5; // finished, unrated or middling: a soft like
      }
    } else if (item.status === "watching") {
      label = 1;
      weight = 0.8;
    } else if (item.status === "watchlist") {
      label = 1;
      weight = 0.6; // an explicit want-to-watch, i.e. a right swipe
    } else if (item.status === "dropped") {
      label = 0;
      weight = 0.9;
    }
    if (label !== null) genreExamples.push({ features: feats, label, weight: weight * decay });
  }
  for (const p of passes) {
    let gids: number[] = [];
    try {
      gids = JSON.parse(p.genreIds) as number[];
    } catch {}
    genreExamples.push({
      features: featurize(genreNamesFromIds(gids), p.mediaType === "tv"),
      label: 0,
      weight: timeDecay(p.createdAt),
    });
  }

  const model = trainPreferenceModel(richExamples) ?? trainPreferenceModel(genreExamples);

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
      const it = c.item;
      const quality =
        ((it.vote_average ?? 0) / 10) * Math.min((it.vote_count ?? 0) / 300, 1);

      let final: number;
      if (model) {
        // Learned path: the TMDB co-watch score, scaled by how likely the
        // model thinks this user is to swipe right (its signed genre / era /
        // quality weights), plus a quality floor. Disliked genres and eras
        // pull pref toward 0, which shrinks the score; there is no separate
        // damping step because the model learned the dislikes directly.
        const y = Number((it.release_date ?? it.first_air_date ?? "").slice(0, 4));
        const feats = featurize(
          genreNamesFromIds(it.genre_ids),
          it.media_type === "tv",
          {
            year: Number.isFinite(y) && y > 1870 ? y : null,
            voteAverage: it.vote_average ?? null,
            voteCount: it.vote_count ?? null,
          }
        );
        const pref = predict(model, feats);
        final = c.score * (0.3 + 1.4 * pref) + quality * 0.4;
      } else {
        // Cold-start heuristic (unchanged): genre affinity + quality, damped
        // by how often the user passes these genres.
        let genreBoost = 0;
        if (genreTotal > 0) {
          for (const gid of it.genre_ids ?? []) {
            const name = TMDB_GENRE_NAMES[gid];
            if (name) genreBoost += (genreWeight.get(name) ?? 0) / genreTotal;
          }
        }
        let passShare = 0;
        if (totalPasses > 0) {
          for (const gid of it.genre_ids ?? []) {
            passShare += (genrePassCount.get(gid) ?? 0) / totalPasses;
          }
        }
        const damp = 1 - 0.6 * Math.min(passShare, 1);
        final = (c.score + genreBoost * 0.9 + quality * 0.5) * damp;
      }
      return { item: it, final };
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
        : "You've swiped through everything for now. Log or rate a few more titles and fresh picks will appear.",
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
