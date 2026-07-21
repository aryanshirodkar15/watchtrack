import { notFound } from "next/navigation";
import { sql } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { db } from "@/db";

export const metadata = { title: "Control room" };

// Everything on this page is an aggregate; no per-user browsing, and each
// load costs one round of small scans over tables that fit in memory.

type Row = Record<string, number | string | null>;

const num = new Intl.NumberFormat("en-US");

function ago(ts: string | null): string {
  if (!ts) return "";
  const then = new Date(ts.replace(" ", "T") + "Z").getTime();
  const mins = Math.max(0, Math.round((Date.now() - then) / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

// Distinct users who wrote anything to the database inside the window:
// library changes, marked episodes, swipes, friend activity, group adds.
function activeUsersSince(window: string) {
  return db.get<{ n: number }>(sql`
    SELECT count(DISTINCT uid) AS n FROM (
      SELECT user_id AS uid FROM library_items
        WHERE updated_at >= datetime('now', ${window})
      UNION ALL
      SELECT li.user_id FROM watched_episodes we
        JOIN library_items li ON li.id = we.library_item_id
        WHERE we.watched_at >= datetime('now', ${window})
      UNION ALL
      SELECT user_id FROM rec_passes WHERE created_at >= datetime('now', ${window})
      UNION ALL
      SELECT from_user FROM friend_recs WHERE created_at >= datetime('now', ${window})
      UNION ALL
      SELECT requester_id FROM friendships WHERE created_at >= datetime('now', ${window})
      UNION ALL
      SELECT added_by FROM group_items WHERE created_at >= datetime('now', ${window})
    )
  `);
}

export default async function AdminPage() {
  const session = await auth();
  // The page does not exist for anyone but the owner; a plain 404 keeps it
  // from advertising itself to curious visitors.
  if (!isAdmin(session?.user?.email)) notFound();

  const [
    userStats,
    activeDay,
    activeWeek,
    libraryStats,
    watchedStats,
    swipes,
    social,
    signupDays,
    statusRows,
    topTitles,
    recentUsers,
  ] = await Promise.all([
    db.get<Row>(sql`
      SELECT count(*) AS total,
             sum(CASE WHEN email_verified IS NOT NULL THEN 1 ELSE 0 END) AS verified,
             sum(CASE WHEN created_at >= datetime('now', '-7 days') THEN 1 ELSE 0 END) AS week,
             sum(CASE WHEN created_at >= datetime('now', '-30 days') THEN 1 ELSE 0 END) AS month
      FROM users
    `),
    activeUsersSince("-1 day"),
    activeUsersSince("-7 days"),
    db.get<Row>(sql`
      SELECT count(*) AS total,
             sum(CASE WHEN media_type = 'movie' THEN 1 ELSE 0 END) AS movies,
             count(DISTINCT user_id) AS owners,
             sum(CASE WHEN rating IS NOT NULL THEN 1 ELSE 0 END) AS rated
      FROM library_items
    `),
    db.get<Row>(sql`
      SELECT
        (SELECT coalesce(sum(runtime_minutes * (1 + rewatches)), 0) FROM library_items
          WHERE media_type = 'movie' AND status = 'completed')
        + (SELECT coalesce(sum(we.runtime_minutes * (1 + li.rewatches)), 0)
           FROM watched_episodes we
           JOIN library_items li ON li.id = we.library_item_id) AS minutes,
        (SELECT count(*) FROM watched_episodes) AS episodes
    `),
    db.get<Row>(sql`SELECT count(*) AS n FROM rec_passes`),
    db.get<Row>(sql`
      SELECT
        (SELECT count(*) FROM friendships WHERE status = 'accepted') AS friends,
        (SELECT count(*) FROM friendships WHERE status = 'pending') AS pending,
        (SELECT count(*) FROM groups) AS groups,
        (SELECT count(*) FROM group_items) AS groupItems,
        (SELECT count(*) FROM friend_recs) AS recsInFlight
    `),
    db.all<{ day: string; n: number }>(sql`
      SELECT date(created_at) AS day, count(*) AS n
      FROM users
      WHERE created_at >= datetime('now', '-13 days', 'start of day')
      GROUP BY day
    `),
    db.all<{ status: string; n: number }>(sql`
      SELECT status, count(*) AS n FROM library_items GROUP BY status
    `),
    db.all<{ title: string; media_type: string; n: number }>(sql`
      SELECT title, media_type, count(*) AS n
      FROM library_items
      GROUP BY tmdb_id, media_type
      ORDER BY n DESC, title
      LIMIT 8
    `),
    db.all<{ name: string; username: string | null; created_at: string | null; verified: number }>(sql`
      SELECT name, username, created_at,
             CASE WHEN email_verified IS NOT NULL THEN 1 ELSE 0 END AS verified
      FROM users ORDER BY created_at DESC LIMIT 8
    `),
  ]);

  // Fill the empty days so the chart always spans exactly two weeks.
  const byDay = new Map(signupDays.map((r) => [r.day, r.n]));
  const days: { day: string; n: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000);
    const key = d.toISOString().slice(0, 10);
    days.push({ day: key, n: byDay.get(key) ?? 0 });
  }
  const maxDay = Math.max(1, ...days.map((d) => d.n));

  const hours = Math.round(Number(watchedStats?.minutes ?? 0) / 60);
  const statuses = ["watchlist", "watching", "completed", "dropped"].map((s) => ({
    status: s,
    n: statusRows.find((r) => r.status === s)?.n ?? 0,
  }));
  const maxStatus = Math.max(1, ...statuses.map((s) => s.n));
  const maxTitle = Math.max(1, ...topTitles.map((t) => t.n));

  // Bars sit slightly below the accent so they hold the OKLCH lightness
  // band on the dark surface; full accent is reserved for the hover state.
  const bar = "color-mix(in srgb, var(--bulb) 78%, black)";

  const tiles: { label: string; value: string; sub?: string }[] = [
    {
      label: "Accounts",
      value: num.format(Number(userStats?.total ?? 0)),
      sub: `${num.format(Number(userStats?.verified ?? 0))} verified`,
    },
    {
      label: "Active today",
      value: num.format(activeDay?.n ?? 0),
      sub: "did something in 24h",
    },
    {
      label: "Active this week",
      value: num.format(activeWeek?.n ?? 0),
      sub: "did something in 7 days",
    },
    {
      label: "Hours logged",
      value: num.format(hours),
      sub: `${num.format(Number(watchedStats?.episodes ?? 0))} episodes marked`,
    },
    {
      label: "Titles in libraries",
      value: num.format(Number(libraryStats?.total ?? 0)),
      sub: `across ${num.format(Number(libraryStats?.owners ?? 0))} ${Number(libraryStats?.owners ?? 0) === 1 ? "library" : "libraries"}`,
    },
    {
      label: "Swipes",
      value: num.format(Number(swipes?.n ?? 0)),
      sub: "passes teaching the deck",
    },
    {
      label: "Friendships",
      value: num.format(Number(social?.friends ?? 0)),
      sub: `${num.format(Number(social?.pending ?? 0))} pending`,
    },
    {
      label: "Groups",
      value: num.format(Number(social?.groups ?? 0)),
      sub: `${num.format(Number(social?.groupItems ?? 0))} shared titles`,
    },
  ];

  return (
    <div className="space-y-12">
      <div data-reveal>
        <p className="mono text-xs uppercase tracking-[0.3em] mb-3" style={{ color: "var(--bulb)" }}>
          Owner only
        </p>
        <h1 className="display text-4xl sm:text-5xl mb-2">CONTROL ROOM</h1>
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          Live aggregates straight from the database. Reload the page for fresh numbers.
        </p>
      </div>

      {/* The headline numbers. */}
      <section data-reveal className="grid grid-cols-2 md:grid-cols-4 gap-px" style={{ background: "var(--ink-line)" }}>
        {tiles.map((t) => (
          <div key={t.label} className="p-5" style={{ background: "var(--ink-raised)" }}>
            <p className="mono text-[10px] uppercase tracking-[0.2em] mb-2" style={{ color: "var(--muted)" }}>
              {t.label}
            </p>
            <p className="mono text-3xl font-semibold tabular-nums leading-none">{t.value}</p>
            {t.sub && (
              <p className="text-xs mt-2" style={{ color: "var(--muted)" }}>
                {t.sub}
              </p>
            )}
          </div>
        ))}
      </section>

      {/* Signups, one bar per day for the last two weeks. */}
      <section data-reveal>
        <h2 className="display text-2xl mb-1">SIGNUPS, LAST 14 DAYS</h2>
        <p className="text-xs mb-5" style={{ color: "var(--muted)" }}>
          {num.format(Number(userStats?.week ?? 0))} this week, {num.format(Number(userStats?.month ?? 0))} in the
          last 30 days.
        </p>
        <div
          className="flex items-end gap-[3px] h-36 p-4 pt-6"
          style={{ background: "var(--ink-raised)", border: "1px solid var(--ink-line)" }}
        >
          {days.map((d) => {
            const date = new Date(d.day + "T00:00:00Z");
            const label = date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
            return (
              <div key={d.day} className="group relative flex-1 flex flex-col justify-end h-full min-w-0">
                <div
                  className="w-full rounded-t-[4px] transition-colors"
                  style={{
                    height: `${Math.max(d.n === 0 ? 2 : 8, (d.n / maxDay) * 100)}%`,
                    background: d.n === 0 ? "var(--ink-line)" : bar,
                  }}
                />
                {/* Hover: exact day and count. */}
                <div
                  className="pointer-events-none absolute -top-1 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity mono text-[10px] whitespace-nowrap px-1.5 py-0.5 z-10"
                  style={{ background: "var(--ink)", border: "1px solid var(--ink-line)" }}
                >
                  {label}: {d.n}
                </div>
              </div>
            );
          })}
        </div>
        <div className="flex justify-between mono text-[10px] mt-2" style={{ color: "var(--muted)" }}>
          <span>14 days ago</span>
          <span>today</span>
        </div>
      </section>

      <div className="grid md:grid-cols-2 gap-10">
        {/* How libraries break down by status. */}
        <section data-reveal>
          <h2 className="display text-2xl mb-5">LIBRARY STATUS</h2>
          <div className="space-y-3">
            {statuses.map((s) => (
              <div key={s.status} className="flex items-center gap-3">
                <span className="mono text-[10px] uppercase tracking-[0.15em] w-24 shrink-0" style={{ color: "var(--muted)" }}>
                  {s.status}
                </span>
                <div className="flex-1 h-4 relative" style={{ background: "var(--ink-raised)" }}>
                  <div
                    className="absolute inset-y-0 left-0 rounded-r-[4px]"
                    style={{ width: `${(s.n / maxStatus) * 100}%`, background: bar, minWidth: s.n > 0 ? 3 : 0 }}
                  />
                </div>
                <span className="mono text-xs tabular-nums w-12 text-right shrink-0">{num.format(s.n)}</span>
              </div>
            ))}
          </div>
          <p className="text-xs mt-4" style={{ color: "var(--muted)" }}>
            {num.format(Number(libraryStats?.movies ?? 0))} films,{" "}
            {num.format(Number(libraryStats?.total ?? 0) - Number(libraryStats?.movies ?? 0))} series,{" "}
            {num.format(Number(libraryStats?.rated ?? 0))} rated.
          </p>
        </section>

        {/* The titles the most people keep. */}
        <section data-reveal>
          <h2 className="display text-2xl mb-5">MOST ADDED</h2>
          {topTitles.length === 0 ? (
            <p className="text-sm" style={{ color: "var(--muted)" }}>
              Nothing in any library yet.
            </p>
          ) : (
            <ol className="space-y-3">
              {topTitles.map((t, i) => (
                <li key={`${t.media_type}-${t.title}-${i}`} className="flex items-center gap-3">
                  <span className="mono text-[10px] w-5 shrink-0" style={{ color: "var(--muted)" }}>
                    {i + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm truncate">
                      {t.title}{" "}
                      <span className="mono text-[10px] uppercase" style={{ color: "var(--muted)" }}>
                        {t.media_type === "movie" ? "film" : "tv"}
                      </span>
                    </p>
                    <div className="h-1 mt-1.5" style={{ background: "var(--ink-raised)" }}>
                      <div className="h-full rounded-r-[2px]" style={{ width: `${(t.n / maxTitle) * 100}%`, background: bar }} />
                    </div>
                  </div>
                  <span className="mono text-xs tabular-nums w-8 text-right shrink-0">{t.n}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      {/* Latest arrivals. */}
      <section data-reveal>
        <h2 className="display text-2xl mb-5">NEWEST ACCOUNTS</h2>
        <div className="divide-y" style={{ borderColor: "var(--ink-line)" }}>
          {recentUsers.map((u) => (
            <div
              key={`${u.username}-${u.created_at}`}
              className="flex items-center gap-3 py-2.5"
              style={{ borderColor: "var(--ink-line)" }}
            >
              <span className="text-sm truncate">{u.name}</span>
              {u.username && (
                <span className="mono text-xs shrink-0" style={{ color: "var(--muted)" }}>
                  @{u.username}
                </span>
              )}
              <span
                className="mono text-[10px] uppercase tracking-[0.15em] shrink-0"
                style={{ color: u.verified ? "var(--bulb)" : "var(--muted)" }}
              >
                {u.verified ? "verified" : "unverified"}
              </span>
              <span className="mono text-xs ml-auto shrink-0" style={{ color: "var(--muted)" }}>
                {ago(u.created_at)}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
