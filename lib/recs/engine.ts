import { TMDB_GENRE_NAMES, type TmdbSearchResult } from "@/lib/tmdb";
import {
  cardFromResult,
  featuresFromResult,
  keyOf,
  loadFeatures,
  type MediaType,
  type TitleFeatures,
} from "./features";
import { buildIdf, cosine, pickWeighted, seededRandom, tasteClusters, vectorize, type Vec } from "./vectors";
import { evidenceOf, featureVector, predict, topTokens, train, uncertainty, type Example, type Model, type Weights } from "./model";
import { communityPicks, loadCommunitySignals, loadFeedback, type Signal } from "./signals";

// Watchtrack's recommender, v3: the two-stage shape the big feeds use.
//
//  1. Understand the user: implicit feedback with confidences (signals.ts),
//     a gradient-descent preference model with a community prior
//     (model.ts), and a multi-interest taste profile (vectors.ts).
//  2. Candidate generation, for recall, from several independent sources:
//       seeds      TMDB "recommended" (global co-watch data, effectively
//                  collaborative filtering over TMDB's whole audience) and
//                  "similar" for liked titles, sampled across every taste
//                  cluster and rotated, not the same top-8 each time;
//       people     more from the directors and actors the model has learned
//                  this user responds to;
//       keywords   popular titles carrying their favorite plot keywords;
//       community  user-based collaborative filtering over Watchtrack's own
//                  users;
//       trending   a little of what is new, for freshness and exploration.
//  3. Ranking, for precision: every candidate is scored on the learned
//     preference, content similarity to the nearest taste cluster, how
//     strongly retrieval backed it, and quality.
//  4. Re-ranking, for the experience: maximal marginal relevance so the
//     deck is varied rather than ten near-duplicates, an exploration slot
//     every few cards for titles the model is unsure about (how it finds
//     new tastes instead of only reinforcing old ones), and a reason for
//     every pick.

export type Pick = TmdbSearchResult & {
  media_type: MediaType;
  because: string | null; // legacy: the liked title it came from
  reason: string; // full sentence shown on the card
};

const BASE_URL = process.env.TMDB_BASE_URL ?? "https://api.themoviedb.org/3";

