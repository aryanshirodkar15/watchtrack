import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getCandidates } from "@/lib/tmdb";

// GET ?type=movie|tv&id=123: a handful of titles related to one the user
// just picked, so the picker grid grows toward their taste.
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const url = new URL(req.url);
  const type = url.searchParams.get("type");
  const id = Number(url.searchParams.get("id"));
  if ((type !== "movie" && type !== "tv") || !Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  try {
    const { recs, similar } = await getCandidates(id, type);
    const seen = new Set<number>([id]);
    const items = [...recs, ...similar]
      .filter((r) => r.poster_path && (r.vote_count ?? 0) >= 100)
      .filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)))
      .slice(0, 6)
      .map((r) => ({
        id: r.id,
        mediaType: type,
        title: (type === "movie" ? r.title : r.name) ?? "",
        posterPath: r.poster_path as string,
        year: (r.release_date ?? r.first_air_date ?? "").slice(0, 4),
      }));
    return NextResponse.json({ items });
  } catch {
    return NextResponse.json({ items: [] });
  }
}
