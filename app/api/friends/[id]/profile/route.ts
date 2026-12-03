import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { friendships, libraryItems, users } from "@/db/schema";
import { and, eq, or } from "drizzle-orm";
import { summarize } from "@/lib/stats";
import { getWatchedTotals } from "@/lib/progress";
import { genreList } from "@/lib/genres";
import { verdictOf } from "@/lib/verdict";

type Params = { params: Promise<{ id: string }> };

const shelfItem = (i: typeof libraryItems.$inferSelect) => ({
  tmdbId: i.tmdbId,
  mediaType: i.mediaType,
  title: i.title,
  posterPath: i.posterPath,
  rating: i.rating,
  status: i.status,
});

// A friend's profile: their stats and shelves, plus the "blend": taste
// match score, titles you both watched, and picks from their library you
// haven't seen. Only visible to accepted friends.
export async function GET(_req: Request, { params }: Params) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;
  const { id: friendId } = await params;

  const link = await db
    .select()
    .from(friendships)
    .where(
      and(
        eq(friendships.status, "accepted"),
        or(
          and(eq(friendships.requesterId, userId), eq(friendships.addresseeId, friendId)),
          and(eq(friendships.requesterId, friendId), eq(friendships.addresseeId, userId))
        )
      )
    )
    .get();
  if (!link) return NextResponse.json({ error: "Not friends" }, { status: 403 });

  const friend = await db
    .select({ id: users.id, name: users.name })
    .from(users)
    .where(eq(users.id, friendId))
    .get();
  if (!friend) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const [theirItems, myItems, theirTotals] = await Promise.all([
    db.select().from(libraryItems).where(eq(libraryItems.userId, friendId)).all(),
    db.select().from(libraryItems).where(eq(libraryItems.userId, userId)).all(),
    getWatchedTotals(friendId),
  ]);

  const stats = summarize(theirItems, theirTotals);

  // ---- Blend ----
  const key = (i: { mediaType: string; tmdbId: number }) => `${i.mediaType}-${i.tmdbId}`;
  const watchedStatuses = new Set(["completed", "watching"]);
  const mine = new Map(myItems.map((i) => [key(i), i]));
  const theirs = theirItems.filter((i) => watchedStatuses.has(i.status));
  const myWatched = myItems.filter((i) => watchedStatuses.has(i.status));

  const common = theirs.filter((i) => {
    const m = mine.get(key(i));
    return m && watchedStatuses.has(m.status);
  });

  // Overlap: what share of the smaller watched library is shared.
  const minSize = Math.min(theirs.length, myWatched.length);
  const overlap = minSize > 0 ? common.length / minSize : 0;

  // Genre similarity: cosine between rating-weighted genre vectors.
  const genreVec = (items: typeof myItems) => {
    const v = new Map<string, number>();
    for (const i of items) {
      if (!watchedStatuses.has(i.status)) continue;
      const w = i.rating ?? 7;
      for (const g of genreList(i.genres)) {
        v.set(g, (v.get(g) ?? 0) + w);
      }
    }
    return v;
  };
  const a = genreVec(myItems);
  const b = genreVec(theirItems);
  let dot = 0;
  for (const [g, w] of a) dot += w * (b.get(g) ?? 0);
  const norm = (v: Map<string, number>) =>
    Math.sqrt([...v.values()].reduce((s, w) => s + w * w, 0));
  const cosine = norm(a) > 0 && norm(b) > 0 ? dot / (norm(a) * norm(b)) : 0;

  const match = Math.round((overlap * 0.5 + cosine * 0.5) * 100);

  // Their must-watches you haven't got, for one-tap discovery.
  const forYou = theirs
    .filter((i) => !mine.has(key(i)) && verdictOf(i.rating) === "must")
    .sort((x, y) => (y.updatedAt ?? "").localeCompare(x.updatedAt ?? ""))
    .slice(0, 12);

  // Their must-watches: watched titles they marked Must watch, newest first.
  const topRated = theirItems
    .filter((i) => verdictOf(i.rating) === "must" && watchedStatuses.has(i.status))
    .sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""))
    .slice(0, 10);

  return NextResponse.json({
    friend,
    topRated: topRated.map(shelfItem),
    stats: {
      totalHours: stats.totalHours,
      totalDays: stats.totalDays,
      movieCount: stats.movieCount,
      episodesWatched: stats.episodesWatched,
      completedCount: stats.completedCount,
      watchingCount: stats.watchingCount,
      watchlistCount: stats.watchlistCount,
      topGenres: stats.topGenres,
    },
    shelves: {
      completed: theirItems.filter((i) => i.status === "completed").map(shelfItem),
      watching: theirItems.filter((i) => i.status === "watching").map(shelfItem),
      watchlist: theirItems.filter((i) => i.status === "watchlist").map(shelfItem),
    },
    blend: {
      match,
      common: common.map(shelfItem),
      forYou: forYou.map(shelfItem),
    },
  });
}
