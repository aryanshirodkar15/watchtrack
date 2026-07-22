"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import RatingSlider from "@/components/RatingSlider";
import TitleDetailModal from "@/components/TitleDetailModal";
import { useStatsRefresh } from "@/lib/useStatsRefresh";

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

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (phase.name !== "browse" || leaving) return;
    startX.current = e.clientX;
    setDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // capture is a nicety; dragging works without it
    }
  }
  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    const next = e.clientX - startX.current;
    lastDx.current = next;
    setDx(next);
  }
  function onPointerUp() {
    if (!dragging) return;
    setDragging(false);
    if (dx < -SWIPE_THRESHOLD) pass();
    else if (dx > SWIPE_THRESHOLD) swipeRightAdd();
    else setDx(0);
    // let the click that follows this pointerup see whether it was a drag
    setTimeout(() => {
      lastDx.current = 0;
    }, 60);
  }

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
      detail: [detail, `★ ${rating}/10`].filter(Boolean).join(" · "),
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

  const header = (
    <div className="flex items-baseline gap-3 mb-1">
      <h2 className="display text-2xl">WATCH NEXT</h2>
      <span className="mono text-[10px] uppercase tracking-[0.25em]" style={{ color: "var(--bulb)" }}>
        Picked for you
      </span>
      <div className="ml-auto flex items-center gap-2">
        {passHistory.length > 0 && (
          <button
            onClick={rewind}
            className="chip mono text-[10px] uppercase tracking-wider px-3 py-1.5"
            title="Bring back your last pass"
          >
            ↩ Rewind {passHistory.length}
          </button>
        )}
        {total > limit && (
          <button
            onClick={() => {
              setPhase({ name: "browse" });
              fetchBatch(nextOffset % Math.max(total, 1), true);
            }}
            disabled={loading}
            className="chip mono text-[10px] uppercase tracking-wider px-3 py-1.5 disabled:opacity-50"
            title="Deal a fresh batch"
          >
            ↻ Refresh
          </button>
        )}
      </div>
    </div>
  );

  if (loading && deck.length === 0) {
    return (
      <section>
        {header}
        <p className="text-sm mb-5" style={{ color: "var(--muted)" }}>
          Shuffling the deck...
        </p>
        <div className="flex justify-center">
          <div className="skeleton w-64 aspect-[2/3]" />
        </div>
      </section>
    );
  }

  if (!top) {
    return (
      <section>
        {header}
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          {note ||
            "That's the whole deck for now. Log a few more titles (or hit refresh) for new picks."}
        </p>
      </section>
    );
  }

  const year = (top.release_date ?? top.first_air_date ?? "").slice(0, 4);
  const rating = top.vote_average ? top.vote_average.toFixed(1) : null;
  const stampOpacity = Math.min(Math.abs(dx) / SWIPE_THRESHOLD, 1);
  const cardTransform = leaving
    ? `translateX(${leaving === "left" ? "-165%" : "165%"}) rotate(${leaving === "left" ? -24 : 24}deg)`
    : `translateX(${dx}px) rotate(${dx * 0.06}deg)`;

  return (
    <section data-reveal>
      {header}
      <p className="text-sm mb-6" style={{ color: "var(--muted)" }}>
        Swipe right to watchlist it, left to pass. Already seen it? There&apos;s a button.
      </p>

      <div className="relative mx-auto w-64 sm:w-72" style={{ height: "30rem" }}>
        {/* Next card peeking from behind */}
        {deck[1] && (
          <div
            className="absolute inset-x-0 top-0 aspect-[2/3] border"
            style={{
              background: "var(--ink-raised)",
              borderColor: "var(--ink-line)",
              transform: "scale(0.94) translateY(14px)",
              opacity: 0.55,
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
            the peeking card sat. */}
        <div
          key={`${top.media_type}-${top.id}`}
          className={`absolute inset-x-0 top-0 select-none ${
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
              : "transform 0.32s cubic-bezier(0.22, 0.61, 0.36, 1), opacity 0.24s ease-out",
            touchAction: "pan-y",
            cursor: phase.name === "browse" ? "grab" : "default",
          }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <div
            className="relative aspect-[2/3] overflow-hidden border"
            style={{ background: "var(--ink-raised)", borderColor: "var(--ink-line)" }}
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
              <span className="block p-4 text-sm font-semibold">{top.title ?? top.name}</span>
            )}

            {/* Swipe stamps */}
            {dx > 8 && phase.name === "browse" && (
              <span
                className="display absolute top-4 left-4 text-3xl px-3 py-1 border-4 rotate-[-14deg]"
                style={{ color: "var(--good)", borderColor: "var(--good)", opacity: stampOpacity }}
              >
                ADD
              </span>
            )}
            {dx < -8 && phase.name === "browse" && (
              <span
                className="display absolute top-4 right-4 text-3xl px-3 py-1 border-4 rotate-[14deg]"
                style={{ color: "var(--bad)", borderColor: "var(--bad)", opacity: stampOpacity }}
              >
                PASS
              </span>
            )}

            {/* Rank badge */}
            <span
              aria-hidden
              className="display absolute -bottom-1 left-2 text-6xl leading-none pointer-events-none"
              style={{
                color: "transparent",
                WebkitTextStroke: "2px var(--paper)",
                textShadow: "3px 3px 0 rgba(0,0,0,0.6)",
              }}
            >
              {top.rank}
            </span>

            {/* Info gradient */}
            <div
              className="absolute inset-x-0 bottom-0 pt-20 pb-3 px-4 pl-16 pointer-events-none"
              style={{ background: "linear-gradient(to top, rgba(0,0,0,0.94), transparent)" }}
            >
              <Link
                href={`/title/${top.media_type}/${top.id}`}
                className="pointer-events-auto text-base font-semibold leading-tight line-clamp-2 hover:underline"
                onPointerDown={(e) => e.stopPropagation()}
                title="Full details"
              >
                {top.title ?? top.name}
              </Link>
              {top.overview && (
                <p className="text-[11px] mt-1 leading-snug line-clamp-3" style={{ opacity: 0.85 }}>
                  {top.overview}
                </p>
              )}
              <button
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => setDetailOpen(true)}
                className="pointer-events-auto mono text-[10px] uppercase tracking-wider mt-1 hover:opacity-70"
                style={{ color: "var(--bulb)" }}
              >
                Read more
              </button>
              <p className="mono text-[10px] mt-1 uppercase tracking-wider" style={{ color: "var(--muted)" }}>
                {[year, rating && `★ ${rating}`, top.media_type === "tv" ? "Series" : "Film"]
                  .filter(Boolean)
                  .join("  ·  ")}
              </p>
              <p className="mono text-[9px] mt-1 uppercase tracking-wider line-clamp-1" style={{ color: "var(--bulb)" }}>
                {top.because ? `Because: ${top.because}` : "Trending this week"}
              </p>
            </div>
          </div>

          {/* Action area under the card. Stop pointer events here so the
              card's drag handler never captures the pointer and swallows a
              button's click (which breaks mouse clicks but not touch). */}
          <div className="mt-3 min-h-16" onPointerDown={(e) => e.stopPropagation()}>
            {phase.name === "browse" && (
              <button onClick={markSeen} className="chip w-full text-xs py-2.5">
                ✓ Seen it, log &amp; rate
              </button>
            )}

            {phase.name === "saving" && (
              <p className="text-xs text-center py-2.5" style={{ color: "var(--muted)" }}>
                Saving...
              </p>
            )}

            {phase.name === "rate" && <RatingSlider onSave={saveRating} onSkip={skipRating} />}

            {phase.name === "added" && (
              <div className="flex items-stretch gap-1.5">
                <p
                  className="flex-1 text-xs text-center py-2 border capitalize"
                  style={{ color: "var(--good)", borderColor: "var(--ink-line)", background: "var(--ink-raised)" }}
                >
                  ✓ {phase.status}
                  {phase.detail && (
                    <span className="block mono text-[9px] uppercase tracking-wider" style={{ color: "var(--muted)" }}>
                      {phase.detail}
                    </span>
                  )}
                </p>
                <button onClick={undo} className="chip text-xs px-3">
                  Undo
                </button>
                <button onClick={advance} className="btn text-xs px-3 py-0">
                  Next →
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Right-swipe receipt: what just went onto the watchlist, with undo. */}
      {lastAdded && (
        <div
          className="mx-auto mt-2 w-64 sm:w-72 flex items-center gap-2 text-xs px-3 py-2 border"
          style={{ borderColor: "var(--ink-line)", background: "var(--ink-raised)" }}
        >
          <span className="flex-1 truncate" style={{ color: "var(--good)" }}>
            ✓ {lastAdded.rec.title ?? lastAdded.rec.name} → watchlist
          </span>
          <button onClick={undoLastAdded} className="mono text-[10px] uppercase tracking-wider hover:opacity-70" style={{ color: "var(--muted)" }}>
            Undo
          </button>
          <button onClick={() => setLastAdded(null)} className="mono text-[10px] px-1 hover:opacity-70" style={{ color: "var(--muted)" }}>
            ✕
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
