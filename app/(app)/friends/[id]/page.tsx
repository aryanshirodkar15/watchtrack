"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import FriendChat from "@/components/FriendChat";
import Shelf from "@/components/Shelf";
import PosterCard, { PosterBadge } from "@/components/PosterCard";
import Icon from "@/components/Icon";
import { useLibrarySheet, LIBRARY_CHANGED } from "@/components/LibrarySheetHost";
import { moodForGenre } from "@/lib/mood";
import { formatHours } from "@/lib/stats";
import { verdictOf, VERDICT_SHORT } from "@/lib/verdict";

type ShelfItem = {
  tmdbId: number;
  mediaType: "movie" | "tv";
  title: string;
  posterPath: string | null;
  rating: number | null;
  status: string;
};

type Profile = {
  friend: { id: string; name: string };
  topRated: ShelfItem[];
  stats: {
    totalHours: number;
    totalDays: number;
    movieCount: number;
    episodesWatched: number;
    completedCount: number;
    watchingCount: number;
    watchlistCount: number;
    topGenres: { name: string; minutes: number }[];
  };
  shelves: { completed: ShelfItem[]; watching: ShelfItem[]; watchlist: ShelfItem[] };
  blend: { match: number; common: ShelfItem[]; forYou: ShelfItem[] };
};

const itemKey = (i: { mediaType: string; tmdbId: number }) => `${i.mediaType}-${i.tmdbId}`;

const STATUS: Record<string, string> = {
  completed: "Seen",
  watching: "Watching",
  watchlist: "On your list",
  dropped: "Dropped",
};

