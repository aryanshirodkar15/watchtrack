"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import ProviderBadges, { type Provider } from "@/components/ProviderBadges";
import RatingSlider from "@/components/RatingSlider";
import { useStatsRefresh } from "@/lib/useStatsRefresh";

type Result = {
  id: number;
  media_type: "movie" | "tv";
  title?: string;
  name?: string;
  poster_path: string | null;
  release_date?: string;
  first_air_date?: string;
  overview: string;
  vote_average?: number;
  matchScore?: number;
  // Set when the result came in via an actor rather than a title match.
  viaPerson?: string;
};

const RATING_FILTERS = [
  { label: "Any rating", min: 0 },
  { label: "6+", min: 6 },
  { label: "7+", min: 7 },
  { label: "8+", min: 8 },
];
const ERA_FILTERS = [
  { label: "Any era", from: 0, to: 9999 },
  { label: "2020s", from: 2020, to: 9999 },
  { label: "2010s", from: 2010, to: 2019 },
  { label: "2000s", from: 2000, to: 2009 },
  { label: "90s", from: 1990, to: 1999 },
  { label: "Older", from: 0, to: 1989 },
];
const TYPE_FILTERS = [
  { label: "All", value: "all" },
  { label: "Films", value: "movie" },
  { label: "Series", value: "tv" },
];

// Per-result add flow: Add button -> status choice -> (tv/watching only)
// season picker -> confirmation with undo.
type AddState =
  | { phase: "choosing" }
  | { phase: "saving" }
  | { phase: "seasons"; id: string; totalSeasons: number }
  | { phase: "rate"; id: string; status: string; detail?: string }
  | { phase: "added"; id?: string; status: string; detail?: string };

const STATUS_OPTIONS = ["completed", "watching", "watchlist"] as const;

