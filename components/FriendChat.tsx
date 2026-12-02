"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Icon from "@/components/Icon";
import { useLiveUpdates } from "@/components/LiveUpdates";
import StampPicker from "@/components/StampPicker";

type Message = {
  id: string;
  fromUser: string;
  toUser: string;
  body: string;
  mediaType: "movie" | "tv" | null;
  tmdbId: number | null;
  title: string | null;
  posterPath: string | null;
  stamp: string | null;
  createdAt: string | null;
};

type Attachment = {
  mediaType: "movie" | "tv";
  tmdbId: number;
  title: string;
  posterPath: string | null;
};

type SearchResult = {
  id: number;
  media_type: string;
  title?: string;
  name?: string;
  poster_path: string | null;
};

function timeLabel(ts: string | null): string {
  if (!ts) return "";
  const d = new Date(ts.includes("T") ? ts : ts.replace(" ", "T") + "Z");
  if (Number.isNaN(d.getTime())) return "";
  const days = (Date.now() - d.getTime()) / 86400000;
  if (days < 1) return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

// The thread between you and one friend. Notes, or a title with a
// timestamp into it: "the scene at S2 E5 12:34".
export default function FriendChat({
  friendId,
  friendName,
}: {
  friendId: string;
  friendName: string;
}) {
  const [thread, setThread] = useState<Message[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [text, setText] = useState("");
  const [stamp, setStamp] = useState("");
  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const [attaching, setAttaching] = useState(false);
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  // null while we check; false gates the chat behind the terms popup; true
  // opens it. New accounts accept at sign-up, so only older ones see the gate.
  const [accepted, setAccepted] = useState<boolean | null>(null);
  const [accepting, setAccepting] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const firstLoad = useRef(true);
  const { refresh } = useLiveUpdates();

  // Find out if this user has accepted the terms before touching the thread.
  useEffect(() => {
    let alive = true;
    fetch("/api/terms")
      .then((r) => r.json())
      .then((d) => alive && setAccepted(!!d.accepted))
      .catch(() => alive && setAccepted(false));
    return () => {
      alive = false;
    };
  }, []);

  async function acceptTerms() {
    if (accepting) return;
    setAccepting(true);
    try {
      const res = await fetch("/api/terms", { method: "POST" });
      if (res.ok) setAccepted(true);
    } catch {
    } finally {
      setAccepting(false);
    }
  }

  const load = useCallback(async ({ pollingTick = false } = {}) => {
    // The recurring tick skips hidden tabs, but the first load on mount runs
    // regardless: a thread opened in a background tab should be filled in and
    // ready the moment it is looked at, not blank for up to a poll interval.
    if (pollingTick && document.visibilityState !== "visible") return;
    try {
      const res = await fetch(`/api/messages?with=${friendId}`);
      if (!res.ok) return;
      const d = await res.json();
      setThread((prev) => {
        const next: Message[] = d.messages ?? [];
        // Skip the re-render (and the scroll jump) when nothing changed.
        return next.length === prev.length && next[next.length - 1]?.id === prev[prev.length - 1]?.id
          ? prev
          : next;
      });
      setLoaded(true);
      // Opening the thread marked their messages read; retire the badge.
      refresh();
    } catch {}
  }, [friendId, refresh]);

  // Poll the open thread on the same visible-only cadence as the badges, but
  // only once the terms are accepted: a gated user never loads any messages.
  useEffect(() => {
    if (accepted !== true) return;
    load();
    const timer = setInterval(() => load({ pollingTick: true }), 15000);
    const onVisible = () => {
      if (document.visibilityState === "visible") load({ pollingTick: true });
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load, accepted]);

  useEffect(() => {
    if (thread.length === 0) return;
    endRef.current?.scrollIntoView({
      behavior: firstLoad.current ? "instant" : "smooth",
      block: "nearest",
    });
    firstLoad.current = false;
  }, [thread]);

  // Debounced title search for the attach flow.
  useEffect(() => {
    if (!attaching || search.trim().length < 2) {
      setResults([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/tmdb/search?q=${encodeURIComponent(search.trim())}`);
        const d = await res.json();
        setResults(
          (d.results ?? [])
            .filter((r: SearchResult) => r.media_type === "movie" || r.media_type === "tv")
            .slice(0, 5)
        );
      } catch {}
    }, 350);
    return () => clearTimeout(t);
  }, [search, attaching]);

  async function send() {
    if (sending) return;
    const body = text.trim();
    if (!body && !attachment) return;
    setSending(true);
    setError("");
    const res = await fetch("/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        to: friendId,
        body,
        attachment: attachment
          ? { ...attachment, stamp: stamp.trim() || undefined }
          : undefined,
      }),
    });
    const d = await res.json().catch(() => ({}));
    setSending(false);
    if (!res.ok) {
      setError(d.error ?? "Could not send.");
      return;
    }
    setThread((prev) => [...prev, d.message]);
    setText("");
    setStamp("");
    setAttachment(null);
    setAttaching(false);
    setSearch("");
  }

  return (
    <section data-reveal className="time-panel glass-lite overflow-hidden">
      <div className="px-5 sm:px-6 pt-5 pb-3">
        <h2 className="title-md">Chat</h2>
        <p className="text-[14px] mt-1" style={{ color: "var(--muted)" }}>
          Only you and {friendName.split(" ")[0]} can read this. Attach a title and point at
          the exact minute.
        </p>
        <p className="text-[12px] mt-1.5" style={{ color: "var(--faint)" }}>
          Messages are between you two. The developer does not monitor them and is not responsible
          for what is sent. See the{" "}
          <Link href="/terms" className="underline">
            terms
          </Link>
          .
        </p>
      </div>

      {accepted !== true ? (
        <div className="px-5 pb-6 pt-1">
          {accepted === null ? (
            <p className="text-sm py-8 text-center" style={{ color: "var(--muted)" }}>
              Loading...
            </p>
          ) : (
            // The gate: an older account has not accepted the terms, so the
            // thread and the input stay out of reach until they do.
            <div className="p-5 text-center r-lg" style={{ background: "var(--fill)" }}>
              <p className="text-[15px] font-semibold mb-2">Before you chat</p>
              <p className="text-sm leading-relaxed mb-1.5" style={{ color: "var(--paper)" }}>
                Chat is private between you and your friends. The developer does not monitor
                messages and is not responsible for what people send. You are responsible for what
                you post.
              </p>
              <p className="text-xs mb-5" style={{ color: "var(--muted)" }}>
                Accept the{" "}
                <Link href="/terms" className="underline" style={{ color: "var(--paper)" }}>
                  terms
                </Link>{" "}
                to start chatting.
              </p>
              <button
                onClick={acceptTerms}
                disabled={accepting}
                className="btn disabled:opacity-50"
              >
                {accepting ? "..." : "I agree, open chat"}
              </button>
            </div>
          )}
        </div>
      ) : (
        <>
      <div className="px-5 sm:px-6 max-h-96 overflow-y-auto space-y-2.5 pb-3">
        {loaded && thread.length === 0 && (
          <p className="text-sm py-6 text-center" style={{ color: "var(--muted)" }}>
            No messages yet. Send the first one.
          </p>
        )}
        {thread.map((m) => {
          const mine = m.fromUser !== friendId;
          return (
            <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div
                className="chat-bubble max-w-[85%] sm:max-w-[70%] px-3.5 py-2.5"
                data-mine={mine}
              >
                {m.tmdbId && m.mediaType && (
                  <Link
                    href={`/title/${m.mediaType}/${m.tmdbId}`}
                    className="flex gap-2.5 items-center mb-1.5 group"
                  >
                    <span className="poster w-9 shrink-0 aspect-[2/3] block r-xs">
                      {m.posterPath && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={`https://image.tmdb.org/t/p/w92${m.posterPath}`}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[13px] font-semibold truncate group-hover:underline">
                        {m.title}
                      </span>
                      {m.stamp && (
                        <span className="stamp-pill mt-1">
                          <Icon name="play" size={9} filled /> {m.stamp}
                        </span>
                      )}
                    </span>
                  </Link>
                )}
                {m.body && <p className="text-[15px] leading-snug whitespace-pre-wrap break-words">{m.body}</p>}
                <p className="text-[11px] mt-1 text-right tnum" style={{ color: "var(--faint)" }}>
                  {timeLabel(m.createdAt)}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      <div className="px-5 sm:px-6 pb-5 pt-3 space-y-2.5" style={{ boxShadow: "inset 0 1px 0 rgba(255,255,255,0.07)" }}>
        {attachment ? (
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="glass-lite r-pill text-[13px] font-medium pl-3 pr-1.5 h-8 inline-flex items-center gap-1.5">
                {attachment.title}
                <button
                  onClick={() => {
                    setAttachment(null);
                    setStamp("");
                  }}
                  aria-label="Remove attached title"
                  className="w-6 h-6 r-pill flex items-center justify-center"
                  style={{ color: "var(--muted)" }}
                >
                  <Icon name="x" size={12} strokeWidth={2.6} />
                </button>
              </span>
              {stamp && (
                <span className="stamp-pill">
                  <Icon name="play" size={9} filled /> {stamp}
                </span>
              )}
            </div>
            {/* Season/episode dropdowns for a series, then the time rotor.
                Remounted per title so its pickers reset to that show. */}
            <StampPicker
              key={`${attachment.mediaType}-${attachment.tmdbId}`}
              mediaType={attachment.mediaType}
              tmdbId={attachment.tmdbId}
              onChange={setStamp}
            />
          </div>
        ) : attaching ? (
          <div>
            <div className="flex items-center gap-2">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search a film or series to attach"
                className="field h-10 text-[15px] flex-1"
                autoFocus
              />
              <button
                onClick={() => {
                  setAttaching(false);
                  setSearch("");
                }}
                className="glass-btn glass-lite px-4"
              >
                Cancel
              </button>
            </div>
            {results.length > 0 && (
              <div className="lib-matches glass-lite mt-2">
                {results.map((r) => (
                  <button
                    key={`${r.media_type}-${r.id}`}
                    onClick={() => {
                      setAttachment({
                        mediaType: r.media_type as "movie" | "tv",
                        tmdbId: r.id,
                        title: r.title ?? r.name ?? "",
                        posterPath: r.poster_path,
                      });
                      setAttaching(false);
                      setSearch("");
                    }}
                    className="lib-match text-left text-[14px]"
                  >
                    <span className="poster w-7 shrink-0 aspect-[2/3] r-xs">
                      {r.poster_path && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={`https://image.tmdb.org/t/p/w92${r.poster_path}`}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      )}
                    </span>
                    <span className="truncate">{r.title ?? r.name}</span>
                    <span className="text-[12px] ml-auto shrink-0" style={{ color: "var(--muted)" }}>
                      {r.media_type === "movie" ? "Film" : "Series"}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <button onClick={() => setAttaching(true)} className="glass-btn glass-lite px-4">
            <Icon name="plus" size={15} strokeWidth={2.4} /> Attach a title
          </button>
        )}

        <div className="flex gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send()}
            maxLength={1000}
            placeholder="Write a note..."
            className="field h-11 r-pill px-4 flex-1"
            aria-label={`Message ${friendName}`}
          />
          <button
            onClick={send}
            disabled={sending || (!text.trim() && !attachment)}
            className="icon-btn w-11 h-11 disabled:opacity-40"
            aria-label="Send"
            style={{ color: "var(--bulb)" }}
          >
            <Icon name="send" size={18} strokeWidth={2.2} />
          </button>
        </div>
        {error && (
          <p className="text-xs" style={{ color: "var(--bad)" }}>
            {error}
          </p>
        )}
      </div>
        </>
      )}
    </section>
  );
}
