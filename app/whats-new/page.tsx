import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { users } from "@/db/schema";
import { CURRENT_UPDATE, unseenReleases } from "@/lib/whatsNew";

export const metadata = { title: "What's new" };

// The mandatory changelog screen. The app layout redirects here for anyone
// who has not acknowledged CURRENT_UPDATE. This page sits outside that
// layout, so it is reachable, and it enforces the two rules itself: you
// must be signed in, and once you have acknowledged it you are sent on and
// can never land here again.
export default async function WhatsNewPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const userId = (session.user as { id: string }).id;
  const me = await db
    .select({ seenUpdate: users.seenUpdate })
    .from(users)
    .where(eq(users.id, userId))
    .get();

  // Already seen it: this screen is once-only, so there is nothing to show.
  if (!me || me.seenUpdate === CURRENT_UPDATE) redirect("/dashboard");

  // Everything released since they last acknowledged, newest first. One
  // release stacks as one block; several missed releases stack together.
  const releases = unseenReleases(me.seenUpdate);
  if (releases.length === 0) redirect("/dashboard");
  const multiple = releases.length > 1;

  // Acknowledging is a server action so the gate closes even without client
  // JavaScript: the flag is written, and the redirect leaves this page for
  // good.
  async function acknowledge() {
    "use server";
    const s = await auth();
    if (!s?.user) redirect("/login");
    await db
      .update(users)
      .set({ seenUpdate: CURRENT_UPDATE })
      .where(eq(users.id, (s.user as { id: string }).id));
    redirect("/dashboard");
  }

  return (
    <main className="relative z-10 min-h-screen flex items-center justify-center px-5 py-12">
      <div
        data-reveal
        className="frame w-full max-w-xl p-7 sm:p-9"
        style={{ background: "var(--ink-raised)", border: "1px solid var(--ink-line)" }}
      >
        <p className="mono text-xs uppercase tracking-[0.3em] mb-2" style={{ color: "var(--bulb)" }}>
          What&apos;s new
        </p>
        <h1 className="display text-4xl sm:text-5xl leading-[0.95] mb-3">
          {multiple ? "EVERYTHING YOU MISSED" : releases[0].headline.toUpperCase()}
        </h1>
        <p className="text-sm mb-8" style={{ color: "var(--muted)" }}>
          {multiple
            ? "Here is everything added since you were last here, newest first. You will only see this once."
            : "A quick look at what changed since you were last here. You will only see this once."}
        </p>

        <div className="space-y-9">
          {releases.map((release) => (
            <section key={release.id}>
              {/* Header per release, but only when several are stacked; a
                  lone release is already named by the page title above. */}
              {multiple && (
                <div className="mb-4 pb-2" style={{ borderBottom: "1px solid var(--ink-line)" }}>
                  <p className="mono text-[10px] uppercase tracking-[0.3em]" style={{ color: "var(--muted)" }}>
                    {release.date}
                  </p>
                  <h2 className="display text-xl mt-0.5">{release.headline}</h2>
                </div>
              )}

              <ol className="space-y-5">
                {release.items.map((item, i) => (
                  <li
                    key={item.tag}
                    data-reveal
                    className="flex gap-4"
                    style={{ transitionDelay: `${(i + 1) * 70}ms` }}
                  >
                    <span
                      aria-hidden
                      className="mono text-sm shrink-0 w-7 h-7 flex items-center justify-center font-semibold"
                      style={{ background: "var(--bulb)", color: "var(--ink)" }}
                    >
                      {i + 1}
                    </span>
                    <div className="min-w-0">
                      <span
                        className="mono text-[10px] uppercase tracking-[0.2em]"
                        style={{ color: "var(--bulb)" }}
                      >
                        {item.tag}
                      </span>
                      <h3 className="font-semibold mt-0.5 mb-1">{item.title}</h3>
                      <p className="text-sm leading-relaxed" style={{ color: "var(--muted)" }}>
                        {item.body}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>

        <form action={acknowledge} className="mt-9">
          <button className="btn w-full py-3">Got it, take me in</button>
        </form>
      </div>
    </main>
  );
}
