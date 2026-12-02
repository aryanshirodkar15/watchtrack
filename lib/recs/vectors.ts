import type { TitleFeatures } from "./features";

// Content similarity between titles.
//
// Each title becomes a sparse TF-IDF vector over its tokens: a token's
// weight is its kind's importance times how rare it is across the titles
// in play, so "Drama" (everywhere) counts for little and a shared director
// or a niche plot keyword counts for a lot. Cosine similarity of two
// vectors says how alike two titles are, the same idea as the item
// embeddings Spotify and Instagram compare, built from metadata instead of
// learned from billions of plays.

export type Vec = Map<string, number>;

// How much each kind of token says about taste.
const KIND_WEIGHT: Record<string, number> = {
  dir: 3,
  col: 3,
  kw: 1.2,
  cast: 1,
  g: 0.8,
  net: 0.6,
  co: 0.5,
  lang: 0.6,
  dec: 0.4,
  type: 0.3,
};

export const kindOf = (token: string) => token.slice(0, token.indexOf(":"));

export function buildIdf(corpus: Iterable<TitleFeatures>): Map<string, number> {
  const df = new Map<string, number>();
  let n = 0;
  for (const f of corpus) {
    n++;
    for (const t of f.tokens.keys()) df.set(t, (df.get(t) ?? 0) + 1);
  }
  const idf = new Map<string, number>();
  for (const [t, d] of df) idf.set(t, Math.log((n + 1) / (d + 1)) + 1);
  return idf;
}

export function vectorize(f: TitleFeatures, idf: Map<string, number>): Vec {
  const v: Vec = new Map();
  let norm = 0;
  for (const t of f.tokens.keys()) {
    const w = (KIND_WEIGHT[kindOf(t)] ?? 0.5) * (idf.get(t) ?? 1);
    v.set(t, w);
    norm += w * w;
  }
  norm = Math.sqrt(norm) || 1;
  for (const [t, w] of v) v.set(t, w / norm);
  return v;
}

export function cosine(a: Vec, b: Vec): number {
  if (a.size > b.size) [a, b] = [b, a];
  let dot = 0;
  for (const [t, w] of a) {
    const o = b.get(t);
    if (o !== undefined) dot += w * o;
  }
  return dot;
}

function normalize(v: Vec): Vec {
  let norm = 0;
  for (const w of v.values()) norm += w * w;
  norm = Math.sqrt(norm) || 1;
  const out: Vec = new Map();
  for (const [t, w] of v) out.set(t, w / norm);
  return out;
}

// Multi-interest taste profile, as in Pinterest's PinnerSage or Spotify's
// taste clusters: rather than one average of everything a person likes
// (which blurs "slow Korean thrillers" and "loud superhero films" into
// mush), split their likes into a few clusters with weighted spherical
// k-means and keep a centroid per cluster. Seeds and similarity are then
// drawn per cluster, so every side of their taste gets a turn.
export type Cluster = { centroid: Vec; members: number[]; mass: number };

export function tasteClusters(
  vecs: Vec[],
  weights: number[],
  rand: () => number,
): Cluster[] {
  const n = vecs.length;
  if (n === 0) return [];
  const k = Math.max(1, Math.min(5, Math.round(Math.sqrt(n / 2.5))));

  // k-means++ seeding on cosine distance, weighted by how much each like counts.
  const centroids: Vec[] = [vecs[pickWeighted(weights, rand)]];
  while (centroids.length < k) {
    const d = vecs.map((v, i) => {
      let best = 0;
      for (const c of centroids) best = Math.max(best, cosine(v, c));
      return (1 - best) * (1 - best) * weights[i];
    });
    if (d.every((x) => x <= 1e-9)) break;
    centroids.push(vecs[pickWeighted(d, rand)]);
  }

  let assign = new Array<number>(n).fill(0);
  for (let iter = 0; iter < 12; iter++) {
    const next = vecs.map((v) => {
      let best = 0;
      let bestSim = -1;
      centroids.forEach((c, ci) => {
        const s = cosine(v, c);
        if (s > bestSim) {
          bestSim = s;
          best = ci;
        }
      });
      return best;
    });
    const changed = next.some((a, i) => a !== assign[i]);
    assign = next;
    for (let ci = 0; ci < centroids.length; ci++) {
      const sum: Vec = new Map();
      assign.forEach((a, i) => {
        if (a !== ci) return;
        for (const [t, w] of vecs[i]) sum.set(t, (sum.get(t) ?? 0) + w * weights[i]);
      });
      if (sum.size) centroids[ci] = normalize(sum);
    }
    if (!changed && iter > 0) break;
  }

  return centroids
    .map((centroid, ci) => {
      const members = assign.flatMap((a, i) => (a === ci ? [i] : []));
      return { centroid, members, mass: members.reduce((s, i) => s + weights[i], 0) };
    })
    .filter((c) => c.members.length > 0)
    .sort((a, b) => b.mass - a.mass);
}

export function pickWeighted(weights: number[], rand: () => number): number {
  const total = weights.reduce((s, w) => s + Math.max(0, w), 0);
  if (total <= 0) return Math.floor(rand() * weights.length);
  let r = rand() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= Math.max(0, weights[i]);
    if (r <= 0) return i;
  }
  return weights.length - 1;
}

// Small deterministic PRNG, so a given user sees a stable deck until their
// feedback changes or the day turns, rather than a reshuffle on every page.
export function seededRandom(seedText: string): () => number {
  let h = 1779033703 ^ seedText.length;
  for (let i = 0; i < seedText.length; i++) {
    h = Math.imul(h ^ seedText.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
