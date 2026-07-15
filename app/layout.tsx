import type { Metadata, Viewport } from "next";
import { SessionProvider } from "next-auth/react";
import RevealObserver from "@/components/RevealObserver";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { libraryItems } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getWatchedTotals } from "@/lib/progress";
import { summarize } from "@/lib/stats";
import { moodForGenre } from "@/lib/mood";
import "./globals.css";

export const metadata: Metadata = {
  title: "Watchtrack",
  description: "Track every film and series you finish. See the hours add up.",
};

// Rigid app-like screen on phones: no pinch-zoom drift, no accidental
// input-focus zoom (paired with 16px input text on mobile in globals.css).
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // Theme follows taste: accent AND backdrop are derived from the genre
  // this user has watched the most. Set on <body> so the fixed background
  // layers restyle too. Signed-out pages keep the default amber.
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
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Inter:wght@400;600;700&family=IBM+Plex+Mono:wght@400;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="grain" data-mood={mood ?? undefined}>
        <div aria-hidden className="bg-grid" />
        <div aria-hidden className="bg-glow" />
        <RevealObserver />
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}
