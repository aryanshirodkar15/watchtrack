"use client";

import { useEffect, useState } from "react";
import { useLiveUpdates } from "@/components/LiveUpdates";
import Shelf from "@/components/Shelf";
import PosterCard from "@/components/PosterCard";
import Icon from "@/components/Icon";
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
    <Shelf
      title="From your friends"
      subtitle={`${recs.length} ${recs.length === 1 ? "pick" : "picks"} your friends think you should watch.`}
    >
      {recs.map((rec) => (
        <PosterCard
          key={key(rec)}
          href={`/title/${rec.mediaType}/${rec.tmdbId}`}
          title={rec.title}
          posterPath={rec.posterPath}
          caption={rec.title}
          subcaption={`From ${rec.fromUsername ? `@${rec.fromUsername}` : rec.fromName}`}
        >
          {added.has(key(rec)) ? (
            <p className="mt-2 h-8 flex items-center gap-1 text-[13px] font-medium" style={{ color: "var(--good)" }}>
              <Icon name="check" size={16} strokeWidth={2.4} /> Added
            </p>
          ) : (
            <div className="flex gap-1.5 mt-2">
              <button onClick={() => addToWatchlist(rec)} className="chip flex-1 h-8 text-[13px]">
                <Icon name="plus" size={15} strokeWidth={2.4} /> Watchlist
              </button>
              <button
                onClick={() => dismiss(rec)}
                className="icon-btn w-8 h-8"
                aria-label={`Dismiss ${rec.title}`}
                title="Dismiss"
              >
                <Icon name="x" size={14} strokeWidth={2.4} />
              </button>
            </div>
          )}
        </PosterCard>
      ))}
    </Shelf>
  );
}
