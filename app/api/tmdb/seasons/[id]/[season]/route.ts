import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getSeasonDetail } from "@/lib/tmdb";

// The episodes of one season, for the chat attach flow's episode picker.
// Fetched only once a season is chosen. getSeasonDetail is cached in-process.
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string; season: string }> }
) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id, season } = await params;
  const tvId = Number(id);
  const seasonNumber = Number(season);
  if (!Number.isInteger(tvId) || tvId <= 0 || !Number.isInteger(seasonNumber) || seasonNumber < 0) {
    return NextResponse.json({ error: "Bad id" }, { status: 400 });
  }

  try {
    const d = await getSeasonDetail(tvId, seasonNumber);
    const episodes = (d.episodes ?? []).map((e) => ({
      number: e.episode_number,
      name: e.name,
    }));
    return NextResponse.json({ episodes });
  } catch {
    return NextResponse.json({ error: "Could not load episodes" }, { status: 502 });
  }
}
