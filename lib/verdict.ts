// Ratings are verdicts, not scores: Must watch, Maybe watch, Don't watch.
//
// The rule: 7 and above is a must, 4 and below is a don't, anything in
// between is a maybe. Each verdict is stored in the existing numeric
// rating column as one fixed value (9, 6, 3), so the recommender, friend
// blends and sorting keep working on numbers. Any number that arrives is
// snapped to its verdict's value, and older 1-10 ratings were converted
// the same way (their original scores are kept in rating_before_verdict).

export type Verdict = "must" | "maybe" | "dont";

export const VERDICTS: Verdict[] = ["must", "maybe", "dont"];

export const VERDICT_RATING: Record<Verdict, number> = { must: 9, maybe: 6, dont: 3 };

export const VERDICT_LABEL: Record<Verdict, string> = {
  must: "Must watch",
  maybe: "Maybe watch",
  dont: "Don't watch",
};

// Short forms for tight spots (poster badges).
export const VERDICT_SHORT: Record<Verdict, string> = {
  must: "Must watch",
  maybe: "Maybe",
  dont: "Don't watch",
};

export function verdictOf(rating: number | null | undefined): Verdict | null {
  if (rating == null || Number.isNaN(rating)) return null;
  if (rating >= 7) return "must";
  if (rating <= 4) return "dont";
  return "maybe";
}

// Any rating snapped to its verdict's stored value.
export function canonicalRating(rating: number | null | undefined): number | null {
  const v = verdictOf(rating);
  return v ? VERDICT_RATING[v] : null;
}
