import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import {
  friendRecs,
  friendships,
  groupItems,
  groupMembers,
  groups,
  libraryItems,
  messages,
  recPasses,
  seasons,
  swipeEvents,
  users,
  watchedEpisodes,
} from "@/db/schema";
import { and, eq, inArray, or } from "drizzle-orm";

// Delete an account and everything attached to it, for good. Every table
// holding a reference to the user has to go, or the row deletion fails on
// its foreign keys and the account is left half-erased.
export async function DELETE(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;

  // Deleting is irreversible, so make the client prove it means it by
  // sending back the exact username shown in the confirm step.
  const { confirmUsername } = (await req.json().catch(() => ({}))) as {
    confirmUsername?: string;
  };
  const me = await db
    .select({ username: users.username })
    .from(users)
    .where(eq(users.id, userId))
    .get();
  if (!me) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (
    !me.username ||
    String(confirmUsername ?? "").trim().toLowerCase() !== me.username.toLowerCase()
  ) {
    return NextResponse.json(
      { error: "Type your username exactly to confirm." },
      { status: 400 }
    );
  }

  // Library, and the per-episode history hanging off it.
  const myItems = await db
    .select({ id: libraryItems.id })
    .from(libraryItems)
    .where(eq(libraryItems.userId, userId))
    .all();
  const itemIds = myItems.map((i) => i.id);
  if (itemIds.length > 0) {
    await db.delete(watchedEpisodes).where(inArray(watchedEpisodes.libraryItemId, itemIds));
    await db.delete(seasons).where(inArray(seasons.libraryItemId, itemIds));
  }
  await db.delete(libraryItems).where(eq(libraryItems.userId, userId));

  // Social ties in both directions.
  await db
    .delete(friendships)
    .where(or(eq(friendships.requesterId, userId), eq(friendships.addresseeId, userId)));
  await db
    .delete(friendRecs)
    .where(or(eq(friendRecs.fromUser, userId), eq(friendRecs.toUser, userId)));
  await db
    .delete(messages)
    .where(or(eq(messages.fromUser, userId), eq(messages.toUser, userId)));
  await db.delete(recPasses).where(eq(recPasses.userId, userId));
  await db.delete(swipeEvents).where(eq(swipeEvents.userId, userId));

  // Anything contributed to a shared list, then the memberships.
  await db.delete(groupItems).where(eq(groupItems.addedBy, userId));
  const myGroups = await db
    .select({ groupId: groupMembers.groupId })
    .from(groupMembers)
    .where(eq(groupMembers.userId, userId))
    .all();
  await db.delete(groupMembers).where(eq(groupMembers.userId, userId));

  // A group left with nobody in it goes too, taking its list with it.
  for (const { groupId } of myGroups) {
    const someoneLeft = await db
      .select({ userId: groupMembers.userId })
      .from(groupMembers)
      .where(eq(groupMembers.groupId, groupId))
      .get();
    if (!someoneLeft) {
      await db.delete(groupItems).where(eq(groupItems.groupId, groupId));
      await db.delete(groups).where(eq(groups.id, groupId));
    }
  }

  // Groups this user created but has already left, still empty, would keep a
  // reference to them alive.
  const orphaned = await db.select().from(groups).where(eq(groups.createdBy, userId)).all();
  for (const g of orphaned) {
    const someoneLeft = await db
      .select({ userId: groupMembers.userId })
      .from(groupMembers)
      .where(eq(groupMembers.groupId, g.id))
      .get();
    if (!someoneLeft) {
      await db.delete(groupItems).where(eq(groupItems.groupId, g.id));
      await db.delete(groups).where(eq(groups.id, g.id));
    }
  }

  const stillOwned = await db
    .select({ id: groups.id })
    .from(groups)
    .where(eq(groups.createdBy, userId))
    .get();
  if (stillOwned) {
    // A live group someone else is still using: hand it over rather than
    // delete other people's list out from under them.
    const heir = await db
      .select({ userId: groupMembers.userId })
      .from(groupMembers)
      .where(eq(groupMembers.groupId, stillOwned.id))
      .get();
    if (heir) {
      await db
        .update(groups)
        .set({ createdBy: heir.userId })
        .where(and(eq(groups.createdBy, userId)));
    }
  }

  await db.delete(users).where(eq(users.id, userId));
  return NextResponse.json({ ok: true });
}
