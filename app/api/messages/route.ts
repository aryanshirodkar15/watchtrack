import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { friendships, messages } from "@/db/schema";
import { and, asc, eq, isNull, or } from "drizzle-orm";
import { hasAcceptedTerms } from "@/lib/terms";

// Shared by both verbs: chat is unavailable until the terms are accepted, so
// a crafted request cannot bypass the popup the UI shows. A fresh response
// each call, since a Response body is a stream that is consumed once.
function termsRequired() {
  return NextResponse.json(
    { error: "Accept the terms to use chat.", code: "TERMS" },
    { status: 403 }
  );
}

// Chat is friends-only in both directions: no accepted friendship, no
// thread. This is the whole permission model, so both verbs check it.
async function areFriends(a: string, b: string): Promise<boolean> {
  const row = await db
    .select({ status: friendships.status })
    .from(friendships)
    .where(
      and(
        eq(friendships.status, "accepted"),
        or(
          and(eq(friendships.requesterId, a), eq(friendships.addresseeId, b)),
          and(eq(friendships.requesterId, b), eq(friendships.addresseeId, a))
        )
      )
    )
    .get();
  return !!row;
}

// GET ?with=<friendId>: the whole thread, oldest first, and everything they
// sent me is marked read as a side effect of opening it.
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;

  if (!(await hasAcceptedTerms(userId))) return termsRequired();

  const friendId = new URL(req.url).searchParams.get("with") ?? "";
  if (!friendId || !(await areFriends(userId, friendId))) {
    return NextResponse.json({ error: "Not friends" }, { status: 403 });
  }

  const thread = await db
    .select()
    .from(messages)
    .where(
      or(
        and(eq(messages.fromUser, userId), eq(messages.toUser, friendId)),
        and(eq(messages.fromUser, friendId), eq(messages.toUser, userId))
      )
    )
    .orderBy(asc(messages.createdAt), asc(messages.id))
    .limit(500)
    .all();

  await db
    .update(messages)
    .set({ readAt: new Date().toISOString() })
    .where(
      and(
        eq(messages.fromUser, friendId),
        eq(messages.toUser, userId),
        isNull(messages.readAt)
      )
    );

  return NextResponse.json({ messages: thread });
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;

  if (!(await hasAcceptedTerms(userId))) return termsRequired();

  const payload = (await req.json().catch(() => ({}))) as {
    to?: string;
    body?: string;
    attachment?: {
      mediaType?: string;
      tmdbId?: number;
      title?: string;
      posterPath?: string | null;
      stamp?: string;
    };
  };

  const to = String(payload.to ?? "");
  const body = String(payload.body ?? "").trim();
  const a = payload.attachment;

  if (!to || to === userId) {
    return NextResponse.json({ error: "Missing recipient" }, { status: 400 });
  }
  if (body.length > 1000) {
    return NextResponse.json({ error: "Keep notes under 1000 characters." }, { status: 400 });
  }
  if (a) {
    if (
      (a.mediaType !== "movie" && a.mediaType !== "tv") ||
      !Number.isInteger(a.tmdbId) ||
      (a.tmdbId as number) <= 0 ||
      !a.title ||
      String(a.title).length > 300 ||
      (a.stamp !== undefined && String(a.stamp).length > 40)
    ) {
      return NextResponse.json({ error: "Invalid attachment" }, { status: 400 });
    }
  }
  if (!body && !a) {
    return NextResponse.json({ error: "Say something or attach a title." }, { status: 400 });
  }
  if (!(await areFriends(userId, to))) {
    return NextResponse.json({ error: "Not friends" }, { status: 403 });
  }

  const message = {
    id: randomUUID(),
    fromUser: userId,
    toUser: to,
    body,
    mediaType: a?.mediaType ?? null,
    tmdbId: a?.tmdbId ?? null,
    title: a?.title ? String(a.title) : null,
    posterPath: a?.posterPath ?? null,
    stamp: a?.stamp ? String(a.stamp).trim() : null,
    createdAt: new Date().toISOString().replace("T", " ").slice(0, 19),
  };
  await db.insert(messages).values(message);

  return NextResponse.json({ message });
}
