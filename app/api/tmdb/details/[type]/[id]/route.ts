import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getFullDetails } from "@/lib/tmdb";

// Client-facing full details for the "Read more" modal on the deck.
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ type: string; id: string }> }
) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { type, id } = await params;
  if (type !== "movie" && type !== "tv") {
    return NextResponse.json({ error: "Bad type" }, { status: 400 });
  }
  const tmdbId = Number(id);
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
    return NextResponse.json({ error: "Bad id" }, { status: 400 });
  }

  try {
    const d = await getFullDetails(tmdbId, type);
    return NextResponse.json({
      tagline: d.tagline ?? "",
      overview: d.overview ?? "",
      voteAverage: d.vote_average ?? null,
      voteCount: d.vote_count ?? 0,
      runtime: type === "movie" ? d.runtime ?? null : null,
      seasons: type === "tv" ? d.number_of_seasons ?? null : null,
      episodes: type === "tv" ? d.number_of_episodes ?? null : null,
      episodeRuntime: type === "tv" ? d.episode_run_time?.[0] ?? null : null,
      genres: (d.genres ?? []).map((g: { name: string }) => g.name),
      cast: (d.credits?.cast ?? []).slice(0, 6).map((c: { name: string; character?: string; profile_path: string | null }) => ({
        name: c.name,
        character: c.character ?? "",
        profilePath: c.profile_path,
      })),
      providers: (d["watch/providers"]?.results?.US?.flatrate ?? []).map(
        (p: { provider_name: string }) => p.provider_name
      ),
    });
  } catch {
    return NextResponse.json({ error: "Could not load details" }, { status: 502 });
  }
}
