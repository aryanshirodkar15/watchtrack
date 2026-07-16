import Link from "next/link";
import type { Metadata } from "next";
import Footer from "@/components/Footer";

export const metadata: Metadata = {
  title: "About | Watchtrack",
  description: "What Watchtrack is, who made it, and how it works.",
};

const FEATURES = [
  {
    name: "The hours",
    detail:
      "Every film and episode you finish adds real runtime to your total, so the number on your dashboard is the actual time you have spent watching.",
  },
  {
    name: "Watch next",
    detail:
      "A deck of picks built from what you rate highly. Swipe right to watchlist, left to pass, and it learns: genres you keep rejecting fade, genres you finish rise.",
  },
  {
    name: "Plot search",
    detail:
      "Remember the story but not the title? Describe it, name an actor you remember, and the matcher scores candidates against your description.",
  },
  {
    name: "Friends and blend",
    detail:
      "Add friends by username, see their top titles and hours, and get a taste match score built from your shared history and how your genres line up.",
  },
  {
    name: "Groups",
    detail:
      "Share a code, build one list together for movie night, and see who added what.",
  },
  {
    name: "A theme that follows you",
    detail:
      "The accent and the backdrop shift with whatever genre you watch most, so a horror regular and a rom-com regular open different looking apps.",
  },
];

export default function AboutPage() {
  return (
    <main className="relative z-10 min-h-screen">
      <div className="max-w-2xl mx-auto px-5 py-14 space-y-12">
        <div data-reveal>
          <Link href="/" className="mono text-xs uppercase tracking-wider hover:opacity-70" style={{ color: "var(--muted)" }}>
            ← Watchtrack
          </Link>
          <h1 className="display text-4xl sm:text-5xl mt-3 mb-3">ABOUT</h1>
          <p className="text-sm leading-relaxed" style={{ color: "var(--muted)" }}>
            Watchtrack is a place to log every film and series you finish and watch the hours add
            up. It is a personal hobby project, built and run by one person for the fun of
            building it, with no ads, no trackers, and nothing for sale.
          </p>
        </div>

        <section
          data-reveal
          className="frame panel p-5 space-y-3"
        >
          <h2 className="display text-2xl">A HOBBY PROJECT, NOT A BUSINESS</h2>
          <p className="text-sm leading-relaxed" style={{ color: "var(--muted)" }}>
            Watchtrack is not a company, a startup, or a service being sold. It is one person&apos;s
            personal project, shared with friends for free.
          </p>
          <ul className="text-sm leading-relaxed space-y-1.5" style={{ color: "var(--muted)" }}>
            <li>
              <span style={{ color: "var(--bulb)" }}>·</span> It is free to use, and always will
              be. There is no paid tier, and nothing is for sale.
            </li>
            <li>
              <span style={{ color: "var(--bulb)" }}>·</span> It carries no advertising and no
              sponsorships.
            </li>
            <li>
              <span style={{ color: "var(--bulb)" }}>·</span> It takes no payments, donations, or
              tips, and asks for no card details.
            </li>
            <li>
              <span style={{ color: "var(--bulb)" }}>·</span> It collects no data to sell, and
              nothing about you is shared with anyone.
            </li>
            <li>
              <span style={{ color: "var(--bulb)" }}>·</span> It earns no money of any kind, and is
              not intended to.
            </li>
          </ul>
          <p className="text-sm leading-relaxed" style={{ color: "var(--muted)" }}>
            It exists because tracking what you watch is satisfying, and because building it was a
            good way to learn.
          </p>
        </section>

        <section data-reveal className="space-y-4">
          <h2 className="display text-2xl">WHAT IT DOES</h2>
          <div className="space-y-4">
            {FEATURES.map((f) => (
              <div key={f.name} className="flex flex-col sm:flex-row gap-1 sm:gap-4">
                <span className="mono text-[11px] uppercase tracking-wider sm:w-36 shrink-0 pt-1" style={{ color: "var(--bulb)" }}>
                  {f.name}
                </span>
                <span className="text-sm leading-relaxed" style={{ color: "var(--muted)" }}>
                  {f.detail}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section data-reveal className="space-y-3">
          <h2 className="display text-2xl">YOUR DATA</h2>
          <p className="text-sm leading-relaxed" style={{ color: "var(--muted)" }}>
            Your watch history is yours. Nothing is sold, nothing is shared with advertisers, and
            your library is private until you choose to add a friend. There is a plain-English page
            covering exactly what is kept and how it is protected.
          </p>
          <Link href="/privacy" className="btn-ghost text-xs inline-block">
            How your data is stored →
          </Link>
        </section>

        <section data-reveal className="space-y-3">
          <h2 className="display text-2xl">CREDITS AND RIGHTS</h2>
          <p className="text-sm leading-relaxed" style={{ color: "var(--muted)" }}>
            Film and television data, posters, and cast information come from TMDB. This product
            uses the TMDB API but is not endorsed or certified by TMDB.
          </p>
          <p className="text-sm leading-relaxed" style={{ color: "var(--muted)" }}>
            Watchtrack, its source code, and its design are copyright &copy; 2026 Aryan Shirodkar.
            All rights reserved. The source is published for reading only: copying, reusing, or
            redistributing it, in whole or in part, requires written permission.
          </p>
        </section>
      </div>
      <Footer />
    </main>
  );
}
