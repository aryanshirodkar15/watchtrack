import Link from "next/link";
import type { Metadata } from "next";
import Footer from "@/components/Footer";

export const metadata: Metadata = {
  title: "Terms & disclaimer | Watchtrack",
  description:
    "The plain terms for using Watchtrack: what you post is yours and your responsibility, and the limits of the developer's liability for user content.",
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section data-reveal className="space-y-3">
      <h2 className="display text-2xl">{title}</h2>
      <div className="text-sm leading-relaxed space-y-3" style={{ color: "var(--muted)" }}>
        {children}
      </div>
    </section>
  );
}

export default function TermsPage() {
  return (
    <main className="relative z-10 min-h-screen">
      <div className="max-w-2xl mx-auto px-5 py-14 space-y-12">
        <div data-reveal>
          <Link href="/" className="mono text-xs uppercase tracking-wider hover:opacity-70" style={{ color: "var(--muted)" }}>
            ← Watchtrack
          </Link>
          <h1 className="display text-4xl sm:text-5xl mt-3 mb-2">TERMS &amp; DISCLAIMER</h1>
          <p className="text-sm" style={{ color: "var(--muted)" }}>
            Plain terms for a personal project. By creating an account or using Watchtrack, you
            agree to these.
          </p>
        </div>

        <Section title="THE SHORT VERSION">
          <p>
            Watchtrack is a free hobby project, offered as-is. You are responsible for what you
            type here, and the developer is not responsible for what other people type. Be decent,
            do not post anything illegal, and understand there are no guarantees.
          </p>
        </Section>

        <Section title="YOU ARE RESPONSIBLE FOR WHAT YOU POST">
          <p>
            Anything you type &mdash; chat messages, notes, ratings, your username and display
            name, and anything you send to a friend or a group &mdash; is your own content and your
            own responsibility. You keep whatever rights you already had in it. You are solely
            responsible for making sure it is lawful and that you have the right to post it.
          </p>
        </Section>

        <Section title="THE DEVELOPER IS NOT LIABLE FOR USER CONTENT">
          <p>
            Watchtrack lets users send messages and notes to one another. That content is created
            by users, not by the developer. Under Section 230 of the Communications Decency Act
            (47 U.S.C. &sect; 230), a provider of an interactive computer service is not treated as
            the publisher or speaker of information provided by another content provider.
          </p>
          <p>
            In plain terms: the developer does not write, monitor, review, endorse, or vouch for
            what users say to each other, and is not liable for it. Messages between users may be
            profane, offensive, inaccurate, or otherwise objectionable, and you may encounter such
            content by using the chat and other features. You use them at your own risk. If someone
            harasses or threatens you, stop the conversation, unfriend or leave the group, and
            report it.
          </p>
        </Section>

        <Section title="RULES FOR WHAT YOU POST">
          <p>Do not use Watchtrack to post, send, or store anything that:</p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>breaks the law, or encourages others to;</li>
            <li>harasses, threatens, defames, or targets another person;</li>
            <li>is sexual content involving minors, in any form;</li>
            <li>infringes someone else&apos;s copyright, trademark, or other rights;</li>
            <li>is spam, a scam, malware, or an attempt to break into accounts or the service.</li>
          </ul>
          <p>
            The developer may remove content or close an account that appears to break these rules.
            Section 230(c)(2) protects good-faith action to restrict access to material considered
            objectionable. Because this is a personal project run by one person, moderation is not
            constant and reports may take time.
          </p>
        </Section>

        <Section title="COPYRIGHT">
          <p>
            Watchtrack is not for sharing copyrighted video or files; it stores your notes about
            titles, not the titles themselves. If you believe something a user posted infringes
            your copyright, tell the developer and it will be reviewed and removed where
            appropriate, consistent with the Digital Millennium Copyright Act (17 U.S.C.
            &sect; 512). Film and series metadata, posters, and cast come from TMDB, which is not
            endorsed by or affiliated with this project.
          </p>
        </Section>

        <Section title="NO WARRANTY, AND LIMITED LIABILITY">
          <p>
            Watchtrack is provided &ldquo;as is&rdquo; and &ldquo;as available,&rdquo; with no
            warranties of any kind, express or implied, including any implied warranty of
            merchantability or fitness for a particular purpose. It may have bugs, lose data, or go
            offline without notice.
          </p>
          <p>
            To the fullest extent allowed by law, the developer is not liable for any indirect,
            incidental, or consequential damages arising out of your use of Watchtrack or of any
            content posted by users. This is a free service; nothing is sold and no money changes
            hands.
          </p>
        </Section>

        <Section title="CHANGES">
          <p>
            These terms may change as the project changes. The current version always lives at this
            page. Continuing to use Watchtrack after a change means you accept the updated terms.
          </p>
        </Section>

        <div data-reveal className="pt-2" style={{ borderTop: "1px solid var(--ink-line)" }}>
          <p className="text-xs pt-6" style={{ color: "var(--muted)" }}>
            Watchtrack is a personal, non-commercial hobby project, not a company or a product. It
            is free, carries no ads, takes no payments, and makes no money. This page is written
            plainly and is not legal advice.
          </p>
          <div className="flex gap-3 mt-4">
            <Link href="/privacy" className="btn-ghost text-xs inline-block">
              How your data is stored →
            </Link>
            <Link href="/about" className="btn-ghost text-xs inline-block">
              About →
            </Link>
          </div>
        </div>
      </div>
      <Footer />
    </main>
  );
}
