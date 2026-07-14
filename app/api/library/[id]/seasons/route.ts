import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { libraryItems, seasons, watchedEpisodes } from "@/db/schema";
import { eq, and, asc } from "drizzle-orm";

// Season overview for one library item: the stored season structure plus
// which episodes are already marked watched. Episode metadata itself is
// fetched lazily via the per-season route when a season is expanded.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;
  const { id } = await params;

  const item = await db
    .select()
    .from(libraryItems)
    .where(and(eq(libraryItems.id, id), eq(libraryItems.userId, userId)))
    .get();
  if (!item) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const seasonRows = await db
    .select()
    .from(seasons)
    .where(eq(seasons.libraryItemId, id))
    .orderBy(asc(seasons.seasonNumber))
    .all();

  const watchedRows = await db
    .select({
      seasonNumber: watchedEpisodes.seasonNumber,
      episodeNumber: watchedEpisodes.episodeNumber,
    })
    .from(watchedEpisodes)
    .where(eq(watchedEpisodes.libraryItemId, id))
    .all();

  const watched: Record<number, number[]> = {};
  for (const row of watchedRows) {
    (watched[row.seasonNumber] ??= []).push(row.episodeNumber);
  }

  return NextResponse.json({
    seasons: seasonRows.map((s) => ({
      seasonNumber: s.seasonNumber,
      name: s.name,
      episodeCount: s.episodeCount,
      airDate: s.airDate,
      watchedCount: watched[s.seasonNumber]?.length ?? 0,
    })),
    watched,
  });
}
