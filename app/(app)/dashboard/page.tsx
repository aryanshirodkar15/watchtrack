import { auth } from "@/lib/auth";
import { db } from "@/db";
import { libraryItems } from "@/db/schema";
import { eq } from "drizzle-orm";
import { summarize, formatHours, minutesWatched } from "@/lib/stats";
import { getWatchedTotals } from "@/lib/progress";
import Recommendations from "@/components/Recommendations";
import StatusShelves from "@/components/StatusShelves";
import CountUp from "@/components/CountUp";
import FriendRecs from "@/components/FriendRecs";
import TitleSearch from "@/components/TitleSearch";
import ComingSoon from "@/components/ComingSoon";

export default async function DashboardPage() {
  const session = await auth();
  const userId = (session!.user as { id: string }).id;

  const items = await db
    .select()
    .from(libraryItems)
    .where(eq(libraryItems.userId, userId))
    .all();

  const totals = await getWatchedTotals(userId);
  const s = summarize(items, totals);
  const maxGenre = s.topGenres[0]?.minutes ?? 1;

  if (items.length === 0) {
    return (
      <div className="space-y-14">
        <div data-reveal className="pt-10 pb-4 text-center">
          <h1 className="display text-5xl mb-3">NOTHING LOGGED YET</h1>
          <p style={{ color: "var(--muted)" }}>
            Search below for the first film or series you have finished. The hours start
            counting from there.
          </p>
        </div>
        <TitleSearch />
        <FriendRecs />
      </div>
    );
  }

  return (
    <div className="space-y-14">
      {/* Search-and-add lives right on the dashboard. */}
      <TitleSearch />

      {/* Signature: the runtime ticker. */}
      <section data-reveal>
        <p className="mono text-xs uppercase tracking-[0.3em] mb-4" style={{ color: "var(--bulb)" }}>
          Total time on screen
        </p>
        <div className="flex items-baseline gap-3 flex-wrap">
          <span
            className="mono font-semibold tabular-nums leading-none"
            style={{ fontSize: "clamp(3.5rem, 12vw, 7rem)" }}
          >
            <CountUp value={s.totalHours} />
          </span>
          <span className="display text-3xl" style={{ color: "var(--muted)" }}>
            HOURS
          </span>
        </div>
        <p className="mt-3 text-sm" style={{ color: "var(--muted)" }}>
          That is {s.totalDays} days straight, across {s.movieCount}{" "}
          {s.movieCount === 1 ? "film" : "films"} and {s.episodesWatched}{" "}
          {s.episodesWatched === 1 ? "episode" : "episodes"}.
        </p>
      </section>

      {/* Counters */}
      <section
        data-reveal
        className="grid grid-cols-2 md:grid-cols-4 gap-px border"
        style={{ background: "var(--ink-line)", borderColor: "var(--ink-line)" }}
      >
        {[
          { label: "Completed", value: s.completedCount },
          { label: "Watching", value: s.watchingCount },
          { label: "Watchlist", value: s.watchlistCount },
          {
            label: "Avg rating",
            value: s.avgRating ? s.avgRating.toFixed(1) : "--",
          },
        ].map((stat) => (
          <div key={stat.label} className="p-5" style={{ background: "var(--ink)" }}>
            <p className="mono text-3xl font-semibold tabular-nums">{stat.value}</p>
            <p className="text-xs uppercase tracking-widest mt-1" style={{ color: "var(--muted)" }}>
              {stat.label}
            </p>
          </div>
        ))}
      </section>

      {/* Genre breakdown */}
      {s.topGenres.length > 0 && (
        <section data-reveal>
          <h2 className="display text-2xl mb-1">WHERE THE HOURS WENT</h2>
          <p className="mono text-[10px] uppercase tracking-wider mb-5" style={{ color: "var(--bulb)" }}>
            Your accent color follows your top genre
          </p>
          <div className="space-y-3">
            {s.topGenres.map((g, idx) => (
              <div key={g.name} className="flex items-center gap-4">
                <span className="w-32 shrink-0 text-sm truncate">{g.name}</span>
                <div className="flex-1 h-2.5 overflow-hidden" style={{ background: "var(--ink-raised)" }}>
                  <div
                    className="h-full growbar"
                    style={{
                      width: `${(g.minutes / maxGenre) * 100}%`,
                      background: "var(--bulb)",
                      // cascade down the list rather than all at once
                      transitionDelay: `${0.2 + idx * 0.09}s`,
                    }}
                  />
                </div>
                <span className="mono text-xs tabular-nums w-20 text-right" style={{ color: "var(--muted)" }}>
                  {formatHours(g.minutes)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {s.longest && (
        <section data-reveal className="frame p-5 panel">
          <p className="text-xs uppercase tracking-widest mb-1" style={{ color: "var(--muted)" }}>
            Biggest time sink
          </p>
          <p className="display text-2xl">{s.longest.title}</p>
          <p className="mono text-sm mt-1" style={{ color: "var(--bulb)" }}>
            {formatHours(minutesWatched(s.longest, totals))}
          </p>
        </section>
      )}

      <FriendRecs />

      <StatusShelves items={items} />

      <Recommendations limit={12} start={0} />

      <ComingSoon />
    </div>
  );
}
