"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import BrandMark from "@/components/BrandMark";
import { useSearchParams } from "next/navigation";

type State =
  | { name: "working" }
  | { name: "done"; email: string }
  | { name: "failed"; error: string };

function Verify() {
  const token = useSearchParams().get("token");
  const [state, setState] = useState<State>({ name: "working" });
  const [resendEmail, setResendEmail] = useState("");
  const [resendNote, setResendNote] = useState("");
  const [resending, setResending] = useState(false);
  // React runs effects twice in development; without this the token gets
  // spent by the first pass and the second reports it invalid.
  const claimed = useRef(false);

  useEffect(() => {
    if (!token) {
      setState({ name: "failed", error: "That link is missing its token." });
      return;
    }
    if (claimed.current) return;
    claimed.current = true;

    fetch("/api/auth/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? "Could not confirm this link.");
        setState({ name: "done", email: d.email });
      })
      .catch((e) => setState({ name: "failed", error: e.message }));
  }, [token]);

  async function resend() {
    if (!resendEmail.trim() || resending) return;
    setResending(true);
    setResendNote("");
    const res = await fetch("/api/auth/verify", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: resendEmail }),
    });
    const d = await res.json().catch(() => ({}));
    setResending(false);
    setResendNote(d.message ?? d.error ?? "Could not send a new link.");
  }

  return (
    <main className="relative z-10 min-h-screen flex items-center justify-center px-5 py-10">
      <div
        data-reveal
        className="w-full max-w-sm px-7 py-9 sm:px-9 r-2xl"
        style={{ background: "rgba(22,22,24,0.7)", WebkitBackdropFilter: "saturate(180%) blur(30px)", backdropFilter: "saturate(180%) blur(30px)", border: "1px solid var(--ink-line)" }}
      >
        <BrandMark className="mb-8" />

        {state.name === "working" && (
          <p className="text-sm" style={{ color: "var(--muted)" }}>
            Confirming your email...
          </p>
        )}

        {state.name === "done" && (
          <>
            <h1 className="title-lg mb-2" style={{ color: "var(--good)" }}>
              Email confirmed
            </h1>
            <p className="text-sm mb-6" style={{ color: "var(--muted)" }}>
              {state.email} is confirmed. You can sign in and start logging what you watch.
            </p>
            <Link href="/login" className="btn text-sm inline-block">
              Sign in
            </Link>
          </>
        )}

        {state.name === "failed" && (
          <>
            <h1 className="title-lg mb-2" style={{ color: "var(--bad)" }}>
              Link didn&apos;t work
            </h1>
            <p className="text-sm mb-5" style={{ color: "var(--muted)" }}>
              {state.error}
            </p>
            <label className="block mono text-xs uppercase tracking-widest mb-2" style={{ color: "var(--muted)" }}>
              Send a new link
            </label>
            <div className="flex gap-2">
              <input
                type="email"
                value={resendEmail}
                onChange={(e) => setResendEmail(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && resend()}
                placeholder="you@email.com"
                className="field"
              />
              <button onClick={resend} disabled={resending} className="btn text-sm py-2 shrink-0">
                {resending ? "..." : "Send"}
              </button>
            </div>
            {resendNote && (
              <p className="text-xs mt-3" style={{ color: "var(--good)" }}>
                {resendNote}
              </p>
            )}
          </>
        )}
      </div>
    </main>
  );
}

export default function VerifyPage() {
  return (
    <Suspense fallback={null}>
      <Verify />
    </Suspense>
  );
}
