import { TMDB_GENRE_NAMES } from "@/lib/tmdb";

// A small per-user preference model for the swipe deck.
//
// It is a logistic regression trained, on every recommendation request, to
// answer one question: given a title's genres and whether it is a series,
// how likely is this user to swipe right? It learns from real signals in
// both directions — titles they kept (watchlist, watching, completed, and
// how they rated them) as positives, and titles they passed or dropped as
// negatives — with recent swipes weighted more so taste can drift.
//
// This is deliberately a linear model over the attributes we can attribute
// to a user's history (genres + movie/tv), not a deep model: it is honest
// about the data it has, trains in a millisecond, and needs no server.

// One shared genre vocabulary across movie and tv, so the same weight is
// learned whether "Drama" arrived from a film or a series.
export const GENRE_VOCAB: string[] = Array.from(
  new Set(Object.values(TMDB_GENRE_NAMES))
).sort();

const GENRE_INDEX = new Map(GENRE_VOCAB.map((g, i) => [g, i]));

// Decade buckets, so a taste for a particular era (loves the 90s, avoids
// anything pre-colour) can be learned rather than assumed monotonic in year.
const DECADES = ["pre1980", "1980s", "1990s", "2000s", "2010s", "2020s"] as const;
function decadeIndex(year: number | null | undefined): number {
  if (!year || year < 1980) return 0;
  if (year < 1990) return 1;
  if (year < 2000) return 2;
  if (year < 2010) return 3;
  if (year < 2020) return 4;
  return 5;
}

// Feature layout: genres, is-tv, six decade buckets, quality, popularity,
// then a bias term. Extras beyond genres are optional; when a training
// example predates feature logging they are simply absent and left neutral,
// and because a whole training run is either all-rich or all-genre, that
// never teaches the model a spurious "missing means liked."
const IS_TV = GENRE_VOCAB.length;
const DECADE0 = GENRE_VOCAB.length + 1;
const QUALITY = DECADE0 + DECADES.length;
const POPULARITY = QUALITY + 1;
const BIAS = POPULARITY + 1;
const DIM = BIAS + 1;

export type Extras = {
  year?: number | null;
  voteAverage?: number | null;
  voteCount?: number | null;
};

export function genreNamesFromIds(ids: number[] | undefined): string[] {
  const names: string[] = [];
  for (const id of ids ?? []) {
    const name = TMDB_GENRE_NAMES[id];
    if (name) names.push(name);
  }
  return names;
}

// Multi-hot genres + is-tv + optional era/quality/popularity + bias. Genres
// not in the vocabulary are ignored; omitted extras stay neutral.
export function featurize(genreNames: string[], isTv: boolean, extras?: Extras): Float64Array {
  const x = new Float64Array(DIM);
  for (const name of genreNames) {
    const i = GENRE_INDEX.get(name);
    if (i !== undefined) x[i] = 1;
  }
  x[IS_TV] = isTv ? 1 : 0;
  if (extras) {
    if (extras.year != null) x[DECADE0 + decadeIndex(extras.year)] = 1;
    if (extras.voteAverage != null) x[QUALITY] = Math.max(0, Math.min(1, extras.voteAverage / 10));
    if (extras.voteCount != null) {
      x[POPULARITY] = Math.max(0, Math.min(1, Math.log10(extras.voteCount + 1) / 4));
    }
  }
  x[BIAS] = 1;
  return x;
}

export type Example = {
  features: Float64Array;
  label: 0 | 1;
  weight: number;
};

export type PreferenceModel = { w: Float64Array };

function sigmoid(z: number): number {
  if (z < -30) return 0;
  if (z > 30) return 1;
  return 1 / (1 + Math.exp(-z));
}

export function predict(model: PreferenceModel, x: Float64Array): number {
  let z = 0;
  const w = model.w;
  for (let i = 0; i < DIM; i++) z += w[i] * x[i];
  return sigmoid(z);
}

// Train by weighted SGD with L2 regularization. Before training, each class's
// sample weights are scaled so likes and dislikes carry equal total mass,
// which stops a lopsided history from collapsing into "predict the majority."
// Returns null when there is too little signal to learn anything; the caller
// then falls back to the non-learned heuristic.
export function trainPreferenceModel(examples: Example[]): PreferenceModel | null {
  let pos = 0;
  let neg = 0;
  let posW = 0;
  let negW = 0;
  for (const e of examples) {
    if (e.label === 1) {
      pos++;
      posW += e.weight;
    } else {
      neg++;
      negW += e.weight;
    }
  }
  // Need a real contrast to learn from.
  if (pos < 3 || neg < 3 || examples.length < 8) return null;

  // Class balancing: rescale so both classes sum to 1.0 of total mass.
  const posScale = posW > 0 ? 1 / posW : 0;
  const negScale = negW > 0 ? 1 / negW : 0;

  const w = new Float64Array(DIM);
  const lr = 0.3;
  const l2 = 0.02;
  const epochs = 60;

  for (let epoch = 0; epoch < epochs; epoch++) {
    for (const e of examples) {
      const x = e.features;
      const sw = e.weight * (e.label === 1 ? posScale : negScale);
      if (sw === 0) continue;
      let z = 0;
      for (let i = 0; i < DIM; i++) z += w[i] * x[i];
      const err = sigmoid(z) - e.label; // dLoss/dz
      const g = err * sw;
      for (let i = 0; i < DIM; i++) {
        // L2 pulls weights toward zero; the bias term is left unregularized.
        const reg = i === BIAS ? 0 : l2 * w[i];
        w[i] -= lr * (g * x[i] + reg);
      }
    }
  }
  return { w };
}

// Recency weighting: a swipe from long ago still counts, but less. Halves
// roughly every four months, so the deck keeps up with changing taste.
const HALF_LIFE_DAYS = 120;

export function timeDecay(timestamp: string | null | undefined): number {
  if (!timestamp) return 0.5;
  const t = new Date(timestamp.includes("T") ? timestamp : timestamp.replace(" ", "T") + "Z").getTime();
  if (Number.isNaN(t)) return 0.5;
  const ageDays = Math.max(0, (Date.now() - t) / 86400000);
  return Math.pow(0.5, ageDays / HALF_LIFE_DAYS);
}
