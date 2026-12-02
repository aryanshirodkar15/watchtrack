// The web app manifest, for installing Watchtrack on Android and desktop.
//
// Served as a plain route rather than app/manifest.ts so that Next does not
// link it from every page: app/layout.tsx links it everywhere except on
// iPhone, where iOS appears to ignore the apple-touch-startup-image launch
// images when a manifest is present. iPhones install through the Apple
// tags instead (apple-mobile-web-app-capable and friends).
export function GET() {
  return Response.json(
    {
      name: "Watchtrack",
      short_name: "Watchtrack",
      description: "Track every film and series you finish. See the hours add up.",
      start_url: "/dashboard",
      display: "standalone",
      background_color: "#0a0a0b",
      theme_color: "#0a0a0b",
      icons: [
        { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
        { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
      ],
    },
    { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" } },
  );
}
