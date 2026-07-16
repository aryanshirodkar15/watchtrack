import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { searchPeople, getPersonCredits, matchingPerson } from "@/lib/tmdb";

// Resolve a name to the titles that person acted in, directed, or wrote.
// The library page uses this to filter your own shelf by a person, without
// having to store cast and crew on every row.
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 3) return NextResponse.json({ person: null, keys: [] });

  try {
    const people = await searchPeople(q);
    const person = matchingPerson(people, q);
    if (!person) return NextResponse.json({ person: null, keys: [] });

    const credits = await getPersonCredits(person.id);
    return NextResponse.json({
      person: { id: person.id, name: person.name },
      keys: credits.map((c) => `${c.media_type}-${c.id}`),
    });
  } catch {
    return NextResponse.json({ person: null, keys: [] });
  }
}
