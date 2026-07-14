import { redirect } from "next/navigation";
import Link from "next/link";
import { auth, signOut } from "@/lib/auth";
import NavLinks from "@/components/NavLinks";
import { db } from "@/db";
import { libraryItems } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getWatchedTotals } from "@/lib/progress";
import { summarize } from "@/lib/stats";
import { moodForGenre } from "@/lib/mood";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const userId = (session.user as { id: string }).id;

  // Theme follows taste: the accent color is derived from the genre this
  // user has spent the most hours watching.
  let mood: string | null = null;
  try {
    const items = await db
      .select()
      .from(libraryItems)
      .where(eq(libraryItems.userId, userId))
      .all();
    const totals = await getWatchedTotals(userId);
    mood = moodForGenre(summarize(items, totals).topGenres[0]?.name);
  } catch {
    // theming is cosmetic; never block the app on it
  }

  return (
    <div className="relative z-10 min-h-screen" data-mood={mood ?? undefined}>
      <header
        className="sticky top-0 z-20 backdrop-blur"
        style={{
          background: "rgba(13,15,20,0.82)",
          borderBottom: "1px solid var(--ink-line)",
        }}
      >
        <div className="max-w-5xl mx-auto px-3 sm:px-6 h-14 flex items-center gap-2 sm:gap-8">
          <Link href="/dashboard" className="display text-base sm:text-xl tracking-wide shrink-0">
            WATCH<span style={{ color: "var(--bulb)" }}>TRACK</span>
          </Link>

          <NavLinks />

          <div className="ml-auto shrink-0 flex items-center gap-2 sm:gap-4">
            <Link
              href="/profile"
              className="text-xs sm:text-sm hover:opacity-70"
              style={{ color: "var(--muted)" }}
            >
              Profile
            </Link>
            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/login" });
              }}
            >
              <button className="text-xs sm:text-sm hover:opacity-70" style={{ color: "var(--muted)" }}>
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-10">{children}</main>
    </div>
  );
}
