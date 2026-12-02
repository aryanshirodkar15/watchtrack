"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import Icon from "@/components/Icon";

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

  // Rendered into <body> so it stacks above the tab bar and top bar,
  // not inside the page layer.
  return createPortal(
    <div
      className="fade-in fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-6"
      style={{ background: "rgba(0, 0, 0, 0.55)" }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={fallback.title}
        className="sheet liquid relative sheet-up w-full sm:max-w-lg max-h-[88vh] flex flex-col overflow-hidden r-2xl max-sm:rounded-b-none"
        data-lg-blur="14"
        style={{ ["--lg-tint" as string]: "rgba(26,26,30,0.52)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="overflow-y-auto min-h-0 px-5 sm:px-6 pt-2.5 pb-[calc(24px+env(safe-area-inset-bottom))]">
          <div aria-hidden className="sm:hidden mx-auto mb-3 h-[5px] w-9 r-pill" style={{ background: "rgba(255,255,255,0.22)" }} />
          <div className="flex items-start justify-between gap-3 mb-4 sm:pt-3">
            <div className="min-w-0">
              <h2 className="title-md">{fallback.title}</h2>
              {d?.tagline && (
                <p className="text-[14px] italic mt-1" style={{ color: "var(--muted)" }}>
                  {d.tagline}
                </p>
              )}
            </div>
            <button onClick={onClose} className="icon-btn w-8 h-8" aria-label="Close">
              <Icon name="x" size={15} strokeWidth={2.4} />
            </button>
          </div>

          <div className="flex gap-4">
            <div className="poster w-24 shrink-0 aspect-[2/3] r-sm">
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
              <p className="text-[13px] mb-2 tnum" style={{ color: "var(--muted)" }}>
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
                <p className="text-[13px] mb-2" style={{ color: "var(--muted)" }}>
                  {d!.genres.join(", ")}
                </p>
              )}
              <p className="text-[15px] leading-relaxed">
                {d?.overview || fallback.overview || "No description available."}
              </p>
            </div>
          </div>

          {(d?.cast.length ?? 0) > 0 && (
            <div className="mt-5">
              <p className="text-[13px] font-semibold mb-1">Cast</p>
              <p className="text-[14px] leading-relaxed" style={{ color: "var(--muted)" }}>
                {d!.cast
                  .map((c) => (c.character ? `${c.name} as ${c.character}` : c.name))
                  .join(", ")}
              </p>
            </div>
          )}

          {(d?.providers.length ?? 0) > 0 && (
            <div className="mt-4 flex items-center gap-2 flex-wrap">
              <span className="text-[13px]" style={{ color: "var(--faint)" }}>
                Streaming on
              </span>
              {d!.providers.map((p) => (
                <span key={p} className="chip h-7 px-3 text-[12px] pointer-events-none">
                  {p}
                </span>
              ))}
            </div>
          )}

          <Link href={`/title/${mediaType}/${tmdbId}`} className="btn w-full mt-6">
            Open full page
            <Icon name="chevron-right" size={17} strokeWidth={2.4} />
          </Link>
        </div>
      </div>
    </div>,
    document.body,
  );
}
