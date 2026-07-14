import { notFound } from "next/navigation";
import { getFullDetails } from "@/lib/tmdb";
import { formatHours } from "@/lib/stats";
import TitleActions from "@/components/TitleActions";
import SendToFriend from "@/components/SendToFriend";

type CastMember = {
  id: number;
  name: string;
  character?: string;
  profile_path: string | null;
};
type ProviderEntry = { provider_name: string; logo_path: string | null };

export default async function TitlePage({
  params,
}: {
  params: Promise<{ type: string; id: string }>;
}) {
  const { type, id } = await params;
  if (type !== "movie" && type !== "tv") notFound();
  const tmdbId = Number(id);
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) notFound();

  let d;
  try {
    d = await getFullDetails(tmdbId, type);
  } catch {
    return (
      <div className="py-16 text-center">
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          Could not load this title from TMDB. Try again in a minute.
        </p>
      </div>
    );
  }

  const title: string = d.title ?? d.name ?? "Untitled";
  const year = (d.release_date ?? d.first_air_date ?? "").slice(0, 4);
  const genres: string[] = (d.genres ?? []).map((g: { name: string }) => g.name);
  const cast: CastMember[] = (d.credits?.cast ?? []).slice(0, 8);
  const providers: ProviderEntry[] = d["watch/providers"]?.results?.US?.flatrate ?? [];
  const runtimeLine =
    type === "movie"
      ? d.runtime
        ? formatHours(d.runtime)
        : null
      : [
          d.number_of_seasons &&
            `${d.number_of_seasons} season${d.number_of_seasons === 1 ? "" : "s"}`,
          d.number_of_episodes && `${d.number_of_episodes} episodes`,
          d.episode_run_time?.[0] && `~${d.episode_run_time[0]}m/ep`,
        ]
          .filter(Boolean)
          .join(" · ");

  return (
    <div className="space-y-12">
      {/* Backdrop hero */}
      {d.backdrop_path && (
        <div
          className="relative -mx-4 sm:-mx-6 -mt-10 h-56 sm:h-72 overflow-hidden"
          style={{ borderBottom: "1px solid var(--ink-line)" }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`https://image.tmdb.org/t/p/w1280${d.backdrop_path}`}
            alt=""
            className="w-full h-full object-cover opacity-40"
          />
          <div
            className="absolute inset-0"
            style={{ background: "linear-gradient(to top, var(--ink), transparent 70%)" }}
          />
        </div>
      )}

      <section data-reveal className="flex flex-col sm:flex-row gap-8">
        <div className="poster w-40 sm:w-48 shrink-0 aspect-[2/3]">
          {d.poster_path ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`https://image.tmdb.org/t/p/w342${d.poster_path}`}
              alt={title}
              className="w-full h-full object-cover"
            />
          ) : (
            <span className="block p-3 text-sm font-semibold">{title}</span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="mono text-xs uppercase tracking-[0.3em] mb-3" style={{ color: "var(--bulb)" }}>
            {type === "tv" ? "Series" : "Film"}
            {year && ` / ${year}`}
          </p>
          <h1 className="display leading-none mb-3" style={{ fontSize: "clamp(2.2rem, 6vw, 4rem)" }}>
            {title.toUpperCase()}
          </h1>
          {d.tagline && (
            <p className="text-sm italic mb-3" style={{ color: "var(--muted)" }}>
              {d.tagline}
            </p>
          )}

          <p className="mono text-xs uppercase tracking-wider mb-4" style={{ color: "var(--muted)" }}>
            {[
              d.vote_average && `★ ${d.vote_average.toFixed(1)} (${(d.vote_count ?? 0).toLocaleString()} votes)`,
              runtimeLine,
              genres.join(" / "),
            ]
              .filter(Boolean)
              .join("   ·   ")}
          </p>

          <p className="text-sm leading-relaxed max-w-2xl mb-6" style={{ color: "var(--paper)" }}>
            {d.overview || "No description available."}
          </p>

          {providers.length > 0 && (
            <div className="flex items-center gap-2 mb-6 flex-wrap">
              <span className="mono text-[10px] uppercase tracking-wider" style={{ color: "var(--muted)" }}>
                Streaming on
              </span>
              {providers.map((p) => (
                <span
                  key={p.provider_name}
                  className="flex items-center gap-1.5 text-xs px-2 py-1 border"
                  style={{ borderColor: "var(--ink-line)", background: "var(--ink-raised)" }}
                >
                  {p.logo_path && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`https://image.tmdb.org/t/p/w45${p.logo_path}`}
                      alt=""
                      className="w-4 h-4 object-cover"
                    />
                  )}
                  {p.provider_name}
                </span>
              ))}
            </div>
          )}

          <TitleActions tmdbId={tmdbId} mediaType={type} />
          <SendToFriend tmdbId={tmdbId} mediaType={type} />
        </div>
      </section>

      {cast.length > 0 && (
        <section data-reveal>
          <h2 className="display text-2xl mb-4">CAST</h2>
          <div className="flex gap-4 overflow-x-auto pb-2">
            {cast.map((c) => (
              <div key={c.id} className="w-24 shrink-0">
                <div
                  className="aspect-[2/3] overflow-hidden mb-2"
                  style={{ background: "var(--ink-raised)", border: "1px solid var(--ink-line)" }}
                >
                  {c.profile_path && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`https://image.tmdb.org/t/p/w185${c.profile_path}`}
                      alt={c.name}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <p className="text-xs font-semibold leading-tight line-clamp-2">{c.name}</p>
                {c.character && (
                  <p className="text-[10px] mt-0.5 line-clamp-2" style={{ color: "var(--muted)" }}>
                    {c.character}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {type === "tv" && Array.isArray(d.seasons) && d.seasons.length > 0 && (
        <section data-reveal>
          <h2 className="display text-2xl mb-4">SEASONS</h2>
          <div className="space-y-2 max-w-lg">
            {d.seasons
              .filter((s: { season_number: number }) => s.season_number > 0)
              .map((s: { season_number: number; name: string; episode_count: number; air_date: string | null }) => (
                <div key={s.season_number} className="panel flex items-center gap-3 p-3">
                  <span className="mono text-sm tabular-nums w-8" style={{ color: "var(--bulb)" }}>
                    {s.season_number}
                  </span>
                  <span className="text-sm flex-1 truncate">{s.name}</span>
                  <span className="mono text-xs" style={{ color: "var(--muted)" }}>
                    {s.episode_count} eps{s.air_date ? ` · ${s.air_date.slice(0, 4)}` : ""}
                  </span>
                </div>
              ))}
          </div>
        </section>
      )}
    </div>
  );
}
