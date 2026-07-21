"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import ParticleTitles from "@/components/landing/ParticleTitles";

// The particle field draws these words. Keep them short: the point cloud
// renders one line, and long words shrink until they stop reading well.
export const SECTION_TITLES = ["WATCHTRACK", "HOURS", "SWIPE", "RECALL", "FRIENDS", "START"];

type Section = {
  title: string;
  kicker: string;
  body: string;
  cta?: { href: string; label: string; ghost?: boolean }[];
};

const SECTIONS: Section[] = [
  {
    title: "WATCHTRACK",
    kicker: "Films / Series / Everything",
    body: "Log what you finish. Watch the hours add up. Scroll to see what it does.",
    cta: [
      { href: "/signup", label: "Start tracking" },
      { href: "/login", label: "Sign in", ghost: true },
    ],
  },
  {
    title: "HOURS",
    kicker: "The number nobody can guess",
    body: "Every film and episode you finish adds its real runtime to your total. Not an estimate, and not a guess. The genre breakdown shows exactly where the time actually went.",
  },
  {
    title: "SWIPE",
    kicker: "A deck that learns",
    body: "Swipe right to watchlist, left to pass. Passing is not a skip: the genres you reject cool down, so the deck reshapes toward what you actually finish. Every card says why it is there.",
  },
  {
    title: "RECALL",
    kicker: "Remember the plot, not the title",
    body: "Describe what you remember. A man who cannot form new memories, tattooing clues on himself. Name an actor or a director you half remember. It comes back with a match score.",
  },
  {
    title: "FRIENDS",
    kicker: "And how your tastes blend",
    body: "Add friends by username, browse their top titles and their hours, and get a taste match built from what you share. Send each other films, or build one list together for movie night.",
  },
  {
    title: "START",
    kicker: "Free, no ads, nothing for sale",
    body: "A personal project, not a product. Bring the films you have already seen and the hours start counting from there.",
    cta: [
      { href: "/signup", label: "Create an account" },
      { href: "/login", label: "Sign in", ghost: true },
    ],
  },
];

export default function Landing3D() {
  const [active, setActive] = useState(0);
  const panelsRef = useRef<(HTMLElement | null)[]>([]);

  // Snapping belongs to the document scroller, which only this page wants.
  useEffect(() => {
    document.documentElement.classList.add("landing-3d");
    return () => document.documentElement.classList.remove("landing-3d");
  }, []);

  // Light the rail dot for whichever panel is filling the viewport.
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            const i = panelsRef.current.indexOf(e.target as HTMLElement);
            if (i >= 0) setActive(i);
          }
        }
      },
      { threshold: 0.5 }
    );
    panelsRef.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <>
      <ParticleTitles titles={SECTION_TITLES} />

      <div className="snap-scroller relative z-10">
        <header className="fixed top-0 inset-x-0 z-30">
          <div
            className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between backdrop-blur-sm"
            style={{ background: "linear-gradient(to bottom, rgba(11,13,18,0.85), transparent)" }}
          >
            <span className="display text-xl tracking-wide">
              WATCH<span style={{ color: "var(--bulb)" }}>TRACK</span>
            </span>
            <Link href="/login" className="text-sm hover:opacity-70">
              Sign in
            </Link>
          </div>
        </header>

        {SECTIONS.map((section, i) => (
          <section
            key={section.title}
            ref={(el) => {
              panelsRef.current[i] = el;
            }}
            className="snap-panel relative"
            aria-labelledby={`sec-${i}`}
          >
            {/* The particles draw the title. This keeps it real text for
                screen readers and for anyone without WebGL. */}
            <h2 id={`sec-${i}`} className="particle-title-fallback display">
              {section.title}
            </h2>

            {/* Anchored to the lower band so it never collides with the word
                the particles hold at the centre of the viewport. */}
            <div className="absolute inset-x-0 bottom-0 pb-[9vh]">
              <div className="max-w-5xl w-full mx-auto px-5 sm:px-6">
                <div className="max-w-md">
                  <p
                    className="mono text-[10px] sm:text-xs uppercase tracking-[0.3em] mb-3"
                    style={{ color: "var(--bulb)" }}
                  >
                    {section.kicker}
                  </p>
                  <p className="text-sm sm:text-base leading-relaxed" style={{ color: "var(--paper)" }}>
                    {section.body}
                  </p>

                  {section.cta && (
                    <div className="flex gap-3 flex-wrap mt-7">
                      {section.cta.map((c) => (
                        <Link key={c.href} href={c.href} className={c.ghost ? "btn-ghost" : "btn"}>
                          {c.label}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {i === 0 && (
              <span
                aria-hidden
                className="scroll-cue mono absolute bottom-6 right-12 sm:right-16 text-[10px] uppercase tracking-[0.3em]"
                style={{ color: "var(--muted)" }}
              >
                Scroll
              </span>
            )}
          </section>
        ))}

        {/* Progress rail: which panel you are on. */}
        <nav aria-hidden className="fixed right-4 sm:right-6 top-1/2 -translate-y-1/2 z-30 flex flex-col gap-2">
          {SECTIONS.map((s, i) => (
            <span key={s.title} className={`panel-dot${i === active ? " is-on" : ""}`} />
          ))}
        </nav>
      </div>
    </>
  );
}
