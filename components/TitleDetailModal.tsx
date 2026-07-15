"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Fallback = {
  title: string;
  posterPath: string | null;
  overview: string;
  year?: string;
  voteAverage?: number | null;
  mediaType: "movie" | "tv";
};

type Details = {
  tagline: string;
  overview: string;
  voteAverage: number | null;
  voteCount: number;
  runtime: number | null;
  seasons: number | null;
  episodes: number | null;
  episodeRuntime: number | null;
  genres: string[];
  cast: { name: string; character: string; profilePath: string | null }[];
  providers: string[];
};

// Foreground detail window for a deck card. Renders instantly from the card
// data (fallback), then enriches with a fetch. Purely an overlay: it never
// touches the deck's state, so the deck stays exactly as it was behind it.
export default function TitleDetailModal({
  tmdbId,
  mediaType,
  fallback,
  onClose,
}: {
  tmdbId: number;
  mediaType: "movie" | "tv";
  fallback: Fallback;
  onClose: () => void;
}) {
  const [d, setD] = useState<Details | null>(null);

  useEffect(() => {
    let live = true;
    fetch(`/api/tmdb/details/${mediaType}/${tmdbId}`)
      .then((r) => r.json())
      .then((data) => live && !data.error && setD(data))
      .catch(() => {});
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    // lock background scroll while the window is open
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      live = false;
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [tmdbId, mediaType, onClose]);

  const rating = (d?.voteAverage ?? fallback.voteAverage) ?? null;
  const runtimeLine =
    mediaType === "movie"
      ? d?.runtime
        ? `${Math.floor(d.runtime / 60)}h ${d.runtime % 60}m`
        : null
      : [
          d?.seasons && `${d.seasons} season${d.seasons === 1 ? "" : "s"}`,
          d?.episodes && `${d.episodes} episodes`,
          d?.episodeRuntime && `~${d.episodeRuntime}m/ep`,
        ]
          .filter(Boolean)
          .join(" · ") || null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
      style={{ background: "rgba(0, 0, 0, 0.7)", backdropFilter: "blur(4px)" }}
      onClick={onClose}
    >
      <div
        className="sheet-up frame w-full sm:max-w-lg max-h-[85vh] overflow-y-auto"
        style={{ background: "var(--ink-raised)", border: "1px solid var(--ink-line)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div className="min-w-0">
              <h2 className="display text-2xl leading-none">{fallback.title.toUpperCase()}</h2>
              {d?.tagline && (
                <p className="text-xs italic mt-1.5" style={{ color: "var(--muted)" }}>
                  {d.tagline}
                </p>
              )}
            </div>
            <button
              onClick={onClose}
              className="mono text-sm px-2 shrink-0 hover:opacity-70"
              style={{ color: "var(--muted)" }}
              aria-label="Close"
            >
              ✕
            </button>
          </div>

          <div className="flex gap-4">
            <div className="w-24 shrink-0 aspect-[2/3] overflow-hidden" style={{ background: "var(--ink)", border: "1px solid var(--ink-line)" }}>
              {fallback.posterPath && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`https://image.tmdb.org/t/p/w342${fallback.posterPath}`}
                  alt={fallback.title}
                  className="w-full h-full object-cover"
                />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="mono text-[10px] uppercase tracking-wider mb-2" style={{ color: "var(--muted)" }}>
                {[
                  fallback.year,
                  rating != null && `★ ${rating.toFixed(1)}${d?.voteCount ? ` (${d.voteCount.toLocaleString()})` : ""}`,
                  mediaType === "tv" ? "Series" : "Film",
                  runtimeLine,
                ]
                  .filter(Boolean)
                  .join("  ·  ")}
              </p>
              {(d?.genres.length ?? 0) > 0 && (
                <p className="text-xs mb-2">{d!.genres.join(" / ")}</p>
              )}
              <p className="text-sm leading-relaxed" style={{ color: "var(--paper)" }}>
                {d?.overview || fallback.overview || "No description available."}
              </p>
            </div>
          </div>

          {(d?.cast.length ?? 0) > 0 && (
            <div className="mt-5">
              <p className="mono text-[10px] uppercase tracking-widest mb-2" style={{ color: "var(--muted)" }}>
                Cast
              </p>
              <p className="text-xs" style={{ color: "var(--paper)" }}>
                {d!.cast
                  .map((c) => (c.character ? `${c.name} as ${c.character}` : c.name))
                  .join(", ")}
              </p>
            </div>
          )}

          {(d?.providers.length ?? 0) > 0 && (
            <div className="mt-4 flex items-center gap-2 flex-wrap">
              <span className="mono text-[10px] uppercase tracking-wider" style={{ color: "var(--muted)" }}>
                Streaming on
              </span>
              {d!.providers.map((p) => (
                <span key={p} className="text-xs px-2 py-1 border" style={{ borderColor: "var(--ink-line)", background: "var(--ink)" }}>
                  {p}
                </span>
              ))}
            </div>
          )}

          <Link
            href={`/title/${mediaType}/${tmdbId}`}
            className="btn-ghost text-xs mt-6 inline-block"
          >
            Open full page →
          </Link>
        </div>
      </div>
    </div>
  );
}
