"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import Icon from "@/components/Icon";
import SeasonTracker from "@/components/SeasonTracker";
import ProviderBadges, { type Provider } from "@/components/ProviderBadges";
import { genreList } from "@/lib/genres";

export type LibraryItem = {
  id: string;
  tmdbId: number;
  mediaType: "movie" | "tv";
  title: string;
  posterPath: string | null;
  runtimeMinutes: number;
  genres: string;
  status: string;
  rating: number | null;
  episodesWatched: number;
  totalEpisodes: number | null;
  watchedOn: string | null;
  rewatches: number;
};

const STATUSES = [
  { value: "watchlist", label: "Watchlist" },
  { value: "watching", label: "Watching" },
  { value: "completed", label: "Seen" },
  { value: "dropped", label: "Dropped" },
];

const today = () => new Date().toISOString().slice(0, 10);

// A stored watch date as a select value: a full date in the last six weeks
// reads as "recent"; anything older collapses to its year.
function watchedValue(w: string | null): string {
  if (!w) return "";
  if (w.length === 4) return w;
  const age = (Date.now() - new Date(w + "T00:00:00Z").getTime()) / 86400000;
  return age <= 45 ? "recent" : w.slice(0, 4);
}

const YEARS = Array.from({ length: new Date().getFullYear() - 1949 }, (_, i) =>
  String(new Date().getFullYear() - i),
);

function runtimeText(item: LibraryItem) {
  if (item.mediaType === "tv") {
    const eps = item.totalEpisodes ? `${item.episodesWatched} of ${item.totalEpisodes} episodes` : null;
    return ["Series", eps].filter(Boolean).join(" · ");
  }
  const m = item.runtimeMinutes;
  return m ? `Film · ${Math.floor(m / 60)}h ${m % 60}m` : "Film";
}

