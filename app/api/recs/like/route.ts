import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { recordSwipe, removeSwipe } from "@/lib/swipes";

// Record a right swipe as a positive training example, with the feature
// snapshot the card carried. The watchlist add itself goes through the
// library API; this is purely the signal the learned model trains on.
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;

  const { mediaType, tmdbId, genreIds, voteAverage, voteCount, year } =
    (await req.json()) as {
      mediaType?: string;
      tmdbId?: number;
      genreIds?: number[];
      voteAverage?: number | null;
      voteCount?: number | null;
      year?: number | null;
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

  await recordSwipe(userId, {
    mediaType,
    tmdbId: tmdbId!,
    liked: 1,
    genreIds: genres,
    voteAverage,
    voteCount,
    year,
  });

  return NextResponse.json({ ok: true });
}

// Undo a right swipe: drop the positive example so it stops training the model.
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

  await removeSwipe(userId, mediaType, tmdbId!);
  return NextResponse.json({ ok: true });
}
