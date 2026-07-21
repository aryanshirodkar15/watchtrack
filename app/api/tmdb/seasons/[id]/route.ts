import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getFullDetails } from "@/lib/tmdb";

type TmdbSeasonSummary = {
  season_number: number;
  name: string;
  episode_count: number;
};

// The season list for one series, for the chat attach flow's season picker.
// Episode counts come with it, so the episode picker needs no extra call
// until a season is actually chosen.
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const tvId = Number(id);
  if (!Number.isInteger(tvId) || tvId <= 0) {
    return NextResponse.json({ error: "Bad id" }, { status: 400 });
  }

  try {
    const d = await getFullDetails(tvId, "tv");
    const seasons = ((d.seasons ?? []) as TmdbSeasonSummary[])
      // Drop empty and yet-to-air seasons; specials (season 0) stay, since
      // people do point at them.
      .filter((s) => (s.episode_count ?? 0) > 0)
      .map((s) => ({
        seasonNumber: s.season_number,
        name: s.name,
        episodeCount: s.episode_count,
      }));
    return NextResponse.json({ seasons });
  } catch {
    return NextResponse.json({ error: "Could not load seasons" }, { status: 502 });
  }
}
