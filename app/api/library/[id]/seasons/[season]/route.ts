import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { libraryItems, watchedEpisodes } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { getSeasonDetail } from "@/lib/tmdb";
import { syncProgress } from "@/lib/progress";

type Params = { params: Promise<{ id: string; season: string }> };

async function ownedItem(userId: string, id: string) {
  return db
    .select()
    .from(libraryItems)
    .where(and(eq(libraryItems.id, id), eq(libraryItems.userId, userId)))
    .get();
}

// Lazy episode list for one season: fetched from TMDB on expand, merged with
// this user's watched flags. Nothing is stored until an episode is toggled.
export async function GET(_req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;
  const { id, season } = await params;
  const seasonNumber = Number(season);
  if (!Number.isInteger(seasonNumber) || seasonNumber < 0) {
    return NextResponse.json({ error: "Invalid season" }, { status: 400 });
  }

  const item = await ownedItem(userId, id);
  if (!item) return NextResponse.json({ error: "Not found" }, { status: 404 });

  let detail;
  try {
    detail = await getSeasonDetail(item.tmdbId, seasonNumber);
  } catch {
    return NextResponse.json({ error: "Could not load season from TMDB" }, { status: 502 });
  }

  const watchedRows = await db
    .select({ episodeNumber: watchedEpisodes.episodeNumber })
    .from(watchedEpisodes)
    .where(
      and(
        eq(watchedEpisodes.libraryItemId, id),
        eq(watchedEpisodes.seasonNumber, seasonNumber)
      )
    )
    .all();
  const watchedSet = new Set(watchedRows.map((r) => r.episodeNumber));

  return NextResponse.json({
    episodes: (detail.episodes ?? []).map((e) => ({
      episodeNumber: e.episode_number,
      name: e.name,
      runtime: e.runtime ?? item.runtimeMinutes,
      airDate: e.air_date,
      watched: watchedSet.has(e.episode_number),
    })),
  });
}

// Bulk toggle: { watched: true } marks every episode in the season watched
// with its real runtime; { watched: false } clears the season.
export async function PATCH(req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;
  const { id, season } = await params;
  const seasonNumber = Number(season);
  if (!Number.isInteger(seasonNumber) || seasonNumber < 0) {
    return NextResponse.json({ error: "Invalid season" }, { status: 400 });
  }

  const item = await ownedItem(userId, id);
  if (!item) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = await req.json();
  const watched = Boolean(body.watched);

  if (watched) {
    let detail;
    try {
      detail = await getSeasonDetail(item.tmdbId, seasonNumber);
    } catch {
      return NextResponse.json({ error: "Could not load season from TMDB" }, { status: 502 });
    }
    const episodes = detail.episodes ?? [];
    if (episodes.length > 0) {
      await db
        .insert(watchedEpisodes)
        .values(
          episodes.map((e) => ({
            libraryItemId: id,
            seasonNumber,
            episodeNumber: e.episode_number,
            runtimeMinutes: e.runtime ?? item.runtimeMinutes,
          }))
        )
        .onConflictDoNothing();
    }
  } else {
    await db
      .delete(watchedEpisodes)
      .where(
        and(
          eq(watchedEpisodes.libraryItemId, id),
          eq(watchedEpisodes.seasonNumber, seasonNumber)
        )
      );
  }

  const progress = await syncProgress(id);
  return NextResponse.json({ ok: true, ...progress });
}
