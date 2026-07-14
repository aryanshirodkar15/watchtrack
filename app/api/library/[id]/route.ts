import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { libraryItems, seasons, watchedEpisodes } from "@/db/schema";
import { eq, and } from "drizzle-orm";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;
  const { id } = await params;

  const body = await req.json();
  const allowed: Record<string, unknown> = {};
  // episodesWatched is intentionally not writable here anymore: it's derived
  // from watched_episodes and kept in sync by the episode/season routes.
  for (const key of ["status", "rating", "totalEpisodes"]) {
    if (key in body) allowed[key] = body[key];
  }
  allowed.updatedAt = new Date().toISOString();

  await db
    .update(libraryItems)
    .set(allowed)
    .where(and(eq(libraryItems.id, id), eq(libraryItems.userId, userId)));

  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;
  const { id } = await params;

  // Verify ownership before touching the child tables, which have no user_id
  // of their own.
  const item = await db
    .select({ id: libraryItems.id })
    .from(libraryItems)
    .where(and(eq(libraryItems.id, id), eq(libraryItems.userId, userId)))
    .get();
  if (!item) return NextResponse.json({ error: "Not found" }, { status: 404 });

  await db.delete(watchedEpisodes).where(eq(watchedEpisodes.libraryItemId, id));
  await db.delete(seasons).where(eq(seasons.libraryItemId, id));
  await db
    .delete(libraryItems)
    .where(and(eq(libraryItems.id, id), eq(libraryItems.userId, userId)));

  return NextResponse.json({ ok: true });
}
