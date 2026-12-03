import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { libraryItems, seasons, watchedEpisodes } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { setSeasonsWatched } from "@/lib/watched";
import { syncProgress } from "@/lib/progress";
import { canonicalRating } from "@/lib/verdict";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;
  const { id } = await params;

  const body = await req.json();
  const allowed: Record<string, unknown> = {};
  // episodesWatched is intentionally not writable here anymore: it's derived
  // from watched_episodes and kept in sync by the episode/season routes.
  if ("status" in body) {
    if (!["watchlist", "watching", "completed", "dropped"].includes(body.status)) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }
    allowed.status = body.status;
  }
  if ("rating" in body) {
    const r = body.rating;
    if (r !== null && (typeof r !== "number" || r < 0 || r > 10)) {
      return NextResponse.json({ error: "Rating must be 0-10 or null" }, { status: 400 });
    }
    // Ratings are verdicts: snap to Must (9), Maybe (6) or Don't (3).
    allowed.rating = canonicalRating(r);
  }
  if ("totalEpisodes" in body) {
    const t = body.totalEpisodes;
    if (t !== null && (!Number.isInteger(t) || t < 0 || t > 100000)) {
      return NextResponse.json({ error: "Invalid totalEpisodes" }, { status: 400 });
    }
    allowed.totalEpisodes = t;
  }
  if (
    "seasonsWatched" in body &&
    (!Number.isInteger(body.seasonsWatched) || body.seasonsWatched < 0 || body.seasonsWatched > 200)
  ) {
    return NextResponse.json({ error: "Invalid seasonsWatched" }, { status: 400 });
  }
  if ("watchedOn" in body) {
    // Either a rough year or a full date; nothing else.
    const w = body.watchedOn;
    const ok =
      w === null ||
      (typeof w === "string" &&
        /^\d{4}(-\d{2}-\d{2})?$/.test(w) &&
        Number(w.slice(0, 4)) >= 1900 &&
        Number(w.slice(0, 4)) <= new Date().getFullYear());
    if (!ok) {
      return NextResponse.json({ error: "watchedOn must be a year or a date" }, { status: 400 });
    }
    allowed.watchedOn = w;
  }
  if ("rewatches" in body) {
    const n = body.rewatches;
    if (!Number.isInteger(n) || n < 0 || n > 999) {
      return NextResponse.json({ error: "Invalid rewatches" }, { status: 400 });
    }
    allowed.rewatches = n;
  }
  // Completing something without saying when defaults to "watched recently":
  // today's date, which the library shows as Recently until it ages out.
  if (body.status === "completed" && !("watchedOn" in body)) {
    const current = await db
      .select({ watchedOn: libraryItems.watchedOn })
      .from(libraryItems)
      .where(and(eq(libraryItems.id, id), eq(libraryItems.userId, userId)))
      .get();
    if (current && !current.watchedOn) {
      allowed.watchedOn = new Date().toISOString().slice(0, 10);
    }
  }
  allowed.updatedAt = new Date().toISOString();

  await db
    .update(libraryItems)
    .set(allowed)
    .where(and(eq(libraryItems.id, id), eq(libraryItems.userId, userId)));

  // Season-level progress writes need the item itself (tmdbId, runtime).
  const wantsSeasons = typeof body.seasonsWatched === "number";
  const completing = body.status === "completed";
  if (wantsSeasons || completing) {
    const item = await db
      .select()
      .from(libraryItems)
      .where(and(eq(libraryItems.id, id), eq(libraryItems.userId, userId)))
      .get();
    if (item?.mediaType === "tv") {
      // Completing a show logs every episode; otherwise "watched up to
      // season k" from the add flow's picker.
      await setSeasonsWatched(
        id,
        item.tmdbId,
        item.runtimeMinutes,
        completing ? "all" : (body.seasonsWatched as number)
      );
      await syncProgress(id);
    }
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;
  const { id } = await params;

  // Verify ownership before touching the child tables, which have no user_id
  // of their own.
  const item = await db
    .select({ id: libraryItems.id })
    .from(libraryItems)
    .where(and(eq(libraryItems.id, id), eq(libraryItems.userId, userId)))
    .get();
  if (!item) return NextResponse.json({ error: "Not found" }, { status: 404 });

  await db.delete(watchedEpisodes).where(eq(watchedEpisodes.libraryItemId, id));
  await db.delete(seasons).where(eq(seasons.libraryItemId, id));
  await db
    .delete(libraryItems)
    .where(and(eq(libraryItems.id, id), eq(libraryItems.userId, userId)));

  return NextResponse.json({ ok: true });
}
