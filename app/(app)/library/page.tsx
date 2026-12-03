"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { type Provider } from "@/components/ProviderBadges";
import LibrarySheet, { type LibraryItem } from "@/components/LibrarySheet";
import FitSelect from "@/components/FitSelect";
import { VerdictBadge } from "@/components/Verdict";
import { verdictOf } from "@/lib/verdict";
import { LIBRARY_CHANGED } from "@/components/LibrarySheetHost";
import { useStatsRefresh } from "@/lib/useStatsRefresh";
import Icon from "@/components/Icon";
import { genreList } from "@/lib/genres";

type Item = LibraryItem;

const FILTERS = ["all", "watching", "completed", "watchlist", "dropped"];

const STATUS_LABEL: Record<string, string> = {
  watching: "Watching",
  watchlist: "Watchlist",
  dropped: "Dropped",
};

// One title on the shelf: a crisp 2:3 poster with what matters at a glance
// (your rating, rewatches, how far through a series), the title beneath,
// and the whole thing a button that opens the sheet.
function Tile({ item, showStatus, onOpen }: { item: Item; showStatus: boolean; onOpen: () => void }) {
  const progress =
    item.mediaType === "tv" && item.status === "watching" && item.totalEpisodes
      ? Math.min(1, item.episodesWatched / item.totalEpisodes)
      : null;
  const status = showStatus ? STATUS_LABEL[item.status] : undefined;
  return (
    <button onClick={onOpen} className="lib-tile text-left" aria-label={`${item.title}: edit`}>
      <span className="poster aspect-[2/3] block" data-dim={item.status === "dropped"}>
        {item.posterPath ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`https://image.tmdb.org/t/p/w342${item.posterPath}`}
            srcSet={`https://image.tmdb.org/t/p/w342${item.posterPath} 1x, https://image.tmdb.org/t/p/w500${item.posterPath} 2x`}
            alt=""
            loading="lazy"
            draggable={false}
            className="w-full h-full object-cover"
          />
        ) : (
          <span className="flex h-full items-end p-3 text-[13px] font-semibold leading-tight">{item.title}</span>
        )}
        {status && <span className="lib-badge glass-lite left-2">{status}</span>}
        {verdictOf(item.rating) && <VerdictBadge rating={item.rating} className="lib-badge glass-lite right-2" />}
        {item.rewatches > 0 && (
          <span className="lib-badge glass-lite tnum right-2" style={verdictOf(item.rating) ? { top: 34 } : undefined}>
            {item.rewatches + 1}&times;
          </span>
        )}
        {progress != null && (
          <span aria-hidden className="liquid-track" data-size="sm">
            <span className="liquid-fill" style={{ width: `${progress * 100}%` }} />
          </span>
        )}
      </span>
      <span className="mt-2 text-[13.5px] font-medium leading-tight line-clamp-1">{item.title}</span>
      <span className="mt-0.5 text-[12px] leading-tight line-clamp-1" style={{ color: "var(--muted)" }}>
        {[item.mediaType === "tv" ? "Series" : "Film", genreList(item.genres)[0]].filter(Boolean).join(" · ")}
      </span>
    </button>
  );
}

