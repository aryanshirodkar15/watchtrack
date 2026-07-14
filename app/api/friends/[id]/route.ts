import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { friendships } from "@/db/schema";
import { and, eq, or } from "drizzle-orm";

type Params = { params: Promise<{ id: string }> };

// Accept an incoming request ({action: "accept"}); anything else declines it.
export async function PATCH(req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;
  const { id: otherId } = await params;
  const { action } = (await req.json()) as { action?: string };

  // Only the addressee of a pending request can act on it.
  const where = and(
    eq(friendships.requesterId, otherId),
    eq(friendships.addresseeId, userId),
    eq(friendships.status, "pending")
  );

  if (action === "accept") {
    await db.update(friendships).set({ status: "accepted" }).where(where);
  } else {
    await db.delete(friendships).where(where);
  }
  return NextResponse.json({ ok: true });
}

// Unfriend, or cancel a request I sent.
export async function DELETE(_req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;
  const { id: otherId } = await params;

  await db
    .delete(friendships)
    .where(
      or(
        and(eq(friendships.requesterId, userId), eq(friendships.addresseeId, otherId)),
        and(eq(friendships.requesterId, otherId), eq(friendships.addresseeId, userId))
      )
    );
  return NextResponse.json({ ok: true });
}
