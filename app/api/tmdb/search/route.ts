import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import {
  searchMulti,
  searchPeople,
  getPersonCredits,
  matchingPerson,
  type TmdbSearchResult,
} from "@/lib/tmdb";

type Result = TmdbSearchResult & { viaPerson?: string };

export async function GET(req: Request) {
  const session = await auth();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const query = searchParams.get("q");
  if (!query) return NextResponse.json({ results: [] });

  try {
    // Search titles and people at once: typing an actor's name should turn
    // up what they're in, not nothing.
    const [titles, people] = await Promise.all([
      searchMulti(query),
      searchPeople(query).catch(() => []),
    ]);

    const results: Result[] = [...titles];
    const person = matchingPerson(people, query);
    if (person) {
      const credits = await getPersonCredits(person.id).catch(() => []);
      const seen = new Set(results.map((r) => `${r.media_type}-${r.id}`));
      for (const c of credits) {
        const key = `${c.media_type}-${c.id}`;
        if (seen.has(key) || !c.poster_path) continue;
        seen.add(key);
        results.push({ ...c, viaPerson: person.name });
        if (results.length >= 30) break;
      }
    }

    return NextResponse.json({ results });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Search failed" },
      { status: 500 }
    );
  }
}
