"use client";

import { useEffect, useState } from "react";
import RatingSlider from "@/components/RatingSlider";
import { verdictText } from "@/components/Verdict";
import Icon from "@/components/Icon";
import { useStatsRefresh } from "@/lib/useStatsRefresh";
import { useLibrarySheet } from "@/components/LibrarySheetHost";

// Add-to-library controls for the title page: Add -> status choice ->
// (series + watching) season picker -> confirmation with undo. Mirrors the
// flow on the Add Titles page.
type Phase =
  | { name: "loading" }
  | { name: "idle" }
  | { name: "inLibrary"; status: string; id: string }
  | { name: "choosing" }
  | { name: "saving" }
  | { name: "seasons"; id: string; totalSeasons: number }
  | { name: "rate"; id: string; status: string; detail?: string }
  | { name: "added"; id: string; status: string; detail?: string };

const STATUS_OPTIONS = ["completed", "watching", "watchlist"] as const;

export default function TitleActions({
  tmdbId,
  mediaType,
}: {
  tmdbId: number;
  mediaType: "movie" | "tv";
}) {
  const [phase, setPhase] = useState<Phase>({ name: "loading" });
  const refreshStats = useStatsRefresh();
  const openSheet = useLibrarySheet();

  useEffect(() => {
    fetch("/api/library")
      .then((r) => r.json())
      .then((d) => {
        const item = (d.items ?? []).find(
          (i: { tmdbId: number; mediaType: string }) =>
            i.tmdbId === tmdbId && i.mediaType === mediaType
        );
        setPhase(item ? { name: "inLibrary", status: item.status, id: item.id } : { name: "idle" });
      })
      .catch(() => setPhase({ name: "idle" }));
  }, [tmdbId, mediaType]);

  async function choose(status: (typeof STATUS_OPTIONS)[number]) {
    setPhase({ name: "saving" });
    const res = await fetch("/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tmdbId, mediaType, status }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setPhase({ name: "choosing" });
      return;
    }
    if (mediaType === "tv" && status === "watching" && (data.totalSeasons ?? 0) > 0) {
      setPhase({ name: "seasons", id: data.id, totalSeasons: data.totalSeasons });
    } else if (status === "completed") {
      // Completed anything: ask for a rating on the spot.
      setPhase({
        name: "rate",
        id: data.id,
        status,
        detail: mediaType === "tv" ? "All seasons logged" : undefined,
      });
    } else {
      setPhase({ name: "added", id: data.id, status });
    }
    refreshStats();
  }

  async function pickSeasons(k: number) {
    if (phase.name !== "seasons") return;
    if (k > 0) {
      await fetch(`/api/library/${phase.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seasonsWatched: k }),
      });
    }
    const detail = k > 0 ? `${k} season${k === 1 ? "" : "s"} logged` : undefined;
    if (k === phase.totalSeasons) {
      // Finished every season -> the show is completed; rate it.
      setPhase({ name: "rate", id: phase.id, status: "completed", detail });
    } else {
      setPhase({ name: "added", id: phase.id, status: "watching", detail });
    }
    refreshStats();
  }

  async function saveRating(rating: number) {
    if (phase.name !== "rate") return;
    const { id, status, detail } = phase;
    setPhase({
      name: "added",
      id,
      status,
      detail: [detail, verdictText(rating)].filter(Boolean).join(" · "),
    });
    await fetch(`/api/library/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rating }),
    });
    refreshStats();
  }

  async function undo() {
    if (phase.name !== "added") return;
    const id = phase.id;
    setPhase({ name: "idle" });
    await fetch(`/api/library/${id}`, { method: "DELETE" });
    refreshStats();
  }

  if (phase.name === "loading") {
    return <div className="skeleton h-11 w-44 r-pill" />;
  }

  // In the library: one tap opens the shared edit sheet (episodes and
  // seasons, status, rating), and the label follows whatever changes there.
  if (phase.name === "inLibrary") {
    const id = phase.id;
    const label = phase.status === "completed" ? "Seen" : phase.status;
    return (
      <button
        onClick={() =>
          openSheet({ id }, (next) =>
            setPhase(next ? { name: "inLibrary", status: next.status, id: next.id } : { name: "idle" }),
          )
        }
        className="chip min-h-[44px] px-5 text-[15px]"
        style={{ color: "var(--good)" }}
      >
        <Icon name="check" size={18} strokeWidth={2.6} />
        <span className="capitalize">In your library: {label}</span>
        <span className="ml-1 font-medium" style={{ color: "var(--paper)" }}>
          Edit
        </span>
        <Icon name="chevron-right" size={15} strokeWidth={2.4} style={{ color: "var(--muted)" }} />
      </button>
    );
  }

  if (phase.name === "added") {
    return (
      <div className="flex items-center gap-2">
        <p className="chip min-h-[44px] px-5 text-[15px] pointer-events-none flex-col items-start gap-0" style={{ color: "var(--good)" }}>
          <span className="flex items-center gap-1.5 capitalize">
            <Icon name="check" size={18} strokeWidth={2.6} /> {phase.status}
          </span>
          {phase.detail && (
            <span className="text-[12px] font-normal" style={{ color: "var(--muted)" }}>
              {phase.detail}
            </span>
          )}
        </p>
        <button onClick={undo} className="btn-ghost">
          Undo
        </button>
        <button
          onClick={() =>
            openSheet({ id: phase.id }, (next) =>
              setPhase(next ? { name: "inLibrary", status: next.status, id: next.id } : { name: "idle" }),
            )
          }
          className="btn-ghost"
        >
          Edit
        </button>
      </div>
    );
  }

  if (phase.name === "rate") {
    return (
      <div className="w-72 max-w-full">
        <RatingSlider
          onSave={saveRating}
          onSkip={() =>
            setPhase({ name: "added", id: phase.id, status: phase.status, detail: phase.detail })
          }
        />
      </div>
    );
  }

  if (phase.name === "seasons") {
    return (
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-[14px] font-medium" style={{ color: "var(--muted)" }}>
          How far in are you?
        </span>
        <select
          defaultValue=""
          onChange={(e) => pickSeasons(Number(e.target.value))}
          className="field w-48"
        >
          <option value="" disabled>
            Seasons finished
          </option>
          {Array.from({ length: phase.totalSeasons + 1 }, (_, k) => (
            <option key={k} value={k}>
              {k === 0 ? "Just starting" : `${k} season${k === 1 ? "" : "s"}`}
            </option>
          ))}
        </select>
      </div>
    );
  }

  if (phase.name === "saving") {
    return (
      <p className="min-h-[44px] flex items-center text-[15px]" style={{ color: "var(--muted)" }}>
        Saving...
      </p>
    );
  }

  if (phase.name === "choosing") {
    return (
      <div className="flex gap-2 flex-wrap">
        {STATUS_OPTIONS.map((s) => (
          <button key={s} onClick={() => choose(s)} className={s === "completed" ? "btn" : "btn-ghost"}>
            <Icon
              name={s === "watchlist" ? "plus" : s === "completed" ? "check" : "play"}
              size={17}
              strokeWidth={2.4}
              filled={s === "watching"}
            />
            {s === "watchlist" ? "Watchlist" : s === "completed" ? "Completed" : "Watching"}
          </button>
        ))}
      </div>
    );
  }

  return (
    <button onClick={() => setPhase({ name: "choosing" })} className="btn">
      <Icon name="plus" size={18} strokeWidth={2.4} /> Add to library
    </button>
  );
}
