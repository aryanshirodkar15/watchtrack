"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Icon from "@/components/Icon";
import CountUp from "@/components/CountUp";

type Kind = "movie" | "tv";
type Item = { id: number; mediaType: Kind; title: string; posterPath: string; year: string };

const STEPS: { kind: Kind; title: string; more: string; sub: string }[] = [
  {
    kind: "movie",
    title: "Films you've seen",
    more: "More films you've seen",
    sub: "Tap the ones you've watched. Three or more gives the best start.",
  },
  {
    kind: "tv",
    title: "Series you've watched",
    more: "More series you've watched",
    sub: "Tap series you've finished, or most of the way through.",
  },
];

const keyOf = (i: { mediaType: Kind; id: number }) => `${i.mediaType}-${i.id}`;

// The first-run picker: a grid of well-known titles to tap,
// growing related titles in after each pick, with search for the rest.
// Picks are logged as completed, so the home screen opens with real hours,
// real shelves, and a recommendation deck that already knows your taste.
export default function Onboarding({ name, more }: { name: string; more: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [pools, setPools] = useState<Record<Kind, Item[] | null>>({ movie: null, tv: null });
  const [poolError, setPoolError] = useState(false);
  const [related, setRelated] = useState<Record<string, Item[]>>({});
  const [selected, setSelected] = useState<Map<string, Item>>(new Map());
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Item[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [phase, setPhase] = useState<"pick" | "saving" | "done">("pick");
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [summary, setSummary] = useState<{ hours: number; films: number; episodes: number } | null>(null);
  const asked = useRef(new Set<string>());

  const kind = STEPS[step].kind;
  const pool = pools[kind];

  // Load each step's grid once.
  useEffect(() => {
    if (pools[kind] !== null) return;
    let alive = true;
    fetch(`/api/onboarding/pool?type=${kind}`)
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        setPools((p) => ({ ...p, [kind]: d.items ?? [] }));
        if (!d.items?.length) setPoolError(true);
      })
      .catch(() => alive && (setPools((p) => ({ ...p, [kind]: [] })), setPoolError(true)));
    return () => {
      alive = false;
    };
  }, [kind, pools]);

  // Search, debounced, limited to this step's kind.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setFound(null);
      setSearching(false);
      return;
    }
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        const d = await fetch(`/api/tmdb/search?q=${encodeURIComponent(q)}`).then((r) => r.json());
        const items: Item[] = (d.results ?? [])
          .filter((r: { media_type: string; poster_path: string | null }) => r.media_type === kind && r.poster_path)
          .slice(0, 24)
          .map((r: { id: number; title?: string; name?: string; poster_path: string; release_date?: string; first_air_date?: string }) => ({
            id: r.id,
            mediaType: kind,
            title: r.title ?? r.name ?? "",
            posterPath: r.poster_path,
            year: (r.release_date ?? r.first_air_date ?? "").slice(0, 4),
          }));
        setFound(items);
      } catch {
        setFound([]);
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [query, kind]);

  // The grid: the pool, with each pick's related titles slotted in after it.
  const grid = useMemo(() => {
    const out: Item[] = [];
    const seen = new Set<string>();
    for (const it of pool ?? []) {
      const k = keyOf(it);
      if (!seen.has(k)) {
        seen.add(k);
        out.push(it);
      }
      for (const rel of related[k] ?? []) {
        const rk = keyOf(rel);
        if (!seen.has(rk)) {
          seen.add(rk);
          out.push(rel);
        }
      }
    }
    return out;
  }, [pool, related]);

  const growFrom = useCallback(
    async (item: Item) => {
      const k = keyOf(item);
      if (asked.current.has(k)) return;
      asked.current.add(k);
      try {
        const d = await fetch(`/api/onboarding/related?type=${item.mediaType}&id=${item.id}`).then((r) => r.json());
        const items: Item[] = (d.items ?? []).slice(0, 4);
        if (items.length) setRelated((prev) => ({ ...prev, [k]: items }));
      } catch {
        // growing the grid is a nicety
      }
    },
    []
  );

  function toggle(item: Item) {
    const k = keyOf(item);
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(k)) next.delete(k);
      else next.set(k, item);
      return next;
    });
    if (!selected.has(k)) growFrom(item);
  }

  const picksThisStep = [...selected.values()].filter((i) => i.mediaType === kind).length;
  const allPicks = [...selected.values()];

  async function finish(skip = false) {
    const picks = skip ? [] : allPicks;
    setPhase("saving");
    setProgress({ done: 0, total: picks.length });

    // Three at a time: quick, without hammering TMDB through the library API.
    let next = 0;
    const worker = async () => {
      while (next < picks.length) {
        const item = picks[next++];
        try {
          await fetch("/api/library", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ tmdbId: item.id, mediaType: item.mediaType, status: "completed" }),
          });
        } catch {
          // one failed title shouldn't sink the rest
        }
        setProgress((p) => ({ ...p, done: p.done + 1 }));
      }
    };
    await Promise.all([worker(), worker(), worker()]);

    const d = await fetch("/api/onboarding/done", { method: "POST" })
      .then((r) => r.json())
      .catch(() => ({}));
    if (picks.length === 0) {
      router.replace("/dashboard");
      router.refresh();
      return;
    }
    setSummary({ hours: d.hours ?? 0, films: d.films ?? 0, episodes: d.episodes ?? 0 });
    setPhase("done");
  }

  function goHome() {
    router.replace("/dashboard");
    router.refresh();
  }

  if (phase !== "pick") {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center px-6 fade-in">
        <div className="text-center max-w-md">
          {phase === "saving" ? (
            <>
              <div className="mx-auto w-14 h-14 relative" aria-hidden>
                <svg viewBox="0 0 56 56" className="w-14 h-14 -rotate-90">
                  <circle cx="28" cy="28" r="24" fill="none" stroke="var(--fill)" strokeWidth="5" />
                  <circle
                    cx="28"
                    cy="28"
                    r="24"
                    fill="none"
                    stroke="var(--bulb)"
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 24}
                    strokeDashoffset={2 * Math.PI * 24 * (1 - (progress.total ? progress.done / progress.total : 0.1))}
                    style={{ transition: "stroke-dashoffset 0.5s var(--ease-spring)" }}
                  />
                </svg>
              </div>
              <h1 className="title-lg mt-6">Building your home</h1>
              <p className="text-[17px] mt-2 tnum" style={{ color: "var(--muted)" }}>
                {progress.total > 0
                  ? `Adding ${Math.min(progress.done + 1, progress.total)} of ${progress.total}`
                  : "One moment"}
              </p>
            </>
          ) : (
            summary && (
              <>
                <div
                  className="pop mx-auto w-16 h-16 r-pill flex items-center justify-center"
                  style={{ background: "var(--bulb)", color: "#0b0b0c" }}
                >
                  <Icon name="check" size={32} strokeWidth={2.8} />
                </div>
                <p className="text-[17px] font-medium mt-7" style={{ color: "var(--muted)" }}>
                  You&apos;re all set{name ? `, ${name.split(/\s+/)[0]}` : ""}.
                </p>
                <h1 className="title-xl mt-1 tnum">
                  <CountUp value={summary.hours} /> hours
                </h1>
                <p className="text-[17px] mt-2" style={{ color: "var(--muted)" }}>
                  already on the clock, from {summary.films} {summary.films === 1 ? "film" : "films"}
                  {summary.episodes > 0 ? ` and ${summary.episodes} episodes` : ""}.
                </p>
                <button onClick={goHome} className="btn mt-8 px-8">
                  Go to my home
                </button>
              </>
            )
          )}
        </div>
      </div>
    );
  }

  const shown = found ?? grid;

  return (
    <div className="relative z-10 min-h-screen pb-36">
      {/* Top bar: brand, progress dots, skip */}
      <header className="sticky top-0 z-30 glass" style={{ borderBottom: "0.5px solid var(--ink-line)" }}>
        <div className="max-w-6xl mx-auto px-[var(--gutter)] h-[52px] flex items-center gap-4">
          <span className="text-[17px] font-semibold tracking-[-0.02em]">Watchtrack</span>
          <div className="flex items-center gap-1.5 mx-auto" aria-label={`Step ${step + 1} of ${STEPS.length}`}>
            {STEPS.map((_, i) => (
              <span
                key={i}
                className="h-1.5 r-pill"
                style={{
                  width: i === step ? 22 : 6,
                  background: i <= step ? "var(--paper)" : "rgba(255,255,255,0.22)",
                  transition: "width 0.5s var(--ease-spring), background-color 0.3s var(--ease)",
                }}
              />
            ))}
          </div>
          <button
            onClick={() => (more ? goHome() : finish(true))}
            className="text-[15px] font-medium hover:opacity-70"
            style={{ color: "var(--muted)" }}
          >
            {more ? "Cancel" : "Skip"}
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-[var(--gutter)] pt-8 sm:pt-12">
        <div key={`head-${step}`} className="page-enter max-w-2xl">
          {step === 0 && !more && (
            <p className="text-[15px] font-medium" style={{ color: "var(--muted)" }}>
              Welcome{name ? `, ${name.split(/\s+/)[0]}` : ""}. Let&apos;s fill your home.
            </p>
          )}
          <h1 className="title-xl mt-1">{more ? STEPS[step].more : STEPS[step].title}</h1>
          <p className="text-[17px] mt-2" style={{ color: "var(--muted)" }}>
            {STEPS[step].sub}
          </p>
        </div>

        <div className="relative mt-6 max-w-xl">
          <Icon
            name="search"
            size={19}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: "var(--faint)" }}
          />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={kind === "movie" ? "Search for a film" : "Search for a series"}
            className="field h-12 pl-11 pr-11 text-[16px]"
            enterKeyHint="search"
            aria-label={kind === "movie" ? "Search for a film" : "Search for a series"}
          />
          {query && (
            <button
              onClick={() => setQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 w-[22px] h-[22px] r-pill flex items-center justify-center"
              style={{ background: "rgba(235,235,245,0.3)", color: "var(--ink)" }}
              aria-label="Clear search"
            >
              <Icon name="x" size={12} strokeWidth={3} />
            </button>
          )}
        </div>

        {found && !searching && found.length === 0 && (
          <p className="text-[15px] mt-6" style={{ color: "var(--muted)" }}>
            Nothing found. Try another spelling.
          </p>
        )}
        {poolError && !found && (
          <p className="text-[15px] mt-6" style={{ color: "var(--muted)" }}>
            Couldn&apos;t load suggestions right now. Search for titles above, or skip for now.
          </p>
        )}

        <div
          key={`grid-${step}-${found ? "search" : "pool"}`}
          className="mt-7 grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-x-3 gap-y-6 sm:gap-x-4"
        >
          {pool === null && !found
            ? Array.from({ length: 12 }, (_, i) => (
                <div key={i}>
                  <div className="skeleton aspect-[2/3]" />
                  <div className="skeleton h-3 w-3/4 mt-2 r-xs" />
                </div>
              ))
            : shown.map((item, i) => {
                const k = keyOf(item);
                const sel = selected.has(k);
                return (
                  <button
                    key={k}
                    onClick={() => toggle(item)}
                    aria-pressed={sel}
                    className="tile-in text-left"
                    style={{ animationDelay: `${Math.min(i * 22, 420)}ms` }}
                  >
                    <span
                      className="poster block aspect-[2/3]"
                      style={{
                        transform: sel ? "scale(0.93)" : undefined,
                        boxShadow: sel
                          ? "0 0 0 3px var(--bulb), 0 12px 30px -10px color-mix(in srgb, var(--bulb) 60%, transparent)"
                          : undefined,
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`https://image.tmdb.org/t/p/w342${item.posterPath}`}
                        alt=""
                        loading="lazy"
                        draggable={false}
                        className="w-full h-full object-cover"
                      />
                      <span
                        aria-hidden
                        className="absolute inset-0"
                        style={{
                          background: "rgba(0,0,0,0.38)",
                          opacity: sel ? 1 : 0,
                          transition: "opacity 0.3s var(--ease)",
                        }}
                      />
                      {sel && (
                        <span
                          className="pop absolute top-2 right-2 w-7 h-7 r-pill flex items-center justify-center"
                          style={{ background: "var(--bulb)", color: "#0b0b0c", boxShadow: "0 4px 12px rgba(0,0,0,0.4)" }}
                        >
                          <Icon name="check" size={16} strokeWidth={3} />
                        </span>
                      )}
                    </span>
                    <span className="block mt-2 text-[13px] font-medium leading-tight line-clamp-1">{item.title}</span>
                    {item.year && (
                      <span className="block text-[12px] mt-0.5" style={{ color: "var(--faint)" }}>
                        {item.year}
                      </span>
                    )}
                  </button>
                );
              })}
        </div>
      </main>

      {/* Frosted bottom bar: what you've picked, and the way forward. */}
      <div
        className="fixed inset-x-0 bottom-0 z-40 glass"
        style={{ borderTop: "0.5px solid var(--ink-line)", paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="max-w-6xl mx-auto px-[var(--gutter)] py-3.5 flex items-center gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {allPicks.length > 0 && (
              <div className="flex -space-x-3 shrink-0" aria-hidden>
                {allPicks.slice(-3).map((p) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={keyOf(p)}
                    src={`https://image.tmdb.org/t/p/w92${p.posterPath}`}
                    alt=""
                    className="pop w-8 h-12 object-cover r-xs g2"
                    style={{ boxShadow: "0 0 0 2px rgba(22,22,24,0.95)" }}
                  />
                ))}
              </div>
            )}
            <p className="text-[15px] leading-tight tnum min-w-0">
              <span className="font-semibold">{allPicks.length} selected</span>
              <span className="block text-[13px] truncate" style={{ color: "var(--muted)" }}>
                {picksThisStep >= 3 || allPicks.length >= 3
                  ? "Great start."
                  : `Pick ${3 - Math.min(picksThisStep, 3)} more for better picks`}
              </span>
            </p>
          </div>
          <div className="ml-auto flex items-center gap-2 shrink-0">
            {step > 0 && (
              <button onClick={() => { setStep(step - 1); setQuery(""); }} className="btn-ghost px-5">
                Back
              </button>
            )}
            {step < STEPS.length - 1 ? (
              <button onClick={() => { setStep(step + 1); setQuery(""); window.scrollTo({ top: 0 }); }} className="btn px-7">
                Next
              </button>
            ) : (
              <button onClick={() => finish(false)} className="btn px-7" disabled={allPicks.length === 0 && !more}>
                Done
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
