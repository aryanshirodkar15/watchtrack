import Link from "next/link";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { libraryItems } from "@/db/schema";
import { eq } from "drizzle-orm";
import { summarize, formatHours, minutesWatched } from "@/lib/stats";
import { getWatchedTotals } from "@/lib/progress";
import Recommendations from "@/components/Recommendations";
import StatusShelves from "@/components/StatusShelves";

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
      <div className="py-20 text-center">
        <h1 className="display text-5xl mb-3">NOTHING LOGGED YET</h1>
        <p className="mb-8" style={{ color: "var(--muted)" }}>
          Add the first film or series you have finished. The hours start counting from there.
        </p>
        <Link
          href="/search"
          className="inline-block px-5 py-2.5 rounded-md font-semibold text-sm"
          style={{ background: "var(--bulb)", color: "var(--ink)" }}
        >
          Add your first title
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-14">
      {/* Signature: the runtime ticker. */}
      <section>
        <p className="mono text-xs uppercase tracking-[0.3em] mb-4" style={{ color: "var(--bulb)" }}>
          Total time on screen
        </p>
        <div className="flex items-baseline gap-3 flex-wrap">
          <span
            className="mono font-semibold tabular-nums leading-none"
            style={{ fontSize: "clamp(3.5rem, 12vw, 7rem)" }}
          >
            {s.totalHours.toLocaleString()}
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
      <section className="grid grid-cols-2 md:grid-cols-4 gap-px" style={{ background: "var(--ink-line)" }}>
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
        <section>
          <h2 className="display text-2xl mb-5">WHERE THE HOURS WENT</h2>
          <div className="space-y-3">
            {s.topGenres.map((g) => (
              <div key={g.name} className="flex items-center gap-4">
                <span className="w-32 shrink-0 text-sm truncate">{g.name}</span>
                <div className="flex-1 h-2.5 rounded-full overflow-hidden" style={{ background: "var(--ink-raised)" }}>
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${(g.minutes / maxGenre) * 100}%`,
                      background: "var(--bulb)",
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
        <section
          className="p-5 rounded-lg"
          style={{ background: "var(--ink-raised)", border: "1px solid var(--ink-line)" }}
        >
          <p className="text-xs uppercase tracking-widest mb-1" style={{ color: "var(--muted)" }}>
            Biggest time sink
          </p>
          <p className="display text-2xl">{s.longest.title}</p>
          <p className="mono text-sm mt-1" style={{ color: "var(--bulb)" }}>
            {formatHours(minutesWatched(s.longest, totals))}
          </p>
        </section>
      )}

      <StatusShelves items={items} />

      <Recommendations />
    </div>
  );
}
