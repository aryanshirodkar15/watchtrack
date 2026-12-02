"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import BrandMark from "@/components/BrandMark";
import GoogleButton from "@/components/GoogleButton";

export default function SignupPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [awaitingEmail, setAwaitingEmail] = useState(false);

  async function handleCreate() {
    setError("");
    setPending(true);

    const res = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, username, email, password }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error ?? "Could not create the account.");
      setPending(false);
      return;
    }

    // With email confirmation on, there is nothing to sign in to yet: the
    // account only opens once the link in the inbox is used.
    if (data.verificationRequired) {
      setPending(false);
      setAwaitingEmail(true);
      return;
    }

    await signIn("credentials", { email, password, redirect: false });
    setPending(false);
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <main className="relative z-10 min-h-screen flex items-center justify-center px-5 py-10">
      <div
        data-reveal
        className="w-full max-w-sm px-7 py-9 sm:px-9 r-2xl"
        style={{ background: "rgba(22,22,24,0.7)", WebkitBackdropFilter: "saturate(180%) blur(30px)", backdropFilter: "saturate(180%) blur(30px)", border: "1px solid var(--ink-line)" }}
      >
        <BrandMark className="mb-7" />

        {awaitingEmail ? (
          <>
            <h1 className="title-lg mt-5 mb-2" style={{ color: "var(--good)" }}>
              Check your email
            </h1>
            <p className="text-sm mb-6" style={{ color: "var(--muted)" }}>
              A confirmation link is on its way to{" "}
              <span style={{ color: "var(--paper)" }}>{email}</span>. Use it to finish setting up
              your account, then sign in. Check your spam folder if it has not arrived in a
              minute.
            </p>
            <Link href="/login" className="btn-ghost text-sm inline-block">
              Go to sign in
            </Link>
          </>
        ) : (
          <>
        <h1 className="title-lg">Create your account</h1>
        <p className="text-[15px] mt-1.5 mb-7" style={{ color: "var(--muted)" }}>
          Free, no ads, nothing for sale. Takes a minute.
        </p>

        <div className="mb-6">
          <GoogleButton label="Sign up with Google" />
        </div>

        <div className="space-y-4">
          {[
            { label: "Name", value: name, set: setName, type: "text" },
            { label: "Username", value: username, set: setUsername, type: "text" },
            { label: "Email", value: email, set: setEmail, type: "email" },
            { label: "Password", value: password, set: setPassword, type: "password" },
          ].map((f) => (
            <div key={f.label}>
              <label className="block text-[13px] font-medium mb-1.5 ml-0.5" style={{ color: "var(--muted)" }}>
                {f.label}
              </label>
              <input
                type={f.type}
                value={f.value}
                onChange={(e) => f.set(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleCreate()}
                className="field"
              />
            </div>
          ))}

          <p className="text-xs" style={{ color: "var(--muted)" }}>
            Username is your unique handle friends use to find you: lowercase letters,
            numbers, and underscores. Password needs at least 8 characters.
          </p>

          {error && (
            <p className="text-sm" style={{ color: "var(--bad)" }}>
              {error}
            </p>
          )}

          <button
            onClick={handleCreate}
            disabled={pending}
            className="btn w-full py-2.5"
          >
            {pending ? "Creating account..." : "Create account"}
          </button>

          <p className="text-[11px] leading-relaxed" style={{ color: "var(--muted)" }}>
            By creating an account you agree to the{" "}
            <Link href="/terms" className="underline" style={{ color: "var(--paper)" }}>
              terms
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="underline" style={{ color: "var(--paper)" }}>
              how your data is stored
            </Link>
            . You are responsible for what you post; the developer is not liable for content sent
            between users.
          </p>
        </div>

        <p className="text-sm mt-6" style={{ color: "var(--muted)" }}>
          Already have one?{" "}
          <Link href="/login" className="underline" style={{ color: "var(--paper)" }}>
            Sign in
          </Link>
        </p>
          </>
        )}
      </div>
    </main>
  );
}
