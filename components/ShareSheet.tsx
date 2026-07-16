"use client";

import { useEffect, useState } from "react";

type Target =
  | { kind: "friend"; id: string; label: string; sub: string }
  | { kind: "group"; id: string; label: string; sub: string };

// Instagram-style share: one button opens a sheet of friends and groups;
// tapping a tile sends instantly and the tile flips to a checkmark.
export default function ShareSheet({
  tmdbId,
  mediaType,
  compact = false,
  title,
}: {
  tmdbId: number;
  mediaType: "movie" | "tv";
  /** Icon-sized trigger, for use inside a card or poster row. */
  compact?: boolean;
  title?: string;
}) {
  const [open, setOpen] = useState(false);
  const [targets, setTargets] = useState<Target[] | null>(null);
  const [sent, setSent] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!open || targets !== null) return;
    Promise.all([
      fetch("/api/friends").then((r) => r.json()),
      fetch("/api/groups").then((r) => r.json()),
    ])
      .then(([f, g]) => {
        const list: Target[] = [
          ...(f.friends ?? []).map(
            (p: { id: string; name: string; username: string | null }) => ({
              kind: "friend" as const,
              id: p.id,
              label: p.name,
              sub: p.username ? `@${p.username}` : "friend",
            })
          ),
          ...(g.groups ?? []).map((gr: { id: string; name: string; memberCount: number }) => ({
            kind: "group" as const,
            id: gr.id,
            label: gr.name,
            sub: `group · ${gr.memberCount}`,
          })),
        ];
        setTargets(list);
      })
      .catch(() => setTargets([]));
  }, [open, targets]);

  async function send(t: Target) {
    const key = `${t.kind}-${t.id}`;
    if (sent.has(key) || busy) return;
    setBusy(key);
    const res =
      t.kind === "friend"
        ? await fetch("/api/friend-recs", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ toUserId: t.id, mediaType, tmdbId }),
          })
        : await fetch(`/api/groups/${t.id}/items`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ mediaType, tmdbId }),
          });
    setBusy(null);
    if (res.ok) setSent((prev) => new Set(prev).add(key));
  }

  const initials = (label: string) =>
    label
      .split(/\s+/)
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();

  return (
    <>
      {compact ? (
        <button
          onClick={() => setOpen(true)}
          className="chip text-[11px] px-2.5 py-1.5"
          title="Share with a friend or group"
          aria-label="Share"
        >
          ➤
        </button>
      ) : (
        <button onClick={() => setOpen(true)} className="btn-ghost text-sm mt-5 inline-flex items-center gap-2">
          <span style={{ color: "var(--bulb)" }}>➤</span> Share
        </button>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
          style={{ background: "rgba(0, 0, 0, 0.65)", backdropFilter: "blur(4px)" }}
          onClick={() => setOpen(false)}
        >
          <div
            className="sheet-up w-full sm:max-w-md p-5 frame"
            style={{ background: "var(--ink-raised)", border: "1px solid var(--ink-line)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-baseline justify-between mb-4 gap-3">
              <div className="min-w-0">
                <h3 className="display text-2xl leading-none">SEND TO</h3>
                {title && (
                  <p className="text-xs mt-1.5 truncate" style={{ color: "var(--muted)" }}>
                    {title}
                  </p>
                )}
              </div>
              <button onClick={() => setOpen(false)} className="mono text-sm px-2 shrink-0 hover:opacity-70" style={{ color: "var(--muted)" }}>
                ✕
              </button>
            </div>

            {targets === null ? (
              <div className="grid grid-cols-4 gap-3">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="skeleton aspect-square" />
                ))}
              </div>
            ) : targets.length === 0 ? (
              <p className="text-sm py-4" style={{ color: "var(--muted)" }}>
                Add friends or create a group first, then you can share titles here.
              </p>
            ) : (
              <div className="grid grid-cols-4 gap-3 max-h-72 overflow-y-auto pt-1">
                {targets.map((t) => {
                  const key = `${t.kind}-${t.id}`;
                  const isSent = sent.has(key);
                  return (
                    <button
                      key={key}
                      onClick={() => send(t)}
                      disabled={isSent || busy === key}
                      className="flex flex-col items-center gap-1.5 group"
                      title={isSent ? "Sent" : `Send to ${t.label}`}
                    >
                      <span
                        className="w-14 h-14 flex items-center justify-center display text-xl transition-all"
                        style={{
                          background: isSent ? "var(--bulb)" : "var(--ink)",
                          color: isSent ? "var(--ink)" : "var(--paper)",
                          border: `1px solid ${isSent ? "var(--bulb)" : "var(--ink-line)"}`,
                          opacity: busy === key ? 0.5 : 1,
                        }}
                      >
                        {isSent ? "✓" : t.kind === "group" ? "⌂" : initials(t.label)}
                      </span>
                      <span className="text-[10px] leading-tight text-center line-clamp-1 w-full">
                        {isSent ? "Sent" : t.label}
                      </span>
                      <span className="mono text-[8px] uppercase tracking-wider line-clamp-1 w-full text-center" style={{ color: "var(--muted)" }}>
                        {t.sub}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
