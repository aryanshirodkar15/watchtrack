import Link from "next/link";

// The app's mark: a G2 tile in the mood color, like a home-screen icon,
// with the wordmark beside it.
export function AppMark({ size = 30 }: { size?: number }) {
  return (
    <span
      aria-hidden
      className="r-sm g2 flex items-center justify-center font-extrabold tracking-[-0.04em] shrink-0"
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.5),
        background: "linear-gradient(150deg, var(--bulb), color-mix(in srgb, var(--bulb) 45%, #000))",
        color: "#fff",
        boxShadow: "inset 0 0 0 0.5px rgba(255,255,255,0.25)",
      }}
    >
      W
    </span>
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
