import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { friendRecs, friendships, messages } from "@/db/schema";
import { and, eq, isNull, sql } from "drizzle-orm";

// Tiny polling endpoint for the app's live badges. Counts only, no rows,
// so the shared poller stays cheap on the database.
export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;

  const [requests, recs, unread] = await Promise.all([
    db
      .select({ n: sql<number>`count(*)` })
      .from(friendships)
      .where(and(eq(friendships.addresseeId, userId), eq(friendships.status, "pending")))
      .get(),
    db
      .select({ n: sql<number>`count(*)` })
      .from(friendRecs)
      .where(eq(friendRecs.toUser, userId))
      .get(),
    db
      .select({ n: sql<number>`count(*)` })
      .from(messages)
      .where(and(eq(messages.toUser, userId), isNull(messages.readAt)))
      .get(),
  ]);

  return NextResponse.json({
    friendRequests: requests?.n ?? 0,
    friendRecs: recs?.n ?? 0,
    unreadMessages: unread?.n ?? 0,
  });
}
