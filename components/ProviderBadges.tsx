"use client";

export type Provider = {
  provider_id: number;
  provider_name: string;
  logo_path: string | null;
};

// Row of streaming-service app icons for one title (US availability from
// TMDB), drawn as small G2 tiles like home-screen icons. Renders nothing
// when the title isn't streaming anywhere we know of.
export default function ProviderBadges({ providers }: { providers?: Provider[] }) {
  if (!providers || providers.length === 0) return null;

  return (
    <div className="flex items-center gap-1.5 mt-2.5 flex-wrap">
      <span className="text-[12px] mr-0.5" style={{ color: "var(--faint)" }}>
        Stream on
      </span>
      {providers.slice(0, 6).map((p) =>
        p.logo_path ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={p.provider_id}
            src={`https://image.tmdb.org/t/p/w45${p.logo_path}`}
            alt={p.provider_name}
            title={p.provider_name}
            className="w-[22px] h-[22px] r-xs g2"
            style={{ boxShadow: "inset 0 0 0 0.5px rgba(255,255,255,0.15)" }}
          />
        ) : (
          <span
            key={p.provider_id}
            title={p.provider_name}
            className="text-[11px] px-2 py-0.5 r-pill"
            style={{ background: "var(--fill)", color: "var(--muted)" }}
          >
            {p.provider_name}
          </span>
        )
      )}
    </div>
  );
}
