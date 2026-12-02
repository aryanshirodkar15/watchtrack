import Link from "next/link";

// The app's mark: a G2 tile in the mood color, like a home-screen icon,
// with the wordmark beside it.
// The app mark: a W whose last stroke rises into a tick, for "watched".
// Same drawing as app/icon.svg, but tinted by the user's genre accent.
export function AppMark({ size = 30 }: { size?: number }) {
  // Fixed ids: every copy draws the same defs, so a repeat is harmless.
  const id = "wtmark";
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 32 32" className="shrink-0 block">
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: "color-mix(in srgb, var(--bulb) 72%, #fff)" }} />
          <stop offset="0.55" style={{ stopColor: "var(--bulb)" }} />
          <stop offset="1" style={{ stopColor: "color-mix(in srgb, var(--bulb) 70%, #600)" }} />
        </linearGradient>
        <linearGradient id={`${id}gl`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.45" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <clipPath id={`${id}tile`}>
          <rect width="32" height="32" rx="8" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}tile)`}>
        <rect width="32" height="32" fill={`url(#${id}bg)`} />
        <ellipse cx="16" cy="1" rx="20" ry="11" fill={`url(#${id}gl)`} />
        <polyline points="6,11.5 10.5,23.5 15.5,14.5 20.5,23.5 27,7.5" fill="none" stroke="#000" strokeOpacity="0.2"
          strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" transform="translate(0 1)" />
        <polyline points="6,11.5 10.5,23.5 15.5,14.5 20.5,23.5 27,7.5" fill="none" stroke="#fff"
          strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="0.5" y="0.5" width="31" height="31" rx="7.5" fill="none" stroke="#fff" strokeOpacity="0.3" />
      </g>
    </svg>
  );
}

export default function BrandMark({ href = "/", className = "" }: { href?: string; className?: string }) {
  return (
    <Link href={href} className={`inline-flex items-center gap-2.5 ${className}`} aria-label="Watchtrack">
      <AppMark />
      <span className="text-[17px] font-semibold tracking-[-0.02em]">Watchtrack</span>
    </Link>
  );
}
