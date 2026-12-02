import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { libraryItems, users } from "@/db/schema";
import { getWatchedTotals } from "@/lib/progress";
import { summarize } from "@/lib/stats";

// POST: the user finished (or skipped) the first-run picker. Marks them
// onboarded so the app stops sending them to /welcome, and returns where
// their hours start, for the picker's closing screen.
export async function POST() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;

  await db.update(users).set({ onboardedAt: Date.now() }).where(eq(users.id, userId));

  const items = await db.select().from(libraryItems).where(eq(libraryItems.userId, userId)).all();
  const totals = await getWatchedTotals(userId);
  const s = summarize(items, totals);
  return NextResponse.json({
    ok: true,
    hours: s.totalHours,
    films: s.movieCount,
    episodes: s.episodesWatched,
  });
}
