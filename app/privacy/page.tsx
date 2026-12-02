import Link from "next/link";
import type { Metadata } from "next";
import Footer from "@/components/Footer";

export const metadata: Metadata = {
  title: "How your data is stored | Watchtrack",
  description:
    "Exactly what Watchtrack stores about you, how it is protected, and what it never does.",
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section data-reveal className="space-y-3">
      <h2 className="title-md">{title}</h2>
      <div className="text-sm leading-relaxed space-y-3" style={{ color: "var(--muted)" }}>
        {children}
      </div>
    </section>
  );
}

function Row({ label, detail }: { label: string; detail: string }) {
  return (
    <div className="flex flex-col sm:flex-row gap-1 sm:gap-4 py-2.5" style={{ borderBottom: "1px solid var(--ink-line)" }}>
      <span className="eyebrow sm:w-40 shrink-0 pt-0.5" style={{ color: "var(--bulb)" }}>
        {label}
      </span>
      <span className="text-sm" style={{ color: "var(--paper)" }}>{detail}</span>
    </div>
  );
}

export default function PrivacyPage() {
  return (
    <main className="relative z-10 min-h-screen">
      <div className="max-w-2xl mx-auto px-5 py-14 space-y-12">
        <div data-reveal>
          <Link href="/" className="eyebrow hover:opacity-70" style={{ color: "var(--muted)" }}>
            ← Watchtrack
          </Link>
          <h1 className="title-lg mt-3 mb-2">How your data is stored</h1>
          <p className="text-sm" style={{ color: "var(--muted)" }}>
            Written plainly, and kept accurate. If something here is not true, it is a bug worth
            reporting.
          </p>
        </div>

        <Section title="What is stored">
          <p>Everything Watchtrack keeps about you lives in one database:</p>
          <div className="mt-1">
            <Row label="Account" detail="Your name, username, email address, and a one-way hash of your password." />
            <Row label="Your library" detail="The films and series you add, their status, your ratings, and which episodes you have marked watched." />
            <Row label="Social" detail="Who you are friends with, pending requests, your groups, and titles sent between you." />
            <Row label="Recommendations" detail="Your swipes in both directions, which train your picks. Picks also learn, in aggregate, from what other people with similar taste kept: a title is only suggested that way once at least two people back it, and no one can see another person's library through it." />
            <Row label="Security" detail="Short-lived sign-in attempt counters, keyed by network address, used only for lockouts." />
          </div>
          <p>
            There is no tracking pixel, no advertising network, and no third-party analytics. Your
            watch history is never sold or shared.
          </p>
        </Section>

        <Section title="How it is protected">
          <div className="mt-1">
            <Row
              label="Passwords"
              detail="Never stored. Only a salted bcrypt hash is kept, which cannot be reversed back into your password. Nobody, including the developer, can read it."
            />
            <Row
              label="In transit"
              detail="Every connection is encrypted with HTTPS, between your device and the app, and between the app and the database."
            />
            <Row
              label="At rest"
              detail="The database provider (Turso) encrypts its stored data, so the underlying disks are unreadable on their own."
            />
            <Row
              label="Sessions"
              detail="Your login session is an encrypted token, not a readable record of who you are."
            />
            <Row
              label="Access control"
              detail="Every request is checked against your session, and every record is checked for ownership. A friend's library is only readable once you have both accepted; groups only open to members."
            />
            <Row
              label="Brute force"
              detail="Repeated wrong passwords from one network lock sign-in for a while, and new sign-ups from one network are capped."
            />
          </div>
        </Section>

        <Section title="What is not encrypted">
          <p>
            Being straight with you: your name, username, email, and watch history are stored as
            ordinary readable rows. They are protected by the encryption of the connection and of
            the disks underneath, and by the access checks above, but they are not individually
            encrypted inside the database. Someone with direct database access, which means the
            developer or the hosting provider, could read them.
          </p>
          <p>
            Your password is the exception and genuinely cannot be read by anyone. Watchtrack asks
            for no payment details, no address, and no phone number, so none of that exists to
            leak. Please do not reuse an important password here anyway; that is good advice for
            any small app.
          </p>
        </Section>

        <Section title="What you control">
          <p>
            You can remove any title from your library, change or clear a rating, unfriend anyone,
            leave any group, and dismiss anything sent to you. Removing a title deletes its episode
            history too. If you want your entire account and everything in it deleted, ask and it
            will be done.
          </p>
        </Section>

        <Section title="Outside services">
          <p>
            Film and series information, posters, cast, and streaming availability come from TMDB.
            When you search or open a title, a request goes to TMDB for that information. Your
            identity is not sent with it.
          </p>
          <p className="text-xs">
            This product uses the TMDB API but is not endorsed or certified by TMDB.
          </p>
        </Section>

        <div data-reveal className="pt-2" style={{ borderTop: "1px solid var(--ink-line)" }}>
          <p className="text-xs pt-6" style={{ color: "var(--muted)" }}>
            Watchtrack is a personal hobby project, not a company. It is free, carries no ads,
            takes no payments, and makes no money. Nothing here is for sale, least of all your
            data. Questions about it go straight to the person who built it.
          </p>
          <Link href="/about" className="btn-ghost text-xs mt-4 inline-block">
            About Watchtrack →
          </Link>
        </div>
      </div>
      <Footer />
    </main>
  );
}
