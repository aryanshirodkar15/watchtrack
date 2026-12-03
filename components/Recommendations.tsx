"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import RatingSlider from "@/components/RatingSlider";
import { verdictText } from "@/components/Verdict";
import TitleDetailModal from "@/components/TitleDetailModal";
import { useStatsRefresh } from "@/lib/useStatsRefresh";
import Icon from "@/components/Icon";

type Rec = {
  id: number;
  media_type: "movie" | "tv";
  title?: string;
  name?: string;
  poster_path: string | null;
  overview: string;
  release_date?: string;
  first_air_date?: string;
  vote_average?: number;
  vote_count?: number;
  genre_ids?: number[];
  because: string | null;
  reason?: string;
  rank: number;
};

// The feature snapshot a swipe logs, so the learned model can train on the
// title's genres, era, rating, and popularity — not just its id.
function swipeFeatures(rec: Rec) {
  const y = Number((rec.release_date ?? rec.first_air_date ?? "").slice(0, 4));
  return {
    mediaType: rec.media_type,
    tmdbId: rec.id,
    genreIds: rec.genre_ids ?? [],
    voteAverage: rec.vote_average ?? null,
    voteCount: rec.vote_count ?? null,
    year: Number.isFinite(y) && y > 1870 ? y : null,
  };
}

// Tinder-style deck phases for the top card: browsing (swipeable), the
// three-status choice after a right swipe, then the same season-picker /
// confirmation flow as the Add Titles page.
type Phase =
  | { name: "browse" }
  | { name: "saving" }
  | { name: "rate"; id: string; status: string; detail?: string }
  | { name: "added"; id: string; status: string; detail?: string };

const SWIPE_THRESHOLD = 90;

type Props = {
  limit?: number;
  // Starting offset into the ranked pool, so the dashboard and Add Titles
  // decks show different titles.
  start?: number;
};

