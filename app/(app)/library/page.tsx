"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { type Provider } from "@/components/ProviderBadges";
import LibrarySheet, { type LibraryItem } from "@/components/LibrarySheet";
import { useStatsRefresh } from "@/lib/useStatsRefresh";
import Icon from "@/components/Icon";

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
        {(item.rating != null || item.rewatches > 0) && (
          <span className="lib-badge glass-lite right-2 tnum">
            {item.rating != null && (
              <>
                <Icon name="star" size={10} filled style={{ color: "var(--bulb)" }} />
                {item.rating}
              </>
            )}
            {item.rating != null && item.rewatches > 0 && <span className="opacity-50">·</span>}
            {item.rewatches > 0 && <>{item.rewatches + 1}&times;</>}
          </span>
        )}
        {progress != null && (
          <span aria-hidden className="absolute inset-x-2.5 bottom-2.5 h-[4px] r-pill overflow-hidden" style={{ background: "rgba(0,0,0,0.5)" }}>
            <span className="block h-full r-pill" style={{ width: `${progress * 100}%`, background: "var(--paper)" }} />
          </span>
        )}
      </span>
      <span className="mt-2 text-[13.5px] font-medium leading-tight line-clamp-1">{item.title}</span>
      <span className="mt-0.5 text-[12px] leading-tight line-clamp-1" style={{ color: "var(--muted)" }}>
        {[item.mediaType === "tv" ? "Series" : "Film", item.genres.split(",")[0]].filter(Boolean).join(" · ")}
      </span>
    </button>
  );
}

export default function LibraryPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [genreFilter, setGenreFilter] = useState("all");
  const [sortBy, setSortBy] = useState("genre");
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);
  const [providers, setProviders] = useState<Record<string, Provider[]>>({});
  // A person matching the search text, and the titles they are credited on,
  // so "christopher nolan" finds his films on your shelf.
  const [person, setPerson] = useState<{ name: string; keys: Set<string> } | null>(null);
  const refreshStats = useStatsRefresh();

  // Honor ?filter= links from the dashboard shelves.
  useEffect(() => {
    const f = new URLSearchParams(window.location.search).get("filter");
    if (f && FILTERS.includes(f)) setFilter(f);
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

  // Look the search text up as an actor or director too. Debounced, and
  // skipped for short queries, so typing does not spam TMDB.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 3) {
      setPerson(null);
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const d = await fetch(`/api/tmdb/person-credits?q=${encodeURIComponent(q)}`, {
          signal: ctrl.signal,
        }).then((r) => r.json());
        if (ctrl.signal.aborted) return;
        setPerson(d.person ? { name: d.person.name, keys: new Set<string>(d.keys ?? []) } : null);
      } catch {
        // a failed lookup just means no person match
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query]);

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
      [...new Set(items.flatMap((i) => i.genres.split(",").filter(Boolean)))].sort((a, b) =>
        a.localeCompare(b)
      ),
    [items]
  );

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = items.filter(
      (i) =>
        (filter === "all" || i.status === filter) &&
        (genreFilter === "all" || i.genres.split(",").includes(genreFilter)) &&
        (needle === "" ||
          i.title.toLowerCase().includes(needle) ||
          i.genres.toLowerCase().includes(needle) ||
          // credited to the person you typed
          person?.keys.has(`${i.mediaType}-${i.tmdbId}`) === true)
    );
    // API order is newest-first, so "recent" keeps it as-is.
    if (sortBy === "title") {
      return [...filtered].sort((a, b) => a.title.localeCompare(b.title));
    }
    if (sortBy === "rating") {
      return [...filtered].sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1));
    }
    if (sortBy === "genre") {
      const firstGenre = (i: Item) => i.genres.split(",")[0] || "zzz";
      return [...filtered].sort(
        (a, b) => firstGenre(a).localeCompare(firstGenre(b)) || a.title.localeCompare(b.title)
      );
    }
    return filtered;
  }, [items, query, filter, genreFilter, sortBy, person]);

  // "By genre" gets a heading per genre; every other sort is one grid.
  const groups = useMemo(() => {
    if (sortBy !== "genre") return [{ name: "", items: shown }];
    const out: { name: string; items: Item[] }[] = [];
    for (const item of shown) {
      const g = item.genres.split(",")[0] || "Other";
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
  const pill = "field min-h-0 h-9 w-auto py-0 pl-3 text-[14px]";

  return (
    <div>
      <h1 className="title-lg mb-1">Library</h1>
      <p className="text-[15px] mb-6 tnum" style={{ color: "var(--muted)" }}>
        {items.length} {items.length === 1 ? "title" : "titles"} tracked.
      </p>

      <div className="mb-4 max-w-xl relative">
        <Icon
          name="search"
          size={19}
          className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          style={{ color: "var(--faint)" }}
        />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Title, genre, actor, or director"
          className="field h-11 pl-11 text-[16px]"
          aria-label="Search your library"
        />
        {person && query.trim().length >= 3 && (
          <p className="text-[13px] mt-2" style={{ color: "var(--bulb)" }}>
            Also showing what {person.name} is credited on.
          </p>
        )}
      </div>

      <div className="flex gap-3 mb-7 flex-wrap items-center">
        <div className="max-w-full overflow-x-auto" style={{ scrollbarWidth: "none" }}>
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
        <div className="flex gap-2 w-full sm:w-auto">
          {allGenres.length > 0 && (
            <select
              value={genreFilter}
              onChange={(e) => setGenreFilter(e.target.value)}
              className={`${pill} flex-1 sm:flex-none min-w-0`}
              aria-label="Filter by genre"
            >
              <option value="all">All genres</option>
              {allGenres.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          )}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className={`${pill} flex-1 sm:flex-none min-w-0`}
            aria-label="Sort"
          >
            <option value="recent">Recently added</option>
            <option value="rating">By my rating</option>
            <option value="genre">By genre</option>
            <option value="title">A to Z</option>
          </select>
        </div>
      </div>

      {shown.length === 0 && (
        <div className="py-16 text-center">
          {query.trim() ? (
            <p className="text-[15px]" style={{ color: "var(--muted)" }}>
              Nothing in your library matches &ldquo;{query.trim()}&rdquo;.
            </p>
          ) : (
            <>
              <p className="text-[15px] mb-5" style={{ color: "var(--muted)" }}>
                Nothing filed under {filter === "all" ? "your library" : label(filter).toLowerCase()} yet.
              </p>
              <Link href="/search" className="btn">
                <Icon name="search" size={17} /> Find something to add
              </Link>
            </>
          )}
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
