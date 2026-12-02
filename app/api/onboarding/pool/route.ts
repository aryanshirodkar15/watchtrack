import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { libraryItems } from "@/db/schema";
import { getPickerPool } from "@/lib/onboarding";

// GET ?type=movie|tv: the picker grid, minus anything already in the
// user's library (so "quick-add more" never offers what they have).
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;

  const type = new URL(req.url).searchParams.get("type");
  if (type !== "movie" && type !== "tv") {
    return NextResponse.json({ error: "Bad type" }, { status: 400 });
  }

  try {
    const [pool, owned] = await Promise.all([
      getPickerPool(type),
      db.select({ tmdbId: libraryItems.tmdbId, mediaType: libraryItems.mediaType })
        .from(libraryItems)
        .where(eq(libraryItems.userId, userId))
        .all(),
    ]);
    const have = new Set(owned.map((o) => `${o.mediaType}-${o.tmdbId}`));
    return NextResponse.json({ items: pool.filter((p) => !have.has(`${p.mediaType}-${p.id}`)) });
  } catch {
    return NextResponse.json({ items: [], error: "Could not reach TMDB" }, { status: 502 });
  }
}