export default function Recommendations({ limit = 12, start = 0 }: Props) {
  const [deck, setDeck] = useState<Rec[]>([]);
  const [total, setTotal] = useState(0);
  const [nextOffset, setNextOffset] = useState(start);
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [phase, setPhase] = useState<Phase>({ name: "browse" });
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [leaving, setLeaving] = useState<"left" | "right" | null>(null);
  // The swipe-right add that can still be undone, with the card itself so
  // undo can put it back.
  const [lastAdded, setLastAdded] = useState<{ id: string; rec: Rec } | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  // Hinge-style rewind: the last few passed cards, newest first.
  const [passHistory, setPassHistory] = useState<Rec[]>([]);
  // A card put back on the deck, and which side it should fly in from.
  const [returning, setReturning] = useState<{ key: string; from: "left" | "right" } | null>(null);
  const startX = useRef(0);
  const lastDx = useRef(0);
  const fetching = useRef(false);
  const refreshStats = useStatsRefresh();

  const fetchBatch = useCallback(
    async (off: number, replace = false) => {
      if (fetching.current) return;
      fetching.current = true;
      if (replace) setLoading(true);
      try {
        const d = await fetch(`/api/tmdb/recommend?offset=${off}&limit=${limit}`).then((r) =>
          r.json()
        );
        const results: Rec[] = d.results ?? [];
        setTotal(d.total ?? 0);
        setNote(d.note ?? "");
        setNextOffset(off + limit);
        setDeck((prev) => {
          const base = replace ? [] : prev;
          const seen = new Set(base.map((r) => `${r.media_type}-${r.id}`));
          return [...base, ...results.filter((r) => !seen.has(`${r.media_type}-${r.id}`))];
        });
      } catch {
        // leave the deck as-is; the empty state covers a failed first load
      } finally {
        fetching.current = false;
        setLoading(false);
      }
    },
    [limit]
  );

  useEffect(() => {
    fetchBatch(start, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchBatch, start]);

  const top = deck[0];

  function advance() {
    setPhase({ name: "browse" });
    setDx(0);
    setDragging(false);
    setLeaving(null);
    setDeck((prev) => prev.slice(1));
    if (deck.length - 1 <= 3 && total > 0) {
      fetchBatch(nextOffset % total);
    }
  }

  function pass() {
    if (leaving || !top) return;
    const rec = top;
    // Tell the recommender: don't show this again, and log the pass with its
    // features so the model learns what this user turns down.
    fetch("/api/recs/pass", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(swipeFeatures(rec)),
    }).catch(() => {});
    // Remember it so the last 3 passes can be rewound.
    setPassHistory((prev) => [rec, ...prev].slice(0, 3));
    setLeaving("left");
    setTimeout(advance, 320);
  }

  // Put a card back on top of the deck, sliding in from the side it left,
  // and reset the deck to a clean browsing state. Shared by rewind (undo a
  // pass) and undo (undo a swipe-right add).
  function restoreCard(rec: Rec, from: "left" | "right") {
    const key = `${rec.media_type}-${rec.id}`;
    setReturning({ key, from });
    setPhase({ name: "browse" });
    setDx(0);
    setLeaving(null);
    setDeck((prev) => [rec, ...prev.filter((r) => `${r.media_type}-${r.id}` !== key)]);
  }

  // Bring back the most recently passed card and lift its pass on the server.
  async function rewind() {
    if (!passHistory.length || leaving) return;
    const [rec, ...rest] = passHistory;
    setPassHistory(rest);
    restoreCard(rec, "left");
    await fetch("/api/recs/pass", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mediaType: rec.media_type, tmdbId: rec.id }),
    }).catch(() => {});
  }

  // Right swipe: straight onto the watchlist, no menu. A small bar under
  // the deck offers Undo for a moment.
  function swipeRightAdd() {
    if (leaving || !top) return;
    const rec = top;
    fetch("/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tmdbId: rec.id, mediaType: rec.media_type, status: "watchlist" }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.id) {
          setLastAdded({ id: data.id, rec });
          refreshStats();
        }
      })
      .catch(() => {});
    // Log the right swipe as a positive example for the model, with features.
    fetch("/api/recs/like", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(swipeFeatures(rec)),
    }).catch(() => {});
    setLeaving("right");
    setTimeout(advance, 320);
  }

  // Undo a swipe-right: drop the library row and deal the card back.
  async function undoLastAdded() {
    if (!lastAdded) return;
    const { id, rec } = lastAdded;
    setLastAdded(null);
    restoreCard(rec, "right");
    await fetch(`/api/library/${id}`, { method: "DELETE" });
    // Drop the positive example too, so an undone swipe leaves no training trace.
    fetch("/api/recs/like", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mediaType: rec.media_type, tmdbId: rec.id }),
    }).catch(() => {});
    refreshStats();
  }

  // The whole card is a swipe pad, title and "More" included. The pointer is
  // only captured once it has actually moved, so a plain click on the title
  // or "More" still reaches them (capturing on press would send that click
  // to the card instead), while a drag never turns into a click.
  const DRAG_SLOP = 6;
  const captured = useRef(false);
  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (phase.name !== "browse" || leaving) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    startX.current = e.clientX;
    lastDx.current = 0;
    captured.current = false;
    setDragging(true);
  }
  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    const next = e.clientX - startX.current;
    if (!captured.current && Math.abs(next) > DRAG_SLOP) {
      captured.current = true;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // capture is a nicety; dragging works without it
      }
    }
    lastDx.current = next;
    setDx(next);
  }
  function onPointerUp() {
    if (!dragging) return;
    setDragging(false);
    captured.current = false;
    // Read the live distance, not the dx state: a fast flick can end before
    // React has rendered the last move, and the state would still be stale.
    const travelled = lastDx.current;
    if (travelled < -SWIPE_THRESHOLD) pass();
    else if (travelled > SWIPE_THRESHOLD) swipeRightAdd();
    else setDx(0);
    // let the click that follows this pointerup see whether it was a drag
    setTimeout(() => {
      lastDx.current = 0;
    }, 60);
  }
  // Swallow the click that ends a drag, so swiping over the title never
  // navigates and swiping over "More" never opens the sheet.
  const wasDrag = () => Math.abs(lastDx.current) > DRAG_SLOP;

  // "Seen it": log as completed (all seasons for series) and ask for a rating.
  async function markSeen() {
    if (!top) return;
    setPhase({ name: "saving" });
    const res = await fetch("/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tmdbId: top.id, mediaType: top.media_type, status: "completed" }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setPhase({ name: "browse" });
      return;
    }
    setPhase({
      name: "rate",
      id: data.id,
      status: "completed",
      detail: top.media_type === "tv" ? "All seasons logged" : undefined,
    });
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

  function skipRating() {
    if (phase.name !== "rate") return;
    setPhase({ name: "added", id: phase.id, status: phase.status, detail: phase.detail });
  }

  async function undo() {
    if (phase.name !== "added") return;
    const id = phase.id;
    setPhase({ name: "browse" });
    await fetch(`/api/library/${id}`, { method: "DELETE" });
    refreshStats();
  }

  // Arrow keys work the deck on desktop: left passes, right saves. Ignored
  // while typing anywhere, while a detail sheet is open, or mid-flow.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.closest("input, textarea, select, [contenteditable='true']") || t.isContentEditable)) return;
      if (detailOpen || phase.name !== "browse" || leaving || !deck[0]) return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        pass();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        swipeRightAdd();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const header = (
    <div className="flex items-end gap-3">
      <div className="min-w-0">
        <h2 className="title-md">For you</h2>
        <p className="text-[15px] leading-snug" style={{ color: "var(--muted)" }}>
          Save it, pass on it, or tell us you&apos;ve seen it. The deck learns from every swipe.
        </p>
      </div>
      <div className="ml-auto flex items-center gap-2 shrink-0">
        {passHistory.length > 0 && (
          <button
            onClick={rewind}
            className="chip h-9 px-3.5 text-[13px]"
            title="Bring back your last pass"
          >
            <Icon name="rewind" size={16} strokeWidth={2} />
            <span className="hidden sm:inline">Rewind</span>
            <span className="tnum" style={{ color: "var(--muted)" }}>{passHistory.length}</span>
          </button>
        )}
        {total > limit && (
          <button
            onClick={() => {
              setPhase({ name: "browse" });
              fetchBatch(nextOffset % Math.max(total, 1), true);
            }}
            disabled={loading}
            className="icon-btn w-9 h-9"
            title="Deal a fresh batch"
            aria-label="Deal a fresh batch"
          >
            <Icon name="refresh" size={17} strokeWidth={2} />
          </button>
        )}
      </div>
    </div>
  );

  if (loading && deck.length === 0) {
    return (
      <section>
        {header}
        <div className="flex justify-center mt-7">
          <div className="skeleton r-xl w-[272px] sm:w-[300px] aspect-[2/3]" />
        </div>
      </section>
    );
  }

  if (!top) {
    return (
      <section>
        {header}
        <p className="text-[15px] mt-4" style={{ color: "var(--muted)" }}>
          {note ||
            "That's the whole deck for now. Log a few more titles, or deal a fresh batch, for new picks."}
        </p>
      </section>
    );
  }

  const year = (top.release_date ?? top.first_air_date ?? "").slice(0, 4);
  const rating = top.vote_average ? top.vote_average.toFixed(1) : null;
  const stampOpacity = Math.min(Math.abs(dx) / SWIPE_THRESHOLD, 1);
  const cardTransform = leaving
    ? `translateX(${leaving === "left" ? "-150%" : "150%"}) rotate(${leaving === "left" ? -20 : 20}deg)`
    : `translateX(${dx}px) rotate(${dx * 0.05}deg)`;
  const browsing = phase.name === "browse" && !leaving;

  return (
    <section data-reveal>
      {header}

      <div className="relative mx-auto mt-7 w-[272px] sm:w-[300px]">
        <div className="relative aspect-[2/3]">
          {/* Next card waiting underneath */}
          {deck[1] && (
            <div
              className="absolute inset-0 r-xl overflow-hidden"
              style={{
                background: "var(--ink-raised)",
                transform: `scale(${0.93 + Math.min(Math.abs(dx) / 1400, 0.05)}) translateY(14px)`,
                opacity: 0.5 + Math.min(Math.abs(dx) / 500, 0.3),
                transition: dragging ? "none" : "transform 0.5s var(--ease-spring), opacity 0.5s var(--ease)",
              }}
            >
              {deck[1].poster_path && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`https://image.tmdb.org/t/p/w342${deck[1].poster_path}`}
                  alt=""
                  className="w-full h-full object-cover"
                  draggable={false}
                />
              )}
            </div>
          )}

          {/* Top card. Keyed by title so a swiped-away card unmounts instead
              of the same DOM node animating back into place with the next
              card's content; card-in makes the replacement rise from where
              the waiting card sat. */}
          <div
            key={`${top.media_type}-${top.id}`}
            className={`absolute inset-0 select-none ${
              returning?.key === `${top.media_type}-${top.id}`
                ? returning.from === "left"
                  ? "card-in-left"
                  : "card-in-right"
                : "card-in"
            }`}
            style={{
              transform: cardTransform,
              opacity: leaving ? 0 : 1,
              transition: dragging
                ? "none"
                : "transform 0.56s var(--ease-spring), opacity 0.36s var(--ease)",
              touchAction: "pan-y",
              cursor: phase.name === "browse" ? (dragging ? "grabbing" : "grab") : "default",
              // A swipe pad, not a document: no text selection, no native
              // link or image dragging, no long-press link preview on phones.
              userSelect: "none",
              WebkitUserSelect: "none",
              WebkitTouchCallout: "none",
            }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onDragStart={(e) => e.preventDefault()}
          >
            <div
              className="relative h-full r-xl overflow-hidden"
              style={{
                background: "var(--ink-raised)",
                boxShadow: "0 30px 60px -20px rgba(0,0,0,0.85), inset 0 0 0 1px rgba(255,255,255,0.08)",
              }}
            >
              {top.poster_path ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`https://image.tmdb.org/t/p/w500${top.poster_path}`}
                  alt={top.title ?? top.name}
                  className="w-full h-full object-cover"
                  draggable={false}
                />
              ) : (
                <span className="block p-5 text-lg font-semibold">{top.title ?? top.name}</span>
              )}

              {/* Drag feedback: capsules that fade in with distance */}
              {dx > 8 && phase.name === "browse" && (
                <span
                  className="absolute top-4 left-4 r-pill px-3.5 py-1.5 flex items-center gap-1.5 text-[14px] font-semibold"
                  style={{ background: "var(--good)", color: "#03210c", opacity: stampOpacity, transform: `scale(${0.85 + stampOpacity * 0.15})` }}
                >
                  <Icon name="heart" size={16} filled /> Watchlist
                </span>
              )}
              {dx < -8 && phase.name === "browse" && (
                <span
                  className="absolute top-4 right-4 r-pill px-3.5 py-1.5 flex items-center gap-1.5 text-[14px] font-semibold"
                  style={{ background: "var(--bad)", color: "#fff", opacity: stampOpacity, transform: `scale(${0.85 + stampOpacity * 0.15})` }}
                >
                  <Icon name="x" size={15} strokeWidth={2.6} /> Pass
                </span>
              )}

              {/* Info, on a scrim at the bottom of the artwork */}
              <div
                className="absolute inset-x-0 bottom-0 pt-24 pb-4 px-4 pointer-events-none"
                style={{ background: "linear-gradient(to top, rgba(0,0,0,0.92) 20%, rgba(0,0,0,0.55) 60%, transparent)" }}
              >
                <p className="eyebrow line-clamp-1" style={{ color: "color-mix(in srgb, var(--bulb) 85%, white)" }}>
                  {top.reason ?? (top.because ? `Because you liked ${top.because}` : "Trending this week")}
                </p>
                <Link
                  href={`/title/${top.media_type}/${top.id}`}
                  className="pointer-events-auto block text-[19px] font-bold leading-tight tracking-[-0.02em] mt-1 line-clamp-2 hover:underline"
                  draggable={false}
                  onClick={(e) => {
                    if (wasDrag()) e.preventDefault();
                  }}
                  title="Full details"
                >
                  {top.title ?? top.name}
                </Link>
                <p className="text-[13px] mt-1 tnum" style={{ color: "rgba(235,235,245,0.7)" }}>
                  {[year, rating && `★ ${rating}`, top.media_type === "tv" ? "Series" : "Film"]
                    .filter(Boolean)
                    .join("  ·  ")}
                </p>
                {top.overview && (
                  <p className="text-[13px] mt-1.5 leading-snug line-clamp-2" style={{ color: "rgba(235,235,245,0.78)" }}>
                    {top.overview}
                  </p>
                )}
                <button
                  onClick={() => {
                    if (!wasDrag()) setDetailOpen(true);
                  }}
                  className="pointer-events-auto text-[13px] font-semibold mt-1.5 hover:opacity-75"
                  style={{ color: "var(--paper)" }}
                >
                  More
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Controls under the deck. Pointer events stop here so the card's
            drag handler never captures the pointer and swallows a button's
            click (which breaks mouse clicks but not touch). */}
        <div className="mt-6 min-h-[64px]" onPointerDown={(e) => e.stopPropagation()}>
          {phase.name === "browse" && (
            <div className="flex items-center justify-center gap-5">
              <button
                onClick={pass}
                disabled={!browsing}
                className="icon-btn w-[60px] h-[60px]"
                style={{ background: "var(--ink-elevated)", color: "var(--bad)", boxShadow: "inset 0 0 0 1px var(--ink-line)" }}
                aria-label="Pass"
                title="Pass (Left arrow)"
              >
                <Icon name="x" size={26} strokeWidth={2.6} />
              </button>
              <button
                onClick={markSeen}
                disabled={!browsing}
                className="icon-btn w-12 h-12"
                style={{ background: "var(--ink-elevated)", color: "var(--paper)", boxShadow: "inset 0 0 0 1px var(--ink-line)" }}
                aria-label="Seen it: log and rate"
                title="Seen it: log and rate"
              >
                <Icon name="eye" size={21} strokeWidth={2} />
              </button>
              <button
                onClick={swipeRightAdd}
                disabled={!browsing}
                className="icon-btn w-[60px] h-[60px]"
                style={{ background: "var(--ink-elevated)", color: "var(--good)", boxShadow: "inset 0 0 0 1px var(--ink-line)" }}
                aria-label="Add to watchlist"
                title="Add to watchlist (Right arrow)"
              >
                <Icon name="heart" size={26} filled />
              </button>
            </div>
          )}

          {phase.name === "saving" && (
            <p className="text-[15px] text-center py-4" style={{ color: "var(--muted)" }}>
              Saving...
            </p>
          )}

          {phase.name === "rate" && <RatingSlider onSave={saveRating} onSkip={skipRating} />}

          {phase.name === "added" && (
            <div className="flex items-center gap-2">
              <p className="flex-1 min-w-0 text-[14px]">
                <span className="flex items-center gap-1.5 font-semibold capitalize" style={{ color: "var(--good)" }}>
                  <Icon name="check" size={16} strokeWidth={2.6} /> {phase.status}
                </span>
                {phase.detail && (
                  <span className="block text-[12px] mt-0.5 truncate" style={{ color: "var(--muted)" }}>
                    {phase.detail}
                  </span>
                )}
              </p>
              <button onClick={undo} className="chip h-9 px-3.5 text-[13px]">
                Undo
              </button>
              <button onClick={advance} className="btn min-h-0 h-9 px-4 text-[13px]">
                Next
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Right-swipe receipt: what just went on the watchlist, with undo. */}
      {lastAdded && (
        <div
          className="sheet-up mx-auto mt-4 w-full max-w-[340px] r-pill flex items-center gap-3 pl-4 pr-1.5 py-1.5 text-[14px]"
          style={{ background: "var(--ink-elevated)", boxShadow: "inset 0 0 0 1px var(--ink-line)" }}
        >
          <Icon name="check" size={16} strokeWidth={2.6} style={{ color: "var(--good)" }} />
          <span className="flex-1 truncate">
            <span className="font-semibold">{lastAdded.rec.title ?? lastAdded.rec.name}</span>
            <span style={{ color: "var(--muted)" }}> added to your watchlist</span>
          </span>
          <button onClick={undoLastAdded} className="chip h-8 px-3.5 text-[13px]">
            Undo
          </button>
          <button
            onClick={() => setLastAdded(null)}
            className="icon-btn w-8 h-8"
            aria-label="Dismiss"
            style={{ background: "transparent" }}
          >
            <Icon name="x" size={14} strokeWidth={2.4} style={{ color: "var(--muted)" }} />
          </button>
        </div>
      )}

      {/* Foreground detail window. The deck stays mounted and untouched
          behind it, so closing returns to the exact same card and phase. */}
      {detailOpen && (
        <TitleDetailModal
          tmdbId={top.id}
          mediaType={top.media_type}
          fallback={{
            title: top.title ?? top.name ?? "",
            posterPath: top.poster_path,
            overview: top.overview,
            year,
            voteAverage: top.vote_average ?? null,
            mediaType: top.media_type,
          }}
          onClose={() => setDetailOpen(false)}
        />
      )}
    </section>
  );
}
