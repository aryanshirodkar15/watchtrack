"use client";

import { useEffect, useState } from "react";

export default function ProfilePage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [savedUsername, setSavedUsername] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/profile")
      .then((r) => r.json())
      .then((d) => {
        setName(d.name ?? "");
        setEmail(d.email ?? "");
        setUsername(d.username ?? "");
        setSavedUsername(d.username ?? null);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  async function save() {
    if (saving) return;
    setSaving(true);
    setMessage(null);
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username }),
    });
    const data = await res.json().catch(() => ({}));
    setSaving(false);
    if (res.ok) {
      setSavedUsername(data.username);
      setUsername(data.username);
      setMessage({ text: "Username saved.", ok: true });
    } else {
      setMessage({ text: data.error ?? "Could not save.", ok: false });
    }
  }

  if (loading) {
    return <p className="text-sm" style={{ color: "var(--muted)" }}>Loading profile...</p>;
  }

  return (
    <div className="space-y-10 max-w-lg">
      <div>
        <h1 className="display text-4xl mb-2">PROFILE</h1>
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          Your username is the unique handle friends use to find you.
        </p>
      </div>

      {!savedUsername && (
        <p
          data-reveal
          className="text-sm p-4 border"
          style={{ borderColor: "var(--bulb-dim)", background: "var(--ink-raised)", color: "var(--bulb)" }}
        >
          You haven&apos;t picked a username yet — set one below so friends can add you.
        </p>
      )}

      <section data-reveal className="frame panel p-6 space-y-5">
        <div>
          <p className="mono text-xs uppercase tracking-widest mb-1" style={{ color: "var(--muted)" }}>
            Name
          </p>
          <p className="text-sm">{name}</p>
        </div>
        <div>
          <p className="mono text-xs uppercase tracking-widest mb-1" style={{ color: "var(--muted)" }}>
            Email
          </p>
          <p className="text-sm">{email}</p>
        </div>
        <div>
          <label className="block mono text-xs uppercase tracking-widest mb-2" style={{ color: "var(--muted)" }}>
            Username
          </label>
          <div className="flex gap-2">
            <div className="field flex items-center gap-1 px-3" style={{ background: "var(--ink)" }}>
              <span style={{ color: "var(--muted)" }}>@</span>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && save()}
                placeholder="moviebuff_42"
                className="flex-1 bg-transparent text-sm outline-none min-w-0"
              />
            </div>
            <button onClick={save} disabled={saving} className="btn text-sm py-2 shrink-0">
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
          <p className="text-xs mt-2" style={{ color: "var(--muted)" }}>
            3-20 characters: lowercase letters, numbers, underscores. Must be unique.
          </p>
          {message && (
            <p className="text-xs mt-2" style={{ color: message.ok ? "var(--good)" : "var(--bad)" }}>
              {message.text}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