export default function LibraryPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [filter, setFilter] = useState("all");
  const [genreFilter, setGenreFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState<"all" | "movie" | "tv">("all");
  const [sortBy, setSortBy] = useState("genre");
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);
  const [providers, setProviders] = useState<Record<string, Provider[]>>({});
  const refreshStats = useStatsRefresh();

  // Honor ?filter= links from the dashboard shelves.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const f = params.get("filter");
    if (f && FILTERS.includes(f)) setFilter(f);
    if (params.get("sort") === "rating") setSortBy("rating");
  }, []);

  // Edits made in the shared sheet (opened from search) update the grid.
  useEffect(() => {
    const reload = () =>
      fetch("/api/library")
        .then((r) => r.json())
        .then((d) => setItems(d.items ?? []))
        .catch(() => {});
    window.addEventListener(LIBRARY_CHANGED, reload);
    return () => window.removeEventListener(LIBRARY_CHANGED, reload);
  }, []);

  useEffect(() => {
    fetch("/api/library")
      .then((r) => r.json())
      .then((d) => {
        const loaded: Item[] = d.items ?? [];
        setItems(loaded);
        setLoading(false);
        if (loaded.length === 0) return;
        fetch("/api/tmdb/providers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            titles: loaded.map((i) => ({ tmdbId: i.tmdbId, mediaType: i.mediaType })),
          }),
        })
          .then((r) => r.json())
          .then((d) => setProviders(d.providers ?? {}))
          .catch(() => {});
      });
  }, []);


  async function patch(id: string, changes: Partial<Item>) {
    setItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, ...changes } : i))
    );
    await fetch(`/api/library/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(changes),
    });
    refreshStats();
  }

  async function remove(id: string) {
    setOpenId(null);
    setItems((prev) => prev.filter((i) => i.id !== id));
    await fetch(`/api/library/${id}`, { method: "DELETE" });
    refreshStats();
  }

  const closeSheet = useCallback(() => setOpenId(null), []);
  const open = items.find((i) => i.id === openId) ?? null;

  const allGenres = useMemo(
    () =>
      [...new Set(items.flatMap((i) => genreList(i.genres)))].sort((a, b) =>
        a.localeCompare(b)
      ),
    [items]
  );

  const shown = useMemo(() => {
    const filtered = items.filter(
      (i) =>
        (filter === "all" || i.status === filter) &&
        (genreFilter === "all" || genreList(i.genres).includes(genreFilter)) &&
        (typeFilter === "all" || i.mediaType === typeFilter)
    );
    // API order is newest-first, so "recent" keeps it as-is.
    if (sortBy === "title") {
      return [...filtered].sort((a, b) => a.title.localeCompare(b.title));
    }
    if (sortBy === "rating") {
      // Must watch, then maybe, then don't, then unrated.
      return [...filtered].sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1));
    }
    if (sortBy === "genre") {
      const firstGenre = (i: Item) => genreList(i.genres)[0] || "zzz";
      return [...filtered].sort(
        (a, b) => firstGenre(a).localeCompare(firstGenre(b)) || a.title.localeCompare(b.title)
      );
    }
    return filtered;
  }, [items, filter, genreFilter, typeFilter, sortBy]);

  // "By genre" gets a heading per genre; every other sort is one grid.
  const groups = useMemo(() => {
    if (sortBy !== "genre") return [{ name: "", items: shown }];
    const out: { name: string; items: Item[] }[] = [];
    for (const item of shown) {
      const g = genreList(item.genres)[0] || "Other";
      const last = out[out.length - 1];
      if (last && last.name === g) last.items.push(item);
      else out.push({ name: g, items: [item] });
    }
    return out;
  }, [shown, sortBy]);

  if (loading) {
    return (
      <div className="space-y-3">
        <div className="skeleton h-10 w-40 r-sm" />
        <div className="lib-grid pt-4">
          {Array.from({ length: 12 }, (_, i) => (
            <div key={i}>
              <div className="skeleton aspect-[2/3]" />
              <div className="skeleton h-3.5 w-3/4 mt-2.5 r-xs" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const label = (f: string) =>
    f === "all" ? "All" : f === "watchlist" ? "Watchlist" : f[0].toUpperCase() + f.slice(1);
  const pill = "field min-h-0 h-9 py-0 pl-3.5 text-[14px] flex-none";

  return (
    <div>
      <h1 className="title-lg mb-1">Library</h1>
      <p className="text-[15px] mb-6 tnum" style={{ color: "var(--muted)" }}>
        {items.length} {items.length === 1 ? "title" : "titles"} tracked.
      </p>

      {/* Phones: the status control scrolls edge to edge like a shelf, and
          the dropdowns size to their labels in a row that scrolls if it
          must. Desktop: all on one line. */}
      <div className="lib-filters mb-7">
        <div className="lib-filter-row">
          <div className="segmented" role="tablist" aria-label="Filter by status">
            {FILTERS.map((f) => (
              <button
                key={f}
                role="tab"
                aria-selected={filter === f}
                onClick={() => setFilter(f)}
                data-active={filter === f}
              >
                {label(f)}
              </button>
            ))}
          </div>
        </div>
        <div className="lib-filter-row">
          <FitSelect
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as "all" | "movie" | "tv")}
            className={pill}
            aria-label="Films or series"
          >
            <option value="all">Film &amp; TV</option>
            <option value="movie">Films</option>
            <option value="tv">Series</option>
          </FitSelect>
          {allGenres.length > 0 && (
            <FitSelect
              value={genreFilter}
              onChange={(e) => setGenreFilter(e.target.value)}
              className={pill}
              aria-label="Filter by genre"
            >
              <option value="all">All genres</option>
              {allGenres.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </FitSelect>
          )}
          <FitSelect
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className={pill}
            aria-label="Sort"
          >
            <option value="recent">Recently added</option>
            <option value="rating">Must watch first</option>
            <option value="genre">By genre</option>
            <option value="title">A to Z</option>
          </FitSelect>
        </div>
      </div>

      {shown.length === 0 && (
        <div className="py-16 text-center">
          <p className="text-[15px] mb-5" style={{ color: "var(--muted)" }}>
            {typeFilter === "all" && genreFilter === "all"
              ? <>Nothing filed under {filter === "all" ? "your library" : label(filter).toLowerCase()} yet.</>
              : <>No {typeFilter === "movie" ? "films" : typeFilter === "tv" ? "series" : "titles"}
                {genreFilter !== "all" ? ` in ${genreFilter}` : ""}
                {filter !== "all" ? ` under ${label(filter).toLowerCase()}` : ""} yet.</>}
          </p>
          <Link href="/search" className="btn">
            <Icon name="search" size={17} /> Find something to add
          </Link>
        </div>
      )}

      {groups.map((g) => (
        <section key={g.name || "all"} className={g.name ? "mb-9" : undefined}>
          {g.name && (
            <h2 className="flex items-baseline gap-2 mb-3.5">
              <span className="text-[19px] font-semibold tracking-[-0.015em]">{g.name}</span>
              <span className="text-[13px] tnum" style={{ color: "var(--faint)" }}>
                {g.items.length}
              </span>
            </h2>
          )}
          <div className="lib-grid">
            {g.items.map((item) => (
              <Tile key={item.id} item={item} showStatus={filter === "all"} onOpen={() => setOpenId(item.id)} />
            ))}
          </div>
        </section>
      ))}

      {open && (
        <LibrarySheet
          item={open}
          providers={providers[`${open.mediaType}-${open.tmdbId}`]}
          onPatch={(changes) => patch(open.id, changes)}
          onRemove={() => remove(open.id)}
          onClose={closeSheet}
          onProgress={({ episodesWatched, completed }) => {
            setItems((prev) =>
              prev.map((i) =>
                i.id === open.id ? { ...i, episodesWatched, status: completed ? "completed" : i.status } : i,
              ),
            );
            // Episodes ticked here change the hours on Home.
            refreshStats();
          }}
        />
      )}
    </div>
  );
}
