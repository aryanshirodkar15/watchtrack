"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";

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

function PosterRow({
  items,
  showRating,
  ranked,
}: {
  items: ShelfItem[];
  showRating?: boolean;
  ranked?: boolean;
}) {
  if (items.length === 0) return null;
  return (
    <div className="flex gap-3 overflow-x-auto pb-2 pt-1">
      {items.map((i, idx) => (
        <div key={`${i.mediaType}-${i.tmdbId}`} className="relative shrink-0">
          <Link
            href={`/title/${i.mediaType}/${i.tmdbId}`}
            title={i.title}
            className={`poster block ${ranked ? "w-28" : "w-24"} aspect-[2/3] relative`}
          >
            {i.posterPath ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={`https://image.tmdb.org/t/p/w200${i.posterPath}`}
                alt={i.title}
                loading="lazy"
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="block p-2 text-[11px] leading-tight font-semibold">{i.title}</span>
            )}
            {showRating && i.rating != null && (
              <span
                className="mono absolute top-0 right-0 text-[10px] px-1.5 py-0.5"
                style={{ background: "var(--bulb)", color: "var(--ink)" }}
              >
                ★ {i.rating}
              </span>
            )}
          </Link>
          {ranked && (
            <span
              aria-hidden
              className="display absolute -bottom-3 -left-1 text-5xl leading-none pointer-events-none select-none"
              style={{
                color: "transparent",
                WebkitTextStroke: "2px var(--paper)",
                textShadow: "3px 3px 0 rgba(0,0,0,0.6)",
              }}
            >
              {idx + 1}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

export default function FriendProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`/api/friends/${id}/profile`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? "Could not load profile.");
        setProfile(d);
      })
      .catch((e) => setError(e.message));
  }, [id]);

  if (error) {
    return (
      <div className="py-16 text-center">
        <p className="text-sm mb-4" style={{ color: "var(--bad)" }}>{error}</p>
        <Link href="/friends" className="text-sm underline" style={{ color: "var(--bulb)" }}>
          Back to friends
        </Link>
      </div>
    );
  }
  if (!profile) {
    return <p className="text-sm" style={{ color: "var(--muted)" }}>Loading profile...</p>;
  }

  const { friend, topRated, stats, shelves, blend } = profile;
  const maxGenre = stats.topGenres[0]?.minutes ?? 1;

  return (
    <div className="space-y-14">
      <section data-reveal>
        <Link href="/friends" className="mono text-xs uppercase tracking-wider hover:opacity-70" style={{ color: "var(--muted)" }}>
          ← Friends
        </Link>
        <h1 className="display text-5xl mt-2 mb-1">{friend.name.toUpperCase()}</h1>
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          {stats.totalHours.toLocaleString()} hours on screen — {stats.totalDays} days straight,
          across {stats.movieCount} {stats.movieCount === 1 ? "film" : "films"} and{" "}
          {stats.episodesWatched} episodes.
        </p>
      </section>

      {/* Blend */}
      <section
        data-reveal
        className="frame p-6"
        style={{ background: "var(--ink-raised)", border: "1px solid var(--ink-line)" }}
      >
        <p className="mono text-xs uppercase tracking-[0.3em] mb-4" style={{ color: "var(--bulb)" }}>
          Your blend
        </p>
        <div className="flex items-baseline gap-3 flex-wrap mb-1">
          <span className="mono font-semibold tabular-nums leading-none" style={{ fontSize: "clamp(2.5rem, 8vw, 4.5rem)" }}>
            {blend.match}%
          </span>
          <span className="display text-2xl" style={{ color: "var(--muted)" }}>
            TASTE MATCH
          </span>
        </div>
        <p className="text-sm mb-6" style={{ color: "var(--muted)" }}>
          Based on shared titles and how your genres line up.
        </p>

        {blend.common.length > 0 && (
          <div className="mb-6">
            <h3 className="display text-xl mb-2">
              YOU BOTH WATCHED{" "}
              <span className="mono text-sm align-middle" style={{ color: "var(--muted)" }}>
                {blend.common.length}
              </span>
            </h3>
            <PosterRow items={blend.common} />
          </div>
        )}

        {blend.forYou.length > 0 && (
          <div>
            <h3 className="display text-xl mb-2">FROM THEIR LIBRARY, FOR YOU</h3>
            <p className="text-xs mb-2" style={{ color: "var(--muted)" }}>
              Their highest-rated titles you haven&apos;t logged. Tap one to see it and add it.
            </p>
            <PosterRow items={blend.forYou} showRating />
          </div>
        )}
      </section>

      {topRated.length > 0 && (
        <section data-reveal>
          <h2 className="display text-2xl mb-1">
            {friend.name.split(" ")[0].toUpperCase()}&apos;S TOP {topRated.length}
          </h2>
          <p className="text-sm mb-3" style={{ color: "var(--muted)" }}>
            Their highest-rated watches. Tap one to see it or add it.
          </p>
          <PosterRow items={topRated} ranked showRating />
        </section>
      )}

      {/* Counters */}
      <section
        data-reveal
        className="grid grid-cols-3 gap-px border"
        style={{ background: "var(--ink-line)", borderColor: "var(--ink-line)" }}
      >
        {[
          { label: "Completed", value: stats.completedCount },
          { label: "Watching", value: stats.watchingCount },
          { label: "Watchlist", value: stats.watchlistCount },
        ].map((stat) => (
          <div key={stat.label} className="p-5" style={{ background: "var(--ink)" }}>
            <p className="mono text-3xl font-semibold tabular-nums">{stat.value}</p>
            <p className="text-xs uppercase tracking-widest mt-1" style={{ color: "var(--muted)" }}>
              {stat.label}
            </p>
          </div>
        ))}
      </section>

      {stats.topGenres.length > 0 && (
        <section data-reveal>
          <h2 className="display text-2xl mb-5">WHERE THEIR HOURS WENT</h2>
          <div className="space-y-3">
            {stats.topGenres.map((g) => (
              <div key={g.name} className="flex items-center gap-4">
                <span className="w-32 shrink-0 text-sm truncate">{g.name}</span>
                <div className="flex-1 h-2.5 overflow-hidden" style={{ background: "var(--ink-raised)" }}>
                  <div
                    className="h-full growbar"
                    style={{ width: `${(g.minutes / maxGenre) * 100}%`, background: "var(--bulb)" }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {(["completed", "watching", "watchlist"] as const).map(
        (s) =>
          shelves[s].length > 0 && (
            <section data-reveal key={s}>
              <h2 className="display text-2xl mb-4">
                {s.toUpperCase()}{" "}
                <span className="mono text-sm align-middle" style={{ color: "var(--muted)" }}>
                  {shelves[s].length}
                </span>
              </h2>
              <PosterRow items={shelves[s]} />
            </section>
          )
      )}
    </div>
  );
}
