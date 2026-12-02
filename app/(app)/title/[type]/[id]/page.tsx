import { notFound } from "next/navigation";
import { getFullDetails } from "@/lib/tmdb";
import { formatHours } from "@/lib/stats";
import TitleActions from "@/components/TitleActions";
import ShareSheet from "@/components/ShareSheet";
import Shelf from "@/components/Shelf";
import Icon from "@/components/Icon";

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
      <div className="py-20 text-center">
        <p className="text-[15px]" style={{ color: "var(--muted)" }}>
          Could not load this title from TMDB. Try again in a minute.
        </p>
      </div>
    );
  }

  const title: string = d.title ?? d.name ?? "Untitled";
  const year = (d.release_date ?? d.first_air_date ?? "").slice(0, 4);
  const genres: string[] = (d.genres ?? []).map((g: { name: string }) => g.name);
  const cast: CastMember[] = (d.credits?.cast ?? []).slice(0, 12);
  const providers: ProviderEntry[] = d["watch/providers"]?.results?.US?.flatrate ?? [];
  const runtimeLine =
    type === "movie"
      ? d.runtime
        ? formatHours(d.runtime)
        : null
      : [
          d.number_of_seasons && `${d.number_of_seasons} season${d.number_of_seasons === 1 ? "" : "s"}`,
          d.episode_run_time?.[0] && `${d.episode_run_time[0]}m episodes`,
        ]
          .filter(Boolean)
          .join(", ");
  const meta = [year, type === "tv" ? "Series" : "Film", runtimeLine, genres.slice(0, 3).join(", ")].filter(Boolean);
  const backdrop = d.backdrop_path
    ? `https://image.tmdb.org/t/p/w1280${d.backdrop_path}`
    : d.poster_path
    ? `https://image.tmdb.org/t/p/w780${d.poster_path}`
    : null;

  return (
    <div className="space-y-14">
      {/* Cinematic hero: artwork bleeding edge to edge, fading into the page. */}
      <section className="relative -mt-6 sm:-mt-10" style={{ marginInline: "calc(50% - 50vw)" }}>
        {backdrop && (
          <div aria-hidden className="absolute inset-0 overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={backdrop}
              alt=""
              className="w-full h-full object-cover"
              style={
                d.backdrop_path
                  ? { opacity: 0.55, objectPosition: "center 25%" }
                  : { opacity: 0.5, filter: "blur(48px) saturate(1.3)", transform: "scale(1.2)" }
              }
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(to top, var(--ink) 4%, color-mix(in srgb, var(--ink) 70%, transparent) 45%, color-mix(in srgb, var(--ink) 25%, transparent)), linear-gradient(to right, color-mix(in srgb, var(--ink) 75%, transparent), transparent 70%)",
              }}
            />
          </div>
        )}

        <div
          data-reveal
          className="relative max-w-6xl mx-auto px-[var(--gutter)] pt-10 sm:pt-28 pb-2 flex flex-col sm:flex-row sm:items-end gap-6 sm:gap-9"
        >
          <div
            className="poster w-36 sm:w-52 shrink-0 aspect-[2/3]"
            style={{ boxShadow: "0 30px 60px -20px rgba(0,0,0,0.9), inset 0 0 0 1px rgba(255,255,255,0.1)" }}
          >
            {d.poster_path ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`https://image.tmdb.org/t/p/w500${d.poster_path}`} alt={title} className="w-full h-full object-cover" />
            ) : (
              <span className="flex h-full items-end p-3 text-sm font-semibold">{title}</span>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <h1 className="title-xl">{title}</h1>
            <p className="text-[15px] mt-2.5 tnum" style={{ color: "var(--muted)" }}>
              {meta.join("  ·  ")}
            </p>
            {d.vote_average ? (
              <p className="text-[14px] mt-1.5 flex items-center gap-1.5 tnum" style={{ color: "var(--muted)" }}>
                <Icon name="star" size={14} filled style={{ color: "var(--bulb)" }} />
                <span className="font-semibold" style={{ color: "var(--paper)" }}>
                  {d.vote_average.toFixed(1)}
                </span>
                <span>from {(d.vote_count ?? 0).toLocaleString()} ratings on TMDB</span>
              </p>
            ) : null}
            {d.tagline && (
              <p className="text-[17px] italic mt-4" style={{ color: "var(--paper)" }}>
                {d.tagline}
              </p>
            )}
            <p className="text-[16px] leading-relaxed max-w-2xl mt-3" style={{ color: "var(--muted)" }}>
              {d.overview || "No description available."}
            </p>

            {providers.length > 0 && (
              <div className="flex items-center gap-2 mt-5 flex-wrap">
                <span className="text-[13px]" style={{ color: "var(--faint)" }}>
                  Streaming on
                </span>
                {providers.map((p) => (
                  <span key={p.provider_name} className="chip h-8 pl-1 pr-3 text-[13px] pointer-events-none">
                    {p.logo_path && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`https://image.tmdb.org/t/p/w45${p.logo_path}`} alt="" className="w-6 h-6 r-xs g2 object-cover" />
                    )}
                    {p.provider_name}
                  </span>
                ))}
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-start gap-3">
              <TitleActions tmdbId={tmdbId} mediaType={type} />
              <ShareSheet tmdbId={tmdbId} mediaType={type} title={title} />
            </div>
          </div>
        </div>
      </section>

      {cast.length > 0 && (
        <Shelf title="Cast" perRow={8} autoplay={false}>
          {cast.map((c) => (
            <div key={c.id} className="w-[96px] sm:w-[112px] text-center">
              <div
                className="mx-auto w-[84px] h-[84px] sm:w-[100px] sm:h-[100px] r-pill overflow-hidden flex items-center justify-center"
                style={{ background: "linear-gradient(160deg, #3a3a3d, #232326)" }}
              >
                {c.profile_path ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`https://image.tmdb.org/t/p/w185${c.profile_path}`} alt={c.name} loading="lazy" className="w-full h-full object-cover" />
                ) : (
                  <Icon name="person" size={34} strokeWidth={1.4} style={{ color: "var(--faint)" }} />
                )}
              </div>
              <p className="text-[13px] font-medium leading-tight line-clamp-2 mt-2.5">{c.name}</p>
              {c.character && (
                <p className="text-[12px] mt-0.5 line-clamp-1" style={{ color: "var(--faint)" }}>
                  {c.character}
                </p>
              )}
            </div>
          ))}
        </Shelf>
      )}

      {type === "tv" && Array.isArray(d.seasons) && d.seasons.length > 0 && (
        <section data-reveal>
          <h2 className="title-md mb-4">Seasons</h2>
          <div className="group-list max-w-xl">
            {d.seasons
              .filter((s: { season_number: number }) => s.season_number > 0)
              .map((s: { season_number: number; name: string; episode_count: number; air_date: string | null }) => (
                <div key={s.season_number} className="flex items-center gap-3 px-4 py-3">
                  <span className="tnum text-[15px] font-semibold w-6" style={{ color: "var(--bulb)" }}>
                    {s.season_number}
                  </span>
                  <span className="text-[15px] flex-1 truncate">{s.name}</span>
                  <span className="tnum text-[13px]" style={{ color: "var(--muted)" }}>
                    {s.episode_count} episodes{s.air_date ? `, ${s.air_date.slice(0, 4)}` : ""}
                  </span>
                </div>
              ))}
          </div>
        </section>
      )}
    </div>
  );
}
