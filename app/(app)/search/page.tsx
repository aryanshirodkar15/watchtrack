"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import ProviderBadges, { type Provider } from "@/components/ProviderBadges";
import Recommendations from "@/components/Recommendations";
import RatingSlider from "@/components/RatingSlider";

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

// Per-result add flow: Add button -> status choice -> (tv/watching only)
// season picker -> confirmation with undo.
type AddState =
  | { phase: "choosing" }
  | { phase: "saving" }
  | { phase: "seasons"; id: string; totalSeasons: number }
  | { phase: "rate"; id: string; status: string; detail?: string }
  | { phase: "added"; id?: string; status: string; detail?: string };

const STATUS_OPTIONS = ["completed", "watching", "watchlist"] as const;

export default function SearchPage() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);
  const [providers, setProviders] = useState<Record<string, Provider[]>>({});
  // What's already in the library, so results can say so: key -> status.
  const [inLibrary, setInLibrary] = useState<Record<string, string>>({});
  const [addState, setAddState] = useState<Record<string, AddState | undefined>>({});
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    fetch("/api/library")
      .then((r) => r.json())
      .then((d) => {
        const map: Record<string, string> = {};
        for (const i of d.items ?? []) map[`${i.mediaType}-${i.tmdbId}`] = i.status;
        setInLibrary(map);
      })
      .catch(() => {});
  }, []);

  // Live search: debounce keystrokes, cancel stale requests. Results come
  // back popularity-ranked from the API.
  useEffect(() => {
    abortRef.current?.abort();
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setSearched(false);
      setLoading(false);
      setError("");
      return;
    }
    setLoading(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/tmdb/search?q=${encodeURIComponent(q)}`, {
          signal: ctrl.signal,
        });
        const data = await res.json();
        if (ctrl.signal.aborted) return;
        setLoading(false);
        setSearched(true);
        if (!res.ok) {
          setError(data.error ?? "Search failed.");
          setResults([]);
          return;
        }
        setError("");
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
      } catch {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query]);

  function setState(key: string, state: AddState | undefined) {
    setAddState((prev) => ({ ...prev, [key]: state }));
  }

  async function choose(r: Result, status: (typeof STATUS_OPTIONS)[number]) {
    const key = `${r.media_type}-${r.id}`;
    setState(key, { phase: "saving" });
    const res = await fetch("/api/library", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tmdbId: r.id, mediaType: r.media_type, status }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setState(key, { phase: "choosing" });
      return;
    }
    if (r.media_type === "tv" && status === "watching" && (data.totalSeasons ?? 0) > 0) {
      // Ask how far in they are before confirming.
      setState(key, { phase: "seasons", id: data.id, totalSeasons: data.totalSeasons });
    } else if (status === "completed") {
      // Completed anything: ask for a rating on the spot.
      setInLibrary((prev) => ({ ...prev, [key]: status }));
      setState(key, {
        phase: "rate",
        id: data.id,
        status,
        detail: r.media_type === "tv" ? "All seasons logged" : undefined,
      });
    } else {
      setInLibrary((prev) => ({ ...prev, [key]: status }));
      setState(key, { phase: "added", id: data.id, status });
    }
  }

  async function pickSeasons(r: Result, k: number) {
    const key = `${r.media_type}-${r.id}`;
    const st = addState[key];
    if (st?.phase !== "seasons") return;
    if (k > 0) {
      await fetch(`/api/library/${st.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seasonsWatched: k }),
      });
    }
    const detail = k > 0 ? `${k} season${k === 1 ? "" : "s"} logged` : undefined;
    if (k === st.totalSeasons) {
      // Finished every season -> the show is completed; rate it.
      setInLibrary((prev) => ({ ...prev, [key]: "completed" }));
      setState(key, { phase: "rate", id: st.id, status: "completed", detail });
    } else {
      setInLibrary((prev) => ({ ...prev, [key]: "watching" }));
      setState(key, { phase: "added", id: st.id, status: "watching", detail });
    }
  }

  async function rate(r: Result, rating: number) {
    const key = `${r.media_type}-${r.id}`;
    const st = addState[key];
    if (st?.phase !== "rate") return;
    setState(key, {
      phase: "added",
      id: st.id,
      status: st.status,
      detail: [st.detail, `★ ${rating}/10`].filter(Boolean).join(" · "),
    });
    await fetch(`/api/library/${st.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rating }),
    });
  }

  function skipRate(r: Result) {
    const key = `${r.media_type}-${r.id}`;
    const st = addState[key];
    if (st?.phase !== "rate") return;
    setState(key, { phase: "added", id: st.id, status: st.status, detail: st.detail });
  }

  async function undoAdd(r: Result) {
    const key = `${r.media_type}-${r.id}`;
    const st = addState[key];
    if (st?.phase !== "added" || !st.id) return;
    setState(key, undefined);
    setInLibrary((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    await fetch(`/api/library/${st.id}`, { method: "DELETE" });
  }

  return (
    <div>
      <h1 className="display text-4xl mb-2">ADD TITLES</h1>
      <p className="text-sm mb-6" style={{ color: "var(--muted)" }}>
        Start typing and results appear, most popular first.
      </p>

      <div className="mb-8">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search for a film or series"
          autoFocus
          className="field px-4"
        />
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

      <div className="space-y-3">
        {results.map((r) => {
          const key = `${r.media_type}-${r.id}`;
          const year = (r.release_date ?? r.first_air_date ?? "").slice(0, 4);
          const st = addState[key];
          const libStatus = inLibrary[key];

          return (
            <div key={key} data-reveal className="panel flex flex-wrap gap-4 p-3">
              <Link
                href={`/title/${r.media_type}/${r.id}`}
                className="w-16 shrink-0 aspect-[2/3] overflow-hidden block"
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
              </Link>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-semibold">
                    <Link href={`/title/${r.media_type}/${r.id}`} className="hover:underline">
                      {r.title ?? r.name}
                    </Link>
                  </h3>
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
              </div>

              {/* Actions: compact chips in a row on phones, a column pinned
                  right on wider screens — same controls either way. */}
              <div className="w-full sm:w-40 shrink-0 flex flex-row sm:flex-col justify-center gap-1.5">
                {st?.phase === "added" ? (
                  <>
                    <p className="flex-1 sm:flex-none text-xs text-center py-1.5 border capitalize"
                      style={{ color: "var(--good)", borderColor: "var(--ink-line)", background: "var(--ink)" }}>
                      ✓ {st.status}
                      {st.detail && (
                        <span className="block mt-0.5 mono text-[9px] uppercase tracking-wider" style={{ color: "var(--muted)" }}>
                          {st.detail}
                        </span>
                      )}
                    </p>
                    <button onClick={() => undoAdd(r)} className="chip text-xs py-1 px-3 sm:px-0">
                      Undo
                    </button>
                  </>
                ) : st?.phase === "seasons" ? (
                  <div className="w-full flex flex-col gap-1.5">
                    <p className="mono text-[10px] uppercase tracking-wider text-center" style={{ color: "var(--bulb)" }}>
                      How far in are you?
                    </p>
                    <select
                      defaultValue=""
                      onChange={(e) => pickSeasons(r, Number(e.target.value))}
                      className="field text-xs py-1.5"
                      style={{ background: "var(--ink)" }}
                    >
                      <option value="" disabled>
                        Seasons finished
                      </option>
                      {Array.from({ length: st.totalSeasons + 1 }, (_, k) => (
                        <option key={k} value={k}>
                          {k === 0 ? "Just starting" : `${k} season${k === 1 ? "" : "s"}`}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : st?.phase === "rate" ? (
                  <RatingSlider onSave={(v) => rate(r, v)} onSkip={() => skipRate(r)} />
                ) : st?.phase === "saving" ? (
                  <p className="flex-1 sm:flex-none text-xs text-center py-1.5" style={{ color: "var(--muted)" }}>
                    Saving...
                  </p>
                ) : st?.phase === "choosing" ? (
                  STATUS_OPTIONS.map((s) => (
                    <button
                      key={s}
                      onClick={() => choose(r, s)}
                      className="chip flex-1 sm:flex-none text-xs py-1.5 capitalize whitespace-nowrap"
                    >
                      {s === "watchlist" ? "+ Watchlist" : s === "completed" ? "✓ Completed" : "▶ Watching"}
                    </button>
                  ))
                ) : libStatus ? (
                  <p
                    className="flex-1 sm:flex-none text-xs text-center py-1.5 border capitalize"
                    style={{ color: "var(--good)", borderColor: "var(--ink-line)", background: "var(--ink)" }}
                  >
                    ✓ In library · {libStatus}
                  </p>
                ) : (
                  <button onClick={() => setState(key, { phase: "choosing" })} className="btn flex-1 sm:flex-none text-sm py-2">
                    + Add
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Until a search happens, show the swipe deck so adding can
          continue without typing anything. Offset past the dashboard's
          batch so the two decks never show the same titles. */}
      {!searched && !loading && (
        <div className="mt-4">
          <Recommendations limit={20} start={12} />
        </div>
      )}
    </div>
  );
}
