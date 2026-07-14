"use client";

import { useEffect, useState } from "react";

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
};

export default function Recommendations() {
  const [recs, setRecs] = useState<Rec[]>([]);
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [logged, setLogged] = useState<Record<string, "completed" | "watchlist">>({});

  useEffect(() => {
    fetch("/api/tmdb/recommend")
      .then((r) => r.json())
      .then((d) => {
        setRecs(d.results ?? []);
        setNote(d.note ?? "");
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  async function mark(rec: Rec, status: "completed" | "watchlist") {
    const key = `${rec.media_type}-${rec.id}`;
    setLogged((prev) => ({ ...prev, [key]: status }));
    await fetch("/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tmdbId: rec.id,
        mediaType: rec.media_type,
        status,
      }),
    });
  }

  const header = (
    <div className="flex items-baseline gap-3 mb-1">
      <h2 className="display text-2xl">WATCH NEXT</h2>
      <span className="mono text-[10px] uppercase tracking-[0.25em]" style={{ color: "var(--bulb)" }}>
        Picked for you
      </span>
    </div>
  );

  if (loading) {
    return (
      <section>
        {header}
        <p className="text-sm mb-5" style={{ color: "var(--muted)" }}>
          Working out what fits...
        </p>
        <div className="flex gap-5 overflow-hidden">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="w-40 shrink-0">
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

      <div className="flex gap-5 overflow-x-auto pb-3 -mx-4 px-4 sm:-mx-6 sm:px-6 pt-2">
        {recs.map((rec, idx) => {
          const key = `${rec.media_type}-${rec.id}`;
          const state = logged[key];
          const year = (rec.release_date ?? rec.first_air_date ?? "").slice(0, 4);
          const rating = rec.vote_average ? rec.vote_average.toFixed(1) : null;

          return (
            <div
              key={key}
              className="w-40 shrink-0 flex flex-col transition-opacity duration-500"
              style={state ? { opacity: 0.55 } : undefined}
            >
              <div className="relative">
                <div className="poster aspect-[2/3]" title={rec.overview || undefined}>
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
                </div>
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
                  {idx + 1}
                </span>
              </div>

              <div className="mt-3 mb-2 pl-8">
                <p className="text-sm leading-tight line-clamp-2 font-semibold">
                  {rec.title ?? rec.name}
                </p>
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
                <p
                  className="mt-auto text-xs py-1.5 text-center border"
                  style={{
                    color: "var(--good)",
                    borderColor: "var(--ink-line)",
                    background: "var(--ink-raised)",
                  }}
                >
                  {state === "completed" ? "✓ Logged as watched" : "✓ On your watchlist"}
                </p>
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
