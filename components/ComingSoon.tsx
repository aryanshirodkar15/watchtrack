"use client";

import { useEffect, useState } from "react";
import ShareSheet from "@/components/ShareSheet";
import Shelf from "@/components/Shelf";
import PosterCard, { PosterBadge } from "@/components/PosterCard";
import Icon from "@/components/Icon";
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
    <Shelf
      title="Coming soon"
      subtitle="Films landing shortly and series on air now. Save one, or send it to a friend and plan to watch together."
    >
      {items === null
        ? [0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="w-[128px] sm:w-[152px]">
              <div className="skeleton aspect-[2/3]" />
              <div className="skeleton h-3.5 w-3/4 mt-2.5 r-xs" />
            </div>
          ))
        : items.map((i) => {
            const title = i.title ?? i.name ?? "";
            const when = i.media_type === "movie" ? countdown(i.release_date) : "On air";
            const isAdded = added.has(key(i));
            return (
              <PosterCard
                key={key(i)}
                href={`/title/${i.media_type}/${i.id}`}
                title={title}
                posterPath={i.poster_path}
                badge={when ? <PosterBadge>{when}</PosterBadge> : undefined}
                caption={title}
                subcaption={i.media_type === "tv" ? "Series" : "Film"}
              >
                <div className="flex gap-1.5 mt-2">
                  {isAdded ? (
                    <p className="flex-1 h-8 flex items-center gap-1 text-[13px] font-medium" style={{ color: "var(--good)" }}>
                      <Icon name="check" size={16} strokeWidth={2.4} /> Added
                    </p>
                  ) : (
                    <button onClick={() => watchlist(i)} className="chip flex-1 h-8 text-[13px]">
                      <Icon name="plus" size={15} strokeWidth={2.4} /> Watchlist
                    </button>
                  )}
                  <ShareSheet tmdbId={i.id} mediaType={i.media_type} compact title={title} />
                </div>
              </PosterCard>
            );
          })}
    </Shelf>
  );
}
