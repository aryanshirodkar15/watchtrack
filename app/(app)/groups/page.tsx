"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Group = { id: string; name: string; code: string; memberCount: number };

export default function GroupsPage() {
  const [groupList, setGroupList] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  function load() {
    fetch("/api/groups")
      .then((r) => r.json())
      .then((d) => {
        setGroupList(d.groups ?? []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }
  useEffect(load, []);

  async function create() {
    if (!name.trim() || busy) return;
    setBusy(true);
    setMessage(null);
    const res = await fetch("/api/groups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.ok) {
      setMessage({ text: `Created "${data.name}" — share code ${data.code}.`, ok: true });
      setName("");
      load();
    } else {
      setMessage({ text: data.error ?? "Could not create the group.", ok: false });
    }
  }

  async function join() {
    if (!code.trim() || busy) return;
    setBusy(true);
    setMessage(null);
    const res = await fetch("/api/groups/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.ok) {
      setMessage({ text: `Joined "${data.name}".`, ok: true });
      setCode("");
      load();
    } else {
      setMessage({ text: data.error ?? "Could not join.", ok: false });
    }
  }

  return (
    <div className="space-y-12">
      <div>
        <h1 className="display text-4xl mb-2">GROUPS</h1>
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          A shared list for your movie nights. Make one, share the code, and everyone adds
          and prunes together.
        </p>
      </div>

      <div className="grid sm:grid-cols-2 gap-4 max-w-2xl">
        <section data-reveal className="frame panel p-5">
          <p className="mono text-xs uppercase tracking-[0.25em] mb-3" style={{ color: "var(--bulb)" }}>
            Create a group
          </p>
          <div className="flex gap-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && create()}
              placeholder="Friday movie night"
              className="field"
              style={{ background: "var(--ink)" }}
            />
            <button onClick={create} disabled={busy} className="btn text-sm py-2 shrink-0">
              Create
            </button>
          </div>
        </section>

        <section data-reveal className="panel p-5">
          <p className="mono text-xs uppercase tracking-[0.25em] mb-3" style={{ color: "var(--muted)" }}>
            Join with a code
          </p>
          <div className="flex gap-2">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              onKeyDown={(e) => e.key === "Enter" && join()}
              placeholder="K7M2QX"
              maxLength={6}
              className="field mono tracking-[0.3em] uppercase"
              style={{ background: "var(--ink)" }}
            />
            <button onClick={join} disabled={busy} className="btn-ghost text-sm py-2 shrink-0">
              Join
            </button>
          </div>
        </section>
      </div>

      {message && (
        <p className="text-sm -mt-6" style={{ color: message.ok ? "var(--good)" : "var(--bad)" }}>
          {message.text}
        </p>
      )}

      <section data-reveal>
        <h2 className="display text-2xl mb-4">
          YOUR GROUPS{" "}
          <span className="mono text-sm align-middle" style={{ color: "var(--muted)" }}>
            {groupList.length}
          </span>
        </h2>
        {loading ? (
          <p className="text-sm" style={{ color: "var(--muted)" }}>Loading...</p>
        ) : groupList.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--muted)" }}>
            No groups yet — create one above and send your people the code.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {groupList.map((g) => (
              <Link key={g.id} href={`/groups/${g.id}`} className="panel frame p-4 block hover:opacity-90">
                <p className="display text-xl truncate">{g.name.toUpperCase()}</p>
                <p className="mono text-xs mt-1" style={{ color: "var(--muted)" }}>
                  {g.memberCount} {g.memberCount === 1 ? "member" : "members"} · code{" "}
                  <span style={{ color: "var(--bulb)" }}>{g.code}</span>
                </p>
                <p className="mono text-[10px] uppercase tracking-wider mt-3" style={{ color: "var(--bulb)" }}>
                  Open the list →
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