// Everything you can do with a title in your library, in one glass sheet:
// the poster's own colors wash the header, then status, your rating, when
// you watched it, rewatches, episodes for a series, and remove.
export default function LibrarySheet({
  item,
  providers,
  onPatch,
  onRemove,
  onProgress,
  onClose,
}: {
  item: LibraryItem;
  providers?: Provider[];
  onPatch: (changes: Partial<LibraryItem>) => void;
  onRemove: () => void;
  onProgress: (p: { episodesWatched: number; completed: boolean }) => void;
  onClose: () => void;
}) {
  const [confirmRemove, setConfirmRemove] = useState(false);
  // A series in progress opens with its episodes showing: that is usually why
  // you tapped it.
  const [showEpisodes, setShowEpisodes] = useState(item.mediaType === "tv" && item.status === "watching");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const genres = genreList(item.genres);
  const poster = item.posterPath ? `https://image.tmdb.org/t/p/w342${item.posterPath}` : null;

  // Rendered into <body> so it stacks above the tab bar and top bar,
  // not inside the page layer.
  return createPortal(
    <div
      className="fade-in fixed inset-0 z-[58] flex items-end sm:items-center justify-center sm:p-6"
      style={{ background: "rgba(0, 0, 0, 0.55)" }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={item.title}
        className="sheet liquid relative sheet-up w-full sm:max-w-lg max-h-[90vh] flex flex-col overflow-hidden r-2xl max-sm:rounded-b-none"
        data-lg-blur="14"
        style={{ ["--lg-tint" as string]: "rgba(22,22,26,0.88)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="overflow-y-auto min-h-0 pb-[calc(24px+env(safe-area-inset-bottom))]">
          {/* Header: the poster blown up and blurred into a color wash. */}
          <div className="relative overflow-hidden">
            {poster && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={poster}
                alt=""
                aria-hidden
                className="absolute inset-0 w-full h-full object-cover scale-150 blur-2xl opacity-55 saturate-150"
              />
            )}
            <div
              aria-hidden
              className="absolute inset-0"
              style={{ background: "linear-gradient(180deg, rgba(10,10,12,0.1), rgba(22,22,26,0.92))" }}
            />
            <div className="relative px-5 sm:px-6 pt-2.5 pb-5">
              <div aria-hidden className="sm:hidden mx-auto mb-3 h-[5px] w-9 r-pill" style={{ background: "rgba(255,255,255,0.3)" }} />
              <div className="flex justify-end">
                <button onClick={onClose} className="icon-btn w-8 h-8" aria-label="Close">
                  <Icon name="x" size={15} strokeWidth={2.4} />
                </button>
              </div>
              <div className="flex gap-4 items-end -mt-4">
                <div className="poster w-[104px] shrink-0 aspect-[2/3] shadow-2xl">
                  {poster && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={poster}
                      srcSet={`${poster} 1x, https://image.tmdb.org/t/p/w500${item.posterPath} 2x`}
                      alt={item.title}
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <div className="min-w-0 pb-1">
                  <h2 className="text-[21px] font-semibold leading-tight tracking-[-0.02em]">{item.title}</h2>
                  <p className="text-[13px] mt-1.5 tnum" style={{ color: "var(--muted)" }}>
                    {runtimeText(item)}
                  </p>
                  {genres.length > 0 && (
                    <p className="text-[13px] mt-0.5" style={{ color: "var(--muted)" }}>
                      {genres.slice(0, 3).join(" · ")}
                    </p>
                  )}
                  <ProviderBadges providers={providers} />
                </div>
              </div>
            </div>
          </div>

          <div className="px-5 sm:px-6 space-y-6 pt-1">
            {/* Status */}
            <div>
              <p className="sheet-label">Status</p>
              <div className="segmented w-full" role="radiogroup" aria-label="Status">
                {STATUSES.map((s) => (
                  <button
                    key={s.value}
                    role="radio"
                    aria-checked={item.status === s.value}
                    data-active={item.status === s.value}
                    className="flex-1"
                    onClick={() =>
                      onPatch({
                        status: s.value,
                        // Marking it seen without a date means "recently".
                        ...(s.value === "completed" && !item.watchedOn ? { watchedOn: today() } : {}),
                      })
                    }
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Rating: tap a number, tap it again to clear. */}
            <div>
              <p className="sheet-label">
                Your rating
                {item.rating != null && (
                  <span className="ml-2 tnum" style={{ color: "var(--bulb)" }}>
                    ★ {item.rating}
                  </span>
                )}
              </p>
              <div className="rating-row" role="radiogroup" aria-label="Your rating">
                {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => {
                  const on = item.rating != null && n <= item.rating;
                  return (
                    <button
                      key={n}
                      role="radio"
                      aria-checked={item.rating === n}
                      aria-label={`${n} out of 10`}
                      data-on={on}
                      onClick={() => onPatch({ rating: item.rating === n ? null : n })}
                    >
                      {n}
                    </button>
                  );
                })}
              </div>
            </div>

            {item.status === "completed" && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="sheet-label">Watched</p>
                  <select
                    value={watchedValue(item.watchedOn)}
                    onChange={(e) =>
                      onPatch({ watchedOn: e.target.value === "recent" ? today() : e.target.value || null })
                    }
                    className="field h-11 text-[15px]"
                    aria-label="When you watched it"
                  >
                    <option value="">Not sure</option>
                    <option value="recent">Recently</option>
                    {YEARS.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <p className="sheet-label">Times watched</p>
                  <div className="stepper" role="group" aria-label="Times watched">
                    <button
                      onClick={() => onPatch({ rewatches: Math.max(0, item.rewatches - 1) })}
                      disabled={item.rewatches === 0}
                      aria-label="One fewer"
                    >
                      <Icon name="minus" size={16} strokeWidth={2.4} />
                    </button>
                    <span className="tnum">{item.rewatches + 1}&times;</span>
                    <button
                      onClick={() => onPatch({ rewatches: item.rewatches + 1, watchedOn: today() })}
                      aria-label="Watched it again"
                    >
                      <Icon name="plus" size={16} strokeWidth={2.4} />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {item.mediaType === "tv" && (
              <div>
                <button
                  onClick={() => setShowEpisodes((v) => !v)}
                  className="w-full flex items-center justify-between h-11 px-4 r-md"
                  style={{ background: "var(--fill)" }}
                  aria-expanded={showEpisodes}
                >
                  <span className="text-[15px] font-medium">Episodes</span>
                  <span className="flex items-center gap-1.5 text-[14px] tnum" style={{ color: "var(--muted)" }}>
                    {item.episodesWatched}
                    {item.totalEpisodes ? ` of ${item.totalEpisodes}` : ""}
                    <Icon
                      name="chevron-down"
                      size={15}
                      strokeWidth={2.4}
                      style={{
                        transform: showEpisodes ? "rotate(180deg)" : "none",
                        transition: "transform 0.4s var(--ease-spring)",
                      }}
                    />
                  </span>
                </button>
                {showEpisodes && <SeasonTracker itemId={item.id} onProgress={onProgress} />}
              </div>
            )}

            <div className="flex gap-3 pt-1">
              <Link href={`/title/${item.mediaType}/${item.tmdbId}`} className="btn-ghost flex-1">
                Title page <Icon name="chevron-right" size={16} strokeWidth={2.4} />
              </Link>
              <button
                onClick={() => (confirmRemove ? onRemove() : setConfirmRemove(true))}
                className="btn-ghost flex-1"
                style={{ color: "var(--bad)" }}
              >
                <Icon name="trash" size={16} />
                {confirmRemove ? "Tap to confirm" : "Remove"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
