"use client";

import { useState } from "react";
import ProviderBadges, { type Provider } from "@/components/ProviderBadges";
import Recommendations from "@/components/Recommendations";

type Result = {
  id: number;
  media_type: "movie" | "tv";
  title?: string;
  name?: string;
  poster_path: string | null;
  release_date?: string;
  first_air_date?: string;
  overview: string;
};

export default function SearchPage() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);
  const [added, setAdded] = useState<Record<string, string>>({});
  const [providers, setProviders] = useState<Record<string, Provider[]>>({});

  async function runSearch() {
    if (!query.trim()) return;
    setLoading(true);
    setError("");
    const res = await fetch(`/api/tmdb/search?q=${encodeURIComponent(query)}`);
    const data = await res.json();
    setLoading(false);
    setSearched(true);
    if (!res.ok) {
      setError(data.error ?? "Search failed.");
      return;
    }
    const found: Result[] = data.results ?? [];
    setResults(found);
    setProviders({});
    if (found.length > 0) {
      fetch("/api/tmdb/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          titles: found.map((r) => ({ tmdbId: r.id, mediaType: r.media_type })),
        }),
      })
        .then((r) => r.json())
        .then((d) => setProviders(d.providers ?? {}))
        .catch(() => {});
    }
  }

  async function add(result: Result, status: string) {
    const key = `${result.media_type}-${result.id}`;
    await fetch("/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tmdbId: result.id,
        mediaType: result.media_type,
        status,
      }),
    });
    setAdded((prev) => ({ ...prev, [key]: status }));
  }

  return (
    <div>
      <h1 className="display text-4xl mb-2">ADD TITLES</h1>
      <p className="text-sm mb-6" style={{ color: "var(--muted)" }}>
        Search films and series, then file them under watching, completed, or your watchlist.
      </p>

      <div className="flex gap-2 mb-8">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && runSearch()}
          placeholder="Search for a film or series"
          className="field flex-1 px-4"
        />
        <button onClick={runSearch} className="btn px-5 py-0">
          Search
        </button>
      </div>

      {error && (
        <p className="text-sm mb-6" style={{ color: "var(--bad)" }}>
          {error}
        </p>
      )}

      {loading && (
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          Searching...
        </p>
      )}

      {!loading && searched && results.length === 0 && !error && (
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          No matches. Try a different spelling or the original-language title.
        </p>
      )}

      {/* Until a search happens, fill the page with the reco shelf so
          adding can continue without typing anything. */}
      {!searched && !loading && (
        <div className="mt-4">
          {/* Grid layout, offset past the dashboard's batch so the two
              pages never show the same titles. */}
          <Recommendations layout="grid" limit={20} start={12} />
        </div>
      )}

      <div className="space-y-3">
        {results.map((r) => {
          const key = `${r.media_type}-${r.id}`;
          const year = (r.release_date ?? r.first_air_date ?? "").slice(0, 4);
          const status = added[key];

          return (
            <div key={key} data-reveal className="panel flex gap-4 p-3">
              <div
                className="w-16 shrink-0 aspect-[2/3] overflow-hidden"
                style={{ background: "var(--ink)", border: "1px solid var(--ink-line)" }}
              >
                {r.poster_path && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`https://image.tmdb.org/t/p/w200${r.poster_path}`}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-semibold">{r.title ?? r.name}</h3>
                  {year && (
                    <span className="mono text-xs" style={{ color: "var(--muted)" }}>
                      {year}
                    </span>
                  )}
                  <span
                    className="mono text-[10px] uppercase tracking-wider px-1.5 py-0.5"
                    style={{ background: "var(--bulb-dim)", color: "var(--paper)" }}
                  >
                    {r.media_type === "tv" ? "Series" : "Film"}
                  </span>
                </div>

                <p className="text-xs mt-1 line-clamp-2" style={{ color: "var(--muted)" }}>
                  {r.overview || "No description available."}
                </p>
                <ProviderBadges providers={providers[key]} />

                {status ? (
                  <p className="text-xs mt-3" style={{ color: "var(--good)" }}>
                    Added to {status}
                  </p>
                ) : (
                  <div className="flex gap-2 mt-3">
                    {["completed", "watching", "watchlist"].map((s) => (
                      <button
                        key={s}
                        onClick={() => add(r, s)}
                        className="chip text-xs px-2.5 py-1 capitalize"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
