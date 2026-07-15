import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { groupMembers, groups } from "@/db/schema";
import { eq } from "drizzle-orm";

// Join a group by its code.
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;

  const { code } = (await req.json()) as { code?: string };
  const normalized = String(code ?? "").trim().toUpperCase();
  if (normalized.length !== 6) {
    return NextResponse.json({ error: "Codes are 6 characters." }, { status: 400 });
  }

  const group = await db.select().from(groups).where(eq(groups.code, normalized)).get();
  if (!group) {
    return NextResponse.json({ error: "No group with that code." }, { status: 404 });
  }

  await db.insert(groupMembers).values({ groupId: group.id, userId }).onConflictDoNothing();
  return NextResponse.json({ id: group.id, name: group.name });
}
