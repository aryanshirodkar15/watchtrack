"use client";

import { VerdictPicker } from "@/components/Verdict";

// Inline verdict prompt shown right after something is marked completed:
// Must watch, Maybe watch or Don't watch, saved on tap. Skip moves on
// without one. (Named for the 1-10 slider it replaced.)
export default function RatingSlider({
  onSave,
  onSkip,
}: {
  onSave: (rating: number) => void;
  onSkip: () => void;
}) {
  return (
    <div className="w-full flex flex-col gap-2.5">
      <span className="text-[14px] font-medium" style={{ color: "var(--muted)" }}>
        Would you tell a friend to watch it?
      </span>
      <VerdictPicker rating={null} clearable={false} onPick={(r) => r != null && onSave(r)} />
      <button onClick={onSkip} className="self-start text-[13px] font-medium px-1 py-1" style={{ color: "var(--muted)" }}>
        Skip
      </button>
    </div>
  );
}
