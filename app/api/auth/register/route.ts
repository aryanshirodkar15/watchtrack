import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { normalizeUsername, usernameError } from "@/lib/username";
import {
  clientIp,
  isRateLimited,
  recordAttempt,
  rateKey,
  SIGNUPS_PER_IP,
  SIGNUP_WINDOW_MS,
} from "@/lib/ratelimit";

export async function POST(req: Request) {
  // Throttle signups per network to stop bulk account creation, with enough
  // headroom that a whole office or class signing up together, retries and
  // typos included, never hits it.
  const ipKey = rateKey("register", clientIp(req));
  if (await isRateLimited(ipKey, SIGNUPS_PER_IP)) {
    return NextResponse.json(
      {
        error:
          "This network has hit the hourly signup limit. Wait an hour, or try from another connection.",
      },
      { status: 429 }
    );
  }
  await recordAttempt(ipKey, SIGNUP_WINDOW_MS);

  const { name, email, username, password } = await req.json();

  if (!name || !email || !username || !password) {
    return NextResponse.json({ error: "Missing fields." }, { status: 400 });
  }
  if (typeof password !== "string" || password.length < 8 || password.length > 128) {
    return NextResponse.json(
      { error: "Password must be 8-128 characters." },
      { status: 400 }
    );
  }
  if (String(name).trim().length === 0 || String(name).length > 60) {
    return NextResponse.json({ error: "Name must be 1-60 characters." }, { status: 400 });
  }

  const normalizedEmail = String(email).toLowerCase().trim();
  if (normalizedEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizedEmail)) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }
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
