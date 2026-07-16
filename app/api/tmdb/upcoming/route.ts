import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { libraryItems } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getUpcoming } from "@/lib/tmdb";

// Films landing soon and series currently airing. Anything already in the
// user's library is dropped, since the point is planning what to catch.
export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;

  let upcoming;
  try {
    upcoming = await getUpcoming();
  } catch {
    return NextResponse.json({ results: [], note: "Could not reach TMDB right now." });
  }

  const mine = await db
    .select({ tmdbId: libraryItems.tmdbId, mediaType: libraryItems.mediaType })
    .from(libraryItems)
    .where(eq(libraryItems.userId, userId))
    .all();
  const owned = new Set(mine.map((i) => `${i.mediaType}-${i.tmdbId}`));

  const results = upcoming
    .filter((r) => !owned.has(`${r.media_type}-${r.id}`))
    .sort((a, b) => {
      // Soonest films first, then airing series by popularity.
      const da = a.media_type === "movie" ? a.release_date ?? "9999" : "9999";
      const dbb = b.media_type === "movie" ? b.release_date ?? "9999" : "9999";
      if (da !== dbb) return da < dbb ? -1 : 1;
      return (b.popularity ?? 0) - (a.popularity ?? 0);
    })
    .slice(0, 20);

  return NextResponse.json({ results });
}
