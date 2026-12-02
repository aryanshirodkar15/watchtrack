import Link from "next/link";

// One poster lockup: G2 artwork with an optional corner badge and progress
// bar, and an optional caption underneath. Sized for shelves by default.
export default function PosterCard({
  href,
  title,
  posterPath,
  badge,
  progress,
  caption,
  subcaption,
  width = "w-[128px] sm:w-[152px]",
  size = "w342",
  onOpen,
  children,
}: {
  href: string;
  // When set, the poster is a button that calls this instead of a link to
  // the title page (used for titles you track: it opens the edit sheet).
  onOpen?: () => void;
  title: string;
  posterPath: string | null;
  badge?: React.ReactNode;
  // 0..1: how far through a series, drawn as a bar along the bottom edge.
  progress?: number | null;
  caption?: React.ReactNode;
  subcaption?: React.ReactNode;
  width?: string;
  size?: "w200" | "w342" | "w500";
  children?: React.ReactNode;
}) {
  return (
    <div className={`${width} flex flex-col`}>
      <PosterFrame href={href} onOpen={onOpen} title={title}>
        {posterPath ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`https://image.tmdb.org/t/p/${size}${posterPath}`}
            alt={title}
            loading="lazy"
            draggable={false}
            className="w-full h-full object-cover"
          />
        ) : (
          <span className="flex h-full items-end p-3 text-[13px] font-semibold leading-tight">{title}</span>
        )}
        {badge && <span className="absolute top-2 left-2">{badge}</span>}
        {typeof progress === "number" && progress > 0 && (
          <span
            aria-hidden
            className="absolute inset-x-2.5 bottom-2.5 h-[4px] r-pill overflow-hidden"
            style={{ background: "rgba(0,0,0,0.45)", backdropFilter: "blur(8px)" }}
          >
            <span
              className="block h-full r-pill"
              style={{ width: `${Math.min(progress, 1) * 100}%`, background: "var(--paper)" }}
            />
          </span>
        )}
      </PosterFrame>
      {caption && <p className="mt-2 text-[13.5px] font-medium leading-tight line-clamp-1">{caption}</p>}
      {subcaption && (
        <p className="mt-0.5 text-[12px] leading-tight line-clamp-1" style={{ color: "var(--muted)" }}>
          {subcaption}
        </p>
      )}
      {children}
    </div>
  );
}

function PosterFrame({
  href,
  onOpen,
  title,
  children,
}: {
  href: string;
  onOpen?: () => void;
  title: string;
  children: React.ReactNode;
}) {
  if (onOpen) {
    return (
      <button type="button" onClick={onOpen} className="poster aspect-[2/3] block w-full text-left" title={title}>
        {children}
      </button>
    );
  }
  return (
    <Link href={href} className="poster aspect-[2/3]" title={title}>
      {children}
    </Link>
  );
}

// A small frosted capsule for the poster's corner ("In 5 days", "New").
export function PosterBadge({ children, tone = "glass" }: { children: React.ReactNode; tone?: "glass" | "accent" }) {
  return (
    <span
      className="r-pill inline-flex items-center px-2 py-[3px] text-[11px] font-semibold leading-none"
      style={
        tone === "accent"
          ? { background: "var(--bulb)", color: "#0b0b0c" }
          : { background: "rgba(20,20,22,0.62)", color: "#fff", backdropFilter: "saturate(180%) blur(12px)", WebkitBackdropFilter: "saturate(180%) blur(12px)" }
      }
    >
      {children}
    </span>
  );
}
