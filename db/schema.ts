import { sqliteTable, text, integer, real, primaryKey } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  // Unique handle for finding friends; lowercase letters, digits, underscores.
  // Nullable because accounts predating usernames set theirs on /profile.
  username: text("username").unique(),
  // When the address was proven reachable. Null means the account exists but
  // cannot sign in yet.
  emailVerified: integer("email_verified"),
  passwordHash: text("password_hash").notNull(),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  // The last What's New release this account acknowledged. Null (or an older
  // id) means the current changelog is shown once on their next visit. See
  // lib/whatsNew.ts.
  seenUpdate: text("seen_update"),
  // When the user accepted the terms. Null means they never have, which gates
  // them out of chat until they do. New accounts accept at sign-up.
  termsAcceptedAt: integer("terms_accepted_at"),
  // When the user finished (or skipped) the first-run title picker. Null
  // sends them to /welcome once, so a new home never starts empty.
  onboardedAt: integer("onboarded_at"),
});

// Single-use links emailed out: confirming an address, and resetting a
// forgotten password. Only a digest of the token is kept, so the table is
// useless to anyone who reads it.
export const authTokens = sqliteTable("auth_tokens", {
  tokenHash: text("token_hash").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id),
  kind: text("kind").notNull(), // 'verify' | 'reset'
  expiresAt: integer("expires_at").notNull(),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
});

// One row per title a user has added to their library.
export const libraryItems = sqliteTable("library_items", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id),
  tmdbId: integer("tmdb_id").notNull(),
  mediaType: text("media_type").notNull(), // 'movie' | 'tv'
  title: text("title").notNull(),
  posterPath: text("poster_path"),
  runtimeMinutes: integer("runtime_minutes").notNull().default(0), // per-episode for tv, total for movie
  genres: text("genres").notNull().default(""), // comma-separated genre names, for recs
  status: text("status").notNull().default("watchlist"), // watchlist | watching | completed | dropped
  rating: real("rating"), // user's own 0-10 rating, optional
  episodesWatched: integer("episodes_watched").notNull().default(0), // for tv shows
  totalEpisodes: integer("total_episodes"), // for tv shows, if known
  // When it was watched: a full date (YYYY-MM-DD) set automatically on
  // completion, or a rough year (YYYY) backdated by hand. Null = unknown.
  watchedOn: text("watched_on"),
  // Times watched beyond the first. Counted into the hours.
  rewatches: integer("rewatches").notNull().default(0),
  updatedAt: text("updated_at").default(sql`CURRENT_TIMESTAMP`),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
});

// One row per TMDB season of a series in someone's library. Populated when
// the title is added; episode lists are fetched lazily per season.
export const seasons = sqliteTable(
  "seasons",
  {
    libraryItemId: text("library_item_id").notNull().references(() => libraryItems.id),
    seasonNumber: integer("season_number").notNull(), // TMDB season number; 0 = specials
    name: text("name").notNull(),
    episodeCount: integer("episode_count").notNull().default(0),
    airDate: text("air_date"),
  },
  (t) => [primaryKey({ columns: [t.libraryItemId, t.seasonNumber] })]
);

// One row per episode a user has marked watched, with the episode's own
// runtime so stats can sum real minutes instead of a show-wide average.
export const watchedEpisodes = sqliteTable(
  "watched_episodes",
  {
    libraryItemId: text("library_item_id").notNull().references(() => libraryItems.id),
    seasonNumber: integer("season_number").notNull(),
    episodeNumber: integer("episode_number").notNull(),
    runtimeMinutes: integer("runtime_minutes").notNull().default(0),
    watchedAt: text("watched_at").default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => [primaryKey({ columns: [t.libraryItemId, t.seasonNumber, t.episodeNumber] })]
);

// Watch groups: create one, share the join code, build a list together.
export const groups = sqliteTable("groups", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  code: text("code").notNull().unique(), // short join code, e.g. "K7M2QX"
  createdBy: text("created_by").notNull().references(() => users.id),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
});

export const groupMembers = sqliteTable(
  "group_members",
  {
    groupId: text("group_id").notNull().references(() => groups.id),
    userId: text("user_id").notNull().references(() => users.id),
    joinedAt: text("joined_at").default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.userId] })]
);

// The group's shared list; every member can add and remove.
export const groupItems = sqliteTable(
  "group_items",
  {
    groupId: text("group_id").notNull().references(() => groups.id),
    mediaType: text("media_type").notNull(),
    tmdbId: integer("tmdb_id").notNull(),
    title: text("title").notNull(),
    posterPath: text("poster_path"),
    addedBy: text("added_by").notNull().references(() => users.id),
    createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.mediaType, t.tmdbId] })]
);

