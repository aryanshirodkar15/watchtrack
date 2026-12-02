"use client";

import { useEffect, useState } from "react";
import { signOut } from "next-auth/react";

export default function ProfilePage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [savedUsername, setSavedUsername] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  // Account deletion: armed by a first click, then gated on typing the
  // username back, because there is no undo for this one.
  const [armed, setArmed] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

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

  async function deleteAccount() {
    if (deleting) return;
    setDeleting(true);
    setDeleteError("");
    const res = await fetch("/api/account", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirmUsername: confirmText }),
    });
    if (res.ok) {
      // Gone: end the session rather than leave a token for a dead account.
      await signOut({ callbackUrl: "/" });
      return;
    }
    const data = await res.json().catch(() => ({}));
    setDeleting(false);
    setDeleteError(data.error ?? "Could not delete the account.");
  }

  if (loading) {
    return <p className="text-sm" style={{ color: "var(--muted)" }}>Loading profile...</p>;
  }

  return (
    <div className="space-y-10 max-w-lg">
      <div>
        <h1 className="title-lg mb-2">Profile</h1>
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
          You haven&apos;t picked a username yet. Set one below so friends can add you.
        </p>
      )}

      <section data-reveal className="frame panel p-6 space-y-5">
        <div>
          <p className="eyebrow mb-1" style={{ color: "var(--muted)" }}>
            Name
          </p>
          <p className="text-sm">{name}</p>
        </div>
        <div>
          <p className="eyebrow mb-1" style={{ color: "var(--muted)" }}>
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

      <section data-reveal className="p-6 space-y-3 r-xl" style={{ border: "1px solid color-mix(in srgb, var(--bad) 55%, transparent)", background: "color-mix(in srgb, var(--bad) 6%, transparent)" }}>
        <h2 className="title-md" style={{ color: "var(--bad)" }}>
          Delete my account
        </h2>

        {!armed ? (
          <>
            <p className="text-sm" style={{ color: "var(--muted)" }}>
              This erases your account and everything in it, for good. There is no undo and no
              backup to restore from.
            </p>
            <button
              onClick={() => {
                setArmed(true);
                setDeleteError("");
                setConfirmText("");
              }}
              className="chip text-xs px-4 py-2"
              style={{ borderColor: "var(--bad)", color: "var(--bad)" }}
            >
              Delete my account
            </button>
          </>
        ) : (
          <>
            <p className="text-sm">Deleting your account removes, permanently:</p>
            <ul className="text-sm space-y-1" style={{ color: "var(--muted)" }}>
              <li>
                <span style={{ color: "var(--bad)" }}>·</span> Your whole library, every rating,
                and all your episode progress
              </li>
              <li>
                <span style={{ color: "var(--bad)" }}>·</span> Your hours, and the stats built from
                them
              </li>
              <li>
                <span style={{ color: "var(--bad)" }}>·</span> Your friendships, and anything
                you have sent or been sent
              </li>
              <li>
                <span style={{ color: "var(--bad)" }}>·</span> What you added to shared group
                lists
              </li>
            </ul>
            <p className="text-sm pt-1">
              Type <span className="mono font-semibold" style={{ color: "var(--bad)" }}>{savedUsername}</span>{" "}
              to confirm.
            </p>
            <input
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder={savedUsername ?? "your username"}
              autoComplete="off"
              className="field mono"
              style={{ background: "var(--ink)" }}
            />
            {deleteError && (
              <p className="text-xs" style={{ color: "var(--bad)" }}>
                {deleteError}
              </p>
            )}
            <div className="flex gap-2 pt-1">
              <button
                onClick={deleteAccount}
                disabled={deleting || confirmText.trim().toLowerCase() !== (savedUsername ?? "").toLowerCase()}
                className="btn text-sm py-2 disabled:opacity-40"
                style={{ background: "var(--bad)", borderColor: "var(--bad)", color: "var(--paper)" }}
              >
                {deleting ? "Deleting..." : "Delete forever"}
              </button>
              <button
                onClick={() => {
                  setArmed(false);
                  setConfirmText("");
                  setDeleteError("");
                }}
                className="chip text-sm px-4 py-2"
              >
                Cancel
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
