// Watchtrack's own icon set, drawn from scratch: 24px grid, rounded caps
// and joins, strokes that match the text weight.

type IconName =
  | "home"
  | "search"
  | "library"
  | "friends"
  | "groups"
  | "person"
  | "plus"
  | "check"
  | "x"
  | "chevron-left"
  | "chevron-right"
  | "chevron-down"
  | "heart"
  | "star"
  | "rewind"
  | "refresh"
  | "sparkles"
  | "power"
  | "eye"
  | "bell"
  | "film"
  | "tv"
  | "shield"
  | "send"
  | "share"
  | "info"
  | "clock"
  | "play"
  | "gear"
  | "minus"
  | "trash"
  | "snowflake";

const PATHS: Record<IconName, React.ReactNode> = {
  home: <path d="M3.5 10.2 12 3.5l8.5 6.7V19a1.5 1.5 0 0 1-1.5 1.5h-4.25v-5.75h-5.5v5.75H5A1.5 1.5 0 0 1 3.5 19z" />,
  search: (
    <>
      <circle cx="10.75" cy="10.75" r="6.75" />
      <path d="m16 16 4.75 4.75" />
    </>
  ),
  library: (
    <>
      <rect x="3.5" y="9" width="17" height="11.5" rx="2.5" />
      <path d="M6 5.75h12M8.5 2.75h7" />
    </>
  ),
  friends: (
    <>
      <circle cx="9" cy="8" r="3.4" />
      <path d="M2.75 19.75c.4-3.4 3-5.6 6.25-5.6s5.85 2.2 6.25 5.6" />
      <circle cx="17" cy="9" r="2.6" />
      <path d="M16.6 14.15c2.55.2 4.25 2 4.65 4.6" />
    </>
  ),
  groups: (
    <>
      <circle cx="12" cy="7.5" r="3" />
      <circle cx="5.25" cy="10" r="2.25" />
      <circle cx="18.75" cy="10" r="2.25" />
      <path d="M6.75 19.75c.35-3.15 2.6-5.25 5.25-5.25s4.9 2.1 5.25 5.25M1.75 18.5c.3-1.9 1.55-3.15 3.3-3.4M22.25 18.5c-.3-1.9-1.55-3.15-3.3-3.4" />
    </>
  ),
  person: (
    <>
      <circle cx="12" cy="12" r="9.25" />
      <circle cx="12" cy="10" r="3.1" />
      <path d="M6.25 18.6c1.2-2.25 3.3-3.55 5.75-3.55s4.55 1.3 5.75 3.55" />
    </>
  ),
  plus: <path d="M12 4.75v14.5M4.75 12h14.5" />,
  minus: <path d="M4.75 12h14.5" />,
  trash: <path d="M4.5 6.75h15M9.75 6.5V4.75h4.5V6.5M6.5 6.75l.9 12a1.75 1.75 0 0 0 1.75 1.5h5.7a1.75 1.75 0 0 0 1.75-1.5l.9-12M10.25 10.5v6M13.75 10.5v6" />,
  snowflake: <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5M3.9 10.6l3.4-.9-.9-3.4M20.1 13.4l-3.4.9.9 3.4M6.4 17.7l.9-3.4-3.4-.9M17.6 6.3l-.9 3.4 3.4.9" />,
  check: <path d="m4.75 12.75 4.5 4.5 10-10.5" />,
  x: <path d="m6 6 12 12M18 6 6 18" />,
  "chevron-left": <path d="m14.75 5.5-6.5 6.5 6.5 6.5" />,
  "chevron-right": <path d="m9.25 5.5 6.5 6.5-6.5 6.5" />,
  "chevron-down": <path d="m5.5 9.25 6.5 6.5 6.5-6.5" />,
  heart: <path d="M12 20.25s-8.25-4.9-8.25-10.6A4.65 4.65 0 0 1 12 6.6a4.65 4.65 0 0 1 8.25 3.05c0 5.7-8.25 10.6-8.25 10.6z" />,
  star: <path d="m12 3.6 2.55 5.3 5.8.75-4.25 4 1.08 5.75L12 16.6l-5.18 2.8 1.08-5.75-4.25-4 5.8-.75z" />,
  rewind: (
    <>
      <path d="M8.75 14.25 4 9.5l4.75-4.75" />
      <path d="M4.5 9.5h10.25a5.25 5.25 0 0 1 0 10.5H11" />
    </>
  ),
  refresh: (
    <>
      <path d="M19.75 12a7.75 7.75 0 1 1-2.27-5.48" />
      <path d="M20 4v5h-5" />
    </>
  ),
  sparkles: (
    <>
      <path d="M10 3.5c.6 3.4 2.6 5.4 6 6-3.4.6-5.4 2.6-6 6-.6-3.4-2.6-5.4-6-6 3.4-.6 5.4-2.6 6-6z" />
      <path d="M18 14c.3 1.7 1.3 2.7 3 3-1.7.3-2.7 1.3-3 3-.3-1.7-1.3-2.7-3-3 1.7-.3 2.7-1.3 3-3z" />
    </>
  ),
  power: (
    <>
      <path d="M12 3.25v8.5" />
      <path d="M6.5 6.4a7.75 7.75 0 1 0 11 0" />
    </>
  ),
  eye: (
    <>
      <path d="M2.25 12S5.75 5.25 12 5.25 21.75 12 21.75 12 18.25 18.75 12 18.75 2.25 12 2.25 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  bell: (
    <>
      <path d="M6 16.75V11a6 6 0 0 1 12 0v5.75l1.5 1.5h-15z" />
      <path d="M10 20.75a2.1 2.1 0 0 0 4 0" />
    </>
  ),
  film: (
    <>
      <rect x="3.25" y="4.25" width="17.5" height="15.5" rx="2.5" />
      <path d="M7.5 4.25v15.5M16.5 4.25v15.5M3.25 9h4.25M3.25 15h4.25M16.5 9h4.25M16.5 15h4.25" />
    </>
  ),
  tv: (
    <>
      <rect x="2.75" y="5.25" width="18.5" height="12.5" rx="2.5" />
      <path d="M8.5 20.75h7" />
    </>
  ),
  shield: <path d="M12 3 4.75 5.75v5.6c0 4.7 3.1 8.1 7.25 9.4 4.15-1.3 7.25-4.7 7.25-9.4v-5.6z" />,
  send: (
    <>
      <path d="M20.75 3.25 10.5 13.5" />
      <path d="m20.75 3.25-6.5 17.5-3.75-7.25-7.25-3.75z" />
    </>
  ),
  share: (
    <>
      <path d="M12 3.75v11M8 7.5l4-3.75 4 3.75" />
      <path d="M8 10.75H6.5A1.75 1.75 0 0 0 4.75 12.5v6A1.75 1.75 0 0 0 6.5 20.25h11a1.75 1.75 0 0 0 1.75-1.75v-6a1.75 1.75 0 0 0-1.75-1.75H16" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9.25" />
      <path d="M12 11v5.5M12 7.6v.1" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9.25" />
      <path d="M12 7v5l3.25 2" />
    </>
  ),
  play: <path d="M7.5 4.9v14.2a.9.9 0 0 0 1.37.77l11.2-7.1a.9.9 0 0 0 0-1.54L8.87 4.13A.9.9 0 0 0 7.5 4.9z" />,
  gear: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </>
  ),
};

