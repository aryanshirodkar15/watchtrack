import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Inter } from "next/font/google";
import { SessionProvider } from "next-auth/react";
import RevealObserver from "@/components/RevealObserver";
import LiquidGlass from "@/components/LiquidGlass";
import PullToRefresh from "@/components/PullToRefresh";
import LaunchIntro, { LAUNCH_SCRIPT } from "@/components/LaunchIntro";
import { SPLASH_SCREENS, splashMedia } from "@/lib/splash-screens.mjs";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { libraryItems } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getWatchedTotals } from "@/lib/progress";
import { summarize } from "@/lib/stats";
import { moodForGenre } from "@/lib/mood";
import "./globals.css";

// Inter is the fallback for devices without a native UI font; the ones
// that have one pick it up through the system-font keywords first
// (see --font-sans).
// Self-hosted by next/font, so no layout shift and no third-party request.
const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
  axes: ["opsz"],
});

// iPhones get no manifest link: with one present, iOS appears to skip the
// apple-touch-startup-image launch images and open on plain black. Android
// and desktop keep it for installing. (iPads in desktop mode report as a
// Mac and keep it too.)
export async function generateMetadata(): Promise<Metadata> {
  const ua = (await headers()).get("user-agent") ?? "";
  const iPhone = /iPhone|iPod/.test(ua);
  return {
    title: "Watchtrack",
    description: "Track every film and series you finish. See the hours add up.",
    ...(iPhone ? {} : { manifest: "/manifest.webmanifest" }),
    // Added to the home screen, it opens full screen like a native app, and
    // the page draws under the status bar (behind a glass strip, below).
    appleWebApp: {
      capable: true,
      title: "Watchtrack",
      statusBarStyle: "black-translucent",
      // The launch image iOS shows while the home-screen app loads, one per
      // screen size; it matches the first frame of the launch intro.
      startupImage: SPLASH_SCREENS.map((s) => ({ url: `/splash/${s.file}`, media: splashMedia(s) })),
    },
    // Next writes the newer "mobile-web-app-capable"; iOS still looks for
    // the Apple-prefixed tag before it will use the launch images.
    other: {
      "apple-mobile-web-app-capable": "yes",
    },
  };
}

// Rigid app-like screen on phones: no pinch-zoom drift, no accidental
// input-focus zoom (paired with 16px input text on mobile in globals.css).
// viewport-fit=cover lets the tab bar sit in the home-indicator area.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#0a0a0b",
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // Theme follows taste: the accent and the ambient light behind the page
  // come from the genre this user has watched the most. Set on <body> so
  // the fixed background layer recolors too. Signed-out pages keep the
  // default amber.
  let mood: string | null = null;
  try {
    const session = await auth();
    if (session?.user) {
      const userId = (session.user as { id: string }).id;
      const items = await db
        .select()
        .from(libraryItems)
        .where(eq(libraryItems.userId, userId))
        .all();
      const totals = await getWatchedTotals(userId);
      mood = moodForGenre(summarize(items, totals).topGenres[0]?.name);
    }
  } catch {
    // theming is cosmetic; never block rendering on it
  }

  return (
    // suppressHydrationWarning: the launch script may add data-launch to
    // <html> before React hydrates.
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: LAUNCH_SCRIPT }} />
      </head>
      <body data-mood={mood ?? undefined}>
        <LaunchIntro />
        <div aria-hidden className="ambient" />
        {/* Glass behind the clock and battery. Zero height in a browser
            tab; in the home-screen app it blurs what scrolls under the
            status bar, like a native iOS app. */}
        <div aria-hidden className="status-glass glass glass-frost" data-lg-blur="22" />
        <RevealObserver />
        <LiquidGlass />
        <PullToRefresh />
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}
