"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Icon from "@/components/Icon";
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
  // Which friend card is asking "are you sure", and which is mid-removal.
  const [confirming, setConfirming] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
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

  // Unfriend, after the card's confirm step.
  async function unfriend(id: string) {
    setRemoving(id);
    const person = friends.find((f) => f.id === id);
    await fetch(`/api/friends/${id}`, { method: "DELETE" });
    setRemoving(null);
    setConfirming(null);
    setMessage({
      text: `Removed ${person?.name ?? "that friend"} from your friends.`,
      ok: true,
    });
    load();
  }

  return (
    <div className="space-y-12">
      <div className="pt-2 sm:pt-6">
        <h1 className="title-lg mb-2">Friends</h1>
        <p className="text-[15px]" style={{ color: "var(--muted)" }}>
          Add friends by username, browse their libraries, and see how your tastes blend.
        </p>
      </div>

      <section data-reveal className="time-panel glass-lite p-5 sm:p-6 max-w-lg">
        <h2 className="text-[17px] font-semibold mb-3">Add a friend</h2>
        <div className="flex gap-2">
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && sendRequest()}
            placeholder="@username"
            className="field h-11 r-pill px-4"
          />
          <button onClick={sendRequest} disabled={sending} className="btn shrink-0">
            Send
          </button>
        </div>
        <p className="text-[13px] mt-2.5" style={{ color: "var(--muted)" }}>
          Ask your friend for their username, it&apos;s on their Profile page.
        </p>
        {message && (
          <p className="text-[13px] mt-2" style={{ color: message.ok ? "var(--good)" : "var(--bad)" }}>
            {message.text}
          </p>
        )}
      </section>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton h-[88px] r-xl" />
          ))}
        </div>
      ) : (
        <>
          {incoming.length > 0 && (
            <section data-reveal>
              <h2 className="title-md mb-4">
                Requests{" "}
                <span className="text-[15px] tnum align-middle" style={{ color: "var(--bulb)" }}>
                  {incoming.length}
                </span>
              </h2>
              <div className="space-y-2 max-w-lg">
                {incoming.map((p) => (
                  <div key={p.id} className="friend-row glass-lite">
                    <span className="friend-avatar glass-lite" aria-hidden>{p.name.slice(0, 1).toUpperCase()}</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-[15px] truncate">{p.name}</p>
                      <p className="text-[13px] truncate" style={{ color: "var(--muted)" }}>
                        {p.username ? `@${p.username}` : "no username yet"}
                      </p>
                    </div>
                    <button onClick={() => respond(p.id, "accept")} className="btn h-9 px-4 text-[14px]">
                      Accept
                    </button>
                    <button onClick={() => respond(p.id, "decline")} className="glass-btn glass-lite px-4">
                      Decline
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section data-reveal>
            <h2 className="title-md mb-4">
              Your friends{" "}
              <span className="text-[15px] tnum align-middle" style={{ color: "var(--faint)" }}>
                {friends.length}
              </span>
            </h2>
            {friends.length === 0 ? (
              <p className="text-[15px] max-w-lg" style={{ color: "var(--muted)" }}>
                No friends yet. Ask a friend for their username (it&apos;s on their Profile page),
                send a request above, and once they accept you can browse each other&apos;s
                watch history.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {friends.map((p) =>
                  confirming === p.id ? (
                    // Confirm step, in place of the card so nothing shifts.
                    <div key={p.id} className="friend-card glass-lite flex flex-col">
                      <p className="text-[15px]">
                        Unfriend <span className="font-semibold">{p.name}</span>?
                      </p>
                      <p className="text-[13px] mt-1.5" style={{ color: "var(--muted)" }}>
                        You will both lose access to each other&apos;s library and blend. You can
                        send a request again later.
                      </p>
                      <div className="flex gap-2 mt-auto pt-3">
                        <button
                          onClick={() => unfriend(p.id)}
                          disabled={removing === p.id}
                          className="btn h-9 px-4 text-[14px] disabled:opacity-50"
                          style={{ background: "var(--bad)", borderColor: "var(--bad)", color: "var(--paper)" }}
                        >
                          {removing === p.id ? "Removing..." : "Unfriend"}
                        </button>
                        <button
                          onClick={() => setConfirming(null)}
                          className="glass-btn glass-lite px-4"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div key={p.id} className="friend-card glass-lite">
                      <Link href={`/friends/${p.id}`} className="flex items-center gap-3 pr-8">
                        <span className="friend-avatar glass-lite" aria-hidden>
                          {p.name.slice(0, 1).toUpperCase()}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[16px] font-semibold truncate">{p.name}</span>
                          <span className="block text-[13px] truncate" style={{ color: "var(--muted)" }}>
                            {p.username ? `@${p.username}` : "no username yet"}
                          </span>
                        </span>
                      </Link>
                      <Link
                        href={`/friends/${p.id}`}
                        className="mt-3 inline-flex items-center gap-0.5 text-[14px] font-medium"
                        style={{ color: "var(--bulb)" }}
                      >
                        Profile and blend <Icon name="chevron-right" size={15} strokeWidth={2.4} />
                      </Link>
                      <button
                        onClick={() => setConfirming(p.id)}
                        className="icon-btn absolute top-3 right-3 w-8 h-8"
                        style={{ color: "var(--muted)" }}
                        title={`Unfriend ${p.name}`}
                        aria-label={`Unfriend ${p.name}`}
                      >
                        <Icon name="x" size={13} strokeWidth={2.4} />
                      </button>
                    </div>
                  )
                )}
              </div>
            )}
          </section>

          {outgoing.length > 0 && (
            <section data-reveal>
              <h2 className="title-md mb-4">Sent</h2>
              <div className="space-y-2 max-w-lg">
                {outgoing.map((p) => (
                  <div key={p.id} className="friend-row glass-lite">
                    <span className="friend-avatar glass-lite" aria-hidden>{p.name.slice(0, 1).toUpperCase()}</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-[15px] truncate">{p.name}</p>
                      <p className="text-[13px] truncate" style={{ color: "var(--muted)" }}>
                        {p.username ? `@${p.username}` : "no username yet"}
                      </p>
                    </div>
                    <span className="text-[13px] font-medium" style={{ color: "var(--muted)" }}>
                      Pending
                    </span>
                    <button onClick={() => remove(p.id)} className="glass-btn glass-lite px-4">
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
