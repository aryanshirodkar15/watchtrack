// Renders the iOS launch images (public/splash/*.png) from the app's own
// launch intro, frozen on its first frame, so the still image iOS shows
// while loading hands over seamlessly to the animated intro.
//
// Run with the dev server up:   npm run dev   then
//   node scripts/make-splash.mjs && python3 scripts/shrink-splash.py
// After changing the intro's look, re-run this and commit the images.
// Needs Playwright, from the project or a global install.
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { SPLASH_SCREENS } from "../lib/splash-screens.mjs";

const { chromium } = await import("playwright").catch(() => createRequire(import.meta.url)("playwright"));

const BASE = process.env.SPLASH_URL ?? "http://localhost:3000/login";
mkdirSync("public/splash", { recursive: true });

const browser = await chromium.launch();
for (const s of SPLASH_SCREENS) {
  const [w, h] = s.orientation === "portrait" ? [s.w, s.h] : [s.h, s.w];
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: s.dpr });
  await page.goto(BASE);
  await page.evaluate(() => document.documentElement.setAttribute("data-launch", ""));
  // Freeze every launch animation at its first frame.
  await page.addStyleTag({ content: "html[data-launch] *, html[data-launch] .launch-intro { animation-play-state: paused !important; } nextjs-portal { display: none !important; }" });
  await page.waitForTimeout(150);
  await page.screenshot({ path: `public/splash/${s.file}`, clip: { x: 0, y: 0, width: w, height: h } });
  await page.close();
  console.log("wrote", s.file, `${w * s.dpr}x${h * s.dpr}`);
}
await browser.close();
