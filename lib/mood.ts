// Maps a user's most-watched genre to a "mood" applied via [data-mood] in
// globals.css: an accent color plus the two colors of the ambient light
// behind the page. Every TMDB genre (movie + tv) is covered; only a
// brand-new library falls back to the default amber.
const MOODS: Record<string, string> = {
  // ember: orange-red accent, warm orange and gold light
  Action: "ember",
  Adventure: "ember",
  "Action & Adventure": "ember",
  Western: "ember",
  // blood: red accent, red and deep crimson light
  Horror: "blood",
  Thriller: "blood",
  Crime: "blood",
  Mystery: "blood",
  War: "blood",
  "War & Politics": "blood",
  // neon: cyan accent, cyan and indigo light
  "Science Fiction": "neon",
  "Sci-Fi & Fantasy": "neon",
  Fantasy: "neon",
  Animation: "neon",
  // verdant: green accent, green and yellow light
  Comedy: "verdant",
  Family: "verdant",
  Kids: "verdant",
  Reality: "verdant",
  Talk: "verdant",
  // rose: pink accent, pink and peach light
  Romance: "rose",
  Soap: "rose",
  // velvet: violet accent, violet and magenta light
  Drama: "velvet",
  // archive: sand accent, warm brown and amber light
  Documentary: "archive",
  History: "archive",
  News: "archive",
  "TV Movie": "archive",
  // groove: yellow accent, yellow and indigo light
  Music: "groove",
};

export function moodForGenre(genre: string | undefined): string | null {
  return genre ? MOODS[genre] ?? null : null;
}
