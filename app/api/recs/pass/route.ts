import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { recPasses } from "@/db/schema";
import { and, eq } from "drizzle-orm";

// Record a left swipe on a recommendation. The recommend route uses these
// to exclude the title and cool down its genres.
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;

  const { mediaType, tmdbId, genreIds } = (await req.json()) as {
    mediaType?: string;
    tmdbId?: number;
    genreIds?: number[];
  };
  if (
    (mediaType !== "movie" && mediaType !== "tv") ||
    !Number.isInteger(tmdbId) ||
    tmdbId! <= 0
  ) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
  const genres = Array.isArray(genreIds)
    ? genreIds.filter((g) => Number.isInteger(g)).slice(0, 10)
    : [];

  await db
    .insert(recPasses)
    .values({ userId, mediaType, tmdbId: tmdbId!, genreIds: JSON.stringify(genres) })
    .onConflictDoNothing();

  return NextResponse.json({ ok: true });
}

// Rewind a pass (Hinge-style): drop the record so the title can resurface
// and its genre penalty lifts.
export async function DELETE(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;

  const { mediaType, tmdbId } = (await req.json()) as {
    mediaType?: string;
    tmdbId?: number;
  };
  if ((mediaType !== "movie" && mediaType !== "tv") || !Number.isInteger(tmdbId)) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  await db
    .delete(recPasses)
    .where(
      and(
        eq(recPasses.userId, userId),
        eq(recPasses.mediaType, mediaType),
        eq(recPasses.tmdbId, tmdbId!)
      )
    );
  return NextResponse.json({ ok: true });
}
