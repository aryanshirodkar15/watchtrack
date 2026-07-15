"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

type Item = {
  id: string;
  tmdbId: number;
  mediaType: "movie" | "tv";
  title: string;
  posterPath: string | null;
  status: string;
  genres: string;
  rating: number | null;
};

// Header search over the user's own library: opens as an overlay, filters
// as you type, and jumps to the title page.
export default function LibrarySearch() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [items, setItems] = useState<Item[] | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    if (items === null) {
      fetch("/api/library")
        .then((r) => r.json())
        .then((d) => setItems(d.items ?? []))
        .catch(() => setItems([]));
    }
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, items]);

  const needle = q.trim().toLowerCase();
  const results =
    needle.length > 0 && items
      ? items
          .filter(
            (i) =>
              i.title.toLowerCase().includes(needle) ||
              i.genres.toLowerCase().includes(needle)
          )
          .slice(0, 8)
      : [];

  function close() {
    setOpen(false);
    setQ("");
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="text-xs sm:text-sm hover:opacity-70"
        style={{ color: "var(--muted)" }}
        title="Search your library"
        aria-label="Search your library"
      >
        ⌕
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4"
          style={{ background: "rgba(0, 0, 0, 0.65)", backdropFilter: "blur(4px)" }}
          onClick={close}
        >
          <div
            className="sheet-up w-full max-w-md frame"
            style={{ background: "var(--ink-raised)", border: "1px solid var(--ink-line)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <input
              ref={inputRef}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search your library..."
              className="w-full px-4 py-3 text-sm bg-transparent outline-none"
              style={{ borderBottom: results.length > 0 ? "1px solid var(--ink-line)" : "none" }}
            />
            {items === null && q.trim() && (
              <p className="text-xs p-4" style={{ color: "var(--muted)" }}>Loading your library...</p>
            )}
            {items !== null && needle.length > 0 && results.length === 0 && (
              <p className="text-xs p-4" style={{ color: "var(--muted)" }}>
                Nothing in your library matches that.
              </p>
            )}
            {results.map((i) => (
              <Link
                key={i.id}
                href={`/title/${i.mediaType}/${i.tmdbId}`}
                onClick={close}
                className="flex items-center gap-3 p-2 hover:opacity-80"
                style={{ borderBottom: "1px solid var(--ink-line)" }}
              >
                <div className="w-8 shrink-0 aspect-[2/3] overflow-hidden" style={{ background: "var(--ink)" }}>
                  {i.posterPath && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`https://image.tmdb.org/t/p/w92${i.posterPath}`}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold truncate">{i.title}</p>
                  <p className="mono text-[9px] uppercase tracking-wider truncate" style={{ color: "var(--muted)" }}>
                    {[i.status, i.rating != null ? `★ ${i.rating}` : null, i.genres.split(",")[0]]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <span className="mono text-xs pr-2" style={{ color: "var(--bulb)" }}>→</span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
