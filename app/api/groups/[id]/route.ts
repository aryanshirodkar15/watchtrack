import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { groupItems, groupMembers, groups, users } from "@/db/schema";
import { and, desc, eq, inArray } from "drizzle-orm";
import { isMember } from "@/lib/groups";

type Params = { params: Promise<{ id: string }> };

// Group detail: members and the shared list, with who-added-what.
export async function GET(_req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;
  const { id } = await params;

  if (!(await isMember(id, userId))) {
    return NextResponse.json({ error: "Not a member of this group." }, { status: 403 });
  }

  const group = await db.select().from(groups).where(eq(groups.id, id)).get();
  if (!group) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const [memberRows, items] = await Promise.all([
    db.select().from(groupMembers).where(eq(groupMembers.groupId, id)).all(),
    db
      .select()
      .from(groupItems)
      .where(eq(groupItems.groupId, id))
      .orderBy(desc(groupItems.createdAt))
      .all(),
  ]);

  const personIds = [
    ...new Set([...memberRows.map((m) => m.userId), ...items.map((i) => i.addedBy)]),
  ];
  const people =
    personIds.length > 0
      ? await db
          .select({ id: users.id, name: users.name, username: users.username })
          .from(users)
          .where(inArray(users.id, personIds))
          .all()
      : [];
  const byId = new Map(people.map((p) => [p.id, p]));

  return NextResponse.json({
    group: { id: group.id, name: group.name, code: group.code },
    members: memberRows.map((m) => ({
      id: m.userId,
      name: byId.get(m.userId)?.name ?? "Member",
      username: byId.get(m.userId)?.username ?? null,
    })),
    items: items.map((i) => ({
      mediaType: i.mediaType,
      tmdbId: i.tmdbId,
      title: i.title,
      posterPath: i.posterPath,
      addedById: i.addedBy,
      addedBy:
        byId.get(i.addedBy)?.username != null
          ? `@${byId.get(i.addedBy)!.username}`
          : byId.get(i.addedBy)?.name ?? "someone",
    })),
  });
}

// Leave the group. The last member out turns off the lights.
export async function DELETE(_req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;
  const { id } = await params;

  await db
    .delete(groupMembers)
    .where(and(eq(groupMembers.groupId, id), eq(groupMembers.userId, userId)));

  const remaining = await db
    .select()
    .from(groupMembers)
    .where(eq(groupMembers.groupId, id))
    .get();
  if (!remaining) {
    await db.delete(groupItems).where(eq(groupItems.groupId, id));
    await db.delete(groups).where(eq(groups.id, id));
  }
  return NextResponse.json({ ok: true });
}
