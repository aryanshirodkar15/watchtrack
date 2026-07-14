/* eslint-disable @typescript-eslint/no-require-imports */
// Dev helper: seeds sample library rows so you can see the dashboard populated
// without needing to search TMDB first. Run: node seed.js
// Note: this seeds the old flat episodes_watched counter; run
// `npx tsx scripts/migrate-seasons.ts` afterwards to expand it into
// per-episode rows (needs a valid TMDB_API_KEY).
const Database = require('better-sqlite3');
const db = new Database('watchtrack.db');
const row = db.prepare('SELECT id FROM users LIMIT 1').get();
if (!row) { console.error('Create an account first.'); process.exit(1); }
const uid = row.id;
db.prepare('DELETE FROM library_items').run();
const ins = db.prepare(`INSERT INTO library_items
 (id,user_id,tmdb_id,media_type,title,poster_path,runtime_minutes,genres,status,rating,episodes_watched,total_episodes)
 VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);
ins.run('a',uid,155,'movie','The Dark Knight',null,152,'Action,Crime,Drama','completed',9,0,null);
ins.run('b',uid,27205,'movie','Inception',null,148,'Action,Sci-Fi','watchlist',null,0,null);
ins.run('c',uid,1396,'tv','Breaking Bad',null,49,'Drama,Crime','completed',10,62,62);
ins.run('d',uid,1418,'tv','The Office',null,22,'Comedy','watching',8,10,201);
console.log('Seeded 4 sample titles.');
