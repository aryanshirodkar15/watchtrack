import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { recommend } from "@/lib/recs/engine";

// The For You deck. The ranking lives in lib/recs/engine.ts; this route
// only pages through it: ?offset=&limit= return a wrap-around window over
// the ranked pool, so refreshes rotate through it.
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;

  const url = new URL(req.url);
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 12, 1), 30);
  const offset = Math.max(Number(url.searchParams.get("offset")) || 0, 0);

  const { pool, failed } = await recommend(userId);
  if (pool.length === 0) {
    return NextResponse.json({
      results: [],
      total: 0,
      note: failed
        ? "Could not reach TMDB for recommendations. Try again in a minute."
        : "You've swiped through everything for now. Log or rate a few more titles and fresh picks will appear.",
    });
  }

  const ranked = pool.map((r, i) => ({ ...r, rank: i + 1 }));
  const total = ranked.length;
  const start = offset % total;
  let page = ranked.slice(start, start + limit);
  if (page.length < limit && total > limit) page = page.concat(ranked.slice(0, limit - page.length));
  return NextResponse.json({ results: page, total });
}
