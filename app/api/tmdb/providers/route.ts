import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getProvidersForTitles, type TitleRef } from "@/lib/providers";

// Batch lookup of US streaming providers: { titles: [{ tmdbId, mediaType }] }
// -> { providers: { "movie-155": [...], "tv-1396": [...] } }. Cached per
// title server-side, so repeated page loads don't re-hit TMDB.
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const raw = Array.isArray(body.titles) ? body.titles : [];
  const titles: TitleRef[] = raw
    .filter(
      (t: { tmdbId?: unknown; mediaType?: unknown }) =>
        Number.isInteger(t?.tmdbId) && (t.mediaType === "movie" || t.mediaType === "tv")
    )
    .slice(0, 40); // one page of library items or search results

  if (titles.length === 0) return NextResponse.json({ providers: {} });

  const providers = await getProvidersForTitles(titles);
  return NextResponse.json({ providers });
}
