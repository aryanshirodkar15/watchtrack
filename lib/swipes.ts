import { db } from "@/db";
import { swipeEvents } from "@/db/schema";
import { and, eq } from "drizzle-orm";

export type SwipeInput = {
  mediaType: "movie" | "tv";
  tmdbId: number;
  liked: 0 | 1;
  genreIds?: number[];
  voteAverage?: number | null;
  voteCount?: number | null;
  year?: number | null;
};

function nowStamp() {
  return new Date().toISOString().replace("T", " ").slice(0, 19);
}

// Record a swipe with the feature snapshot the deck showed, for the learned
// model to train on. Re-swiping the same title overwrites the old row and
// refreshes its timestamp, so the latest direction and recency win.
export async function recordSwipe(userId: string, s: SwipeInput) {
  const genres = Array.isArray(s.genreIds)
    ? s.genreIds.filter((g) => Number.isInteger(g)).slice(0, 12)
    : [];
  const row = {
    genreIds: JSON.stringify(genres),
    voteAverage: s.voteAverage ?? null,
    voteCount: s.voteCount ?? null,
    year: s.year ?? null,
  };
  await db
    .insert(swipeEvents)
    .values({ userId, mediaType: s.mediaType, tmdbId: s.tmdbId, liked: s.liked, ...row })
    .onConflictDoUpdate({
      target: [swipeEvents.userId, swipeEvents.mediaType, swipeEvents.tmdbId],
      set: { liked: s.liked, createdAt: nowStamp(), ...row },
    });
}

// Undo: drop the swipe so a rewound card leaves no trace in the training set.
export async function removeSwipe(userId: string, mediaType: string, tmdbId: number) {
  await db
    .delete(swipeEvents)
    .where(
      and(
        eq(swipeEvents.userId, userId),
        eq(swipeEvents.mediaType, mediaType),
        eq(swipeEvents.tmdbId, tmdbId)
      )
    );
}
