// Seasonal shelves: for a few weeks around a holiday, Home gets a themed
// panel of that season's classics. Each season is a date window (in the
// user's local calendar), the TMDB plot keywords that define it, and how
// the panel looks.

export type Season = {
  id: string;
  title: string;
  subtitle: string;
  keywords: string[]; // TMDB keyword names, resolved to ids at request time
  // Inclusive month/day window. A window that wraps the new year has a
  // start later than its end.
  from: [number, number];
  to: [number, number];
  // Panel colors and the little things drifting across it.
  colors: [string, string];
  accent: string;
  particles: "snow" | "leaves" | "hearts" | "embers" | "sun";
};

export const SEASONS: Season[] = [
  {
    id: "christmas",
    title: "Christmas classics",
    subtitle: "The ones worth rewatching every December. Blanket and hot chocolate recommended.",
    keywords: ["christmas", "santa claus", "christmas eve"],
    from: [12, 1],
    to: [1, 1],
    colors: ["#5b0f14", "#0f3b25"],
    accent: "#ff6b6b",
    particles: "snow",
  },
  {
    id: "valentines",
    title: "Date night classics",
    subtitle: "Love stories for Valentine's, from swoon to heartbreak.",
    keywords: ["valentine's day", "romantic comedy", "love at first sight"],
    from: [2, 1],
    to: [2, 14],
    colors: ["#5a0f33", "#2a0b3d"],
    accent: "#ff7eb6",
    particles: "hearts",
  },
  {
    id: "summer",
    title: "Summer classics",
    subtitle: "Road trips, beach towns and long evenings, for the holidays.",
    keywords: ["summer", "summer vacation", "road trip"],
    from: [6, 15],
    to: [8, 31],
    colors: ["#6b3a05", "#0b4a5a"],
    accent: "#ffcf5a",
    particles: "sun",
  },
  {
    id: "halloween",
    title: "Halloween classics",
    subtitle: "Haunted houses, masked strangers and things that go bump. Lights off.",
    keywords: ["halloween", "haunted house", "slasher"],
    from: [10, 1],
    to: [10, 31],
    colors: ["#4a1d03", "#1a0b24"],
    accent: "#ff9a3c",
    particles: "embers",
  },
  {
    id: "thanksgiving",
    title: "Thanksgiving favorites",
    subtitle: "Family, food and the trip home, for the long weekend.",
    keywords: ["thanksgiving", "family reunion"],
    from: [11, 15],
    to: [11, 30],
    colors: ["#4d2306", "#3a1d0c"],
    accent: "#ffb15e",
    particles: "leaves",
  },
];

// The season a local date falls in, if any. `date` is YYYY-MM-DD.
export function seasonFor(date: string): Season | null {
  const m = Number(date.slice(5, 7));
  const d = Number(date.slice(8, 10));
  if (!m || !d) return null;
  const v = m * 100 + d;
  for (const s of SEASONS) {
    const a = s.from[0] * 100 + s.from[1];
    const b = s.to[0] * 100 + s.to[1];
    if (a <= b ? v >= a && v <= b : v >= a || v <= b) return s;
  }
  return null;
}
