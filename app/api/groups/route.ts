import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { groupMembers, groups } from "@/db/schema";
import { eq, inArray } from "drizzle-orm";

// No 0/O or 1/I so codes survive being read aloud.
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function makeCode() {
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

// My groups, with member counts.
export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;

  const memberships = await db
    .select()
    .from(groupMembers)
    .where(eq(groupMembers.userId, userId))
    .all();
  const groupIds = memberships.map((m) => m.groupId);
  if (groupIds.length === 0) return NextResponse.json({ groups: [] });

  const [mine, allMembers] = await Promise.all([
    db.select().from(groups).where(inArray(groups.id, groupIds)).all(),
    db.select().from(groupMembers).where(inArray(groupMembers.groupId, groupIds)).all(),
  ]);
  const counts = new Map<string, number>();
  for (const m of allMembers) counts.set(m.groupId, (counts.get(m.groupId) ?? 0) + 1);

  return NextResponse.json({
    groups: mine.map((g) => ({
      id: g.id,
      name: g.name,
      code: g.code,
      memberCount: counts.get(g.id) ?? 1,
    })),
  });
}

// Create a group (and join it).
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;

  const { name } = (await req.json()) as { name?: string };
  const trimmed = String(name ?? "").trim();
  if (trimmed.length < 1 || trimmed.length > 40) {
    return NextResponse.json({ error: "Group name must be 1-40 characters." }, { status: 400 });
  }

  // Retry on the (unlikely) code collision.
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = makeCode();
    const taken = await db.select().from(groups).where(eq(groups.code, code)).get();
    if (taken) continue;
    const id = randomUUID();
    await db.insert(groups).values({ id, name: trimmed, code, createdBy: userId });
    await db.insert(groupMembers).values({ groupId: id, userId });
    return NextResponse.json({ id, name: trimmed, code });
  }
  return NextResponse.json({ error: "Could not create the group. Try again." }, { status: 500 });
}
