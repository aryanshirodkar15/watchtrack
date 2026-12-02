"use client";

import { useEffect, useState } from "react";
import Icon from "@/components/Icon";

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
          className="icon-btn w-8 h-8"
          title="Share with a friend or group"
          aria-label="Share"
        >
          <Icon name="share" size={15} strokeWidth={2.1} />
        </button>
      ) : (
        <button onClick={() => setOpen(true)} className="btn-ghost">
          <Icon name="share" size={18} strokeWidth={2} /> Share
        </button>
      )}

      {open && (
        <div
          className="fade-in fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-6"
          style={{ background: "rgba(0, 0, 0, 0.5)" }}
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-label="Share"
            className="sheet sheet-up w-full sm:max-w-md px-5 pb-[calc(20px+env(safe-area-inset-bottom))] pt-2.5 r-2xl max-sm:rounded-b-none"
            style={{
              background: "rgba(30,30,33,0.92)",
              WebkitBackdropFilter: "saturate(180%) blur(30px)",
              backdropFilter: "saturate(180%) blur(30px)",
              border: "1px solid rgba(255,255,255,0.08)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div aria-hidden className="mx-auto mb-3 h-[5px] w-9 r-pill" style={{ background: "rgba(255,255,255,0.22)" }} />
            <div className="flex items-center justify-between mb-5 gap-3">
              <div className="min-w-0">
                <h3 className="title-sm">Share</h3>
                {title && (
                  <p className="text-[13px] truncate" style={{ color: "var(--muted)" }}>
                    {title}
                  </p>
                )}
              </div>
              <button onClick={() => setOpen(false)} className="icon-btn w-8 h-8" aria-label="Close">
                <Icon name="x" size={15} strokeWidth={2.4} />
              </button>
            </div>

            {targets === null ? (
              <div className="grid grid-cols-4 gap-4">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="flex flex-col items-center gap-2">
                    <div className="skeleton w-14 h-14 r-pill" />
                    <div className="skeleton h-3 w-12" />
                  </div>
                ))}
              </div>
            ) : targets.length === 0 ? (
              <p className="text-[15px] py-4" style={{ color: "var(--muted)" }}>
                Add friends or create a group first, then you can share titles here.
              </p>
            ) : (
              <div className="grid grid-cols-4 gap-x-3 gap-y-4 max-h-72 overflow-y-auto pt-1">
                {targets.map((t) => {
                  const key = `${t.kind}-${t.id}`;
                  const isSent = sent.has(key);
                  return (
                    <button
                      key={key}
                      onClick={() => send(t)}
                      disabled={isSent || busy === key}
                      className="flex flex-col items-center gap-1.5"
                      title={isSent ? "Sent" : `Send to ${t.label}`}
                    >
                      <span
                        className="w-14 h-14 r-pill flex items-center justify-center text-[19px] font-semibold"
                        style={{
                          background: isSent
                            ? "var(--bulb)"
                            : "linear-gradient(160deg, #6e6e73, #3a3a3d)",
                          color: isSent ? "#0b0b0c" : "#fff",
                          opacity: busy === key ? 0.5 : 1,
                          transition: "background 0.3s var(--ease), transform 0.5s var(--ease-bounce)",
                          transform: isSent ? "scale(1.06)" : "none",
                        }}
                      >
                        {isSent ? (
                          <Icon name="check" size={24} strokeWidth={2.6} className="pop" />
                        ) : t.kind === "group" ? (
                          <Icon name="groups" size={24} />
                        ) : (
                          initials(t.label)
                        )}
                      </span>
                      <span className="text-[12px] leading-tight text-center line-clamp-1 w-full">
                        {isSent ? "Sent" : t.label}
                      </span>
                      <span className="text-[11px] leading-none line-clamp-1 w-full text-center" style={{ color: "var(--faint)" }}>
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
