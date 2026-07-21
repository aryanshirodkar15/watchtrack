import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { libraryItems, seasons } from "@/db/schema";
import { eq, and, desc } from "drizzle-orm";
import { getDetails } from "@/lib/tmdb";
import { setSeasonsWatched } from "@/lib/watched";
import { syncProgress } from "@/lib/progress";

const VALID_STATUSES = new Set(["watchlist", "watching", "completed", "dropped"]);

export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Stack order: the most recently added title sits on top.
  const items = await db
    .select()
    .from(libraryItems)
    .where(eq(libraryItems.userId, (session.user as { id: string }).id))
    .orderBy(desc(libraryItems.createdAt), desc(libraryItems.updatedAt))
    .all();

  return NextResponse.json({ items });
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;

  const body = await req.json();
  const { tmdbId, mediaType, status, seasonsWatched } = body as {
    tmdbId: number;
    mediaType: "movie" | "tv";
    status?: string;
    // For tv: how many regular seasons are already watched. Ignored for
    // movies; "completed" tv items get every season regardless.
    seasonsWatched?: number;
  };

  if (!Number.isInteger(tmdbId) || tmdbId <= 0 || (mediaType !== "movie" && mediaType !== "tv")) {
    return NextResponse.json({ error: "Missing tmdbId or mediaType" }, { status: 400 });
  }
  if (status !== undefined && !VALID_STATUSES.has(status)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }
  if (
    seasonsWatched !== undefined &&
    (!Number.isInteger(seasonsWatched) || seasonsWatched < 0 || seasonsWatched > 200)
  ) {
    return NextResponse.json({ error: "Invalid seasonsWatched" }, { status: 400 });
  }

  // Prevent duplicates: one library row per (user, tmdbId, mediaType).
  const existing = await db
    .select()
    .from(libraryItems)
    .where(
      and(
        eq(libraryItems.userId, userId),
        eq(libraryItems.tmdbId, tmdbId),
        eq(libraryItems.mediaType, mediaType)
      )
    )
    .get();
  if (existing) {
    return NextResponse.json({ id: existing.id, item: existing, existing: true });
  }

  const details = await getDetails(tmdbId, mediaType);
  const genres = (details.genres ?? []).map((g: { name: string }) => g.name).join(",");
  const title = mediaType === "movie" ? details.title : details.name;
  const runtimeMinutes =
    mediaType === "movie"
      ? details.runtime ?? 0
      : Math.round((details.episode_run_time?.[0] ?? 30));
  const totalEpisodes = mediaType === "tv" ? details.number_of_episodes ?? null : null;

  const id = randomUUID();
  await db.insert(libraryItems).values({
    id,
    userId,
    tmdbId,
    mediaType,
    title,
    posterPath: details.poster_path,
    runtimeMinutes,
    genres,
    status: status ?? "watchlist",
    totalEpisodes,
    // Added straight as completed means "watched recently" unless the
    // library's date control later says otherwise.
    watchedOn: status === "completed" ? new Date().toISOString().slice(0, 10) : null,
  });

  // Record the show's season structure up front. The details response already
  // includes it, so this costs no extra TMDB calls; per-episode lists are
  // fetched lazily when a season is expanded or toggled.
  let totalSeasons = 0;
  if (mediaType === "tv" && Array.isArray(details.seasons) && details.seasons.length > 0) {
    await db.insert(seasons).values(
      details.seasons.map(
        (s: {
          season_number: number;
          name: string;
          episode_count: number;
          air_date: string | null;
        }) => ({
          libraryItemId: id,
          seasonNumber: s.season_number,
          name: s.name ?? `Season ${s.season_number}`,
          episodeCount: s.episode_count ?? 0,
          airDate: s.air_date,
        })
      )
    );
    totalSeasons = details.seasons.filter(
      (s: { season_number: number }) => s.season_number > 0
    ).length;

    // "Completed" means the whole show was watched, so log every episode;
    // otherwise honor an explicit "watched up to season k" from the client.
    if (status === "completed") {
      await setSeasonsWatched(id, tmdbId, runtimeMinutes, "all");
      await syncProgress(id);
    } else if (typeof seasonsWatched === "number" && seasonsWatched > 0) {
      await setSeasonsWatched(id, tmdbId, runtimeMinutes, seasonsWatched);
      await syncProgress(id);
    }
  }

  return NextResponse.json({ id, totalSeasons });
}
