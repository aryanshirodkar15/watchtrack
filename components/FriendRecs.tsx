"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLiveUpdates } from "@/components/LiveUpdates";
import { useStatsRefresh } from "@/lib/useStatsRefresh";

type FRec = {
  fromId: string;
  fromName: string;
  fromUsername: string | null;
  mediaType: "movie" | "tv";
  tmdbId: number;
  title: string;
  posterPath: string | null;
};

// Titles friends sent you, shown on the dashboard until added or dismissed.
export default function FriendRecs() {
  const [recs, setRecs] = useState<FRec[]>([]);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const { updates, refresh } = useLiveUpdates();
  const refreshStats = useStatsRefresh();

  // Re-pull the shelf whenever the live poller sees the count change, so
  // a friend's pick shows up without a page refresh.
  useEffect(() => {
    fetch("/api/friend-recs")
      .then((r) => r.json())
      .then((d) => setRecs(d.recs ?? []))
      .catch(() => {});
  }, [updates.friendRecs]);

  const key = (r: FRec) => `${r.fromId}-${r.mediaType}-${r.tmdbId}`;

  async function dismiss(rec: FRec) {
    setRecs((prev) => prev.filter((r) => key(r) !== key(rec)));
    await fetch("/api/friend-recs", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fromUserId: rec.fromId, mediaType: rec.mediaType, tmdbId: rec.tmdbId }),
    });
    refresh();
  }

  async function addToWatchlist(rec: FRec) {
    setAdded((prev) => new Set(prev).add(key(rec)));
    await fetch("/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tmdbId: rec.tmdbId, mediaType: rec.mediaType, status: "watchlist" }),
    });
    refreshStats();
    // Delivered: clear it from the inbox after a beat.
    setTimeout(() => dismiss(rec), 1200);
  }

  if (recs.length === 0) return null;

  return (
    <section data-reveal>
      <div className="flex items-baseline gap-3 mb-1">
        <h2 className="display text-2xl">FROM YOUR FRIENDS</h2>
        <span className="mono text-[10px] uppercase tracking-[0.25em]" style={{ color: "var(--bulb)" }}>
          {recs.length} waiting
        </span>
      </div>
      <p className="text-sm mb-5" style={{ color: "var(--muted)" }}>
        Titles your friends think you should watch.
      </p>

      <div data-stagger className="flex gap-4 overflow-x-auto pb-3 pt-1">
        {recs.map((rec) => (
          <div key={key(rec)} className="w-32 shrink-0 flex flex-col">
            <Link href={`/title/${rec.mediaType}/${rec.tmdbId}`} className="poster aspect-[2/3]" title={rec.title}>
              {rec.posterPath ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`https://image.tmdb.org/t/p/w342${rec.posterPath}`}
                  alt={rec.title}
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="block p-2 text-[11px] leading-tight font-semibold">{rec.title}</span>
              )}
            </Link>
            <p className="text-xs font-semibold leading-tight line-clamp-1 mt-2">{rec.title}</p>
            <p className="mono text-[9px] uppercase tracking-wider mt-0.5 line-clamp-1" style={{ color: "var(--bulb)" }}>
              From {rec.fromUsername ? `@${rec.fromUsername}` : rec.fromName}
            </p>
            {added.has(key(rec)) ? (
              <p className="mt-2 text-[11px] text-center py-1.5 border" style={{ color: "var(--good)", borderColor: "var(--ink-line)" }}>
                ✓ Watchlisted
              </p>
            ) : (
              <div className="flex gap-1 mt-2">
                <button onClick={() => addToWatchlist(rec)} className="btn flex-1 text-[11px] py-1.5" style={{ paddingLeft: 0, paddingRight: 0 }}>
                  + List
                </button>
                <button onClick={() => dismiss(rec)} className="chip text-[11px] px-2.5" title="Dismiss">
                  ✕
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
