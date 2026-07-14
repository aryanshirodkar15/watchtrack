"use client";

export type Provider = {
  provider_id: number;
  provider_name: string;
  logo_path: string | null;
};

// Row of streaming-service logos for one title (US availability from TMDB).
// Renders nothing when the title isn't streaming anywhere we know of.
export default function ProviderBadges({ providers }: { providers?: Provider[] }) {
  if (!providers || providers.length === 0) return null;

  return (
    <div className="flex items-center gap-1.5 mt-2 flex-wrap">
      <span
        className="mono text-[10px] uppercase tracking-wider"
        style={{ color: "var(--muted)" }}
      >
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
            className="w-5 h-5 rounded"
            style={{ border: "1px solid var(--ink-line)" }}
          />
        ) : (
          <span
            key={p.provider_id}
            title={p.provider_name}
            className="text-[10px] px-1.5 py-0.5 rounded"
            style={{ border: "1px solid var(--ink-line)", color: "var(--muted)" }}
          >
            {p.provider_name}
          </span>
        )
      )}
    </div>
  );
}
