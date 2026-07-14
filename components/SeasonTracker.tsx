"use client";

import { useEffect, useState } from "react";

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
      <p className="text-xs mt-3" style={{ color: "var(--muted)" }}>
        No season data for this series.
      </p>
    );
  }

  return (
    <div className="mt-3 space-y-1.5">
      {seasons.map((season) => {
        const done =
          season.episodeCount > 0 && season.watchedCount >= season.episodeCount;
        const open = openSeason === season.seasonNumber;
        return (
          <div
            key={season.seasonNumber}
            className="rounded"
            style={{ background: "var(--ink)", border: "1px solid var(--ink-line)" }}
          >
            <div className="flex items-center gap-2 px-2.5 py-1.5">
              <button
                onClick={() => toggleSeasonOpen(season.seasonNumber)}
                className="flex items-center gap-2 flex-1 min-w-0 text-left text-xs"
                aria-expanded={open}
              >
                <span
                  className="mono text-[10px]"
                  style={{ color: "var(--muted)" }}
                >
                  {open ? "▾" : "▸"}
                </span>
                <span className="truncate">{season.name}</span>
                <span
                  className="mono text-[10px] tabular-nums shrink-0"
                  style={{ color: done ? "var(--good)" : "var(--muted)" }}
                >
                  {season.watchedCount}/{season.episodeCount}
                </span>
              </button>
              <button
                onClick={() => toggleWholeSeason(season.seasonNumber, !done)}
                disabled={busySeason === season.seasonNumber}
                className="text-[10px] px-2 py-0.5 rounded shrink-0"
                style={{
                  border: "1px solid var(--ink-line)",
                  color: done ? "var(--muted)" : "var(--bulb)",
                }}
              >
                {busySeason === season.seasonNumber
                  ? "..."
                  : done
                  ? "Clear season"
                  : "Mark season watched"}
              </button>
            </div>

            {open && (
              <div
                className="px-2.5 py-2 space-y-1"
                style={{ borderTop: "1px solid var(--ink-line)" }}
              >
                {!episodes[season.seasonNumber] ? (
                  <p className="text-xs" style={{ color: "var(--muted)" }}>
                    Loading episodes...
                  </p>
                ) : episodes[season.seasonNumber].length === 0 ? (
                  <p className="text-xs" style={{ color: "var(--muted)" }}>
                    No episodes listed yet.
                  </p>
                ) : (
                  episodes[season.seasonNumber].map((ep) => (
                    <label
                      key={ep.episodeNumber}
                      className="flex items-center gap-2 text-xs cursor-pointer py-0.5"
                    >
                      <input
                        type="checkbox"
                        checked={ep.watched}
                        onChange={() => toggleEpisode(season.seasonNumber, ep)}
                        className="accent-[var(--bulb)]"
                      />
                      <span
                        className="mono text-[10px] tabular-nums w-7 shrink-0"
                        style={{ color: "var(--muted)" }}
                      >
                        E{String(ep.episodeNumber).padStart(2, "0")}
                      </span>
                      <span
                        className="truncate flex-1"
                        style={{ color: ep.watched ? "var(--muted)" : "var(--paper)" }}
                      >
                        {ep.name}
                      </span>
                      <span
                        className="mono text-[10px] tabular-nums shrink-0"
                        style={{ color: "var(--muted)" }}
                      >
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
