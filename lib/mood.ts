// Maps a user's most-watched genre to an accent "mood" applied via
// [data-mood] CSS overrides in globals.css. Every TMDB genre (movie + tv)
// is covered; only a brand-new library falls back to the default amber.
const MOODS: Record<string, string> = {
  // hot ember + hazard cross-hatch
  Action: "ember",
  Adventure: "ember",
  "Action & Adventure": "ember",
  Western: "ember",
  // blood red + case-file scanlines
  Horror: "blood",
  Thriller: "blood",
  Crime: "blood",
  Mystery: "blood",
  War: "blood",
  "War & Politics": "blood",
  // neon cyan + starfield
  "Science Fiction": "neon",
  "Sci-Fi & Fantasy": "neon",
  Fantasy: "neon",
  Animation: "neon",
  // fresh green + halftone dots
  Comedy: "verdant",
  Family: "verdant",
  Kids: "verdant",
  Reality: "verdant",
  Talk: "verdant",
  // rose pink + pinstripes
  Romance: "rose",
  Soap: "rose",
  // theatre violet + stage-curtain drapes and a spotlight fade
  Drama: "velvet",
  // archive sand + ruled ledger paper
  Documentary: "archive",
  History: "archive",
  News: "archive",
  "TV Movie": "archive",
  // magenta + vinyl grooves
  Music: "groove",
};

export function moodForGenre(genre: string | undefined): string | null {
  return genre ? MOODS[genre] ?? null : null;
}
