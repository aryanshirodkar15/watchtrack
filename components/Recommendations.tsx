"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import RatingSlider from "@/components/RatingSlider";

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
  genre_ids?: number[];
  because: string | null;
  rank: number;
};

// Tinder-style deck phases for the top card: browsing (swipeable), the
// three-status choice after a right swipe, then the same season-picker /
// confirmation flow as the Add Titles page.
type Phase =
  | { name: "browse" }
  | { name: "choosing" }
  | { name: "saving" }
  | { name: "seasons"; id: string; totalSeasons: number }
  | { name: "rate"; id: string; status: string; detail?: string }
  | { name: "added"; id: string; status: string; detail?: string };

const STATUS_OPTIONS = ["completed", "watching", "watchlist"] as const;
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
  const startX = useRef(0);
  const fetching = useRef(false);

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
    // Tell the recommender: don't show this again, cool down its genres.
    fetch("/api/recs/pass", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mediaType: top.media_type,
        tmdbId: top.id,
        genreIds: top.genre_ids ?? [],
      }),
    }).catch(() => {});
    setLeaving("left");
    setTimeout(advance, 320);
  }

  function openOptions() {
    setDx(0);
    setDragging(false);
    setPhase({ name: "choosing" });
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
    setDx(e.clientX - startX.current);
  }
  function onPointerUp() {
    if (!dragging) return;
    setDragging(false);
    if (dx < -SWIPE_THRESHOLD) pass();
    else if (dx > SWIPE_THRESHOLD) openOptions();
    else setDx(0);
  }

  async function choose(status: (typeof STATUS_OPTIONS)[number]) {
    if (!top) return;
    setPhase({ name: "saving" });
    const res = await fetch("/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tmdbId: top.id, mediaType: top.media_type, status }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setPhase({ name: "choosing" });
      return;
    }
    if (top.media_type === "tv" && status === "watching" && (data.totalSeasons ?? 0) > 0) {
      setPhase({ name: "seasons", id: data.id, totalSeasons: data.totalSeasons });
    } else if (status === "completed") {
      // Completed anything: ask for a rating on the spot.
      setPhase({
        name: "rate",
        id: data.id,
        status,
        detail: top.media_type === "tv" ? "All seasons logged" : undefined,
      });
    } else {
      setPhase({ name: "added", id: data.id, status });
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
    const detail = k > 0 ? `${k} season${k === 1 ? "" : "s"} logged` : undefined;
    if (k === phase.totalSeasons) {
      // Finishing every season means the show is completed — rate it.
      setPhase({ name: "rate", id: phase.id, status: "completed", detail });
    } else {
      setPhase({ name: "added", id: phase.id, status: "watching", detail });
    }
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
  }

  const header = (
    <div className="flex items-baseline gap-3 mb-1">
      <h2 className="display text-2xl">WATCH NEXT</h2>
      <span className="mono text-[10px] uppercase tracking-[0.25em]" style={{ color: "var(--bulb)" }}>
        Picked for you
      </span>
      {total > limit && (
        <button
          onClick={() => {
            setPhase({ name: "browse" });
            fetchBatch(nextOffset % Math.max(total, 1), true);
          }}
          disabled={loading}
          className="chip mono text-[10px] uppercase tracking-wider px-3 py-1.5 ml-auto disabled:opacity-50"
          title="Deal a fresh batch"
        >
          ↻ Refresh
        </button>
      )}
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
            "That's the whole deck for now — log a few more titles (or hit refresh) for new picks."}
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
        Swipe right (or hit +) to add it, swipe left to pass.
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
          className="absolute inset-x-0 top-0 select-none card-in"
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
              className="absolute inset-x-0 bottom-0 pt-16 pb-3 px-4 pl-16 pointer-events-none"
              style={{ background: "linear-gradient(to top, rgba(0,0,0,0.92), transparent)" }}
            >
              <p className="text-base font-semibold leading-tight line-clamp-2">
                {top.title ?? top.name}
              </p>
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

          {/* Action area under the card */}
          <div className="mt-3 min-h-20">
            {phase.name === "browse" && (
              <div className="flex items-center gap-2">
                <button onClick={pass} className="chip flex-1 text-xs py-2.5">
                  ✗ Pass
                </button>
                <Link
                  href={`/title/${top.media_type}/${top.id}`}
                  className="chip text-xs py-2.5 px-3 text-center"
                  title="Full details"
                >
                  ⓘ
                </Link>
                <button
                  onClick={openOptions}
                  className="btn flex-1 text-xs py-2.5"
                  style={{ paddingLeft: 0, paddingRight: 0 }}
                >
                  + Add
                </button>
              </div>
            )}

            {phase.name === "choosing" && (
              <div className="flex flex-col gap-1.5">
                <div className="flex gap-1.5">
                  {STATUS_OPTIONS.map((s) => (
                    <button
                      key={s}
                      onClick={() => choose(s)}
                      className="chip flex-1 text-xs py-2 capitalize whitespace-nowrap"
                    >
                      {s === "watchlist" ? "+ List" : s === "completed" ? "✓ Seen" : "▶ Watching"}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => setPhase({ name: "browse" })}
                  className="mono text-[10px] uppercase tracking-wider py-1"
                  style={{ color: "var(--muted)" }}
                >
                  ← Back
                </button>
              </div>
            )}

            {phase.name === "saving" && (
              <p className="text-xs text-center py-2.5" style={{ color: "var(--muted)" }}>
                Saving...
              </p>
            )}

            {phase.name === "seasons" && (
              <div className="flex flex-col gap-1.5">
                <p className="mono text-[10px] uppercase tracking-wider text-center" style={{ color: "var(--bulb)" }}>
                  How far in are you?
                </p>
                <select
                  defaultValue=""
                  onChange={(e) => pickSeasons(Number(e.target.value))}
                  className="field text-xs py-2"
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
    </section>
  );
}
