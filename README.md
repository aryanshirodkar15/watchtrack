# Watchtrack

Track every film and series you finish, see the hours add up, and get
recommendations for what to watch next.

![Dashboard: total hours, counters, genre breakdown](docs/screenshots/dashboard.png)

<p align="center">
  <img src="docs/screenshots/library.png" alt="Library: statuses, episode progress, stream-on badges" width="49%">
  <img src="docs/screenshots/search.png" alt="Search: TMDB results with streaming availability" width="49%">
</p>

## What works right now

- **Email + password login** (Auth.js / NextAuth v5, JWT sessions, bcrypt hashing)
- **Search films and series** via TMDB, add them to your library
- **Status tracking**: watchlist / watching / completed / dropped
- **Season & episode tracking**: every series expands into its seasons, each
  episode has a checkbox, and whole seasons can be marked watched in one click.
  Finishing every season flips the show to completed automatically.
- **"Stream on" badges**: provider logos (US region) on library items and
  search results, from TMDB's watch-provider data, cached locally per title
- **Ratings** (1-10) per title
- **Steam-style hours**: total runtime watched, hours by genre, biggest time sink
- **Recommendations**: content-based, seeded from your highest-rated titles

Movies only count their runtime once marked completed. Series sum the real
runtimes of the episodes you actually ticked off (a 58-minute pilot counts
as 58 minutes, not the show average), so a half-finished show contributes
honestly. Episode lists load lazily per season, so adding a 200-episode
show stays fast.

## Setup

1. Install dependencies:
   ```
   npm install
   ```

2. Get a free TMDB API key (v3 auth) at
   https://www.themoviedb.org/settings/api

3. Fill in `.env.local`:
   ```
   TMDB_API_KEY=your_key_here
   AUTH_SECRET=run_openssl_rand_base64_32_and_paste_here
   ```
   Generate the secret with: `openssl rand -base64 32`

4. Run it:
   ```
   npm run dev
   ```
   Open http://localhost:3000, create an account, and start adding titles.

The SQLite database (`watchtrack.db`) is created automatically on first run.

## Optional: see the dashboard populated immediately

After creating an account, run `node seed.js` to insert four sample titles
so the stats and genre charts have something to show. The seed uses the old
flat episode counter; run `npx tsx scripts/migrate-seasons.ts` afterwards to
expand it into per-episode rows (also the upgrade path for any database
created before season tracking existed).

## Project layout

```
app/
  (app)/               protected pages, redirect to /login if signed out
    dashboard/         hours ticker, genre breakdown, recommendations
    library/           your titles, status + episode + rating controls
    search/            TMDB search, add to library
  api/
    auth/register/     account creation
    auth/[...nextauth] sign in / sign out / session
    library/           list, add, update, delete library items
    library/[id]/seasons/          season overview + lazy episode lists
    library/[id]/episodes/         toggle a single episode
    tmdb/search/       proxied TMDB search
    tmdb/providers/    where-to-stream lookup (cached)
    tmdb/recommend/    recommendation engine
  login/  signup/  page.tsx (landing)
components/
  SeasonTracker.tsx    expandable seasons + episode checkboxes
  ProviderBadges.tsx   streaming service logos
db/
  schema.ts            users, library_items, seasons, watched_episodes,
                       provider_cache
  index.ts             sqlite client, creates tables on first run
lib/
  auth.ts              NextAuth config (credentials provider)
  tmdb.ts              TMDB API wrapper
  stats.ts             hours/genre/rating math
  progress.ts          derived episode counts + auto-complete
  providers.ts         provider cache layer
scripts/
  migrate-seasons.ts   flat episode counter -> per-episode rows
```

## Where to take it next

- **Yearly recap** ("Wrapped"-style) - the stats layer already has what it needs
- **Collaborative filtering** once you have enough users for it to beat the
  current content-based approach
- Swap SQLite for Postgres when you deploy

Note on streaming services: Netflix, Prime, and Crunchyroll do not expose
personal watch history to third parties, so auto-importing what you've
watched is not possible - the badges show where a title is available, and
logging stays manual.

## Licence and rights

Watchtrack is a personal hobby project, not a commercial product. It is free
to use, carries no advertising, takes no payments or donations, and generates
no revenue of any kind.

Copyright (c) 2026 Aryan Shirodkar. All rights reserved.

This is **not** open-source software. The source is published so it can be
read, not reused. Copying, modifying, redistributing, or hosting this
project, in whole or in part, requires written permission. See [LICENSE](LICENSE).

Film and television metadata comes from TMDB. This product uses the TMDB API
but is not endorsed or certified by TMDB.
