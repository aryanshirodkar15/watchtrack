"use client";

import { useEffect, useState } from "react";
import TimeRotor, { type Time } from "@/components/TimeRotor";

type Season = { seasonNumber: number; name: string; episodeCount: number };
type Episode = { number: number; name: string };

// Builds a timestamp for a title attached to a chat message, and hands the
// finished string up. For a series that means season and episode dropdowns
// pulled from that exact show, then the time within the episode; for a film,
// just the time. The time itself is set on an iOS-style rotor.
export default function StampPicker({
  mediaType,
  tmdbId,
  onChange,
}: {
  mediaType: "movie" | "tv";
  tmdbId: number;
  onChange: (stamp: string) => void;
}) {
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [season, setSeason] = useState<number | null>(null);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [episode, setEpisode] = useState<number | null>(null);
  const [loadingEps, setLoadingEps] = useState(false);
  const [time, setTime] = useState<Time>({ h: 0, m: 0, s: 0 });

  // Series only: pull the season list and default to the first real season.
  useEffect(() => {
    if (mediaType !== "tv") return;
    let alive = true;
    fetch(`/api/tmdb/seasons/${tmdbId}`)
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        const list: Season[] = d.seasons ?? [];
        setSeasons(list);
        const first = list.find((s) => s.seasonNumber > 0) ?? list[0];
        if (first) setSeason(first.seasonNumber);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [mediaType, tmdbId]);

  // Load the chosen season's episodes and default to the first.
  useEffect(() => {
    if (mediaType !== "tv" || season == null) return;
    let alive = true;
    setLoadingEps(true);
    setEpisodes([]);
    setEpisode(null);
    fetch(`/api/tmdb/seasons/${tmdbId}/${season}`)
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        const list: Episode[] = d.episodes ?? [];
        setEpisodes(list);
        if (list[0]) setEpisode(list[0].number);
      })
      .catch(() => {})
      .finally(() => alive && setLoadingEps(false));
    return () => {
      alive = false;
    };
  }, [mediaType, tmdbId, season]);

  // Compose and emit the stamp. Time is optional: a bare "S3 E7" is a valid
  // pointer at a whole episode, and 0:00 counts as no time.
  useEffect(() => {
    const hasTime = time.h > 0 || time.m > 0 || time.s > 0;
    const t = time.h > 0
      ? `${time.h}:${String(time.m).padStart(2, "0")}:${String(time.s).padStart(2, "0")}`
      : `${time.m}:${String(time.s).padStart(2, "0")}`;

    if (mediaType === "tv") {
      if (season == null || episode == null) {
        onChange("");
        return;
      }
      onChange(`S${season} E${episode}${hasTime ? ` · ${t}` : ""}`);
    } else {
      onChange(hasTime ? t : "");
    }
  }, [mediaType, season, episode, time, onChange]);

  const selectClass = "field text-xs py-2";

  return (
    <div className="space-y-3 pt-1">
      {mediaType === "tv" && (
        <div className="flex gap-2">
          <label className="flex-1 min-w-0">
            <span className="mono text-[9px] uppercase tracking-[0.2em] block mb-1" style={{ color: "var(--muted)" }}>
              Season
            </span>
            <select
              value={season ?? ""}
              onChange={(e) => setSeason(Number(e.target.value))}
              className={`${selectClass} w-full`}
              style={{ background: "var(--ink)" }}
              disabled={seasons.length === 0}
              aria-label="Season"
            >
              {seasons.length === 0 && <option>Loading…</option>}
              {seasons.map((s) => (
                <option key={s.seasonNumber} value={s.seasonNumber}>
                  {s.seasonNumber === 0 ? "Specials" : `Season ${s.seasonNumber}`}
                </option>
              ))}
            </select>
          </label>
          <label className="flex-1 min-w-0">
            <span className="mono text-[9px] uppercase tracking-[0.2em] block mb-1" style={{ color: "var(--muted)" }}>
              Episode
            </span>
            <select
              value={episode ?? ""}
              onChange={(e) => setEpisode(Number(e.target.value))}
              className={`${selectClass} w-full`}
              style={{ background: "var(--ink)" }}
              disabled={loadingEps || episodes.length === 0}
              aria-label="Episode"
            >
              {loadingEps && <option>Loading…</option>}
              {episodes.map((ep) => (
                <option key={ep.number} value={ep.number}>
                  E{ep.number}
                  {ep.name ? ` · ${ep.name}` : ""}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      <div>
        <span className="mono text-[9px] uppercase tracking-[0.2em] block mb-1" style={{ color: "var(--muted)" }}>
          {mediaType === "tv" ? "Time in the episode" : "Time in the film"}
        </span>
        <div
          className="py-2 px-3 flex justify-center"
          style={{ background: "var(--ink)", border: "1px solid var(--ink-line)" }}
        >
          <TimeRotor hoursMax={mediaType === "movie" ? 4 : 2} value={time} onChange={setTime} />
        </div>
      </div>
    </div>
  );
}
