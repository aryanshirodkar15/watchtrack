"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import SeasonTracker from "@/components/SeasonTracker";
import ProviderBadges, { type Provider } from "@/components/ProviderBadges";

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
};

const FILTERS = ["all", "watching", "completed", "watchlist", "dropped"];

export default function LibraryPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [providers, setProviders] = useState<Record<string, Provider[]>>({});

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

  async function patch(id: string, changes: Partial<Item>) {
    setItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, ...changes } : i))
    );
    await fetch(`/api/library/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(changes),
    });
  }

  async function remove(id: string) {
    setItems((prev) => prev.filter((i) => i.id !== id));
    await fetch(`/api/library/${id}`, { method: "DELETE" });
  }

  const shown = filter === "all" ? items : items.filter((i) => i.status === filter);

  if (loading) {
    return <p className="text-sm" style={{ color: "var(--muted)" }}>Loading your library...</p>;
  }

  return (
    <div>
      <h1 className="display text-4xl mb-2">LIBRARY</h1>
      <p className="text-sm mb-6" style={{ color: "var(--muted)" }}>
        {items.length} {items.length === 1 ? "title" : "titles"} tracked.
      </p>

      <div className="flex gap-2 mb-8 flex-wrap">
        {FILTERS.map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className="text-xs px-3 py-1.5 rounded-full capitalize"
            style={
              filter === f
                ? { background: "var(--bulb)", color: "var(--ink)", fontWeight: 600 }
                : { border: "1px solid var(--ink-line)", color: "var(--muted)" }
            }
          >
            {f}
          </button>
        ))}
      </div>

      {shown.length === 0 && (
        <div className="py-12 text-center">
          <p className="mb-4" style={{ color: "var(--muted)" }}>
            Nothing filed under {filter === "all" ? "your library" : filter} yet.
          </p>
          <Link href="/search" className="text-sm underline" style={{ color: "var(--bulb)" }}>
            Add a title
          </Link>
        </div>
      )}

      <div className="space-y-3">
        {shown.map((item) => (
          <div
            key={item.id}
            className="flex gap-4 p-3 rounded-lg"
            style={{ background: "var(--ink-raised)", border: "1px solid var(--ink-line)" }}
          >
            <div
              className="w-16 shrink-0 aspect-[2/3] rounded overflow-hidden"
              style={{ background: "var(--ink)" }}
            >
              {item.posterPath && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`https://image.tmdb.org/t/p/w200${item.posterPath}`}
                  alt=""
                  className="w-full h-full object-cover"
                />
              )}
            </div>

            <div className="min-w-0 flex-1">
              <h3 className="font-semibold">{item.title}</h3>
              <p className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>
                {item.genres.split(",").filter(Boolean).join(" / ") || "No genres listed"}
              </p>
              <ProviderBadges providers={providers[`${item.mediaType}-${item.tmdbId}`]} />

              <div className="flex gap-3 mt-3 flex-wrap items-center">
                <select
                  value={item.status}
                  onChange={(e) => patch(item.id, { status: e.target.value })}
                  className="text-xs px-2 py-1 rounded capitalize"
                  style={{ background: "var(--ink)", border: "1px solid var(--ink-line)" }}
                >
                  {["watchlist", "watching", "completed", "dropped"].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>

                {item.mediaType === "tv" && (
                  <button
                    onClick={() =>
                      setExpanded((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                    }
                    className="flex items-center gap-1.5 text-xs px-2 py-1 rounded"
                    style={{ border: "1px solid var(--ink-line)" }}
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
                  className="text-xs px-2 py-1 rounded"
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
                  onProgress={({ episodesWatched, completed }) =>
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
                    )
                  }
                />
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
