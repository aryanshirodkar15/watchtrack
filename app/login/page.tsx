"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSignIn() {
    setError("");
    setPending(true);
    const res = await signIn("credentials", {
      email,
      password,
      redirect: false,
    });
    setPending(false);
    if (res?.error) {
      setError("That email and password don't match an account.");
      return;
    }
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <main className="relative z-10 min-h-screen flex items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <Link href="/" className="display text-3xl tracking-wide block mb-1">
          WATCH<span style={{ color: "var(--bulb)" }}>TRACK</span>
        </Link>
        <p className="text-sm mb-8" style={{ color: "var(--muted)" }}>
          Sign in to get back to your library.
        </p>

        <div className="space-y-4">
          <div>
            <label className="block text-xs uppercase tracking-widest mb-2 mono" style={{ color: "var(--muted)" }}>
              Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSignIn()}
              className="w-full px-3 py-2.5 rounded-md text-sm"
              style={{ background: "var(--ink-raised)", border: "1px solid var(--ink-line)" }}
            />
          </div>

          <div>
            <label className="block text-xs uppercase tracking-widest mb-2 mono" style={{ color: "var(--muted)" }}>
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSignIn()}
              className="w-full px-3 py-2.5 rounded-md text-sm"
              style={{ background: "var(--ink-raised)", border: "1px solid var(--ink-line)" }}
            />
          </div>

          {error && (
            <p className="text-sm" style={{ color: "var(--bad)" }}>
              {error}
            </p>
          )}

          <button
            onClick={handleSignIn}
            disabled={pending}
            className="w-full py-2.5 rounded-md font-semibold text-sm transition-opacity disabled:opacity-50"
            style={{ background: "var(--bulb)", color: "var(--ink)" }}
          >
            {pending ? "Signing in..." : "Sign in"}
          </button>
        </div>

        <p className="text-sm mt-6" style={{ color: "var(--muted)" }}>
          No account yet?{" "}
          <Link href="/signup" className="underline" style={{ color: "var(--paper)" }}>
            Create one
          </Link>
        </p>
      </div>
    </main>
  );
}
