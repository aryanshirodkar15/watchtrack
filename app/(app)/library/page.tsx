"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import SeasonTracker from "@/components/SeasonTracker";
import ProviderBadges, { type Provider } from "@/components/ProviderBadges";
import { useStatsRefresh } from "@/lib/useStatsRefresh";

type Item = {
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

const FILTERS = ["all", "watching", "completed", "watchlist", "dropped"];

const today = () => new Date().toISOString().slice(0, 10);

// The select's value for a stored watch date: a full date within the last
// six weeks reads as "recent"; anything older collapses to its year.
function watchedValue(w: string | null): string {
  if (!w) return "";
  if (w.length === 4) return w;
  const age = (Date.now() - new Date(w + "T00:00:00Z").getTime()) / 86400000;
  return age <= 45 ? "recent" : w.slice(0, 4);
}

const YEARS = Array.from(
  { length: new Date().getFullYear() - 1949 },
  (_, i) => String(new Date().getFullYear() - i)
);

export default function LibraryPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [genreFilter, setGenreFilter] = useState("all");
  const [sortBy, setSortBy] = useState("genre");
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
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
    setItems((prev) => prev.filter((i) => i.id !== id));
    await fetch(`/api/library/${id}`, { method: "DELETE" });
    refreshStats();
  }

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

  if (loading) {
    return <p className="text-sm" style={{ color: "var(--muted)" }}>Loading your library...</p>;
  }

  return (
    <div>
      <h1 className="display text-4xl mb-2">LIBRARY</h1>
      <p className="text-sm mb-6" style={{ color: "var(--muted)" }}>
        {items.length} {items.length === 1 ? "title" : "titles"} tracked.
      </p>

      <div className="mb-4 max-w-md">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by title, genre, actor, or director"
          className="field px-4"
        />
        {person && query.trim().length >= 3 && (
          <p className="mono text-[10px] uppercase tracking-wider mt-1.5" style={{ color: "var(--bulb)" }}>
            Also showing what {person.name} is credited on
          </p>
        )}
      </div>

      <div className="flex gap-x-5 gap-y-3 mb-8 flex-wrap items-center">
        <div className="flex gap-2 items-center flex-wrap">
          <span className="mono text-[10px] uppercase tracking-wider" style={{ color: "var(--muted)" }}>
            Filter
          </span>
          {FILTERS.map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className="chip text-xs px-3 py-1.5 capitalize"
              data-active={filter === f}
            >
              {f}
            </button>
          ))}
          {allGenres.length > 0 && (
            <select
              value={genreFilter}
              onChange={(e) => setGenreFilter(e.target.value)}
              className="field text-xs py-1.5 w-36"
              style={{ background: "var(--ink)" }}
            >
              <option value="all">Every genre</option>
              {allGenres.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="flex gap-2 items-center">
          <span className="mono text-[10px] uppercase tracking-wider" style={{ color: "var(--muted)" }}>
            Sort
          </span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="field text-xs py-1.5 w-36"
            style={{ background: "var(--ink)" }}
          >
            <option value="recent">Recently added</option>
            <option value="rating">My rating</option>
            <option value="genre">Genre</option>
            <option value="title">Title A-Z</option>
          </select>
        </div>
      </div>

      {shown.length === 0 && (
        <div className="py-12 text-center">
          {query.trim() ? (
            <p style={{ color: "var(--muted)" }}>
              Nothing in your library matches &ldquo;{query.trim()}&rdquo;.
            </p>
          ) : (
            <>
              <p className="mb-4" style={{ color: "var(--muted)" }}>
                Nothing filed under {filter === "all" ? "your library" : filter} yet.
              </p>
              <Link href="/dashboard" className="text-sm underline" style={{ color: "var(--bulb)" }}>
                Add a title from the dashboard
              </Link>
            </>
          )}
        </div>
      )}

      <div className="space-y-3">
        {shown.map((item, idx) => (
          <div
            key={item.id}
            data-reveal
            className="panel flex gap-4 p-3"
            style={{ transitionDelay: `${Math.min(idx, 8) * 45}ms` }}
          >
            <Link
              href={`/title/${item.mediaType}/${item.tmdbId}`}
              className="w-16 shrink-0 aspect-[2/3] overflow-hidden block"
              style={{ background: "var(--ink)", border: "1px solid var(--ink-line)" }}
            >
              {item.posterPath && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`https://image.tmdb.org/t/p/w200${item.posterPath}`}
                  alt=""
                  className="w-full h-full object-cover"
                />
              )}
            </Link>

            <div className="min-w-0 flex-1">
              <h3 className="font-semibold">
                <Link href={`/title/${item.mediaType}/${item.tmdbId}`} className="hover:underline">
                  {item.title}
                </Link>
              </h3>
              <p className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>
                {item.genres.split(",").filter(Boolean).join(" / ") || "No genres listed"}
              </p>
              <ProviderBadges providers={providers[`${item.mediaType}-${item.tmdbId}`]} />

              <div className="flex gap-3 mt-3 flex-wrap items-center">
                <select
                  value={item.status}
                  onChange={(e) =>
                    patch(item.id, {
                      status: e.target.value,
                      // Completing without a date means "watched recently".
                      ...(e.target.value === "completed" && !item.watchedOn
                        ? { watchedOn: today() }
                        : {}),
                    })
                  }
                  className="text-xs px-2 py-1 capitalize"
                  style={{ background: "var(--ink)", border: "1px solid var(--ink-line)" }}
                >
                  {["watchlist", "watching", "completed", "dropped"].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>

                {item.status === "completed" && (
                  <select
                    value={watchedValue(item.watchedOn)}
                    onChange={(e) =>
                      patch(item.id, {
                        watchedOn: e.target.value === "recent" ? today() : e.target.value || null,
                      })
                    }
                    className="text-xs px-2 py-1"
                    style={{ background: "var(--ink)", border: "1px solid var(--ink-line)" }}
                    title="When did you watch it? A rough year is fine."
                    aria-label="When you watched it"
                  >
                    <option value="">Watched when?</option>
                    <option value="recent">Recently</option>
                    {YEARS.map((y) => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                )}

                {item.status === "completed" && (
                  <span className="flex items-center gap-1">
                    <button
                      onClick={() =>
                        patch(item.id, { rewatches: item.rewatches + 1, watchedOn: today() })
                      }
                      className="chip text-xs px-2 py-1"
                      title="Watched it again: adds the runtime to your hours once more"
                    >
                      ↻ Rewatched
                    </button>
                    {item.rewatches > 0 && (
                      <>
                        <span className="mono text-xs tabular-nums" style={{ color: "var(--bulb)" }}>
                          ×{item.rewatches + 1}
                        </span>
                        <button
                          onClick={() => patch(item.id, { rewatches: item.rewatches - 1 })}
                          className="mono text-xs px-1"
                          style={{ color: "var(--muted)" }}
                          title="Undo one rewatch"
                          aria-label="Undo one rewatch"
                        >
                          −
                        </button>
                      </>
                    )}
                  </span>
                )}

                {item.mediaType === "tv" && (
                  <button
                    onClick={() =>
                      setExpanded((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                    }
                    className="chip flex items-center gap-1.5 text-xs px-2 py-1"
                    aria-expanded={!!expanded[item.id]}
                  >
                    <span className="mono tabular-nums">
                      {item.episodesWatched}
                      {item.totalEpisodes ? ` / ${item.totalEpisodes}` : ""} eps
                    </span>
                    <span style={{ color: "var(--muted)" }}>
                      {expanded[item.id] ? "▾" : "▸"}
                    </span>
                  </button>
                )}

                <select
                  value={item.rating ?? ""}
                  onChange={(e) =>
                    patch(item.id, {
                      rating: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className="text-xs px-2 py-1"
                  style={{ background: "var(--ink)", border: "1px solid var(--ink-line)" }}
                >
                  <option value="">Rate</option>
                  {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>

                <button
                  onClick={() => remove(item.id)}
                  className="text-xs ml-auto"
                  style={{ color: "var(--bad)" }}
                >
                  Remove
                </button>
              </div>

              {item.mediaType === "tv" && expanded[item.id] && (
                <SeasonTracker
                  itemId={item.id}
                  onProgress={({ episodesWatched, completed }) => {
                    setItems((prev) =>
                      prev.map((i) =>
                        i.id === item.id
                          ? {
                              ...i,
                              episodesWatched,
                              status: completed ? "completed" : i.status,
                            }
                          : i
                      )
                    );
                    // Episodes ticked here change the hours on the dashboard.
                    refreshStats();
                  }}
                />
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
