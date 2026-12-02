import Link from "next/link";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { libraryItems } from "@/db/schema";
import { eq } from "drizzle-orm";
import { summarize, formatHours, minutesWatched } from "@/lib/stats";
import { getWatchedTotals } from "@/lib/progress";
import Recommendations from "@/components/Recommendations";
import { StatusShelf } from "@/components/StatusShelves";
import CountUp from "@/components/CountUp";
import FriendRecs from "@/components/FriendRecs";
import ComingSoon from "@/components/ComingSoon";
import SeasonalShelf from "@/components/SeasonalShelf";
import Greeting from "@/components/Greeting";
import Icon from "@/components/Icon";

// Home, content first: what you're in the middle of, what to watch next,
// and only then the numbers, with Watchtrack's hours as the headline.
export default async function DashboardPage() {
  const session = await auth();
  const userId = (session!.user as { id: string }).id;
  const name = session!.user?.name ?? "";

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
        <section data-reveal className="pt-4 sm:pt-8 max-w-2xl">
          <p className="text-[15px] font-medium" style={{ color: "var(--muted)" }}>
            <Greeting name={name} />
          </p>
          <h1 className="title-xl mt-1.5">Your home is empty.</h1>
          <p className="text-[17px] mt-3 leading-relaxed" style={{ color: "var(--muted)" }}>
            Pick a few films and series you&apos;ve seen and Watchtrack starts counting your hours
            and tuning what it suggests.
          </p>
          <div className="flex flex-wrap gap-3 mt-7">
            <Link href="/welcome?more=1" className="btn">
              <Icon name="sparkles" size={18} /> Pick what you&apos;ve watched
            </Link>
            <Link href="/search" className="btn-ghost">
              <Icon name="search" size={18} /> Search
            </Link>
          </div>
        </section>
        <FriendRecs />
        <Recommendations limit={12} start={0} />
        <SeasonalShelf />
        <ComingSoon />
      </div>
    );
  }

  // Zero counts are noise on a new home, so only the ones with something in.
  const stats = [
    { label: "Completed", value: s.completedCount, href: "/library?filter=completed" },
    { label: "Watching", value: s.watchingCount, href: "/library?filter=watching" },
    { label: "Watchlist", value: s.watchlistCount, href: "/library?filter=watchlist" },
  ].filter((stat) => stat.value > 0);

  return (
    <div className="space-y-14 sm:space-y-16">
      {/* Hero: the hours, counting up. */}
      <section data-reveal className="pt-2 sm:pt-6">
        <p className="text-[15px] font-medium" style={{ color: "var(--muted)" }}>
          <Greeting name={name} />
        </p>
        <h1 className="title-xl mt-1.5 tnum">
          <CountUp value={s.totalHours} /> hours
          <span className="block sm:inline" style={{ color: "var(--muted)" }}>
            {" "}of film and TV.
          </span>
        </h1>
        <p className="text-[17px] mt-3" style={{ color: "var(--muted)" }}>
          That&apos;s {s.totalDays} days straight, across {s.movieCount}{" "}
          {s.movieCount === 1 ? "film" : "films"} and {s.episodesWatched}{" "}
          {s.episodesWatched === 1 ? "episode" : "episodes"}.
        </p>

        <div className="flex flex-wrap gap-2 mt-6">
          {stats.map((stat) => (
            <Link key={stat.label} href={stat.href} className="chip h-9 px-4 text-[14px]">
              <span className="tnum font-semibold">{stat.value}</span>
              <span style={{ color: "var(--muted)" }}>{stat.label}</span>
            </Link>
          ))}
          {s.avgRating ? (
            <span className="chip h-9 px-4 text-[14px] pointer-events-none">
              <Icon name="star" size={14} filled style={{ color: "var(--bulb)" }} />
              <span className="tnum font-semibold">{s.avgRating.toFixed(1)}</span>
              <span style={{ color: "var(--muted)" }}>average</span>
            </span>
          ) : null}
        </div>

        {/* Phones: a full-width field. Desktop: a slim glass pill sized to sit
            with the stat chips above it, with a keyboard hint. */}
        <Link href="/search" className="home-search mt-7" aria-label="Search films, series, people, or describe a plot">
          <Icon name="search" size={19} />
          <span className="truncate">Films, series, people, or describe a plot</span>
          <kbd className="home-search-kbd">/</kbd>
        </Link>
      </section>

      <StatusShelf
        items={items}
        status="watching"
        title="Continue watching"
      />

      <Recommendations limit={12} start={0} />

      <SeasonalShelf />

      <FriendRecs />

      <StatusShelf items={items} status="watchlist" title="Watchlist" />

      <ComingSoon />

      <StatusShelf items={items} status="completed" title="Recently watched" />

      {/* Your time: the numbers, once the content is out of the way. */}
      {s.topGenres.length > 0 && (
        <section data-reveal>
          <h2 className="title-md">Your time</h2>
          <p className="text-[15px] mb-5" style={{ color: "var(--muted)" }}>
            Where the hours went. Your accent color follows your top genre.
          </p>

          <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
            <div className="card p-5 sm:p-6 space-y-4">
              {s.topGenres.map((g, idx) => (
                <div key={g.name}>
                  <div className="flex items-baseline justify-between text-[15px] mb-1.5">
                    <span className="font-medium truncate">{g.name}</span>
                    <span className="tnum text-[13px]" style={{ color: "var(--muted)" }}>
                      {formatHours(g.minutes)}
                    </span>
                  </div>
                  <div className="h-2 r-pill overflow-hidden" style={{ background: "var(--fill)" }}>
                    <div
                      className="h-full r-pill growbar"
                      style={{
                        width: `${(g.minutes / maxGenre) * 100}%`,
                        background: idx === 0 ? "var(--bulb)" : "color-mix(in srgb, var(--bulb) 55%, #6e6e73)",
                        transitionDelay: `${0.2 + idx * 0.08}s`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {s.longest && (
              <Link
                href={`/title/${s.longest.mediaType}/${s.longest.tmdbId}`}
                className="card p-5 sm:p-6 flex gap-4 items-center transition-transform duration-500 hover:scale-[1.01]"
                style={{ transitionTimingFunction: "var(--ease-spring)" }}
              >
                {s.longest.posterPath && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`https://image.tmdb.org/t/p/w200${s.longest.posterPath}`}
                    alt=""
                    className="w-20 aspect-[2/3] object-cover r-sm shrink-0"
                  />
                )}
                <div className="min-w-0">
                  <p className="eyebrow">Biggest time sink</p>
                  <p className="title-sm mt-1 line-clamp-2">{s.longest.title}</p>
                  <p className="tnum text-[28px] font-bold tracking-tight mt-1">
                    {formatHours(minutesWatched(s.longest, totals))}
                  </p>
                </div>
              </Link>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
