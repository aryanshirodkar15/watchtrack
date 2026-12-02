"use client";

import { useEffect, useState } from "react";
import Icon from "@/components/Icon";

type SeasonSummary = {
  seasonNumber: number;
  name: string;
  episodeCount: number;
  airDate: string | null;
  watchedCount: number;
};

type Episode = {
  episodeNumber: number;
  name: string;
  runtime: number;
  airDate: string | null;
  watched: boolean;
};

type Progress = { episodesWatched: number; completed: boolean };

// Expandable per-season, per-episode progress for one series in the library.
// Season metadata is stored locally; episode lists load lazily on expand.
export default function SeasonTracker({
  itemId,
  onProgress,
}: {
  itemId: string;
  onProgress: (p: Progress) => void;
}) {
  const [seasons, setSeasons] = useState<SeasonSummary[]>([]);
  const [episodes, setEpisodes] = useState<Record<number, Episode[]>>({});
  const [openSeason, setOpenSeason] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [busySeason, setBusySeason] = useState<number | null>(null);

  useEffect(() => {
    fetch(`/api/library/${itemId}/seasons`)
      .then((r) => r.json())
      .then((d) => {
        setSeasons(d.seasons ?? []);
        setLoading(false);
      });
  }, [itemId]);

  async function toggleSeasonOpen(seasonNumber: number) {
    if (openSeason === seasonNumber) {
      setOpenSeason(null);
      return;
    }
    setOpenSeason(seasonNumber);
    if (!episodes[seasonNumber]) {
      const res = await fetch(`/api/library/${itemId}/seasons/${seasonNumber}`);
      const data = await res.json();
      setEpisodes((prev) => ({ ...prev, [seasonNumber]: data.episodes ?? [] }));
    }
  }

  function applyWatchedCount(seasonNumber: number, watchedCount: number) {
    setSeasons((prev) =>
      prev.map((s) => (s.seasonNumber === seasonNumber ? { ...s, watchedCount } : s))
    );
  }

  async function toggleEpisode(seasonNumber: number, episode: Episode) {
    const watched = !episode.watched;
    setEpisodes((prev) => ({
      ...prev,
      [seasonNumber]: prev[seasonNumber].map((e) =>
        e.episodeNumber === episode.episodeNumber ? { ...e, watched } : e
      ),
    }));
    const season = seasons.find((s) => s.seasonNumber === seasonNumber);
    if (season) {
      applyWatchedCount(seasonNumber, season.watchedCount + (watched ? 1 : -1));
    }

    const res = await fetch(`/api/library/${itemId}/episodes`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        seasonNumber,
        episodeNumber: episode.episodeNumber,
        watched,
      }),
    });
    if (res.ok) onProgress(await res.json());
  }

  async function toggleWholeSeason(seasonNumber: number, watched: boolean) {
    setBusySeason(seasonNumber);
    const res = await fetch(`/api/library/${itemId}/seasons/${seasonNumber}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ watched }),
    });
    setBusySeason(null);
    if (!res.ok) return;
    onProgress(await res.json());

    const season = seasons.find((s) => s.seasonNumber === seasonNumber);
    applyWatchedCount(seasonNumber, watched && season ? season.episodeCount : 0);
    setEpisodes((prev) =>
      prev[seasonNumber]
        ? {
            ...prev,
            [seasonNumber]: prev[seasonNumber].map((e) => ({ ...e, watched })),
          }
        : prev
    );
  }

  if (loading) {
    return (
      <p className="text-xs mt-3" style={{ color: "var(--muted)" }}>
        Loading seasons...
      </p>
    );
  }

  if (seasons.length === 0) {
    return (
      <p className="text-[13px] mt-3" style={{ color: "var(--muted)" }}>
        No season data for this series.
      </p>
    );
  }

  return (
    <div className="mt-3 group-list" style={{ background: "var(--ink-elevated)" }}>
      {seasons.map((season) => {
        const done = season.episodeCount > 0 && season.watchedCount >= season.episodeCount;
        const open = openSeason === season.seasonNumber;
        return (
          <div key={season.seasonNumber}>
            <div className="flex items-center gap-2 px-3 py-2.5">
              <button
                onClick={() => toggleSeasonOpen(season.seasonNumber)}
                className="flex items-center gap-2 flex-1 min-w-0 text-left text-[14px]"
                aria-expanded={open}
              >
                <Icon
                  name="chevron-right"
                  size={14}
                  strokeWidth={2.4}
                  style={{ color: "var(--muted)", transform: open ? "rotate(90deg)" : "none", transition: "transform 0.4s var(--ease-spring)" }}
                />
                <span className="truncate font-medium">{season.name}</span>
                <span className="tnum text-[12px] shrink-0" style={{ color: done ? "var(--good)" : "var(--muted)" }}>
                  {season.watchedCount} of {season.episodeCount}
                </span>
              </button>
              <button
                onClick={() => toggleWholeSeason(season.seasonNumber, !done)}
                disabled={busySeason === season.seasonNumber}
                className="chip h-7 px-3 text-[12px] shrink-0"
                style={done ? undefined : { color: "var(--bulb)" }}
              >
                {busySeason === season.seasonNumber ? "..." : done ? "Clear" : "Mark watched"}
              </button>
            </div>

            {open && (
              <div className="px-3 pb-2 space-y-0.5 fade-in">
                {!episodes[season.seasonNumber] ? (
                  <p className="text-[13px] py-1.5" style={{ color: "var(--muted)" }}>
                    Loading episodes...
                  </p>
                ) : episodes[season.seasonNumber].length === 0 ? (
                  <p className="text-[13px] py-1.5" style={{ color: "var(--muted)" }}>
                    No episodes listed yet.
                  </p>
                ) : (
                  episodes[season.seasonNumber].map((ep) => (
                    <label key={ep.episodeNumber} className="flex items-center gap-2.5 text-[13px] cursor-pointer py-1.5">
                      <input
                        type="checkbox"
                        checked={ep.watched}
                        onChange={() => toggleEpisode(season.seasonNumber, ep)}
                        className="sr-only peer"
                      />
                      <span
                        aria-hidden
                        className="w-[22px] h-[22px] r-pill shrink-0 flex items-center justify-center peer-focus-visible:outline peer-focus-visible:outline-2"
                        style={{
                          background: ep.watched ? "var(--bulb)" : "transparent",
                          boxShadow: ep.watched ? "none" : "inset 0 0 0 1.5px rgba(235,235,245,0.35)",
                          color: "#0b0b0c",
                          transition: "background-color 0.25s var(--ease), transform 0.5s var(--ease-bounce)",
                          transform: ep.watched ? "scale(1)" : "scale(0.94)",
                        }}
                      >
                        {ep.watched && <Icon name="check" size={13} strokeWidth={3} />}
                      </span>
                      <span className="tnum text-[12px] w-7 shrink-0" style={{ color: "var(--faint)" }}>
                        {ep.episodeNumber}
                      </span>
                      <span className="truncate flex-1" style={{ color: ep.watched ? "var(--muted)" : "var(--paper)" }}>
                        {ep.name}
                      </span>
                      <span className="tnum text-[12px] shrink-0" style={{ color: "var(--faint)" }}>
                        {ep.runtime}m
                      </span>
                    </label>
                  ))
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
