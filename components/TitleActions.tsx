"use client";

import { useEffect, useState } from "react";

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
    } else {
      setPhase({
        name: "added",
        id: data.id,
        status,
        detail: mediaType === "tv" && status === "completed" ? "All seasons logged" : undefined,
      });
    }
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
    setPhase({
      name: "added",
      id: phase.id,
      status: "watching",
      detail: k > 0 ? `${k} season${k === 1 ? "" : "s"} logged` : undefined,
    });
  }

  async function undo() {
    if (phase.name !== "added") return;
    const id = phase.id;
    setPhase({ name: "idle" });
    await fetch(`/api/library/${id}`, { method: "DELETE" });
  }

  if (phase.name === "loading") {
    return <div className="skeleton h-10 w-44" />;
  }

  if (phase.name === "inLibrary") {
    return (
      <p
        className="inline-block text-sm px-4 py-2.5 border capitalize"
        style={{ color: "var(--good)", borderColor: "var(--ink-line)", background: "var(--ink-raised)" }}
      >
        ✓ In your library · {phase.status}
      </p>
    );
  }

  if (phase.name === "added") {
    return (
      <div className="flex items-stretch gap-2">
        <p
          className="text-sm px-4 py-2.5 border capitalize"
          style={{ color: "var(--good)", borderColor: "var(--ink-line)", background: "var(--ink-raised)" }}
        >
          ✓ {phase.status}
          {phase.detail && (
            <span className="mono text-[9px] uppercase tracking-wider block" style={{ color: "var(--muted)" }}>
              {phase.detail}
            </span>
          )}
        </p>
        <button onClick={undo} className="chip text-xs px-3">
          Undo
        </button>
      </div>
    );
  }

  if (phase.name === "seasons") {
    return (
      <div className="flex items-center gap-3 flex-wrap">
        <span className="mono text-[10px] uppercase tracking-wider" style={{ color: "var(--bulb)" }}>
          How far in are you?
        </span>
        <select
          defaultValue=""
          onChange={(e) => pickSeasons(Number(e.target.value))}
          className="field text-xs py-2 w-44"
          style={{ background: "var(--ink)" }}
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
    return <p className="text-sm" style={{ color: "var(--muted)" }}>Saving...</p>;
  }

  if (phase.name === "choosing") {
    return (
      <div className="flex gap-2 flex-wrap">
        {STATUS_OPTIONS.map((s) => (
          <button key={s} onClick={() => choose(s)} className="chip text-xs px-4 py-2 capitalize">
            {s === "watchlist" ? "+ Watchlist" : s === "completed" ? "✓ Completed" : "▶ Watching"}
          </button>
        ))}
      </div>
    );
  }

  return (
    <button onClick={() => setPhase({ name: "choosing" })} className="btn text-sm">
      + Add to library
    </button>
  );
}
