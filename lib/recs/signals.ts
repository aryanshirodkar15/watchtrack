import { db } from "@/db";
import { libraryItems, recPasses, swipeEvents } from "@/db/schema";
import { desc, eq, inArray } from "drizzle-orm";
import { keyOf, type MediaType } from "./features";
import { verdictOf } from "@/lib/verdict";

// What a user's actions say about their taste.
//
// Like Spotify's implicit-feedback model (Hu, Koren & Volinsky), every
// action is a preference with a confidence rather than a star rating: a
// finished title rated 9 is a strong yes, a watchlist add a mild one, a
// left swipe a mild no, a drop or a rating of 3 a firm no. Newer actions
// count more (a four-month half-life), so the deck keeps up as taste moves.

export type Signal = {
  key: string;
  mediaType: MediaType;
  tmdbId: number;
  title: string;
  label: 0 | 1;
  weight: number; // confidence x recency
  at: string | null;
};

const HALF_LIFE_DAYS = 120;

export function decay(stamp: string | null | undefined): number {
  if (!stamp) return 0.5;
  const t = new Date(stamp.includes("T") ? stamp : stamp.replace(" ", "T") + "Z").getTime();
  if (Number.isNaN(t)) return 0.5;
  return Math.pow(0.5, Math.max(0, (Date.now() - t) / 86400000) / HALF_LIFE_DAYS);
}

type LibRow = typeof libraryItems.$inferSelect;

function fromLibrary(item: LibRow): { label: 0 | 1; confidence: number } | null {
  const r = item.rating;
  switch (item.status) {
    case "completed": {
      // Verdicts: a must is a strong yes, a maybe a mild one, a don't a no.
      const v = verdictOf(r);
      if (v === "dont") return { label: 0, confidence: 1.2 };
      if (v === "must") return { label: 1, confidence: 1.8 + Math.min(item.rewatches, 2) * 0.2 };
      if (v === "maybe") return { label: 1, confidence: 0.6 };
      return { label: 1, confidence: 0.7 + Math.min(item.rewatches, 3) * 0.3 };
    }
    case "watching":
      return { label: 1, confidence: 0.8 };
    case "watchlist":
      return { label: 1, confidence: 0.5 };
    case "dropped":
      return { label: 0, confidence: 1 };
  }
  return null;
}

export type UserFeedback = {
  signals: Signal[]; // one per title, the strongest source wins
  library: Set<string>; // everything already filed: never recommend these
  passedAll: Set<string>;
  passedRecent: Set<string>;
  version: string; // changes whenever any feedback does
};

export async function loadFeedback(userId: string): Promise<UserFeedback> {
  const [items, swipes, passes] = await Promise.all([
    db.select().from(libraryItems).where(eq(libraryItems.userId, userId)).all(),
    db
      .select()
      .from(swipeEvents)
      .where(eq(swipeEvents.userId, userId))
      .orderBy(desc(swipeEvents.createdAt))
      .limit(800)
      .all(),
    db
      .select()
      .from(recPasses)
      .where(eq(recPasses.userId, userId))
      .orderBy(desc(recPasses.createdAt))
      .limit(400)
      .all(),
  ]);

  const byKey = new Map<string, Signal>();
  // Lowest priority first, so stronger sources overwrite: pass < swipe < library.
  for (const p of passes) {
    const key = keyOf(p.mediaType, p.tmdbId);
    byKey.set(key, {
      key,
      mediaType: p.mediaType as MediaType,
      tmdbId: p.tmdbId,
      title: "",
      label: 0,
      weight: 0.7 * decay(p.createdAt),
      at: p.createdAt,
    });
  }
  for (const s of swipes) {
    const key = keyOf(s.mediaType, s.tmdbId);
    byKey.set(key, {
      key,
      mediaType: s.mediaType as MediaType,
      tmdbId: s.tmdbId,
      title: "",
      label: s.liked ? 1 : 0,
      weight: (s.liked ? 0.6 : 0.7) * decay(s.createdAt),
      at: s.createdAt,
    });
  }
  for (const item of items) {
    const v = fromLibrary(item);
    if (!v) continue;
    const key = keyOf(item.mediaType, item.tmdbId);
    byKey.set(key, {
      key,
      mediaType: item.mediaType as MediaType,
      tmdbId: item.tmdbId,
      title: item.title,
      label: v.label,
      weight: v.confidence * decay(item.updatedAt),
      at: item.updatedAt,
    });
  }

  const latest = [...items.map((i) => i.updatedAt), ...swipes.map((s) => s.createdAt), ...passes.map((p) => p.createdAt)]
    .filter(Boolean)
    .sort()
    .pop();
  return {
    signals: [...byKey.values()],
    library: new Set(items.map((i) => keyOf(i.mediaType, i.tmdbId))),
    passedAll: new Set(passes.map((p) => keyOf(p.mediaType, p.tmdbId))),
    passedRecent: new Set(passes.slice(0, 40).map((p) => keyOf(p.mediaType, p.tmdbId))),
    version: `${items.length}.${swipes.length}.${passes.length}.${latest ?? ""}`,
  };
}

