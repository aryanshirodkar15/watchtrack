"use client";

import Icon, { type IconName } from "@/components/Icon";
import { VERDICTS, VERDICT_LABEL, VERDICT_RATING, VERDICT_SHORT, verdictOf, type Verdict } from "@/lib/verdict";

const ICON: Record<Verdict, IconName> = { must: "heart", maybe: "minus", dont: "x" };

// The three verdict buttons. `rating` is the stored number (or null);
// tapping the chosen verdict again clears it when `clearable`.
export function VerdictPicker({
  rating,
  onPick,
  clearable = true,
}: {
  rating: number | null;
  onPick: (rating: number | null) => void;
  clearable?: boolean;
}) {
  const current = verdictOf(rating);
  return (
    <div className="verdict-picker" role="radiogroup" aria-label="Your verdict">
      {VERDICTS.map((v) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={current === v}
          data-verdict={v}
          data-on={current === v}
          onClick={() => onPick(current === v && clearable ? null : VERDICT_RATING[v])}
        >
          <Icon name={ICON[v]} size={16} strokeWidth={2.4} filled={v === "must" && current === v} />
          {VERDICT_LABEL[v]}
        </button>
      ))}
    </div>
  );
}

// A small glass badge for a verdict, for posters and lists.
export function VerdictBadge({ rating, className = "" }: { rating: number | null | undefined; className?: string }) {
  const v = verdictOf(rating);
  if (!v) return null;
  return (
    <span className={`verdict-badge ${className}`} data-verdict={v}>
      <span className="verdict-dot" aria-hidden />
      {VERDICT_SHORT[v]}
    </span>
  );
}

export function verdictText(rating: number | null | undefined): string | null {
  const v = verdictOf(rating);
  return v ? VERDICT_LABEL[v] : null;
}
