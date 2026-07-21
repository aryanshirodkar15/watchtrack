import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { users } from "@/db/schema";
import { hasAcceptedTerms } from "@/lib/terms";

// GET: whether the signed-in user has accepted the terms. The chat gate reads
// this before showing any messages.
export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;
  return NextResponse.json({ accepted: await hasAcceptedTerms(userId) });
}

// POST: record acceptance. Idempotent; re-accepting just keeps the first time.
export async function POST() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;

  const already = await hasAcceptedTerms(userId);
  if (!already) {
    await db.update(users).set({ termsAcceptedAt: Date.now() }).where(eq(users.id, userId));
  }
  return NextResponse.json({ accepted: true });
}
