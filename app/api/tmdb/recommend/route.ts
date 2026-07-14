import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { libraryItems } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getSimilar, type TmdbSearchResult } from "@/lib/tmdb";

// Content-based v1: take the user's best-liked or most recently completed
// titles, pull TMDB's "recommendations" for each, then merge and rank by
// how many seed titles pointed to the same result. Anything already in the
// library is filtered out.
export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;

  const items = await db
    .select()
    .from(libraryItems)
    .where(eq(libraryItems.userId, userId))
    .all();

  if (items.length === 0) {
    return NextResponse.json({ results: [], note: "Add a few titles first." });
  }

  const seeds = [...items]
    .filter((i) => i.status === "completed" || i.status === "watching")
    .sort((a, b) => (b.rating ?? 7) - (a.rating ?? 7))
    .slice(0, 5);

  if (seeds.length === 0) {
    return NextResponse.json({ results: [], note: "Mark something as watching or completed first." });
  }

  const libraryKeys = new Set(items.map((i) => `${i.mediaType}-${i.tmdbId}`));
  const scores = new Map<string, { item: TmdbSearchResult; score: number }>();

  await Promise.all(
    seeds.map(async (seed) => {
      try {
        const similar = await getSimilar(seed.tmdbId, seed.mediaType as "movie" | "tv");
        for (const r of similar.slice(0, 10)) {
          const key = `${seed.mediaType}-${r.id}`;
          if (libraryKeys.has(key)) continue;
          const existing = scores.get(key);
          const withType = { ...r, media_type: seed.mediaType as "movie" | "tv" };
          scores.set(key, { item: withType, score: (existing?.score ?? 0) + 1 });
        }
      } catch {
        // Skip a seed if TMDB fails for it; don't fail the whole request.
      }
    })
  );

  const ranked = [...scores.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, 20)
    .map((s) => s.item);

  return NextResponse.json({ results: ranked });
}