async function tmdbList(path: string, params = ""): Promise<TmdbSearchResult[]> {
  const key = process.env.TMDB_API_KEY;
  if (!key) throw new Error("TMDB_API_KEY is not set");
  const res = await fetch(`${BASE_URL}${path}?api_key=${key}${params}`, {
    next: { revalidate: 6 * 3600 },
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`TMDB ${path} failed: ${res.status}`);
  const data = await res.json();
  return (data.results ?? data.cast ?? []) as TmdbSearchResult[];
}

async function personCredits(personId: number): Promise<TmdbSearchResult[]> {
  const key = process.env.TMDB_API_KEY;
  if (!key) return [];
  const res = await fetch(`${BASE_URL}/person/${personId}/combined_credits?api_key=${key}`, {
    next: { revalidate: 24 * 3600 },
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) return [];
  const data = await res.json();
  const all = [...(data.crew ?? []), ...(data.cast ?? [])] as (TmdbSearchResult & { job?: string })[];
  const seen = new Set<string>();
  return all.filter((c) => {
    if (c.media_type !== "movie" && c.media_type !== "tv") return false;
    if (c.job && !["Director", "Creator", "Writer", "Screenplay"].includes(c.job)) return false;
    const k = keyOf(c.media_type, c.id);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

type Candidate = {
  key: string;
  mediaType: MediaType;
  result: TmdbSearchResult | null;
  retrieval: number;
  sources: Set<string>;
  // The strongest retrieval reason seen so far.
  why: { weight: number; text: string; seedTitle: string | null };
};

// Per-instance cache of each user's ranked pool, so paging and refreshes
// reuse one ranking until the user's feedback changes.
const poolCache = new Map<string, { version: string; at: number; pool: Pick[] }>();
const POOL_TTL_MS = 10 * 60 * 1000;

// Community prior, cached alongside the signals it was trained on.
let priorCache: { at: number; weights: Weights | null } | null = null;

export async function recommend(userId: string): Promise<{ pool: Pick[]; failed: boolean }> {
  const fb = await loadFeedback(userId);
  const day = new Date().toISOString().slice(0, 10);
  const version = `${fb.version}|${day}`;
  const cached = poolCache.get(userId);
  if (cached && cached.version === version && Date.now() - cached.at < POOL_TTL_MS) {
    return { pool: cached.pool, failed: false };
  }

  const rand = seededRandom(`${userId}|${version}`);
  let failed = false;

  // ---------- 1. Understand the user ----------
  const signals = fb.signals;
  const positives = signals.filter((s) => s.label === 1).sort((a, b) => b.weight - a.weight);

  // Features for the history the model trains on; the strongest signals
  // get fetched first if they are not cached yet.
  const history = [...signals].sort((a, b) => b.weight - a.weight).slice(0, 300);
  const histFeats = await loadFeatures(history, { maxFetch: 30, budgetMs: 2500 });

  const prior = await communityPrior();
  const examples: Example[] = [];
  for (const s of history) {
    const f = histFeats.get(s.key);
    if (f) examples.push({ x: featureVector(f), label: s.label, weight: s.weight });
  }
  const userWeights = train(examples, { prior, l2: 0.08, epochs: 25, lr: 0.25 });
  const model: Model | null =
    userWeights || prior
      ? { prior, user: userWeights ?? new Map(), evidence: evidenceOf(examples) }
      : null;

  // ---------- 2. Candidate generation ----------
  const candidates = new Map<string, Candidate>();
  const add = (
    r: TmdbSearchResult,
    mediaType: MediaType,
    weight: number,
    source: string,
    text: string,
    seedTitle: string | null = null,
  ) => {
    if (!r.id) return;
    const key = keyOf(mediaType, r.id);
    if (fb.library.has(key)) return;
    const c = candidates.get(key) ?? {
      key,
      mediaType,
      result: null,
      retrieval: 0,
      sources: new Set<string>(),
      why: { weight: -1, text, seedTitle },
    };
    if (!c.result && r.poster_path !== undefined) c.result = { ...r, media_type: mediaType };
    c.retrieval += weight;
    c.sources.add(source);
    if (weight > c.why.weight) c.why = { weight, text, seedTitle };
    candidates.set(key, c);
  };

  // Seeds, sampled across taste clusters by confidence x recency.
  const posFeats = positives.map((s) => histFeats.get(s.key)).filter(Boolean) as TitleFeatures[];
  const posSignals = positives.filter((s) => histFeats.has(s.key));
  const idfHist = buildIdf(posFeats);
  const posVecs = posFeats.map((f) => vectorize(f, idfHist));
  const clusters = tasteClusters(posVecs, posSignals.map((s) => s.weight), rand);
  const seeds = chooseSeeds(posSignals, clusters, rand, 10);

  const jobs: Promise<void>[] = [];
  for (const seed of seeds) {
    const sw = 0.5 + Math.min(seed.weight, 2) / 4; // 0.5 .. 1
    const title = seed.title || histFeats.get(seed.key)?.title || "";
    const text = title ? `Because you liked ${title}` : "Picked for your taste";
    jobs.push(
      (async () => {
        const [recs, similar] = await Promise.all([
          tmdbList(`/${seed.mediaType}/${seed.tmdbId}/recommendations`),
          tmdbList(`/${seed.mediaType}/${seed.tmdbId}/similar`),
        ]);
        recs.forEach((r, i) => add(r, seed.mediaType, sw * (1 - i / 40), "seed", text, title || null));
        similar.forEach((r, i) => add(r, seed.mediaType, sw * 0.55 * (1 - i / 40), "seed", text, title || null));
      })().catch(() => {
        failed = true;
      }),
    );
  }

  // People the model has learned this user likes.
  if (model) {
    for (const { token } of topTokens(model, ["dir", "cast"], 2, 3)) {
      const id = Number(token.split(":")[1]);
      const name = labelOf(token, histFeats);
      jobs.push(
        personCredits(id)
          .then((list) => {
            list
              .filter((r) => (r.vote_count ?? 0) >= 50)
              .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))
              .slice(0, 20)
              .forEach((r, i) =>
                add(r, r.media_type, 0.75 * (1 - i / 30), "people", `Because you like ${name}`),
              );
          })
          .catch(() => {}),
      );
    }

    // Favorite plot keywords.
    const kws = topTokens(model, ["kw"], 2, 3);
    if (kws.length) {
      const tvShare = positives.filter((s) => s.mediaType === "tv").length / Math.max(1, positives.length);
      const types: MediaType[] = tvShare > 0.6 ? ["tv", "movie"] : tvShare < 0.25 ? ["movie"] : ["movie", "tv"];
      for (const { token } of kws) {
        const id = token.split(":")[1];
        const label = labelOf(token, histFeats);
        for (const type of types) {
          jobs.push(
            tmdbList(`/discover/${type}`, `&with_keywords=${id}&sort_by=vote_count.desc&include_adult=false`)
              .then((list) =>
                list.slice(0, 15).forEach((r, i) =>
                  add(r, type, 0.5 * (1 - i / 25), "keyword", `More ${label}`),
                ),
              )
              .catch(() => {}),
          );
        }
      }
    }
  }

  // Watchtrack's own collaborative filtering.
  const community = await communityPicks(userId, signals).catch(() => []);
  const maxCommunity = community[0]?.score ?? 1;
  for (const p of community) {
    add(
      {
        id: p.tmdbId,
        media_type: p.mediaType,
        poster_path: p.posterPath,
        title: p.title,
        overview: "",
        genre_ids: [],
      } as TmdbSearchResult,
      p.mediaType,
      0.8 * (p.score / maxCommunity),
      "community",
      "Loved by people with your taste",
    );
  }

  // Freshness and exploration.
  jobs.push(
    tmdbList("/trending/all/week")
      .then((list) =>
        list
          .filter((r) => r.media_type === "movie" || r.media_type === "tv")
          .forEach((r, i) => add(r, r.media_type, 0.25 * (1 - i / 25), "trending", "Trending this week")),
      )
      .catch(() => {
        failed = true;
      }),
  );

  await Promise.all(jobs);

  // Drop what the user has passed on (tiered, so heavy swiping cannot empty
  // the deck), and anything too obscure to judge.
  let pool = [...candidates.values()].filter((c) => !fb.passedAll.has(c.key));
  if (pool.length < 30) pool = [...candidates.values()].filter((c) => !fb.passedRecent.has(c.key));
  pool = pool.filter((c) => {
    const r = c.result;
    if (!r) return false;
    if (c.sources.has("community")) return true; // card details come with features below
    return !!r.poster_path && (r.vote_count ?? 0) >= 20;
  });

  // ---------- 3. Ranking ----------
  // Full features for the strongest candidates, thin ones for the rest.
  pool.sort((a, b) => b.retrieval - a.retrieval);
  pool = pool.slice(0, 350);
  const fallback = new Map<string, TitleFeatures>();
  for (const c of pool) {
    if (c.result && !c.sources.has("community")) fallback.set(c.key, featuresFromResult(c.result, c.mediaType));
  }
  const feats = await loadFeatures(
    pool.map((c) => ({ mediaType: c.mediaType, tmdbId: Number(c.key.split("-")[1]) })),
    { maxFetch: 45, budgetMs: 3000, fallback },
  );

  const idf = buildIdf([...posFeats, ...pool.map((c) => feats.get(c.key)).filter(Boolean) as TitleFeatures[]]);
  const likedVecs = posFeats.map((f) => vectorize(f, idf));
  const centroids: Vec[] = clusters.map((cl) => {
    const sum: Vec = new Map();
    for (const i of cl.members) for (const [t, w] of likedVecs[i]) sum.set(t, (sum.get(t) ?? 0) + w);
    let n = 0;
    for (const w of sum.values()) n += w * w;
    n = Math.sqrt(n) || 1;
    for (const [t, w] of sum) sum.set(t, w / n);
    return sum;
  });
  const maxRetrieval = Math.max(...pool.map((c) => c.retrieval), 1e-6);

  type Scored = { c: Candidate; f: TitleFeatures; v: Vec; score: number; unsure: number; nearest: number; nearSim: number };
  const scored: Scored[] = [];
  for (const c of pool) {
    const f = feats.get(c.key);
    if (!f) continue;
    const card = f.card ?? (c.result ? cardFromResult(c.result) : null);
    if (!card?.poster_path) continue;
    const v = vectorize(f, idf);
    let sim = 0;
    for (const ce of centroids) sim = Math.max(sim, cosine(v, ce));
    let nearest = -1;
    let nearSim = 0;
    likedVecs.forEach((lv, i) => {
      const s = cosine(v, lv);
      if (s > nearSim) {
        nearSim = s;
        nearest = i;
      }
    });
    const x = featureVector({ ...f, card });
    const pref = model ? predict(model, x) : 0.5;
    const quality = (card.vote_average / 10) * Math.min(card.vote_count / 500, 1);
    const retrieval = Math.sqrt(c.retrieval / maxRetrieval);
    const score = model
      ? 0.4 * pref + 0.3 * sim + 0.2 * retrieval + 0.1 * quality
      : 0.45 * sim + 0.4 * retrieval + 0.15 * quality;
    scored.push({ c, f: { ...f, card }, v, score, unsure: model ? uncertainty(model, x) : 1, nearest, nearSim });
  }
  scored.sort((a, b) => b.score - a.score);

  // ---------- 4. Re-ranking: diversity + exploration ----------
  const head = scored.slice(0, 160);
  const chosen: Scored[] = [];
  const taken = new Set<string>();
  const LAMBDA = 0.72;
  while (chosen.length < Math.min(100, head.length)) {
    const explore = chosen.length % 6 === 4; // slots 5, 11, 17...
    let best: Scored | null = null;
    let bestVal = -Infinity;
    for (const s of head) {
      if (taken.has(s.c.key)) continue;
      let red = 0;
      for (let i = Math.max(0, chosen.length - 12); i < chosen.length; i++) {
        red = Math.max(red, cosine(s.v, chosen[i].v));
      }
      const val = explore
        ? s.score + 0.35 * s.unsure - 0.5 * red
        : LAMBDA * s.score - (1 - LAMBDA) * red;
      if (val > bestVal) {
        bestVal = val;
        best = s;
      }
    }
    if (!best) break;
    taken.add(best.c.key);
    chosen.push(best);
  }
  for (const s of scored) if (chosen.length < 100 && !taken.has(s.c.key)) chosen.push(s);

  const picks: Pick[] = chosen.map((s) => {
    const card = s.f.card!;
    const nearTitle = s.nearest >= 0 ? posSignals[s.nearest]?.title || posFeats[s.nearest]?.title : "";
    let reason = s.c.why.text;
    let because = s.c.why.seedTitle;
    if (s.c.sources.has("seed") || s.c.sources.has("trending") || s.c.sources.has("keyword")) {
      // Prefer the liked title it most resembles over the one that happened
      // to retrieve it, when the resemblance is real.
      if (nearTitle && s.nearSim >= 0.22) {
        reason = `Because you liked ${nearTitle}`;
        because = nearTitle;
      }
    }
    return {
      id: s.f.tmdbId,
      media_type: s.f.mediaType,
      title: s.f.mediaType === "movie" ? card.title : undefined,
      name: s.f.mediaType === "tv" ? card.title : undefined,
      poster_path: card.poster_path,
      overview: card.overview,
      release_date: s.f.mediaType === "movie" ? card.date : undefined,
      first_air_date: s.f.mediaType === "tv" ? card.date : undefined,
      genre_ids: card.genre_ids.filter((g) => TMDB_GENRE_NAMES[g]),
      vote_average: card.vote_average,
      vote_count: card.vote_count,
      popularity: card.popularity,
      because,
      reason,
    };
  });

  poolCache.set(userId, { version, at: Date.now(), pool: picks });
  if (poolCache.size > 500) poolCache.delete(poolCache.keys().next().value!);
  return { pool: picks, failed };
}

// Seeds: one taste cluster at a time, in proportion to its size, sampling
// each cluster's likes by confidence x recency. A user with three tastes
// gets seeds from all three, and different ones as feedback changes.
function chooseSeeds(
  pos: Signal[],
  clusters: { members: number[]; mass: number }[],
  rand: () => number,
  count: number,
): Signal[] {
  if (!clusters.length) return pos.slice(0, count);
  const pools = clusters.map((c) => [...c.members]);
  const out: Signal[] = [];
  const totalMass = clusters.reduce((s, c) => s + c.mass, 0) || 1;
  const quota = clusters.map((c) => Math.max(1, Math.round((c.mass / totalMass) * count)));
  let progress = true;
  while (out.length < count && progress) {
    progress = false;
    for (let ci = 0; ci < pools.length && out.length < count; ci++) {
      if (!pools[ci].length || quota[ci] <= 0) continue;
      const idx = pickWeighted(pools[ci].map((m) => pos[m].weight), rand);
      out.push(pos[pools[ci][idx]]);
      pools[ci].splice(idx, 1);
      quota[ci]--;
      progress = true;
    }
  }
  return out;
}

function labelOf(token: string, feats: Map<string, TitleFeatures>): string {
  for (const f of feats.values()) {
    const l = f.tokens.get(token);
    if (l) return l;
  }
  return "this";
}

async function communityPrior(): Promise<Weights | null> {
  if (priorCache && Date.now() - priorCache.at < 30 * 60 * 1000) return priorCache.weights;
  const signals = await loadCommunitySignals();
  // Only titles whose features are already cached; never fetch for this.
  const feats = await loadFeatures(
    signals.map((s) => ({ mediaType: s.mediaType, tmdbId: s.tmdbId })),
    { maxFetch: 0, budgetMs: 0 },
  );
  const examples: Example[] = [];
  for (const s of signals) {
    const f = feats.get(s.key);
    if (f) examples.push({ x: featureVector(f), label: s.label, weight: s.weight });
  }
  const weights = examples.length >= 40 ? train(examples, { l2: 0.02, epochs: 6, lr: 0.15 }) : null;
  priorCache = { at: Date.now(), weights };
  return weights;
}