// Solid versions, used for the selected tab.
const FILLED: Partial<Record<IconName, React.ReactNode>> = {
  home: <path d="M12.62 2.77a1 1 0 0 0-1.24 0l-8.5 6.7a1 1 0 0 0-.38.78V19A2.5 2.5 0 0 0 5 21.5h4.25a1 1 0 0 0 1-1v-4.75h3.5v4.75a1 1 0 0 0 1 1H19a2.5 2.5 0 0 0 2.5-2.5v-8.75a1 1 0 0 0-.38-.78z" />,
  heart: <path d="M12 20.25s-8.25-4.9-8.25-10.6A4.65 4.65 0 0 1 12 6.6a4.65 4.65 0 0 1 8.25 3.05c0 5.7-8.25 10.6-8.25 10.6z" />,
  star: <path d="m12 3.6 2.55 5.3 5.8.75-4.25 4 1.08 5.75L12 16.6l-5.18 2.8 1.08-5.75-4.25-4 5.8-.75z" />,
  play: <path d="M7.5 4.9v14.2a.9.9 0 0 0 1.37.77l11.2-7.1a.9.9 0 0 0 0-1.54L8.87 4.13A.9.9 0 0 0 7.5 4.9z" />,
};

export default function Icon({
  name,
  size = 20,
  strokeWidth = 1.8,
  filled = false,
  className,
  style,
}: {
  name: IconName;
  size?: number;
  strokeWidth?: number;
  filled?: boolean;
  className?: string;
  style?: React.CSSProperties;
}) {
  const solid = filled && FILLED[name];
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={solid ? "currentColor" : "none"}
      stroke={solid ? "none" : "currentColor"}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={{ flex: "none", ...style }}
    >
      {solid || PATHS[name]}
    </svg>
  );
}

export type { IconName };
