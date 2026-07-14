// Maps a user's most-watched genre to an accent "mood" applied via
// [data-mood] CSS overrides in globals.css. Genres not listed keep the
// default amber.
const MOODS: Record<string, string> = {
  Action: "ember",
  Adventure: "ember",
  "Action & Adventure": "ember",
  Western: "ember",
  Horror: "blood",
  Thriller: "blood",
  Crime: "blood",
  Mystery: "blood",
  War: "blood",
  "War & Politics": "blood",
  "Science Fiction": "neon",
  "Sci-Fi & Fantasy": "neon",
  Fantasy: "neon",
  Animation: "neon",
  Comedy: "verdant",
  Family: "verdant",
  Kids: "verdant",
  Reality: "verdant",
  Talk: "verdant",
  Romance: "rose",
  Soap: "rose",
};

export function moodForGenre(genre: string | undefined): string | null {
  return genre ? MOODS[genre] ?? null : null;
}
