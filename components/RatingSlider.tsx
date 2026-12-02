"use client";

import { useState } from "react";
import Icon from "@/components/Icon";

// Inline 1-10 rating prompt shown right after something is marked
// completed: a slider with the value read out large. Saving is
// optional; Skip moves on without a rating.
export default function RatingSlider({
  onSave,
  onSkip,
}: {
  onSave: (rating: number) => void;
  onSkip: () => void;
}) {
  const [value, setValue] = useState(7);
  const pct = ((value - 1) / 9) * 100;

  return (
    <div className="w-full flex flex-col gap-3">
      <div className="flex items-baseline justify-between">
        <span className="text-[14px] font-medium" style={{ color: "var(--muted)" }}>
          How was it?
        </span>
        <span className="flex items-baseline gap-1">
          <Icon name="star" size={15} filled style={{ color: "var(--bulb)", alignSelf: "center" }} />
          <span key={value} className="pop tnum text-[22px] font-bold tracking-tight leading-none">
            {value}
          </span>
          <span className="text-[13px]" style={{ color: "var(--faint)" }}>
            /10
          </span>
        </span>
      </div>
      <input
        type="range"
        min={1}
        max={10}
        step={1}
        value={value}
        onChange={(e) => setValue(Number(e.target.value))}
        className="range-slider"
        style={{ ["--pct" as string]: `${pct}%` }}
        aria-label="Rating from 1 to 10"
      />
      <div className="flex gap-2">
        <button onClick={() => onSave(value)} className="btn flex-1 min-h-0 h-10 text-[14px]">
          Save rating
        </button>
        <button onClick={onSkip} className="chip h-10 px-4 text-[14px]">
          Skip
        </button>
      </div>
    </div>
  );
}
