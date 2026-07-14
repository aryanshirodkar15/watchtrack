import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { friendRecs, friendships, users } from "@/db/schema";
import { and, desc, eq, inArray, or } from "drizzle-orm";
import { getDetails } from "@/lib/tmdb";

async function areFriends(a: string, b: string) {
  const link = await db
    .select()
    .from(friendships)
    .where(
      and(
        eq(friendships.status, "accepted"),
        or(
          and(eq(friendships.requesterId, a), eq(friendships.addresseeId, b)),
          and(eq(friendships.requesterId, b), eq(friendships.addresseeId, a))
        )
      )
    )
    .get();
  return !!link;
}

// Titles friends have sent me, newest first, with sender names.
export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;

  const rows = await db
    .select()
    .from(friendRecs)
    .where(eq(friendRecs.toUser, userId))
    .orderBy(desc(friendRecs.createdAt))
    .limit(50)
    .all();

  const senderIds = [...new Set(rows.map((r) => r.fromUser))];
  const senders =
    senderIds.length > 0
      ? await db
          .select({ id: users.id, name: users.name, username: users.username })
          .from(users)
          .where(inArray(users.id, senderIds))
          .all()
      : [];
  const byId = new Map(senders.map((s) => [s.id, s]));

  return NextResponse.json({
    recs: rows.map((r) => ({
      fromId: r.fromUser,
      fromName: byId.get(r.fromUser)?.name ?? "A friend",
      fromUsername: byId.get(r.fromUser)?.username ?? null,
      mediaType: r.mediaType,
      tmdbId: r.tmdbId,
      title: r.title,
      posterPath: r.posterPath,
    })),
  });
}

// Send a title to a friend.
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;

  const { toUserId, mediaType, tmdbId } = (await req.json()) as {
    toUserId?: string;
    mediaType?: string;
    tmdbId?: number;
  };
  if (
    !toUserId ||
    (mediaType !== "movie" && mediaType !== "tv") ||
    !Number.isInteger(tmdbId) ||
    tmdbId! <= 0
  ) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }
  if (toUserId === userId) {
    return NextResponse.json({ error: "That's you." }, { status: 400 });
  }
  if (!(await areFriends(userId, toUserId))) {
    return NextResponse.json({ error: "You can only recommend to friends." }, { status: 403 });
  }

  // Server-side title/poster lookup so clients can't forge card contents.
  let details;
  try {
    details = await getDetails(tmdbId!, mediaType);
  } catch {
    return NextResponse.json({ error: "Could not load that title." }, { status: 502 });
  }
  const title = mediaType === "movie" ? details.title : details.name;
  if (!title) return NextResponse.json({ error: "Could not load that title." }, { status: 502 });

  await db
    .insert(friendRecs)
    .values({
      fromUser: userId,
      toUser: toUserId,
      mediaType,
      tmdbId: tmdbId!,
      title,
      posterPath: details.poster_path ?? null,
    })
    .onConflictDoNothing();

  return NextResponse.json({ ok: true });
}

// Dismiss a rec I received (also called after adding it).
export async function DELETE(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;

  const { fromUserId, mediaType, tmdbId } = (await req.json()) as {
    fromUserId?: string;
    mediaType?: string;
    tmdbId?: number;
  };
  if (!fromUserId || !mediaType || !Number.isInteger(tmdbId)) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  await db
    .delete(friendRecs)
    .where(
      and(
        eq(friendRecs.toUser, userId),
        eq(friendRecs.fromUser, fromUserId),
        eq(friendRecs.mediaType, mediaType),
        eq(friendRecs.tmdbId, tmdbId!)
      )
    );
  return NextResponse.json({ ok: true });
}
