"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLiveUpdates } from "@/components/LiveUpdates";

type Person = { id: string; name: string; username: string | null };

export default function FriendsPage() {
  const [friends, setFriends] = useState<Person[]>([]);
  const [incoming, setIncoming] = useState<Person[]>([]);
  const [outgoing, setOutgoing] = useState<Person[]>([]);
  const [username, setUsername] = useState("");
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const { updates, refresh } = useLiveUpdates();

  function load() {
    fetch("/api/friends")
      .then((r) => r.json())
      .then((d) => {
        setFriends(d.friends ?? []);
        setIncoming(d.incoming ?? []);
        setOutgoing(d.outgoing ?? []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }
  // Reload when the live poller notices the pending-request count move, so
  // a request landing shows up without a manual refresh.
  useEffect(load, [updates.friendRequests]);

  async function sendRequest() {
    if (!username.trim() || sending) return;
    setSending(true);
    setMessage(null);
    const res = await fetch("/api/friends", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username }),
    });
    const data = await res.json().catch(() => ({}));
    setSending(false);
    if (res.ok) {
      setMessage({ text: `Request sent to ${data.name}.`, ok: true });
      setUsername("");
      load();
    } else {
      setMessage({ text: data.error ?? "Could not send the request.", ok: false });
    }
  }

  async function respond(id: string, action: "accept" | "decline") {
    await fetch(`/api/friends/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    load();
    refresh();
  }

  async function remove(id: string) {
    await fetch(`/api/friends/${id}`, { method: "DELETE" });
    load();
  }

  return (
    <div className="space-y-12">
      <div>
        <h1 className="display text-4xl mb-2">FRIENDS</h1>
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          Add friends by username, browse their libraries, and see how your tastes blend.
        </p>
      </div>

      <section data-reveal className="frame panel p-5 max-w-lg">
        <p className="mono text-xs uppercase tracking-[0.25em] mb-3" style={{ color: "var(--bulb)" }}>
          Add a friend
        </p>
        <div className="flex gap-2">
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && sendRequest()}
            placeholder="@username"
            className="field"
            style={{ background: "var(--ink)" }}
          />
          <button onClick={sendRequest} disabled={sending} className="btn text-sm py-2 shrink-0">
            Send
          </button>
        </div>
        <p className="text-xs mt-2" style={{ color: "var(--muted)" }}>
          Ask your friend for their username, it&apos;s on their Profile page.
        </p>
        {message && (
          <p className="text-xs mt-2" style={{ color: message.ok ? "var(--good)" : "var(--bad)" }}>
            {message.text}
          </p>
        )}
      </section>

      {loading ? (
        <p className="text-sm" style={{ color: "var(--muted)" }}>Loading...</p>
      ) : (
        <>
          {incoming.length > 0 && (
            <section data-reveal>
              <h2 className="display text-2xl mb-4">
                REQUESTS{" "}
                <span className="mono text-sm align-middle" style={{ color: "var(--bulb)" }}>
                  {incoming.length}
                </span>
              </h2>
              <div className="space-y-2 max-w-lg">
                {incoming.map((p) => (
                  <div key={p.id} className="panel flex items-center gap-3 p-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-sm truncate">{p.name}</p>
                      <p className="mono text-xs truncate" style={{ color: "var(--muted)" }}>
                        {p.username ? `@${p.username}` : "no username yet"}
                      </p>
                    </div>
                    <button onClick={() => respond(p.id, "accept")} className="btn text-xs py-1.5 px-3">
                      Accept
                    </button>
                    <button onClick={() => respond(p.id, "decline")} className="chip text-xs py-1.5 px-3">
                      Decline
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section data-reveal>
            <h2 className="display text-2xl mb-4">
              YOUR FRIENDS{" "}
              <span className="mono text-sm align-middle" style={{ color: "var(--muted)" }}>
                {friends.length}
              </span>
            </h2>
            {friends.length === 0 ? (
              <p className="text-sm" style={{ color: "var(--muted)" }}>
                No friends yet. Ask a friend for their username (it&apos;s on their Profile page),
                send a request above, and once they accept you can browse each other&apos;s
                watch history.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {friends.map((p) => (
                  <Link
                    key={p.id}
                    href={`/friends/${p.id}`}
                    className="panel frame p-4 block hover:opacity-90"
                  >
                    <p className="display text-xl truncate">{p.name.toUpperCase()}</p>
                    <p className="mono text-xs truncate mt-1" style={{ color: "var(--muted)" }}>
                      {p.username ? `@${p.username}` : "no username yet"}
                    </p>
                    <p className="mono text-[10px] uppercase tracking-wider mt-3" style={{ color: "var(--bulb)" }}>
                      View profile & blend →
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {outgoing.length > 0 && (
            <section data-reveal>
              <h2 className="display text-2xl mb-4">SENT</h2>
              <div className="space-y-2 max-w-lg">
                {outgoing.map((p) => (
                  <div key={p.id} className="panel flex items-center gap-3 p-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-sm truncate">{p.name}</p>
                      <p className="mono text-xs truncate" style={{ color: "var(--muted)" }}>
                        {p.username ? `@${p.username}` : "no username yet"}
                      </p>
                    </div>
                    <span className="mono text-[10px] uppercase tracking-wider" style={{ color: "var(--muted)" }}>
                      Pending
                    </span>
                    <button onClick={() => remove(p.id)} className="chip text-xs py-1.5 px-3">
                      Cancel
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
