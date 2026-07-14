import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { friendships, users } from "@/db/schema";
import { and, eq, inArray, or } from "drizzle-orm";
import { normalizeUsername } from "@/lib/username";

// Everyone I'm connected to, split by state from my point of view.
export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;

  const rows = await db
    .select()
    .from(friendships)
    .where(or(eq(friendships.requesterId, userId), eq(friendships.addresseeId, userId)))
    .all();

  const otherIds = rows.map((r) =>
    r.requesterId === userId ? r.addresseeId : r.requesterId
  );
  const people =
    otherIds.length > 0
      ? await db
          .select({ id: users.id, name: users.name, username: users.username })
          .from(users)
          .where(inArray(users.id, otherIds))
          .all()
      : [];
  const byId = new Map(people.map((p) => [p.id, p]));

  const friends: typeof people = [];
  const incoming: typeof people = [];
  const outgoing: typeof people = [];
  for (const r of rows) {
    const other = byId.get(r.requesterId === userId ? r.addresseeId : r.requesterId);
    if (!other) continue;
    if (r.status === "accepted") friends.push(other);
    else if (r.addresseeId === userId) incoming.push(other);
    else outgoing.push(other);
  }

  return NextResponse.json({ friends, incoming, outgoing });
}

// Send a friend request by username.
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;

  const { username } = (await req.json()) as { username?: string };
  if (!username?.trim()) {
    return NextResponse.json({ error: "Enter a username." }, { status: 400 });
  }

  const target = await db
    .select({ id: users.id, name: users.name })
    .from(users)
    .where(eq(users.username, normalizeUsername(username)))
    .get();
  if (!target) {
    return NextResponse.json(
      { error: "No Watchtrack account with that username." },
      { status: 404 }
    );
  }
  if (target.id === userId) {
    return NextResponse.json({ error: "That's you." }, { status: 400 });
  }

  const existing = await db
    .select()
    .from(friendships)
    .where(
      or(
        and(eq(friendships.requesterId, userId), eq(friendships.addresseeId, target.id)),
        and(eq(friendships.requesterId, target.id), eq(friendships.addresseeId, userId))
      )
    )
    .get();
  if (existing) {
    const msg =
      existing.status === "accepted"
        ? "You're already friends."
        : "A request between you two is already pending.";
    return NextResponse.json({ error: msg }, { status: 409 });
  }

  await db.insert(friendships).values({ requesterId: userId, addresseeId: target.id });
  return NextResponse.json({ ok: true, name: target.name });
}
