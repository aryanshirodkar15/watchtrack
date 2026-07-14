"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";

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
  because: string | null;
  rank: number;
};

type Props = {
  // "row" is a horizontal shelf (dashboard); "grid" fills the page width.
  layout?: "row" | "grid";
  limit?: number;
  // Starting offset into the ranked pool. Give each page a different start
  // so the dashboard and Add Titles never show the same batch.
  start?: number;
};

export default function Recommendations({ layout = "row", limit = 12, start = 0 }: Props) {
  const [recs, setRecs] = useState<Rec[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(start);
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  // Per-card action state; id arrives from the POST so Undo can delete it.
  const [logged, setLogged] = useState<
    Record<string, { status: "completed" | "watchlist"; id?: string }>
  >({});
  const scrollerRef = useRef<HTMLDivElement>(null);

  // Fresh batch: snap the shelf back to the first title. (React reuses the
  // scroller node across renders, so its scroll position would otherwise stick.)
  useEffect(() => {
    if (scrollerRef.current) scrollerRef.current.scrollLeft = 0;
  }, [recs]);

  const load = useCallback(
    (off: number) => {
      setLoading(true);
      fetch(`/api/tmdb/recommend?offset=${off}&limit=${limit}`)
        .then((r) => r.json())
        .then((d) => {
          setRecs(d.results ?? []);
          setTotal(d.total ?? 0);
          setNote(d.note ?? "");
          setLoading(false);
        })
        .catch(() => setLoading(false));
    },
    [limit]
  );

  useEffect(() => {
    load(start);
  }, [load, start]);

  function refresh() {
    const next = total > 0 ? (offset + limit) % total : 0;
    setOffset(next);
    load(next);
  }

  async function mark(rec: Rec, status: "completed" | "watchlist") {
    const key = `${rec.media_type}-${rec.id}`;
    setLogged((prev) => ({ ...prev, [key]: { status } }));
    const res = await fetch("/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tmdbId: rec.id,
        mediaType: rec.media_type,
        status,
      }),
    });
    const data = await res.json().catch(() => ({}));
    const id: string | undefined = data.id ?? data.item?.id;
    if (res.ok && id) {
      setLogged((prev) =>
        prev[key] ? { ...prev, [key]: { ...prev[key], id } } : prev
      );
    } else if (!res.ok) {
      // Add failed: put the buttons back so it can be retried.
      setLogged((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  }

  async function undo(rec: Rec) {
    const key = `${rec.media_type}-${rec.id}`;
    const entry = logged[key];
    if (!entry?.id) return;
    setLogged((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    await fetch(`/api/library/${entry.id}`, { method: "DELETE" });
  }

  const canRefresh = total > limit;

  const header = (
    <div className="flex items-baseline gap-3 mb-1">
      <h2 className="display text-2xl">WATCH NEXT</h2>
      <span className="mono text-[10px] uppercase tracking-[0.25em]" style={{ color: "var(--bulb)" }}>
        Picked for you
      </span>
      {canRefresh && (
        <button
          onClick={refresh}
          disabled={loading}
          className="chip mono text-[10px] uppercase tracking-wider px-3 py-1.5 ml-auto disabled:opacity-50"
          title="Show a fresh batch"
        >
          ↻ Refresh
        </button>
      )}
    </div>
  );

  const containerClass =
    layout === "grid"
      ? "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5 gap-y-8 pt-2"
      : "flex gap-5 overflow-x-auto pb-3 -mx-4 px-4 sm:-mx-6 sm:px-6 pt-2";
  const cardClass =
    layout === "grid"
      ? "flex flex-col transition-opacity duration-500"
      : "w-40 shrink-0 flex flex-col transition-opacity duration-500";

  if (loading) {
    return (
      <section>
        {header}
        <p className="text-sm mb-5" style={{ color: "var(--muted)" }}>
          Working out what fits...
        </p>
        <div className={layout === "grid" ? containerClass : "flex gap-5 overflow-hidden"}>
          {Array.from({ length: layout === "grid" ? Math.min(limit, 10) : 6 }, (_, i) => (
            <div key={i} className={layout === "grid" ? "" : "w-40 shrink-0"}>
              <div className="skeleton aspect-[2/3] mb-2" />
              <div className="skeleton h-4 w-3/4" />
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (recs.length === 0) {
    return (
      <section>
        {header}
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          {note || "Recommendations appear once you have marked a few titles as completed."}
        </p>
      </section>
    );
  }

  const hasPersonal = recs.some((r) => r.because);

  return (
    <section data-reveal>
      {header}
      <p className="text-sm mb-5" style={{ color: "var(--muted)" }}>
        {hasPersonal
          ? "Ranked from the titles you rated highest. Seen one already? Log it in one tap."
          : "Trending this week to get you started. Log what you have seen, and these become personal."}
      </p>

      <div ref={scrollerRef} className={containerClass}>
        {recs.map((rec) => {
          const key = `${rec.media_type}-${rec.id}`;
          const state = logged[key];
          const year = (rec.release_date ?? rec.first_air_date ?? "").slice(0, 4);
          const rating = rec.vote_average ? rec.vote_average.toFixed(1) : null;

          return (
            <div key={key} className={cardClass} style={state ? { opacity: 0.55 } : undefined}>
              <div className="relative">
                <Link
                  href={`/title/${rec.media_type}/${rec.id}`}
                  className="poster block aspect-[2/3]"
                  title={rec.overview || undefined}
                >
                  {rec.poster_path ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`https://image.tmdb.org/t/p/w342${rec.poster_path}`}
                      alt={rec.title ?? rec.name}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="block p-3 text-xs leading-tight font-semibold">
                      {rec.title ?? rec.name}
                    </span>
                  )}
                </Link>
                {/* Top-10-style rank, overlapping the poster's corner. */}
                <span
                  aria-hidden
                  className="display absolute -bottom-4 -left-1 text-6xl leading-none pointer-events-none select-none"
                  style={{
                    color: "transparent",
                    WebkitTextStroke: "2px var(--paper)",
                    textShadow: "3px 3px 0 rgba(0,0,0,0.6)",
                  }}
                >
                  {rec.rank}
                </span>
              </div>

              <div className="mt-3 mb-2 pl-8">
                <Link
                  href={`/title/${rec.media_type}/${rec.id}`}
                  className="text-sm leading-tight line-clamp-2 font-semibold hover:underline"
                >
                  {rec.title ?? rec.name}
                </Link>
                <p className="mono text-[10px] mt-1 uppercase tracking-wider" style={{ color: "var(--muted)" }}>
                  {[year, rating && `★ ${rating}`, rec.media_type === "tv" ? "Series" : "Film"]
                    .filter(Boolean)
                    .join("  ·  ")}
                </p>
                <p
                  className="mono text-[9px] mt-1.5 uppercase tracking-wider line-clamp-1"
                  style={{ color: "var(--bulb)" }}
                  title={rec.because ? `Because you watched ${rec.because}` : "Trending this week"}
                >
                  {rec.because ? `Because: ${rec.because}` : "Trending this week"}
                </p>
              </div>

              {state ? (
                <div
                  className="mt-auto flex items-stretch border"
                  style={{
                    borderColor: "var(--ink-line)",
                    background: "var(--ink-raised)",
                  }}
                >
                  <span
                    className="flex-1 text-xs py-1.5 text-center"
                    style={{ color: "var(--good)" }}
                  >
                    {state.status === "completed" ? "✓ Watched" : "✓ Watchlisted"}
                  </span>
                  <button
                    onClick={() => undo(rec)}
                    disabled={!state.id}
                    className="text-xs px-2.5 font-semibold disabled:opacity-40"
                    style={{ borderLeft: "1px solid var(--ink-line)", color: "var(--muted)" }}
                    title="Remove it from your library again"
                  >
                    Undo
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-px mt-auto border" style={{ borderColor: "var(--ink-line)", background: "var(--ink-line)" }}>
                  <button
                    onClick={() => mark(rec, "completed")}
                    className="text-[11px] py-1.5 font-semibold transition-colors"
                    style={{ background: "var(--ink)", color: "var(--paper)" }}
                    title="Already watched it — log it as completed"
                  >
                    ✓ Seen it
                  </button>
                  <button
                    onClick={() => mark(rec, "watchlist")}
                    className="text-[11px] py-1.5 font-semibold transition-colors"
                    style={{ background: "var(--bulb)", color: "var(--ink)" }}
                    title="Save it to watch later"
                  >
                    + Watchlist
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
