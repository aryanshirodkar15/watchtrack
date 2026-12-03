import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";
import { defaultUsernameBase, uniqueUsername } from "@/lib/username";

// Local file database in development; Turso (hosted libSQL) in production,
// where serverless filesystems are ephemeral. Set TURSO_DATABASE_URL and
// TURSO_AUTH_TOKEN in the deployment environment.
const client = createClient({
  url: process.env.TURSO_DATABASE_URL ?? "file:watchtrack.db",
  authToken: process.env.TURSO_AUTH_TOKEN,
});

export const db = drizzle(client, { schema });

// Create tables on first run if they don't exist. Simple approach for a
// small app; swap for real drizzle-kit migrations later. Skipped during
// `next build`, where parallel page-data workers would contend for the DB.
if (process.env.NEXT_PHASE !== "phase-production-build") {
  if (!process.env.TURSO_DATABASE_URL) {
    // Local file mode: tolerate concurrent processes (dev server + scripts).
    await client.execute("PRAGMA busy_timeout = 10000");
    await client.execute("PRAGMA journal_mode = WAL");
  }
  await client.executeMultiple(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  username TEXT,
  password_hash TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  seen_update TEXT,
  terms_accepted_at INTEGER,
  onboarded_at INTEGER
);
CREATE TABLE IF NOT EXISTS library_items (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  tmdb_id INTEGER NOT NULL,
  media_type TEXT NOT NULL,
  title TEXT NOT NULL,
  poster_path TEXT,
  runtime_minutes INTEGER NOT NULL DEFAULT 0,
  genres TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'watchlist',
  rating REAL,
  episodes_watched INTEGER NOT NULL DEFAULT 0,
  total_episodes INTEGER,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS seasons (
  library_item_id TEXT NOT NULL REFERENCES library_items(id),
  season_number INTEGER NOT NULL,
  name TEXT NOT NULL,
  episode_count INTEGER NOT NULL DEFAULT 0,
  air_date TEXT,
  PRIMARY KEY (library_item_id, season_number)
);
CREATE TABLE IF NOT EXISTS watched_episodes (
  library_item_id TEXT NOT NULL REFERENCES library_items(id),
  season_number INTEGER NOT NULL,
  episode_number INTEGER NOT NULL,
  runtime_minutes INTEGER NOT NULL DEFAULT 0,
  watched_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (library_item_id, season_number, episode_number)
);
CREATE TABLE IF NOT EXISTS groups (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS group_members (
  group_id TEXT NOT NULL REFERENCES groups(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  joined_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (group_id, user_id)
);
CREATE TABLE IF NOT EXISTS group_items (
  group_id TEXT NOT NULL REFERENCES groups(id),
  media_type TEXT NOT NULL,
  tmdb_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  poster_path TEXT,
  added_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (group_id, media_type, tmdb_id)
);
CREATE TABLE IF NOT EXISTS friend_recs (
  from_user TEXT NOT NULL REFERENCES users(id),
  to_user TEXT NOT NULL REFERENCES users(id),
  media_type TEXT NOT NULL,
  tmdb_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  poster_path TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (from_user, to_user, media_type, tmdb_id)
);
CREATE TABLE IF NOT EXISTS rec_passes (
  user_id TEXT NOT NULL REFERENCES users(id),
  media_type TEXT NOT NULL,
  tmdb_id INTEGER NOT NULL,
  genre_ids TEXT NOT NULL DEFAULT '[]',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, media_type, tmdb_id)
);
CREATE TABLE IF NOT EXISTS swipe_events (
  user_id TEXT NOT NULL REFERENCES users(id),
  media_type TEXT NOT NULL,
  tmdb_id INTEGER NOT NULL,
  liked INTEGER NOT NULL,
  genre_ids TEXT NOT NULL DEFAULT '[]',
  vote_average REAL,
  vote_count INTEGER,
  year INTEGER,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, media_type, tmdb_id)
);
CREATE TABLE IF NOT EXISTS auth_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS auth_attempts (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  reset_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS friendships (
  requester_id TEXT NOT NULL REFERENCES users(id),
  addressee_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (requester_id, addressee_id)
);
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  from_user TEXT NOT NULL REFERENCES users(id),
  to_user TEXT NOT NULL REFERENCES users(id),
  body TEXT NOT NULL DEFAULT '',
  media_type TEXT,
  tmdb_id INTEGER,
  title TEXT,
  poster_path TEXT,
  stamp TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  read_at TEXT
);
CREATE TABLE IF NOT EXISTS title_features (
  tmdb_id INTEGER NOT NULL,
  media_type TEXT NOT NULL,
  tokens TEXT NOT NULL DEFAULT '{}',
  title TEXT NOT NULL DEFAULT '',
  fetched_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (tmdb_id, media_type)
);
CREATE TABLE IF NOT EXISTS provider_cache (
  tmdb_id INTEGER NOT NULL,
  media_type TEXT NOT NULL,
  providers TEXT NOT NULL DEFAULT '[]',
  fetched_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (tmdb_id, media_type)
);
`);

  // Migrations for databases created before these columns existed. ALTER ADD
  // COLUMN throws if the column is already there, which is fine.
  try {
    await client.execute("ALTER TABLE users ADD COLUMN username TEXT");
  } catch {}
  try {
    await client.execute("ALTER TABLE users ADD COLUMN seen_update TEXT");
  } catch {}
  // Ratings became verdicts (lib/verdict.ts): Must watch (7 and up, stored
  // as 9), Maybe watch (stored as 6), Don't watch (4 and below, stored as
  // 3). Convert every library's 1-10 ratings once, keeping each original
  // score in rating_before_verdict. Both updates skip rows already
  // converted, so this is a no-op on every later start.
  try {
    await client.execute("ALTER TABLE library_items ADD COLUMN rating_before_verdict REAL");
  } catch {}
  try {
    await client.execute(`
      UPDATE library_items SET rating_before_verdict = rating
      WHERE rating IS NOT NULL AND rating NOT IN (9, 6, 3) AND rating_before_verdict IS NULL`);
    await client.execute(`
      UPDATE library_items
      SET rating = CASE WHEN rating >= 7 THEN 9 WHEN rating <= 4 THEN 3 ELSE 6 END
      WHERE rating IS NOT NULL AND rating NOT IN (9, 6, 3)`);
  } catch {}
  // Series progress used to count specials (season 0) in "X of Y episodes",
  // so marking a show complete could read "191 of 134". Recount regular
  // episodes only, for rows that are off. Cheap, and a no-op once fixed.
  try {
    await client.execute(`
      UPDATE library_items
      SET episodes_watched = (
        SELECT count(*) FROM watched_episodes w
        WHERE w.library_item_id = library_items.id AND w.season_number > 0
      )
      WHERE media_type = 'tv'
        AND EXISTS (SELECT 1 FROM watched_episodes w WHERE w.library_item_id = library_items.id AND w.season_number = 0)
        AND episodes_watched != (
          SELECT count(*) FROM watched_episodes w
          WHERE w.library_item_id = library_items.id AND w.season_number > 0
        )`);
  } catch {}
  try {
    await client.execute("ALTER TABLE users ADD COLUMN terms_accepted_at INTEGER");
  } catch {}
  let addedOnboardedColumn = false;
  try {
    await client.execute("ALTER TABLE users ADD COLUMN onboarded_at INTEGER");
    addedOnboardedColumn = true;
  } catch {}
  // Accounts from before the first-run picker: anyone who already has titles
  // counts as onboarded. An empty library gets the picker once, since that
  // home is just as empty as a brand-new one.
  if (addedOnboardedColumn) {
    await client.execute({
      sql: "UPDATE users SET onboarded_at = ? WHERE onboarded_at IS NULL AND id IN (SELECT DISTINCT user_id FROM library_items)",
      args: [Date.now()],
    });
  }
  try {
    await client.execute("ALTER TABLE library_items ADD COLUMN watched_on TEXT");
  } catch {}
  try {
    await client.execute(
      "ALTER TABLE library_items ADD COLUMN rewatches INTEGER NOT NULL DEFAULT 0"
    );
  } catch {}
  let addedVerifiedColumn = false;
  try {
    await client.execute("ALTER TABLE users ADD COLUMN email_verified INTEGER");
    addedVerifiedColumn = true;
  } catch {}
  // Accounts that existed before verification did were never asked to
  // confirm, so treat them as confirmed. Locking real people out to enforce
  // a rule introduced after they signed up would be the wrong trade.
  if (addedVerifiedColumn) {
    await client.execute({
      sql: "UPDATE users SET email_verified = ? WHERE email_verified IS NULL",
      args: [Date.now()],
    });
  }
  await client.execute(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users(username)"
  );

  // Give every account a handle. Signup requires one, so this only ever
  // catches accounts made before usernames existed; once they all have one
  // the select comes back empty and this costs nothing.
  const legacy = await client.execute(
    "SELECT id, name, email FROM users WHERE username IS NULL OR trim(username) = ''"
  );
  if (legacy.rows.length > 0) {
    const existing = await client.execute(
      "SELECT username FROM users WHERE username IS NOT NULL AND trim(username) != ''"
    );
    const taken = new Set(existing.rows.map((r) => String(r.username)));
    for (const row of legacy.rows) {
      const base = defaultUsernameBase(
        row.name == null ? null : String(row.name),
        String(row.email ?? "")
      );
      const username = uniqueUsername(base, taken);
      taken.add(username);
      try {
        await client.execute({
          sql: "UPDATE users SET username = ? WHERE id = ?",
          args: [username, String(row.id)],
        });
      } catch {
        // Another instance won the race for this handle; it'll get one on
        // the next boot rather than blocking startup.
      }
    }
  }
}
