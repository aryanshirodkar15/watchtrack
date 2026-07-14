"use client";

import { useEffect, useState } from "react";

type Rec = {
  id: number;
  media_type: "movie" | "tv";
  title?: string;
  name?: string;
  poster_path: string | null;
  overview: string;
};

export default function Recommendations() {
  const [recs, setRecs] = useState<Rec[]>([]);
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [added, setAdded] = useState<Set<number>>(new Set());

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

  async function addToWatchlist(rec: Rec) {
    await fetch("/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tmdbId: rec.id,
        mediaType: rec.media_type,
        status: "watchlist",
      }),
    });
    setAdded((prev) => new Set(prev).add(rec.id));
  }

  if (loading) {
    return (
      <section>
        <h2 className="display text-2xl mb-5">WATCH NEXT</h2>
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          Working out what fits...
        </p>
      </section>
    );
  }

  if (recs.length === 0) {
    return (
      <section>
        <h2 className="display text-2xl mb-5">WATCH NEXT</h2>
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          {note || "Recommendations appear once you have marked a few titles as completed."}
        </p>
      </section>
    );
  }

  return (
    <section>
      <h2 className="display text-2xl mb-1">WATCH NEXT</h2>
      <p className="text-sm mb-5" style={{ color: "var(--muted)" }}>
        Built from the titles you rated highest.
      </p>

      <div className="flex gap-4 overflow-x-auto pb-3 -mx-6 px-6">
        {recs.map((rec) => (
          <div key={`${rec.media_type}-${rec.id}`} className="w-36 shrink-0">
            <div
              className="aspect-[2/3] rounded-md overflow-hidden mb-2"
              style={{ background: "var(--ink-raised)" }}
            >
              {rec.poster_path && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`https://image.tmdb.org/t/p/w342${rec.poster_path}`}
                  alt=""
                  className="w-full h-full object-cover"
                />
              )}
            </div>
            <p className="text-sm leading-tight mb-2 line-clamp-2">
              {rec.title ?? rec.name}
            </p>
            <button
              onClick={() => addToWatchlist(rec)}
              disabled={added.has(rec.id)}
              className="w-full text-xs py-1.5 rounded disabled:opacity-50"
              style={{ border: "1px solid var(--ink-line)", color: "var(--muted)" }}
            >
              {added.has(rec.id) ? "On watchlist" : "Add to watchlist"}
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
