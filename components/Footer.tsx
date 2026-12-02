import Link from "next/link";

// Footer: small gray type, links split by thin dividers.
export default function Footer() {
  const link = "hover:text-[var(--paper)] transition-colors";
  return (
    <footer className="relative z-10 mt-20" style={{ borderTop: "0.5px solid var(--ink-line)" }}>
      <div className="max-w-6xl mx-auto px-[var(--gutter)] py-8 text-[12px] leading-relaxed" style={{ color: "var(--faint)" }}>
        <p style={{ color: "var(--muted)" }}>
          Watchtrack is a personal, non-commercial hobby project. Free to use, with no ads, no
          payments, and nothing for sale.
        </p>
        <p className="mt-1">This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
        <div className="mt-4 pt-4 flex flex-col sm:flex-row sm:items-center gap-3" style={{ borderTop: "0.5px solid var(--ink-line)" }}>
          <p>&copy; 2026 Aryan Shirodkar. All rights reserved.</p>
          <nav className="sm:ml-auto flex flex-wrap items-center gap-x-0 gap-y-1">
            <Link href="/about" className={link}>
              About
            </Link>
            <span aria-hidden className="mx-2.5 h-3 w-px" style={{ background: "var(--ink-line-strong)" }} />
            <Link href="/privacy" className={link}>
              How my data is stored
            </Link>
            <span aria-hidden className="mx-2.5 h-3 w-px" style={{ background: "var(--ink-line-strong)" }} />
            <Link href="/terms" className={link}>
              Terms
            </Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}
