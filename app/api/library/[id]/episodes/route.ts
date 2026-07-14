import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { libraryItems, watchedEpisodes } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { getSeasonDetail } from "@/lib/tmdb";
import { syncProgress } from "@/lib/progress";

// Toggle a single episode: { seasonNumber, episodeNumber, watched }.
// The runtime is looked up server-side from TMDB so a client can't inflate
// its own stats; getSeasonDetail keeps a short cache so rapid toggling
// doesn't hit TMDB once per click.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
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

  const body = await req.json();
  const seasonNumber = Number(body.seasonNumber);
  const episodeNumber = Number(body.episodeNumber);
  const watched = Boolean(body.watched);
  if (
    !Number.isInteger(seasonNumber) ||
    seasonNumber < 0 ||
    !Number.isInteger(episodeNumber) ||
    episodeNumber < 1
  ) {
    return NextResponse.json({ error: "Invalid season or episode number" }, { status: 400 });
  }

  if (watched) {
    let detail;
    try {
      detail = await getSeasonDetail(item.tmdbId, seasonNumber);
    } catch {
      return NextResponse.json({ error: "Could not load season from TMDB" }, { status: 502 });
    }
    const episode = (detail.episodes ?? []).find(
      (e) => e.episode_number === episodeNumber
    );
    if (!episode) {
      return NextResponse.json({ error: "Episode not found" }, { status: 404 });
    }
    await db
      .insert(watchedEpisodes)
      .values({
        libraryItemId: id,
        seasonNumber,
        episodeNumber,
        runtimeMinutes: episode.runtime ?? item.runtimeMinutes,
      })
      .onConflictDoNothing();
  } else {
    await db
      .delete(watchedEpisodes)
      .where(
        and(
          eq(watchedEpisodes.libraryItemId, id),
          eq(watchedEpisodes.seasonNumber, seasonNumber),
          eq(watchedEpisodes.episodeNumber, episodeNumber)
        )
      );
  }

  const progress = await syncProgress(id);
  return NextResponse.json({ ok: true, ...progress });
}
