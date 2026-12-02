"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Icon from "@/components/Icon";
import { useStatsRefresh } from "@/lib/useStatsRefresh";
import { useDesktopScroller } from "@/lib/useDesktopScroller";

type Look = {
  id: string;
  title: string;
  subtitle: string;
  colors: [string, string];
  accent: string;
  particles: "snow" | "leaves" | "hearts" | "embers" | "sun";
};

type Pick = {
  id: number;
  media_type: "movie" | "tv";
  title?: string;
  name?: string;
  poster_path: string | null;
  release_date?: string;
  first_air_date?: string;
  vote_average?: number;
  mine: string | null;
};

const PARTICLE: Record<Look["particles"], string> = {
  snow: "●",
  hearts: "♥",
  leaves: "❦",
  embers: "•",
  sun: "✦",
};

// Watchtrack's seasonal picks, in a panel of their own: around Christmas,
// a deep red-to-pine card with snow drifting through it and the season's
// classics in a row; Halloween, Valentine's, summer and Thanksgiving get
// their own colors. Shows nothing outside a season.
export default function SeasonalShelf() {
  const [data, setData] = useState<{ season: Look | null; results: Pick[] } | null>(null);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const refreshStats = useStatsRefresh();
  const row = useRef<HTMLDivElement>(null);
  const ready = !!data?.season && data.results.length > 0;
  useDesktopScroller(row, { ready });
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);
  const measure = useCallback(() => {
    const el = row.current;
    if (!el) return;
    setAtStart(el.scrollLeft <= 4);
    setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4);
  }, []);
  useEffect(() => {
    measure();
    const el = row.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure, ready]);
  const page = (dir: 1 | -1) => {
    const el = row.current;
    if (el) el.scrollBy({ left: dir * Math.max(el.clientWidth * 0.85, 240), behavior: "smooth" });
  };

  useEffect(() => {
    const d = new Date();
    const local = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    fetch(`/api/seasonal?date=${local}`)
      .then((r) => r.json())
      .then(setData)
      .catch(() => setData({ season: null, results: [] }));
  }, []);

  // Fixed per mount so the drift does not reshuffle on re-render.
  const flakes = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => ({
        left: (i * 37) % 100,
        delay: -((i * 1.7) % 12),
        duration: 9 + ((i * 2.3) % 8),
        size: 6 + ((i * 5) % 9),
        drift: ((i * 13) % 30) - 15,
        opacity: 0.25 + ((i * 7) % 10) / 20,
      })),
    [],
  );

  if (!data?.season || data.results.length === 0) return null;
  const s = data.season;
  const key = (p: Pick) => `${p.media_type}-${p.id}`;

  async function watchlist(p: Pick) {
    setAdded((prev) => new Set(prev).add(key(p)));
    await fetch("/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tmdbId: p.id, mediaType: p.media_type, status: "watchlist" }),
    });
    refreshStats();
  }

  return (
    <section
      data-reveal
      className="season-panel"
      data-particles={s.particles}
      style={{
        ["--season-a" as string]: s.colors[0],
        ["--season-b" as string]: s.colors[1],
        ["--season-accent" as string]: s.accent,
      }}
      aria-label={s.title}
    >
      <div aria-hidden className="season-sky">
        {flakes.map((f, i) => (
          <span
            key={i}
            style={{
              left: `${f.left}%`,
              fontSize: f.size,
              opacity: f.opacity,
              animationDelay: `${f.delay}s`,
              animationDuration: `${f.duration}s`,
              ["--drift" as string]: `${f.drift}px`,
            }}
          >
            {PARTICLE[s.particles]}
          </span>
        ))}
      </div>

      <div className="relative">
        <div className="season-head">
        <p className="season-kicker">
          {s.particles === "snow" && <Icon name="snowflake" size={14} strokeWidth={2} />}
          Watchtrack picks for the season
        </p>
        <h2 className="title-md mt-1">{s.title}</h2>
        <p className="text-[15px] mt-1 text-pretty" style={{ color: "rgba(255,255,255,0.72)" }}>
          {s.subtitle}
        </p>
        </div>

        <div className="relative">
        <button
          type="button"
          aria-label={`Scroll ${s.title} back`}
          className="shelf-paddle glass season-paddle left-3 sm:left-4"
          disabled={atStart}
          onClick={() => page(-1)}
        >
          <Icon name="chevron-left" size={20} strokeWidth={2.4} />
        </button>
        <button
          type="button"
          aria-label={`Scroll ${s.title} forward`}
          className="shelf-paddle glass season-paddle right-3 sm:right-4"
          disabled={atEnd}
          onClick={() => page(1)}
        >
          <Icon name="chevron-right" size={20} strokeWidth={2.4} />
        </button>
        <div ref={row} className="season-row" onScroll={measure}>
          {data.results.map((p) => {
            const title = p.title ?? p.name ?? "";
            const year = (p.release_date ?? p.first_air_date ?? "").slice(0, 4);
            const isAdded = added.has(key(p)) || p.mine === "watchlist";
            const seen = p.mine === "completed" || p.mine === "watching";
            return (
              <div key={key(p)} className="season-card">
                <Link href={`/title/${p.media_type}/${p.id}`} className="poster aspect-[2/3] block" title={title}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`https://image.tmdb.org/t/p/w342${p.poster_path}`}
                    srcSet={`https://image.tmdb.org/t/p/w342${p.poster_path} 1x, https://image.tmdb.org/t/p/w500${p.poster_path} 2x`}
                    alt={title}
                    loading="lazy"
                    draggable={false}
                    className="w-full h-full object-cover"
                  />
                  {seen && (
                    <span className="lib-badge glass-lite left-2">
                      <Icon name="check" size={10} strokeWidth={3} /> Seen
                    </span>
                  )}
                </Link>
                <p className="mt-2 text-[13.5px] font-medium leading-tight line-clamp-1">{title}</p>
                <p className="mt-0.5 text-[12px] leading-tight tnum" style={{ color: "rgba(255,255,255,0.6)" }}>
                  {[year, p.vote_average ? `★ ${p.vote_average.toFixed(1)}` : null].filter(Boolean).join(" · ")}
                </p>
                {!seen &&
                  (isAdded ? (
                    <p className="h-8 mt-2 flex items-center gap-1 text-[13px] font-medium" style={{ color: "var(--good)" }}>
                      <Icon name="check" size={16} strokeWidth={2.4} /> On your list
                    </p>
                  ) : (
                    <button onClick={() => watchlist(p)} className="season-add glass-lite mt-2">
                      <Icon name="plus" size={15} strokeWidth={2.4} /> Watchlist
                    </button>
                  ))}
              </div>
            );
          })}
        </div>
        </div>
      </div>
    </section>
  );
}