// The full add-titles search, embedded on the dashboard: live title search
// with filters, plot-description search, and the add flow on every result.
export default function TitleSearch() {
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
  const titleInputRef = useRef<HTMLInputElement>(null);
  const plotInputRef = useRef<HTMLTextAreaElement>(null);
  const refreshStats = useStatsRefresh();
  // Title search vs "describe the plot" search.
  const [mode, setMode] = useState<"title" | "plot">("title");
  const [plotText, setPlotText] = useState("");
  const [plotResults, setPlotResults] = useState<Result[]>([]);
  const [plotLoading, setPlotLoading] = useState(false);
  const [plotSearched, setPlotSearched] = useState(false);
  const [plotError, setPlotError] = useState("");
  // Result filters (title mode).
  const [fType, setFType] = useState("all");
  const [fRating, setFRating] = useState(0);
  const [fEra, setFEra] = useState(0);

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

  // Empty the box and put the page back as it was: results gone, filters
  // back to their defaults so a stale one cannot quietly narrow the next
  // search, and the cursor ready to type again.
  function clearTitleSearch() {
    abortRef.current?.abort();
    setQuery("");
    setResults([]);
    setSearched(false);
    setLoading(false);
    setError("");
    setFType("all");
    setFRating(0);
    setFEra(0);
    titleInputRef.current?.focus();
  }

  function clearPlotSearch() {
    setPlotText("");
    setPlotResults([]);
    setPlotSearched(false);
    setPlotLoading(false);
    setPlotError("");
    plotInputRef.current?.focus();
  }

  async function runPlotSearch() {
    if (plotText.trim().length < 10 || plotLoading) return;
    setPlotLoading(true);
    setPlotError("");
    const res = await fetch("/api/tmdb/plot-search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ description: plotText }),
    });
    const data = await res.json().catch(() => ({}));
    setPlotLoading(false);
    setPlotSearched(true);
    if (!res.ok) {
      setPlotError(data.error ?? "Plot search failed.");
      setPlotResults([]);
      return;
    }
    setPlotResults(data.results ?? []);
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
    refreshStats();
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
      refreshStats();
    } else {
      setInLibrary((prev) => ({ ...prev, [key]: "watching" }));
      setState(key, { phase: "added", id: st.id, status: "watching", detail });
      refreshStats();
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
    refreshStats();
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
    refreshStats();
  }

  const year = (r: Result) => Number((r.release_date ?? r.first_air_date ?? "").slice(0, 4)) || 0;
  const filtered = results.filter(
    (r) =>
      (fType === "all" || r.media_type === fType) &&
      (r.vote_average ?? 0) >= RATING_FILTERS[fRating].min &&
      year(r) >= ERA_FILTERS[fEra].from &&
      year(r) <= ERA_FILTERS[fEra].to
  );
  const shown = mode === "plot" ? plotResults : filtered;

  return (
    <div>
      <div className="flex items-baseline gap-3 mb-3 flex-wrap">
        <h2 className="display text-2xl">ADD TITLES</h2>
        <button className="chip text-xs px-3 py-1" data-active={mode === "title"} onClick={() => setMode("title")}>
          Title search
        </button>
        <button className="chip text-xs px-3 py-1" data-active={mode === "plot"} onClick={() => setMode("plot")}>
          ✨ Plot search
        </button>
      </div>

      {mode === "title" ? (
        <div className="mb-4 relative">
          <input
            ref={titleInputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && clearTitleSearch()}
            placeholder="Search a film, series, or actor. Or describe a plot with ✨"
            className="field px-4 pr-11"
          />
          {query && (
            <button
              onClick={clearTitleSearch}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-sm hover:opacity-100"
              style={{ color: "var(--muted)", opacity: 0.65 }}
              title="Clear search"
              aria-label="Clear search"
            >
              ✕
            </button>
          )}
        </div>
      ) : (
        <div className="mb-4 space-y-2">
          <div className="relative">
            <textarea
              ref={plotInputRef}
              value={plotText}
              onChange={(e) => setPlotText(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && clearPlotSearch()}
              placeholder="e.g. Tom Cruise hangs off the side of a plane, or: a man who can't form new memories tattoos clues on himself"
              rows={3}
              className="field px-4 pr-11 resize-y"
            />
            {plotText && (
              <button
                onClick={clearPlotSearch}
                className="absolute right-1.5 top-1.5 w-8 h-8 flex items-center justify-center text-sm hover:opacity-100"
                style={{ color: "var(--muted)", opacity: 0.65 }}
                title="Clear"
                aria-label="Clear plot description"
              >
                ✕
              </button>
            )}
          </div>
          <button onClick={runPlotSearch} disabled={plotLoading || plotText.trim().length < 10} className="btn text-sm disabled:opacity-50">
            {plotLoading ? "Matching..." : "Find it"}
          </button>
        </div>
      )}

      {/* Filters for title results */}
      {mode === "title" && searched && results.length > 0 && (
        <div className="flex gap-x-4 gap-y-2 mb-6 flex-wrap items-center">
          <div className="flex gap-1.5">
            {TYPE_FILTERS.map((t) => (
              <button key={t.value} className="chip text-[11px] px-2.5 py-1" data-active={fType === t.value} onClick={() => setFType(t.value)}>
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex gap-1.5">
            {RATING_FILTERS.map((f, i) => (
              <button key={f.label} className="chip text-[11px] px-2.5 py-1" data-active={fRating === i} onClick={() => setFRating(i)}>
                {i === 0 ? f.label : `★ ${f.label}`}
              </button>
            ))}
          </div>
          <div className="flex gap-1.5 flex-wrap">
            {ERA_FILTERS.map((f, i) => (
              <button key={f.label} className="chip text-[11px] px-2.5 py-1" data-active={fEra === i} onClick={() => setFEra(i)}>
                {f.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {(mode === "title" ? error : plotError) && (
        <p className="text-sm mb-6" style={{ color: "var(--bad)" }}>
          {mode === "title" ? error : plotError}
        </p>
      )}

      {(mode === "title" ? loading : plotLoading) && (
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          {mode === "title" ? "Searching..." : "Reading your description and matching plots..."}
        </p>
      )}

      {mode === "title" && !loading && searched && results.length > 0 && filtered.length === 0 && (
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          No results pass those filters. Loosen one of them.
        </p>
      )}

      {mode === "title" && !loading && searched && results.length === 0 && !error && (
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          No matches. Try a different spelling or the original-language title.
        </p>
      )}

      {mode === "plot" && !plotLoading && plotSearched && plotResults.length === 0 && !plotError && (
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          Nothing scored high enough. Add more specific plot details: objects, places, twists.
        </p>
      )}

      <div className="space-y-3">
        {shown.map((r) => {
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
                  {r.vote_average ? (
                    <span className="mono text-xs" style={{ color: "var(--muted)" }}>
                      ★ {r.vote_average.toFixed(1)}
                    </span>
                  ) : null}
                  <span
                    className="mono text-[10px] uppercase tracking-wider px-1.5 py-0.5"
                    style={{ background: "var(--bulb-dim)", color: "var(--paper)" }}
                  >
                    {r.media_type === "tv" ? "Series" : "Film"}
                  </span>
                  {r.matchScore !== undefined && (
                    <span
                      className="mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 font-semibold"
                      style={{ background: "var(--bulb)", color: "var(--ink)" }}
                    >
                      {r.matchScore}% match
                    </span>
                  )}
                  {r.viaPerson && (
                    <span
                      className="mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 border"
                      style={{ borderColor: "var(--ink-line)", color: "var(--bulb)" }}
                    >
                      ★ {r.viaPerson}
                    </span>
                  )}
                </div>

                <p className="text-xs mt-1 line-clamp-2" style={{ color: "var(--muted)" }}>
                  {r.overview || "No description available."}
                </p>
                <ProviderBadges providers={providers[key]} />
              </div>

              {/* Actions: compact chips in a row on phones, a column pinned
                  right on wider screens; same controls either way. */}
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

    </div>
  );
}