// A title one friend sent to another. Deleted when dismissed or added.
export const friendRecs = sqliteTable(
  "friend_recs",
  {
    fromUser: text("from_user").notNull().references(() => users.id),
    toUser: text("to_user").notNull().references(() => users.id),
    mediaType: text("media_type").notNull(),
    tmdbId: integer("tmdb_id").notNull(),
    title: text("title").notNull(),
    posterPath: text("poster_path"),
    createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => [primaryKey({ columns: [t.fromUser, t.toUser, t.mediaType, t.tmdbId] })]
);

// Direct messages between friends. A message is a note, a title with a
// timestamp ("the scene at S2 E5 12:34"), or both. Wiped with the account.
export const messages = sqliteTable("messages", {
  id: text("id").primaryKey(),
  fromUser: text("from_user").notNull().references(() => users.id),
  toUser: text("to_user").notNull().references(() => users.id),
  body: text("body").notNull().default(""),
  // Optional title attachment.
  mediaType: text("media_type"), // 'movie' | 'tv'
  tmdbId: integer("tmdb_id"),
  title: text("title"),
  posterPath: text("poster_path"),
  // Freeform timestamp into the title, e.g. "S2 E5 12:34" or "1:12:05".
  stamp: text("stamp"),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  readAt: text("read_at"),
});

// One row per recommendation the user swiped away. Feeds the recommender:
// passed titles never come back, and their genres get down-ranked.
export const recPasses = sqliteTable(
  "rec_passes",
  {
    userId: text("user_id").notNull().references(() => users.id),
    mediaType: text("media_type").notNull(),
    tmdbId: integer("tmdb_id").notNull(),
    genreIds: text("genre_ids").notNull().default("[]"), // JSON array of TMDB genre ids
    createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => [primaryKey({ columns: [t.userId, t.mediaType, t.tmdbId] })]
);

// Swipe interactions with the feature snapshot the deck showed at the time:
// one row per title a user swiped, in either direction. This is the training
// data for the learned preference model (lib/recs/) — richer than
// rec_passes because it captures right swipes too, and the title's era,
// rating, and popularity, so the model can learn more than genres.
export const swipeEvents = sqliteTable(
  "swipe_events",
  {
    userId: text("user_id").notNull().references(() => users.id),
    mediaType: text("media_type").notNull(),
    tmdbId: integer("tmdb_id").notNull(),
    liked: integer("liked").notNull(), // 1 = right swipe, 0 = left swipe
    genreIds: text("genre_ids").notNull().default("[]"), // JSON array of TMDB genre ids
    voteAverage: real("vote_average"),
    voteCount: integer("vote_count"),
    year: integer("year"),
    createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => [primaryKey({ columns: [t.userId, t.mediaType, t.tmdbId] })]
);

// Rate-limit counters for the auth endpoints, keyed by scope:ip. Stored in
// the database so limits hold across serverless instances.
export const authAttempts = sqliteTable("auth_attempts", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  resetAt: integer("reset_at").notNull(),
});

// One row per friend request: requester asked, addressee accepts (status
// flips to 'accepted') or declines (row is deleted).
export const friendships = sqliteTable(
  "friendships",
  {
    requesterId: text("requester_id").notNull().references(() => users.id),
    addresseeId: text("addressee_id").notNull().references(() => users.id),
    status: text("status").notNull().default("pending"), // pending | accepted
    createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => [primaryKey({ columns: [t.requesterId, t.addresseeId] })]
);

// Cached TMDB watch-provider data, one row per title, so repeated page loads
// don't re-hit TMDB. `providers` is the JSON-encoded US provider list.
export const providerCache = sqliteTable(
  "provider_cache",
  {
    tmdbId: integer("tmdb_id").notNull(),
    mediaType: text("media_type").notNull(), // 'movie' | 'tv'
    providers: text("providers").notNull().default("[]"),
    fetchedAt: text("fetched_at").default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => [primaryKey({ columns: [t.tmdbId, t.mediaType] })]
);

// What a title is made of, for the recommender: TMDB metadata flattened into
// tokens (genres, plot keywords, director, lead cast, studio, language,
// decade) with display names. Public catalog data, shared by every user and
// fetched once per title, so ranking never waits on TMDB for a title it has
// already seen. See lib/recs/features.ts.
export const titleFeatures = sqliteTable(
  "title_features",
  {
    tmdbId: integer("tmdb_id").notNull(),
    mediaType: text("media_type").notNull(), // 'movie' | 'tv'
    tokens: text("tokens").notNull().default("{}"), // JSON { token: label }
    title: text("title").notNull().default(""),
    fetchedAt: text("fetched_at").default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => [primaryKey({ columns: [t.tmdbId, t.mediaType] })]
);
