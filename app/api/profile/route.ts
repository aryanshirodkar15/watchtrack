import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { users } from "@/db/schema";
import { and, eq, ne } from "drizzle-orm";
import { normalizeUsername, usernameError } from "@/lib/username";

export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;

  const me = await db
    .select({ name: users.name, email: users.email, username: users.username })
    .from(users)
    .where(eq(users.id, userId))
    .get();
  if (!me) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(me);
}

// Update the username (and optionally display name).
export async function PATCH(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;

  const body = (await req.json()) as { username?: string; name?: string };
  const changes: { username?: string; name?: string } = {};

  if (body.username !== undefined) {
    const username = normalizeUsername(String(body.username));
    const problem = usernameError(username);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });

    const taken = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.username, username), ne(users.id, userId)))
      .get();
    if (taken) {
      return NextResponse.json({ error: "That username is taken. Try another." }, { status: 409 });
    }
    changes.username = username;
  }

  if (body.name !== undefined) {
    const name = String(body.name).trim();
    if (!name) return NextResponse.json({ error: "Name can't be empty." }, { status: 400 });
    changes.name = name;
  }

  if (Object.keys(changes).length === 0) {
    return NextResponse.json({ error: "Nothing to update." }, { status: 400 });
  }

  await db.update(users).set(changes).where(eq(users.id, userId));
  return NextResponse.json({ ok: true, ...changes });
}
