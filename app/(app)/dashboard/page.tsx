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
import { moodForGenre } from "@/lib/mood";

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
      <section data-reveal className="hero pt-2 sm:pt-6">
        <div className="hero-text">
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
        </div>

        {/* Phones: one glass strip of equal columns, number over label.
            Wide screens: a 2x2 glass card beside the text, so the hero
            spans the same width as the top bar. */}
        <div className="stat-strip glass-lite mt-6" style={{ ["--cols" as string]: stats.length + (s.mustWatchCount ? 1 : 0) }}>
          {stats.map((stat) => (
            <Link key={stat.label} href={stat.href} className="stat-cell">
              <span className="stat-value tnum">{stat.value}</span>
              <span className="stat-label">{stat.label}</span>
            </Link>
          ))}
          {s.mustWatchCount ? (
            <Link href="/library?sort=rating" className="stat-cell">
              <span className="stat-value tnum">
                <Icon name="heart" size={15} filled style={{ color: "var(--good)" }} />
                {s.mustWatchCount}
              </span>
              <span className="stat-label">Must watch</span>
            </Link>
          ) : null}
        </div>

      </section>

      <StatusShelf
        items={items}
        status="watching"
        title="Continue watching"
      />

      <Recommendations limit={12} start={0} />

      <SeasonalShelf />

      <FriendRecs />

      {/* Watchlist, Coming soon and Recently watched share one liquid glass
          container, its rim tinted in the genre accent. */}
      <div className="shelf-group">
        <StatusShelf items={items} status="watchlist" title="Watchlist" />
        <ComingSoon />
        <StatusShelf items={items} status="completed" title="Recently watched" />
      </div>

      {/* Your time: the numbers, once the content is out of the way. */}
      {s.topGenres.length > 0 && (
        <section data-reveal>
          <h2 className="title-md">Your time</h2>
          <p className="text-[15px] mb-5" style={{ color: "var(--muted)" }}>
            Where the hours went. Your accent color follows your top genre.
          </p>

          <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
            {/* Genres: clear glass tubes tinted in each genre's own color. */}
            <div className="time-panel glass-lite p-5 sm:p-6 space-y-4">
              {s.topGenres.map((g, idx) => (
                <div key={g.name}>
                  <div className="flex items-baseline justify-between text-[15px] mb-2">
                    <span className="font-medium truncate">{g.name}</span>
                    <span className="tnum text-[13px]" style={{ color: "var(--muted)" }}>
                      {formatHours(g.minutes)}
                    </span>
                  </div>
                  <div className="liquid-track">
                    <div
                      className="liquid-fill growbar"
                      data-mood={moodForGenre(g.name) ?? undefined}
                      style={{
                        width: `${Math.max(4, (g.minutes / maxGenre) * 100)}%`,
                        transitionDelay: `${0.2 + idx * 0.08}s`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Biggest time sink: the poster's own colors wash the card. */}
            {s.longest && (
              <Link
                href={`/title/${s.longest.mediaType}/${s.longest.tmdbId}`}
                className="time-panel time-sink glass-lite"
              >
                {s.longest.posterPath && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`https://image.tmdb.org/t/p/w342${s.longest.posterPath}`}
                    alt=""
                    aria-hidden
                    className="time-sink-wash"
                  />
                )}
                <div className="relative flex gap-5 items-center p-5 sm:p-6 h-full">
                  {s.longest.posterPath && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`https://image.tmdb.org/t/p/w342${s.longest.posterPath}`}
                      srcSet={`https://image.tmdb.org/t/p/w342${s.longest.posterPath} 1x, https://image.tmdb.org/t/p/w500${s.longest.posterPath} 2x`}
                      alt=""
                      className="time-sink-poster"
                    />
                  )}
                  <div className="min-w-0">
                    <span className="time-sink-label glass-lite">Biggest time sink</span>
                    <p className="title-sm mt-3 line-clamp-2">{s.longest.title}</p>
                    <p className="tnum text-[34px] sm:text-[40px] font-bold tracking-tight leading-none mt-2">
                      {formatHours(minutesWatched(s.longest, totals))}
                    </p>
                  </div>
                </div>
              </Link>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