export default function FriendProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState("");
  // My own library, so every poster can offer Watchlist or show its status.
  const [myLib, setMyLib] = useState<Record<string, string>>({});
  const openSheet = useLibrarySheet();

  useEffect(() => {
    fetch(`/api/friends/${id}/profile`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? "Could not load profile.");
        setProfile(d);
      })
      .catch((e) => setError(e.message));
    const loadMine = () =>
      fetch("/api/library")
        .then((r) => r.json())
        .then((d) => {
          const map: Record<string, string> = {};
          for (const i of d.items ?? []) map[`${i.mediaType}-${i.tmdbId}`] = i.status;
          setMyLib(map);
        })
        .catch(() => {});
    loadMine();
    window.addEventListener(LIBRARY_CHANGED, loadMine);
    return () => window.removeEventListener(LIBRARY_CHANGED, loadMine);
  }, [id]);

  async function addToWatchlist(i: ShelfItem) {
    setMyLib((prev) => ({ ...prev, [itemKey(i)]: "watchlist" }));
    await fetch("/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tmdbId: i.tmdbId, mediaType: i.mediaType, status: "watchlist" }),
    });
  }

  // One poster: their rating (and rank) as a glass badge, then your own
  // status, or a glass Watchlist button. Titles you track open your edit
  // sheet; the rest go to the title page.
  const card = (i: ShelfItem, opts: { rank?: number; showRating?: boolean } = {}) => {
    const mine = myLib[itemKey(i)];
    const verdict = opts.showRating ? verdictOf(i.rating) : null;
    const badge = [opts.rank ? `#${opts.rank}` : null, verdict ? VERDICT_SHORT[verdict] : null]
      .filter(Boolean)
      .join(" · ");
    return (
      <PosterCard
        key={itemKey(i)}
        href={`/title/${i.mediaType}/${i.tmdbId}`}
        title={i.title}
        posterPath={i.posterPath}
        onOpen={mine ? () => openSheet({ tmdbId: i.tmdbId, mediaType: i.mediaType }) : undefined}
        badge={badge ? <PosterBadge>{badge}</PosterBadge> : undefined}
        caption={i.title}
      >
        {mine ? (
          <p className="mt-2 h-8 flex items-center gap-1 text-[13px] font-medium" style={{ color: "var(--good)" }}>
            <Icon name="check" size={15} strokeWidth={2.4} /> {STATUS[mine] ?? mine}
          </p>
        ) : (
          <button onClick={() => addToWatchlist(i)} className="glass-btn glass-lite w-full mt-2">
            <Icon name="plus" size={15} strokeWidth={2.4} /> Watchlist
          </button>
        )}
      </PosterCard>
    );
  };

  if (error) {
    return (
      <div className="py-16 text-center">
        <p className="text-[15px] mb-5" style={{ color: "var(--bad)" }}>{error}</p>
        <Link href="/friends" className="btn-ghost">
          <Icon name="chevron-left" size={16} strokeWidth={2.4} /> Back to friends
        </Link>
      </div>
    );
  }
  if (!profile) {
    return (
      <div className="space-y-4 pt-4">
        <div className="skeleton h-4 w-24 r-xs" />
        <div className="skeleton h-14 w-3/4 r-sm" />
        <div className="skeleton h-20 w-full max-w-lg r-lg" />
      </div>
    );
  }

  const { friend, topRated, stats, shelves, blend } = profile;
  const first = friend.name.split(" ")[0];
  const maxGenre = stats.topGenres[0]?.minutes ?? 1;
  const counts = [
    { label: "Completed", value: stats.completedCount },
    { label: "Watching", value: stats.watchingCount },
    { label: "Watchlist", value: stats.watchlistCount },
  ];

  return (
    <div className="space-y-14 sm:space-y-16">
      {/* Hero, like Home's: their hours, then the numbers and your match. */}
      <section data-reveal className="hero pt-2 sm:pt-6">
        <div className="hero-text">
          <Link href="/friends" className="inline-flex items-center gap-1 text-[15px] font-medium hover:opacity-80" style={{ color: "var(--muted)" }}>
            <Icon name="chevron-left" size={16} strokeWidth={2.4} /> Friends
          </Link>
          <div className="flex items-center gap-3 mt-4">
            <span className="friend-avatar glass-lite" aria-hidden>
              {friend.name.slice(0, 1).toUpperCase()}
            </span>
            <p className="text-[17px] font-semibold">{friend.name}</p>
          </div>
          <h1 className="title-xl mt-3 tnum">
            {stats.totalHours.toLocaleString()} hours
            <span className="block sm:inline" style={{ color: "var(--muted)" }}>
              {" "}of film and TV.
            </span>
          </h1>
          <p className="text-[17px] mt-3" style={{ color: "var(--muted)" }}>
            That&apos;s {stats.totalDays} days straight, across {stats.movieCount}{" "}
            {stats.movieCount === 1 ? "film" : "films"} and {stats.episodesWatched} episodes.
          </p>
        </div>

        <div className="stat-strip glass-lite mt-6" style={{ ["--cols" as string]: 4 }}>
          {counts.map((c) => (
            <div key={c.label} className="stat-cell">
              <span className="stat-value tnum">{c.value}</span>
              <span className="stat-label">{c.label}</span>
            </div>
          ))}
          <div className="stat-cell">
            <span className="stat-value tnum" style={{ color: "var(--bulb)" }}>
              {blend.match}%
            </span>
            <span className="stat-label">Match</span>
          </div>
        </div>
      </section>

      {/* Your blend */}
      <section data-reveal className="time-panel glass-lite p-5 sm:p-7">
        <span className="time-sink-label glass-lite">Your blend</span>
        <div className="flex items-baseline gap-3 flex-wrap mt-4">
          <span className="tnum font-bold tracking-tight leading-none" style={{ fontSize: "clamp(2.75rem, 7vw, 4.25rem)" }}>
            {blend.match}%
          </span>
          <span className="title-md" style={{ color: "var(--muted)" }}>
            taste match
          </span>
        </div>
        <div className="liquid-track mt-5 max-w-xl">
          <div className="liquid-fill growbar" style={{ width: `${Math.max(3, blend.match)}%` }} />
        </div>
        <p className="text-[15px] mt-4" style={{ color: "var(--muted)" }}>
          Based on the titles you share and how your genres line up.
        </p>
      </section>

      {blend.common.length > 0 && (
        <Shelf title="You both watched" subtitle={`${blend.common.length} ${blend.common.length === 1 ? "title" : "titles"} in common.`}>
          {blend.common.map((i) => card(i))}
        </Shelf>
      )}

      {blend.forYou.length > 0 && (
        <Shelf title={`From ${first}'s library, for you`} subtitle="Their must-watches you haven't logged yet.">
          {blend.forYou.map((i) => card(i, { showRating: true }))}
        </Shelf>
      )}

      <FriendChat friendId={friend.id} friendName={friend.name} />

      {topRated.length > 0 && (
        <Shelf title={`${first}'s must-watches`} subtitle="What they would tell you to watch.">
          {topRated.map((i) => card(i, { showRating: true }))}
        </Shelf>
      )}

      {stats.topGenres.length > 0 && (
        <section data-reveal>
          <h2 className="title-md">Where their hours went</h2>
          <p className="text-[15px] mb-5" style={{ color: "var(--muted)" }}>
            {first}&apos;s time by genre.
          </p>
          <div className="time-panel glass-lite p-5 sm:p-6 space-y-4 max-w-3xl">
            {stats.topGenres.map((g, idx) => (
              <div key={g.name}>
                <div className="flex items-baseline justify-between text-[15px] mb-2">
                  <span className="font-medium truncate">{g.name}</span>
                  <span className="tnum text-[13px]" style={{ color: "var(--muted)" }}>
                    {formatHours(g.minutes)}
                  </span>
                </div>
                <div className="liquid-track">
                  <div
                    className="liquid-fill growbar"
                    data-mood={moodForGenre(g.name) ?? undefined}
                    style={{ width: `${Math.max(4, (g.minutes / maxGenre) * 100)}%`, transitionDelay: `${0.2 + idx * 0.08}s` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {(["watching", "completed", "watchlist"] as const).map(
        (k) =>
          shelves[k].length > 0 && (
            <Shelf
              key={k}
              title={k === "watching" ? "Watching now" : k === "completed" ? "Recently watched" : "Their watchlist"}
              subtitle={`${shelves[k].length} ${shelves[k].length === 1 ? "title" : "titles"}.`}
            >
              {shelves[k].map((i) => card(i, { showRating: k === "completed" }))}
            </Shelf>
          ),
      )}
    </div>
  );
}
