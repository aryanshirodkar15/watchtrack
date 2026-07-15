import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import {
  searchKeywordIds,
  discoverByKeywords,
  searchMulti,
  searchPeople,
  getPersonCredits,
  type TmdbSearchResult,
} from "@/lib/tmdb";
import { isRateLimited, recordAttempt } from "@/lib/ratelimit";

// "I remember the plot but not the title" search.
//
// 1. Pull the informative terms out of the description, and any names that
//    look like actors ("Tom Cruise flies a jet...").
// 2. Resolve each term to TMDB keywords (TMDB's plot tags) and discover
//    titles tagged with them, per term, so we know which plot concepts
//    each candidate actually hit. Named actors contribute their filmography
//    as another concept. A title search on the strongest terms is mixed in
//    for people who half-remember words from the title.
// 3. Score every candidate: fraction of the user's concepts it matched
//    (plot tags and actors alike), plus token overlap between the
//    description and the candidate's overview, plus a small popularity
//    prior. Returned as a 0-100 match score.

const STOPWORDS = new Set(
  (
    "the a an and or but of in on at to for from with without about into over after before " +
    "under between out up down is are was were be been being have has had do does did will " +
    "would can could should may might must not no yes it its this that these those there here " +
    "he she they them his her their my your our me you we i who whom which what when where why " +
    "how all any some few more most other another such only own same so than too very just also " +
    "then once movie film show series watched remember think maybe kind sort like really guy man " +
    "woman girl boy person people something someone one two get gets got goes went come comes came"
  ).split(/\s+/)
);

function tokenize(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOPWORDS.has(w));
}

// Runs of capitalised words look like names ("Tom Cruise", "Ana de Armas").
// Anything that isn't a real person simply finds nobody on TMDB.
function candidateNames(text: string): string[] {
  const matches = text.match(/\b[A-Z][a-z]+(?:\s+(?:de|van|von|la|di)?\s*[A-Z][a-z]+)+\b/g) ?? [];
  return [...new Set(matches)].slice(0, 2);
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = (session.user as { id: string }).id;

  // Each plot search fans out to ~a dozen TMDB calls; keep it civil.
  if (await isRateLimited(`plot:${userId}`, 20)) {
    return NextResponse.json(
      { error: "Too many plot searches. Give it a few minutes." },
      { status: 429 }
    );
  }
  await recordAttempt(`plot:${userId}`, 10 * 60 * 1000);

  const { description } = (await req.json()) as { description?: string };
  const text = String(description ?? "").trim();
  if (text.length < 10 || text.length > 1000) {
    return NextResponse.json(
      { error: "Describe the plot in 10-1000 characters." },
      { status: 400 }
    );
  }

  const names = candidateNames(text);
  // Don't let an actor's name double as a plot keyword ("cruise", "pitt").
  const nameWords = new Set(names.flatMap((n) => tokenize(n)));
  const queryTokens = [...new Set(tokenize(text))];
  // Longer words tend to be the specific ones (amnesia, submarine, heist).
  const terms = [...queryTokens]
    .filter((t) => !nameWords.has(t))
    .sort((a, b) => b.length - a.length)
    .slice(0, 5);

  // Which candidates were found by which concept (a plot tag or an actor).
  type Cand = {
    item: TmdbSearchResult & { media_type: "movie" | "tv" };
    hits: Set<string>;
    people: Set<string>;
  };
  const candidates = new Map<string, Cand>();
  const absorb = (
    list: TmdbSearchResult[],
    term: string | null,
    opts?: { person?: string; take?: number }
  ) => {
    for (const r of list.slice(0, opts?.take ?? 12)) {
      if (!r.poster_path || !r.overview) continue;
      const mt = r.media_type as "movie" | "tv";
      const key = `${mt}-${r.id}`;
      const existing = candidates.get(key);
      if (existing) {
        if (term) existing.hits.add(term);
        if (opts?.person) existing.people.add(opts.person);
      } else {
        candidates.set(key, {
          item: { ...r, media_type: mt },
          hits: new Set(term ? [term] : []),
          people: new Set(opts?.person ? [opts.person] : []),
        });
      }
    }
  };

  const matchedPeople: string[] = [];

  await Promise.all([
    // Plot-concept discovery, tracked per term.
    ...terms.map(async (term) => {
      try {
        const ids = await searchKeywordIds(term);
        if (ids.length === 0) return;
        const [movies, shows] = await Promise.all([
          discoverByKeywords("movie", ids),
          discoverByKeywords("tv", ids),
        ]);
        absorb(movies, term);
        absorb(shows, term);
      } catch {
        // one bad term shouldn't sink the search
      }
    }),
    // Named actors: their filmography counts as a concept of its own.
    ...names.map(async (name) => {
      try {
        const people = await searchPeople(name);
        const person = people[0];
        if (!person) return;
        const credits = await getPersonCredits(person.id);
        matchedPeople.push(person.name);
        absorb(credits, `person:${person.name}`, { person: person.name, take: 25 });
      } catch {
        // a name that resolves to nobody just contributes nothing
      }
    }),
    // Half-remembered title words.
    (async () => {
      try {
        absorb(await searchMulti(terms.slice(0, 3).join(" ")), null);
      } catch {}
    })(),
  ]);

  // Actors that actually resolved count toward the concept total.
  const conceptTotal = terms.length + matchedPeople.length;

  // Plot words minus the actor's name, so an overview that merely repeats
  // the name doesn't inflate the text overlap.
  const querySet = new Set(queryTokens.filter((t) => !nameWords.has(t)));
  const scored = [...candidates.values()]
    .map(({ item, hits, people }) => {
      const candTokens = new Set(tokenize(`${item.title ?? item.name} ${item.overview}`));
      let overlap = 0;
      for (const t of querySet) if (candTokens.has(t)) overlap++;
      const dice = (2 * overlap) / (querySet.size + candTokens.size || 1);
      const conceptFrac = conceptTotal > 0 ? hits.size / conceptTotal : 0;
      const popularity = Math.min((item.vote_count ?? 0) / 2000, 1) * 0.08;
      const raw = 0.5 * conceptFrac + 0.42 * Math.min(dice * 4, 1) + popularity;
      return {
        ...item,
        matchScore: Math.round(Math.min(raw, 0.99) * 100),
        viaPerson: people.size > 0 ? [...people].join(", ") : undefined,
      };
    })
    .filter((r) => r.matchScore >= 15)
    .sort((a, b) => b.matchScore - a.matchScore)
    .slice(0, 12);

  return NextResponse.json({ results: scored, people: matchedPeople });
}
