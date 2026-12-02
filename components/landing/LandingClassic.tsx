import Link from "next/link";
import BrandMark from "@/components/BrandMark";

// The landing page as it was before the 3D version. Kept whole so the flag
// in app/page.tsx can switch back to it without touching git history.
const MARQUEE_WORDS = ["FILMS", "SERIES", "DOCUMENTARIES", "ANIME", "EVERY HOUR COUNTED"];

export default function LandingClassic() {
  const marqueeRun = MARQUEE_WORDS.map((w) => `${w} ✳ `).join("");

  return (
    <main className="relative z-10 min-h-screen flex flex-col">
      <header
        className="max-w-5xl w-full mx-auto px-4 sm:px-6 h-16 flex items-center justify-between"
        style={{ borderBottom: "1px solid var(--ink-line)" }}
      >
        <BrandMark />
        <Link href="/login" className="text-sm hover:opacity-70">
          Sign in
        </Link>
      </header>

      <div className="flex-1 flex items-center">
        <div className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-16">
          <p
            data-reveal
            className="eyebrow mb-5 text-[13px]"
            style={{ color: "var(--bulb)" }}
          >
            Films / Series / Everything
          </p>

          <h1
            data-reveal
            className="display mb-6"
            style={{ fontSize: "clamp(2.75rem, 8vw, 5.5rem)", lineHeight: 1.02, transitionDelay: "0.1s" }}
          >
            Every hour you&apos;ve
            <br />
            spent watching,
            <br />
            <span style={{ color: "var(--bulb)" }}>counted.</span>
          </h1>

          <p
            data-reveal
            className="max-w-lg mb-10"
            style={{ color: "var(--muted)", transitionDelay: "0.2s" }}
          >
            Log the films and series you finish. Watchtrack adds up the runtime, shows
            you where the hours actually went, and works out what to put on next.
          </p>

          <div data-reveal className="flex gap-3 flex-wrap" style={{ transitionDelay: "0.3s" }}>
            <Link href="/signup" className="btn">
              Start tracking
            </Link>
            <Link href="/login" className="btn-ghost">
              Sign in
            </Link>
          </div>
        </div>
      </div>

      <div aria-hidden className="marquee py-6" style={{ borderTop: "1px solid var(--ink-line)" }}>
        <div className="marquee-track">
          <span className="display outline-text text-5xl sm:text-6xl whitespace-nowrap pr-8">
            {marqueeRun}
          </span>
          <span className="display outline-text text-5xl sm:text-6xl whitespace-nowrap pr-8">
            {marqueeRun}
          </span>
        </div>
      </div>
    </main>
  );
}
