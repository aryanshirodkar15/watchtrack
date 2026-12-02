import type { MetadataRoute } from "next";

// Lets phones install Watchtrack to the home screen as a full-screen app.
export default function manifest(): MetadataRoute.Manifest {
  return {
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
  };
}
