import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { groupItems } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { getDetails } from "@/lib/tmdb";
import { isMember } from "@/lib/groups";

type Params = { params: Promise<{ id: string }> };

// Add a title to the group list.
export async function POST(req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;
  const { id } = await params;

  if (!(await isMember(id, userId))) {
    return NextResponse.json({ error: "Not a member of this group." }, { status: 403 });
  }

  const { mediaType, tmdbId } = (await req.json()) as { mediaType?: string; tmdbId?: number };
  if ((mediaType !== "movie" && mediaType !== "tv") || !Number.isInteger(tmdbId) || tmdbId! <= 0) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  let details;
  try {
    details = await getDetails(tmdbId!, mediaType);
  } catch {
    return NextResponse.json({ error: "Could not load that title." }, { status: 502 });
  }
  const title = mediaType === "movie" ? details.title : details.name;
  if (!title) return NextResponse.json({ error: "Could not load that title." }, { status: 502 });

  await db
    .insert(groupItems)
    .values({
      groupId: id,
      mediaType,
      tmdbId: tmdbId!,
      title,
      posterPath: details.poster_path ?? null,
      addedBy: userId,
    })
    .onConflictDoNothing();

  return NextResponse.json({ ok: true });
}

// Remove a title — any member may prune the list.
export async function DELETE(req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;
  const { id } = await params;

  if (!(await isMember(id, userId))) {
    return NextResponse.json({ error: "Not a member of this group." }, { status: 403 });
  }

  const { mediaType, tmdbId } = (await req.json()) as { mediaType?: string; tmdbId?: number };
  if (!mediaType || !Number.isInteger(tmdbId)) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  await db
    .delete(groupItems)
    .where(
      and(
        eq(groupItems.groupId, id),
        eq(groupItems.mediaType, mediaType),
        eq(groupItems.tmdbId, tmdbId!)
      )
    );
  return NextResponse.json({ ok: true });
}