// Everyone's feedback, for the community prior. Cached per server instance
// for a while: it moves slowly and is the most expensive thing to load.
let communityCache: { at: number; signals: Signal[] } | null = null;
const COMMUNITY_TTL_MS = 30 * 60 * 1000;

export async function loadCommunitySignals(): Promise<Signal[]> {
  if (communityCache && Date.now() - communityCache.at < COMMUNITY_TTL_MS) {
    return communityCache.signals;
  }
  const [items, swipes] = await Promise.all([
    db.select().from(libraryItems).orderBy(desc(libraryItems.updatedAt)).limit(8000).all(),
    db.select().from(swipeEvents).orderBy(desc(swipeEvents.createdAt)).limit(8000).all(),
  ]);
  const signals: Signal[] = [];
  for (const s of swipes) {
    signals.push({
      key: keyOf(s.mediaType, s.tmdbId),
      mediaType: s.mediaType as MediaType,
      tmdbId: s.tmdbId,
      title: "",
      label: s.liked ? 1 : 0,
      weight: 0.6,
      at: s.createdAt,
    });
  }
  for (const item of items) {
    const v = fromLibrary(item);
    if (!v) continue;
    signals.push({
      key: keyOf(item.mediaType, item.tmdbId),
      mediaType: item.mediaType as MediaType,
      tmdbId: item.tmdbId,
      title: item.title,
      label: v.label,
      weight: v.confidence,
      at: item.updatedAt,
    });
  }
  communityCache = { at: Date.now(), signals };
  return signals;
}

// Collaborative filtering from Watchtrack's own users: people who kept what
// you kept, and what else they kept. Each neighbor counts in proportion to
// how much their taste overlaps yours (cosine over sets of kept titles),
// and a title is only suggested once at least two different people back
// it, so a pick can never point at one person's library.
export type CommunityPick = {
  key: string;
  mediaType: MediaType;
  tmdbId: number;
  title: string;
  posterPath: string | null;
  score: number;
  supporters: number;
};

const KEPT = ["completed", "watching", "watchlist"];

export async function communityPicks(userId: string, mine: Signal[]): Promise<CommunityPick[]> {
  const liked = mine.filter((s) => s.label === 1);
  if (liked.length < 2) return [];
  const myKeys = new Set(liked.map((s) => s.key));
  const ids = [...new Set(liked.map((s) => s.tmdbId))].slice(0, 400);

  // Neighbors: anyone else who kept at least one of the same titles.
  const overlapRows = await db
    .select({ userId: libraryItems.userId, mediaType: libraryItems.mediaType, tmdbId: libraryItems.tmdbId })
    .from(libraryItems)
    .where(inArray(libraryItems.tmdbId, ids))
    .all();
  const neighbors = new Set<string>();
  for (const r of overlapRows) {
    if (r.userId !== userId && myKeys.has(keyOf(r.mediaType, r.tmdbId))) neighbors.add(r.userId);
  }
  if (neighbors.size < 2) return [];

  const rows = await db
    .select()
    .from(libraryItems)
    .where(inArray(libraryItems.userId, [...neighbors].slice(0, 300)))
    .all();
  const kept = new Map<string, LibRow[]>();
  for (const r of rows) {
    if (r.userId === userId || !KEPT.includes(r.status)) continue;
    if (r.rating != null && r.rating < 6) continue;
    const list = kept.get(r.userId);
    if (list) list.push(r);
    else kept.set(r.userId, [r]);
  }

  const acc = new Map<string, CommunityPick & { backers: Set<string> }>();
  for (const [uid, list] of kept) {
    const overlap = list.filter((r) => myKeys.has(keyOf(r.mediaType, r.tmdbId))).length;
    if (!overlap) continue;
    const sim = overlap / Math.sqrt(list.length * myKeys.size);
    for (const r of list) {
      const key = keyOf(r.mediaType, r.tmdbId);
      if (myKeys.has(key)) continue;
      const cur = acc.get(key) ?? {
        key,
        mediaType: r.mediaType as MediaType,
        tmdbId: r.tmdbId,
        title: r.title,
        posterPath: r.posterPath,
        score: 0,
        supporters: 0,
        backers: new Set<string>(),
      };
      cur.score += sim;
      cur.backers.add(uid);
      cur.supporters = cur.backers.size;
      acc.set(key, cur);
    }
  }
  return [...acc.values()]
    .filter((p) => p.supporters >= 2)
    .map((p) => ({ key: p.key, mediaType: p.mediaType, tmdbId: p.tmdbId, title: p.title, posterPath: p.posterPath, score: p.score, supporters: p.supporters }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 60);
}
