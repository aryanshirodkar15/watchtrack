import type { Metadata } from "next";
import { SessionProvider } from "next-auth/react";
import RevealObserver from "@/components/RevealObserver";
import "./globals.css";

export const metadata: Metadata = {
  title: "Watchtrack",
  description: "Track every film and series you finish. See the hours add up.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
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
      <body className="grain">
        <div aria-hidden className="bg-grid" />
        <div aria-hidden className="bg-glow" />
        <RevealObserver />
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}
