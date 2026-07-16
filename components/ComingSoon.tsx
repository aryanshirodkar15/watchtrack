"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import ShareSheet from "@/components/ShareSheet";
import { useStatsRefresh } from "@/lib/useStatsRefresh";

type Upcoming = {
  id: number;
  media_type: "movie" | "tv";
  title?: string;
  name?: string;
  poster_path: string | null;
  overview: string;
  release_date?: string;
  first_air_date?: string;
  vote_average?: number;
};

// "In 5 days" reads better than a date for anything close; further out, the
// date itself is more useful.
function countdown(dateStr: string | undefined): string {
  if (!dateStr) return "";
  const then = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(then.getTime())) return "";
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((then.getTime() - today.getTime()) / 86400000);
  if (days <= 0) return "Out now";
  if (days === 1) return "Tomorrow";
  if (days <= 14) return `In ${days} days`;
  return then.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export default function ComingSoon() {
  const [items, setItems] = useState<Upcoming[] | null>(null);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const refreshStats = useStatsRefresh();

  useEffect(() => {
    fetch("/api/tmdb/upcoming")
      .then((r) => r.json())
      .then((d) => setItems(d.results ?? []))
      .catch(() => setItems([]));
  }, []);

  const key = (i: Upcoming) => `${i.media_type}-${i.id}`;

  async function watchlist(i: Upcoming) {
    setAdded((prev) => new Set(prev).add(key(i)));
    await fetch("/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tmdbId: i.id, mediaType: i.media_type, status: "watchlist" }),
    });
    refreshStats();
  }

  if (items !== null && items.length === 0) return null;

  return (
    <section data-reveal>
      <div className="flex items-baseline gap-3 mb-1">
        <h2 className="display text-2xl">COMING SOON</h2>
        <span className="mono text-[10px] uppercase tracking-[0.25em]" style={{ color: "var(--bulb)" }}>
          Out soon and on air
        </span>
      </div>
      <p className="text-sm mb-5" style={{ color: "var(--muted)" }}>
        Films landing shortly and series airing now. Watchlist them, or send one to a friend and
        plan to watch it together.
      </p>

      <div data-stagger className="flex gap-4 overflow-x-auto pb-3 pt-1">
        {items === null
          ? [0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="w-36 shrink-0">
                <div className="skeleton aspect-[2/3] mb-2" />
                <div className="skeleton h-4 w-3/4" />
              </div>
            ))
          : items.map((i) => {
              const title = i.title ?? i.name ?? "";
              const when =
                i.media_type === "movie" ? countdown(i.release_date) : "On air now";
              const isAdded = added.has(key(i));
              return (
                <div key={key(i)} className="w-36 shrink-0 flex flex-col">
                  <Link
                    href={`/title/${i.media_type}/${i.id}`}
                    className="poster aspect-[2/3] relative"
                    title={i.overview || title}
                  >
                    {i.poster_path && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={`https://image.tmdb.org/t/p/w342${i.poster_path}`}
                        alt={title}
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    )}
                    {when && (
                      <span
                        className="mono absolute top-0 left-0 text-[9px] uppercase tracking-wider px-1.5 py-0.5 font-semibold"
                        style={{ background: "var(--bulb)", color: "var(--ink)" }}
                      >
                        {when}
                      </span>
                    )}
                  </Link>

                  <p className="text-sm font-semibold leading-tight line-clamp-2 mt-2">{title}</p>
                  <p className="mono text-[9px] uppercase tracking-wider mt-1" style={{ color: "var(--muted)" }}>
                    {i.media_type === "tv" ? "Series" : "Film"}
                  </p>

                  <div className="flex gap-1 mt-auto pt-2">
                    {isAdded ? (
                      <p
                        className="flex-1 text-[11px] text-center py-1.5 border"
                        style={{ color: "var(--good)", borderColor: "var(--ink-line)" }}
                      >
                        ✓ Watchlisted
                      </p>
                    ) : (
                      <button
                        onClick={() => watchlist(i)}
                        className="btn flex-1 text-[11px] py-1.5"
                        style={{ paddingLeft: 0, paddingRight: 0 }}
                      >
                        + List
                      </button>
                    )}
                    <ShareSheet tmdbId={i.id} mediaType={i.media_type} compact title={title} />
                  </div>
                </div>
              );
            })}
      </div>
    </section>
  );
}
