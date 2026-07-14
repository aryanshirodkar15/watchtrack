import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";
import path from "path";

const sqlite = new Database(path.join(process.cwd(), "watchtrack.db"));
sqlite.pragma("journal_mode = WAL");

export const db = drizzle(sqlite, { schema });

// Create tables on first run if they don't exist. Simple approach for a
// small local-first app; swap for real drizzle-kit migrations later.
sqlite.exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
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
CREATE TABLE IF NOT EXISTS provider_cache (
  tmdb_id INTEGER NOT NULL,
  media_type TEXT NOT NULL,
  providers TEXT NOT NULL DEFAULT '[]',
  fetched_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (tmdb_id, media_type)
);
`);
