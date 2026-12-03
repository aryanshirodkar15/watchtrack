"use client";

import { useEffect, useMemo, useState } from "react";
import Icon from "@/components/Icon";
import type { LibraryItem } from "@/components/LibrarySheet";
import { useLibrarySheet } from "@/components/LibrarySheetHost";
import { verdictText } from "@/components/Verdict";

const STATUS: Record<string, string> = {
  completed: "Seen",
  watching: "Watching",
  watchlist: "Watchlist",
  dropped: "Dropped",
};

const SHOWN = 8;

// "In your library": search opened from the Library tab lists your own
// titles first, matched by title, genre, or a person you typed (an actor
// or director, via their TMDB credits). Tapping one opens its edit sheet.
export default function LibraryMatches({ query }: { query: string }) {
  const [items, setItems] = useState<LibraryItem[] | null>(null);
  const [person, setPerson] = useState<{ name: string; keys: Set<string> } | null>(null);
  const [all, setAll] = useState(false);
  const openSheet = useLibrarySheet();

  useEffect(() => {
    fetch("/api/library")
      .then((r) => r.json())
      .then((d) => setItems(d.items ?? []))
      .catch(() => setItems([]));
  }, []);

  // Debounced person lookup, so "nolan" finds his films on your shelf.
  useEffect(() => {
    const q = query.trim();
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      if (q.length < 3) {
        setPerson(null);
        return;
      }
      try {
        const d = await fetch(`/api/tmdb/person-credits?q=${encodeURIComponent(q)}`, { signal: ctrl.signal }).then((r) =>
          r.json(),
        );
        if (!ctrl.signal.aborted) {
          setPerson(d.person ? { name: d.person.name, keys: new Set<string>(d.keys ?? []) } : null);
        }
      } catch {
        // no person match
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query]);

  const needle = query.trim().toLowerCase();
  const matches = useMemo(() => {
    if (!items || !needle) return [];
    const byTitle: LibraryItem[] = [];
    const other: LibraryItem[] = [];
    for (const i of items) {
      if (i.title.toLowerCase().includes(needle)) byTitle.push(i);
      else if (i.genres.toLowerCase().includes(needle) || person?.keys.has(`${i.mediaType}-${i.tmdbId}`)) other.push(i);
    }
    return [...byTitle, ...other];
  }, [items, needle, person]);

  if (!needle || matches.length === 0) return null;
  const shown = all ? matches : matches.slice(0, SHOWN);

  return (
    <section className="mb-6" aria-label="In your library">
      <div className="flex items-baseline gap-2 mb-2.5">
        <h3 className="text-[15px] font-semibold">In your library</h3>
        <span className="text-[13px] tnum" style={{ color: "var(--faint)" }}>
          {matches.length}
        </span>
        {person && (
          <span className="text-[12px] ml-auto truncate" style={{ color: "var(--bulb)" }}>
            incl. {person.name}
          </span>
        )}
      </div>
      <div className="lib-matches glass-lite">
        {shown.map((i) => (
          <button key={i.id} type="button" className="lib-match" onClick={() => openSheet({ id: i.id })}>
            <span className="poster w-10 shrink-0 aspect-[2/3] r-xs">
              {i.posterPath && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`https://image.tmdb.org/t/p/w92${i.posterPath}`} alt="" className="w-full h-full object-cover" />
              )}
            </span>
            <span className="min-w-0 flex-1 text-left">
              <span className="block text-[15px] font-medium leading-tight truncate">{i.title}</span>
              <span className="block text-[12.5px] mt-0.5 truncate" style={{ color: "var(--muted)" }}>
                {[
                  STATUS[i.status],
                  verdictText(i.rating),
                  i.mediaType === "tv" && i.totalEpisodes ? `${i.episodesWatched} of ${i.totalEpisodes} eps` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
            <Icon name="chevron-right" size={16} strokeWidth={2.2} style={{ color: "var(--faint)" }} />
          </button>
        ))}
        {matches.length > SHOWN && !all && (
          <button type="button" className="lib-match justify-center text-[14px] font-medium" style={{ color: "var(--bulb)" }} onClick={() => setAll(true)}>
            Show all {matches.length}
          </button>
        )}
      </div>
      <p className="text-[13px] font-semibold mt-6 mb-1" style={{ color: "var(--muted)" }}>
        Everything else
      </p>
    </section>
  );
}
