import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

export default async function Home() {
  const session = await auth();
  if (session?.user) redirect("/dashboard");

  return (
    <main className="relative z-10 min-h-screen flex flex-col">
      <header className="max-w-5xl w-full mx-auto px-6 h-16 flex items-center justify-between">
        <span className="display text-xl tracking-wide">
          WATCH<span style={{ color: "var(--bulb)" }}>TRACK</span>
        </span>
        <Link href="/login" className="text-sm hover:opacity-70">
          Sign in
        </Link>
      </header>

      <div className="flex-1 flex items-center">
        <div className="max-w-5xl w-full mx-auto px-6 py-16">
          <p className="mono text-xs uppercase tracking-[0.3em] mb-6" style={{ color: "var(--bulb)" }}>
            Films / Series / Everything
          </p>

          <h1 className="display leading-[0.9] mb-6" style={{ fontSize: "clamp(3rem, 10vw, 6.5rem)" }}>
            EVERY HOUR YOU HAVE
            <br />
            SPENT WATCHING,
            <br />
            <span style={{ color: "var(--bulb)" }}>COUNTED.</span>
          </h1>

          <p className="max-w-lg mb-10" style={{ color: "var(--muted)" }}>
            Log the films and series you finish. Watchtrack adds up the runtime, shows
            you where the hours actually went, and works out what to put on next.
          </p>

          <div className="flex gap-3 flex-wrap">
            <Link
              href="/signup"
              className="px-6 py-3 rounded-md font-semibold text-sm"
              style={{ background: "var(--bulb)", color: "var(--ink)" }}
            >
              Start tracking
            </Link>
            <Link
              href="/login"
              className="px-6 py-3 rounded-md font-semibold text-sm"
              style={{ border: "1px solid var(--ink-line)" }}
            >
              Sign in
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
