"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import BrandMark from "@/components/BrandMark";
import { useSearchParams } from "next/navigation";

function Reset() {
  const token = useSearchParams().get("token");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit() {
    if (pending) return;
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Those passwords do not match.");
      return;
    }
    setPending(true);
    setError("");
    const res = await fetch("/api/auth/reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, password }),
    });
    const d = await res.json().catch(() => ({}));
    setPending(false);
    if (res.ok) setDone(true);
    else setError(d.error ?? "Could not reset the password.");
  }

  return (
    <main className="relative z-10 min-h-screen flex items-center justify-center px-5 py-10">
      <div
        data-reveal
        className="w-full max-w-sm px-7 py-9 sm:px-9 r-2xl"
        style={{ background: "rgba(22,22,24,0.7)", WebkitBackdropFilter: "saturate(180%) blur(30px)", backdropFilter: "saturate(180%) blur(30px)", border: "1px solid var(--ink-line)" }}
      >
        <BrandMark className="mb-7" />

        {done ? (
          <>
            <h1 className="title-lg mt-5 mb-2" style={{ color: "var(--good)" }}>
              Password changed
            </h1>
            <p className="text-sm mb-6" style={{ color: "var(--muted)" }}>
              Your new password is set. Sign in with it now.
            </p>
            <Link href="/login" className="btn text-sm inline-block">
              Sign in
            </Link>
          </>
        ) : !token ? (
          <>
            <h1 className="title-lg mt-5 mb-2" style={{ color: "var(--bad)" }}>
              Link incomplete
            </h1>
            <p className="text-sm mb-6" style={{ color: "var(--muted)" }}>
              This reset link is missing its token. Request a fresh one.
            </p>
            <Link href="/forgot" className="btn text-sm inline-block">
              Request a new link
            </Link>
          </>
        ) : (
          <>
            <p className="text-sm mb-8" style={{ color: "var(--muted)" }}>
              Choose a new password for your account.
            </p>
            <label className="block text-[13px] font-medium mb-1.5 ml-0.5" style={{ color: "var(--muted)" }}>
              New password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
              className="field mb-4"
            />
            <label className="block text-[13px] font-medium mb-1.5 ml-0.5" style={{ color: "var(--muted)" }}>
              Confirm it
            </label>
            <input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submit()}
              className="field"
            />
            <p className="text-xs mt-2" style={{ color: "var(--muted)" }}>
              At least 8 characters.
            </p>
            {error && (
              <p className="text-sm mt-3" style={{ color: "var(--bad)" }}>
                {error}
              </p>
            )}
            <button onClick={submit} disabled={pending} className="btn w-full py-2.5 mt-5">
              {pending ? "Saving..." : "Set new password"}
            </button>
          </>
        )}
      </div>
    </main>
  );
}

export default function ResetPage() {
  return (
    <Suspense fallback={null}>
      <Reset />
    </Suspense>
  );
}
