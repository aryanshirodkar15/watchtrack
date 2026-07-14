"use client";

import { useEffect, useState } from "react";

type Friend = { id: string; name: string; username: string | null };

// "Recommend this to a friend" control on the title page.
export default function SendToFriend({
  tmdbId,
  mediaType,
}: {
  tmdbId: number;
  mediaType: "movie" | "tv";
}) {
  const [friends, setFriends] = useState<Friend[]>([]);
  const [sent, setSent] = useState<Record<string, boolean>>({});
  const [sending, setSending] = useState(false);
  const [selected, setSelected] = useState("");

  useEffect(() => {
    fetch("/api/friends")
      .then((r) => r.json())
      .then((d) => setFriends(d.friends ?? []))
      .catch(() => {});
  }, []);

  if (friends.length === 0) return null;

  async function send() {
    if (!selected || sending || sent[selected]) return;
    setSending(true);
    const res = await fetch("/api/friend-recs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ toUserId: selected, mediaType, tmdbId }),
    });
    setSending(false);
    if (res.ok) setSent((prev) => ({ ...prev, [selected]: true }));
  }

  const selectedSent = selected && sent[selected];

  return (
    <div className="mt-5 flex items-center gap-2 flex-wrap">
      <span className="mono text-[10px] uppercase tracking-wider" style={{ color: "var(--muted)" }}>
        Recommend to
      </span>
      <select
        value={selected}
        onChange={(e) => setSelected(e.target.value)}
        className="field text-xs py-1.5 w-44"
        style={{ background: "var(--ink)" }}
      >
        <option value="">Pick a friend</option>
        {friends.map((f) => (
          <option key={f.id} value={f.id}>
            {f.username ? `@${f.username}` : f.name}
          </option>
        ))}
      </select>
      <button
        onClick={send}
        disabled={!selected || sending || !!selectedSent}
        className="chip text-xs px-3 py-1.5 disabled:opacity-50"
      >
        {selectedSent ? "✓ Sent" : sending ? "Sending..." : "Send"}
      </button>
    </div>
  );
}
