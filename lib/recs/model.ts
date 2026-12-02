import type { TitleFeatures } from "./features";
import { kindOf } from "./vectors";

// The ranking model: logistic regression over a title's tokens, trained by
// gradient descent.
//
// Every feature a title has (each keyword, director, cast member, studio,
// genre, decade, language) gets a learned weight. A title's score is the
// sum of its features' weights, squashed to a 0..1 chance of a right swipe.
// Training nudges each weight a little at a time in the direction that
// makes the model's guesses on a user's real history less wrong: that is
// the gradient descent step, the same idea that trains YouTube's and
// Instagram's rankers, here on a model small enough to fit per user in a
// few milliseconds.
//
// Two layers, so a new user is not starting from nothing:
//  - a community prior, trained on everyone's feedback, which learns what
//    tends to go down well in general (well-loved directors, keywords that
//    people keep swiping away);
//  - a per-user correction on top, trained on that user's own history and
//    held close to zero by regularization until their data says otherwise.
// Updates use AdaGrad, which gives rare features (a director seen twice)
// bigger steps than common ones (Drama, seen everywhere).

export type Sparse = Map<string, number>;
export type Weights = Map<string, number>;

export type Example = { x: Sparse; label: 0 | 1; weight: number };

// Within a kind, many tokens share the vote: twenty keywords should not
// outshout one director.
export function featureVector(f: TitleFeatures): Sparse {
  const byKind = new Map<string, string[]>();
  for (const t of f.tokens.keys()) {
    const k = kindOf(t);
    const list = byKind.get(k);
    if (list) list.push(t);
    else byKind.set(k, [t]);
  }
  const x: Sparse = new Map();
  for (const [, tokens] of byKind) {
    const v = 1 / Math.sqrt(tokens.length);
    for (const t of tokens) x.set(t, v);
  }
  x.set("_bias", 1);
  if (f.card) {
    const q = f.card.vote_count >= 30 ? f.card.vote_average / 10 : 0.6;
    x.set("_quality", q);
    x.set("_known", Math.min(1, Math.log10(f.card.vote_count + 1) / 4));
  }
  return x;
}

function sigmoid(z: number) {
  if (z < -30) return 0;
  if (z > 30) return 1;
  return 1 / (1 + Math.exp(-z));
}

function dot(w: Weights, x: Sparse) {
  let z = 0;
  for (const [k, v] of x) z += (w.get(k) ?? 0) * v;
  return z;
}

export type Model = {
  prior: Weights | null;
  user: Weights;
  // How many of this user's own examples carried each token: the model's
  // evidence about it. Low evidence means high uncertainty, which the
  // re-ranker uses to explore.
  evidence: Map<string, number>;
};

export function predict(m: Model, x: Sparse): number {
  return sigmoid((m.prior ? dot(m.prior, x) : 0) + dot(m.user, x));
}

export function uncertainty(m: Model, x: Sparse): number {
  let e = 0;
  for (const k of x.keys()) if (!k.startsWith("_")) e += m.evidence.get(k) ?? 0;
  return 1 / Math.sqrt(1 + e);
}

// Weighted, class-balanced logistic regression by AdaGrad.
export function train(
  examples: Example[],
  opts: { prior?: Weights | null; l2: number; epochs: number; lr: number },
): Weights | null {
  let posW = 0;
  let negW = 0;
  let pos = 0;
  for (const e of examples) {
    if (e.label) {
      posW += e.weight;
      pos++;
    } else {
      negW += e.weight;
    }
  }
  if (pos < 2 || examples.length < 5) return null;
  // Balance the classes so a history of mostly likes still teaches what is
  // disliked. With no dislikes at all, positives are contrasted with the
  // implicit "not chosen" baseline via the bias alone.
  const total = posW + negW;
  const posScale = posW > 0 ? total / (2 * posW) : 0;
  const negScale = negW > 0 ? total / (2 * negW) : 0;
  const norm = examples.length / (total || 1);

  const w: Weights = new Map();
  const g2 = new Map<string, number>();
  const prior = opts.prior ?? null;
  for (let epoch = 0; epoch < opts.epochs; epoch++) {
    for (const e of examples) {
      const sw = e.weight * norm * (e.label ? posScale : negScale);
      if (sw === 0) continue;
      const z = (prior ? dot(prior, e.x) : 0) + dot(w, e.x);
      const err = (sigmoid(z) - e.label) * sw; // d(loss)/dz
      for (const [k, v] of e.x) {
        const cur = w.get(k) ?? 0;
        const reg = k === "_bias" ? 0 : opts.l2 * cur;
        const g = err * v + reg;
        const acc = (g2.get(k) ?? 0) + g * g;
        g2.set(k, acc);
        w.set(k, cur - (opts.lr * g) / (Math.sqrt(acc) + 1e-8));
      }
    }
  }
  return w;
}

export function evidenceOf(examples: Example[]): Map<string, number> {
  const ev = new Map<string, number>();
  for (const e of examples) for (const k of e.x.keys()) ev.set(k, (ev.get(k) ?? 0) + 1);
  return ev;
}

// The tokens of a kind this user's model rates highest, for retrieval
// ("more from this director") and for explaining picks.
export function topTokens(
  m: Model,
  kinds: string[],
  minEvidence: number,
  limit: number,
): { token: string; weight: number }[] {
  const out: { token: string; weight: number }[] = [];
  for (const [k, ev] of m.evidence) {
    if (ev < minEvidence || !kinds.includes(kindOf(k))) continue;
    const w = (m.user.get(k) ?? 0) + (m.prior?.get(k) ?? 0);
    if (w > 0) out.push({ token: k, weight: w });
  }
  return out.sort((a, b) => b.weight - a.weight).slice(0, limit);
}
