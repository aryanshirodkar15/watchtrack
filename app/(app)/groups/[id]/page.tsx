"use client";

import { use, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type Member = { id: string; name: string; username: string | null };
type Item = {
  mediaType: "movie" | "tv";
  tmdbId: number;
  title: string;
  posterPath: string | null;
  addedBy: string;
  addedById: string;
};
type SearchResult = {
  id: number;
  media_type: "movie" | "tv";
  title?: string;
  name?: string;
  poster_path: string | null;
  release_date?: string;
  first_air_date?: string;
};

export default function GroupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [group, setGroup] = useState<{ name: string; code: string } | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  // inline title search for adding to the list
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const load = useCallback(() => {
    fetch(`/api/groups/${id}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? "Could not load the group.");
        setGroup(d.group);
        setMembers(d.members ?? []);
        setItems(d.items ?? []);
      })
      .catch((e) => setError(e.message));
  }, [id]);

  // Shared list: refresh on a slow tick while the tab is visible (and the
  // moment it regains focus) so a member's add appears on its own.
  useEffect(() => {
    load();
    const tick = () => {
      if (document.visibilityState === "visible") load();
    };
    const timer = setInterval(tick, 30000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
  }, [load]);

  useEffect(() => {
    abortRef.current?.abort();
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/tmdb/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal });
        const data = await res.json();
        if (!ctrl.signal.aborted) {
          setResults((data.results ?? []).slice(0, 5));
          setSearching(false);
        }
      } catch {
        if (!ctrl.signal.aborted) setSearching(false);
      }
    }, 350);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query]);

  async function addToList(r: SearchResult) {
    await fetch(`/api/groups/${id}/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mediaType: r.media_type, tmdbId: r.id }),
    });
    setQuery("");
    setResults([]);
    load();
  }

  async function removeItem(item: Item) {
    setItems((prev) => prev.filter((i) => !(i.mediaType === item.mediaType && i.tmdbId === item.tmdbId)));
    await fetch(`/api/groups/${id}/items`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mediaType: item.mediaType, tmdbId: item.tmdbId }),
    });
  }

  async function leave() {
    await fetch(`/api/groups/${id}`, { method: "DELETE" });
    router.push("/groups");
  }

  function copyCode() {
    if (!group) return;
    navigator.clipboard?.writeText(group.code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  if (error) {
    return (
      <div className="py-16 text-center">
        <p className="text-sm mb-4" style={{ color: "var(--bad)" }}>{error}</p>
        <Link href="/groups" className="text-sm underline" style={{ color: "var(--bulb)" }}>
          Back to groups
        </Link>
      </div>
    );
  }
  if (!group) {
    return <p className="text-sm" style={{ color: "var(--muted)" }}>Loading group...</p>;
  }

  return (
    <div className="space-y-10">
      <section data-reveal>
        <Link href="/groups" className="mono text-xs uppercase tracking-wider hover:opacity-70" style={{ color: "var(--muted)" }}>
          ← Groups
        </Link>
        <div className="flex items-baseline gap-4 flex-wrap mt-2">
          <h1 className="display text-5xl">{group.name.toUpperCase()}</h1>
          <button onClick={copyCode} className="chip mono text-xs px-3 py-1.5 tracking-[0.25em]" title="Copy the join code">
            {copied ? "COPIED ✓" : `CODE ${group.code}`}
          </button>
        </div>
        <div className="flex items-center gap-2 mt-3 flex-wrap">
          {members.map((m) => (
            <span key={m.id} className="mono text-[10px] uppercase tracking-wider px-2 py-1 border" style={{ borderColor: "var(--ink-line)", color: "var(--muted)" }}>
              {m.username ? `@${m.username}` : m.name}
            </span>
          ))}
          <button onClick={leave} className="mono text-[10px] uppercase tracking-wider ml-2 hover:opacity-70" style={{ color: "var(--bad)" }}>
            Leave group
          </button>
        </div>
      </section>

      {/* Add to the list */}
      <section data-reveal className="max-w-xl relative">
        <p className="mono text-xs uppercase tracking-[0.25em] mb-2" style={{ color: "var(--bulb)" }}>
          Add to the list
        </p>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search a film or series to add"
          className="field px-4"
        />
        {(results.length > 0 || searching) && (
          <div className="absolute z-20 inset-x-0 mt-1 panel divide-y" style={{ borderColor: "var(--ink-line)" }}>
            {searching && results.length === 0 && (
              <p className="text-xs p-3" style={{ color: "var(--muted)" }}>Searching...</p>
            )}
            {results.map((r) => (
              <div key={`${r.media_type}-${r.id}`} className="flex items-center gap-3 p-2" style={{ borderColor: "var(--ink-line)" }}>
                <div className="w-8 shrink-0 aspect-[2/3] overflow-hidden" style={{ background: "var(--ink)" }}>
                  {r.poster_path && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`https://image.tmdb.org/t/p/w92${r.poster_path}`} alt="" className="w-full h-full object-cover" />
                  )}
                </div>
                <span className="text-sm flex-1 truncate">
                  {r.title ?? r.name}{" "}
                  <span className="mono text-[10px]" style={{ color: "var(--muted)" }}>
                    {(r.release_date ?? r.first_air_date ?? "").slice(0, 4)}
                  </span>
                </span>
                <button onClick={() => addToList(r)} className="btn text-xs px-3 py-1">
                  + Add
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* The shared list */}
      <section data-reveal>
        <h2 className="display text-2xl mb-4">
          THE LIST{" "}
          <span className="mono text-sm align-middle" style={{ color: "var(--muted)" }}>
            {items.length}
          </span>
        </h2>
        {items.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--muted)" }}>
            Nothing here yet. Search above and start the pile.
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5 gap-y-8">
            {items.map((item) => (
              <div key={`${item.mediaType}-${item.tmdbId}`} className="flex flex-col">
                <Link href={`/title/${item.mediaType}/${item.tmdbId}`} className="poster aspect-[2/3]" title={item.title}>
                  {item.posterPath ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`https://image.tmdb.org/t/p/w342${item.posterPath}`}
                      alt={item.title}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="block p-2 text-[11px] leading-tight font-semibold">{item.title}</span>
                  )}
                </Link>
                <p className="text-sm font-semibold leading-tight line-clamp-1 mt-2">{item.title}</p>
                <div className="flex items-center justify-between mt-1">
                  <p className="mono text-[9px] uppercase tracking-wider line-clamp-1" style={{ color: "var(--bulb)" }}>
                    Added by {item.addedBy}
                  </p>
                  <button
                    onClick={() => removeItem(item)}
                    className="mono text-xs px-1 hover:opacity-70"
                    style={{ color: "var(--muted)" }}
                    title="Remove from the list"
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
