import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { normalizeUsername, usernameError } from "@/lib/username";

export async function POST(req: Request) {
  const { name, email, username, password } = await req.json();

  if (!name || !email || !username || !password) {
    return NextResponse.json({ error: "Missing fields." }, { status: 400 });
  }
  if (password.length < 8) {
    return NextResponse.json(
      { error: "Password must be at least 8 characters." },
      { status: 400 }
    );
  }

  const normalizedEmail = String(email).toLowerCase().trim();
  const normalizedUsername = normalizeUsername(String(username));
  const usernameProblem = usernameError(normalizedUsername);
  if (usernameProblem) {
    return NextResponse.json({ error: usernameProblem }, { status: 400 });
  }

  const existingEmail = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .get();
  if (existingEmail) {
    return NextResponse.json(
      { error: "An account with that email already exists." },
      { status: 409 }
    );
  }

  const existingUsername = await db
    .select()
    .from(users)
    .where(eq(users.username, normalizedUsername))
    .get();
  if (existingUsername) {
    return NextResponse.json(
      { error: "That username is taken. Try another." },
      { status: 409 }
    );
  }

  const passwordHash = await bcrypt.hash(password, 10);

  await db.insert(users).values({
    id: randomUUID(),
    name,
    email: normalizedEmail,
    username: normalizedUsername,
    passwordHash,
  });

  return NextResponse.json({ ok: true });
}
