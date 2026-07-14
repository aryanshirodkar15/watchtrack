"use client";

import { useState } from "react";

// Inline 1-10 rating prompt shown right after something is marked
// completed. Saving is optional — Skip moves on without a rating.
export default function RatingSlider({
  onSave,
  onSkip,
}: {
  onSave: (rating: number) => void;
  onSkip: () => void;
}) {
  const [value, setValue] = useState(7);

  return (
    <div className="w-full flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between">
        <span className="mono text-[10px] uppercase tracking-wider" style={{ color: "var(--bulb)" }}>
          Your rating
        </span>
        <span className="mono text-sm font-semibold tabular-nums">{value}/10</span>
      </div>
      <input
        type="range"
        min={1}
        max={10}
        step={1}
        value={value}
        onChange={(e) => setValue(Number(e.target.value))}
        className="w-full"
        style={{ accentColor: "var(--bulb)" }}
        aria-label="Rating from 1 to 10"
      />
      <div className="flex gap-1.5">
        <button
          onClick={() => onSave(value)}
          className="btn flex-1 text-xs py-1.5"
          style={{ paddingLeft: 0, paddingRight: 0 }}
        >
          Save rating
        </button>
        <button onClick={onSkip} className="chip text-xs px-3">
          Skip
        </button>
      </div>
    </div>
  );
}
