// TMDB names some series genres as pairs ("Action & Adventure", "Sci-Fi &
// Fantasy") where films use the single genres. Read through this so a show
// counts toward "Action" and "Adventure" like a film does, and lists never
// show both "Action" and "Action & Adventure".
const SPLIT: Record<string, string[]> = {
  "Action & Adventure": ["Action", "Adventure"],
  "Sci-Fi & Fantasy": ["Science Fiction", "Fantasy"],
  "War & Politics": ["War"],
};

// A library row's comma-separated genres, with pairs split and duplicates
// dropped, in their original order.
export function genreList(genres: string | null | undefined): string[] {
  const out: string[] = [];
  for (const raw of (genres ?? "").split(",")) {
    const g = raw.trim();
    if (!g) continue;
    for (const one of SPLIT[g] ?? [g]) if (!out.includes(one)) out.push(one);
  }
  return out;
}
