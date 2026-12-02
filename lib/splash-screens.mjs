// iOS launch screens: one image per screen (CSS size and pixel ratio),
// matched by media query. Shared by scripts/make-splash.mjs, which renders
// them, and app/layout.tsx, which links them.
const PHONES = [
  [440, 956, 3], // iPhone 16 Pro Max, 17 Pro Max
  [430, 932, 3], // iPhone 14 Pro Max, 15 Plus/Pro Max, 16 Plus
  [428, 926, 3], // iPhone 12/13 Pro Max, 14 Plus
  [420, 912, 3], // iPhone Air
  [414, 896, 3], // iPhone XS Max, 11 Pro Max
  [414, 896, 2], // iPhone XR, 11
  [414, 736, 3], // iPhone 8 Plus
  [402, 874, 3], // iPhone 16 Pro, 17, 17 Pro
  [393, 852, 3], // iPhone 14 Pro, 15, 15 Pro, 16
  [390, 844, 3], // iPhone 12, 13, 14, 12/13 Pro, 16e
  [375, 812, 3], // iPhone X, XS, 11 Pro, 12/13 mini
  [375, 667, 2], // iPhone SE (2nd/3rd), 8
  [320, 568, 2], // iPhone SE (1st)
];
const TABLETS = [
  [1032, 1376, 2], // iPad Pro 13"
  [1024, 1366, 2], // iPad Pro 12.9"
  [834, 1210, 2], // iPad Pro 11" (M4)
  [834, 1194, 2], // iPad Pro 11"
  [820, 1180, 2], // iPad Air, iPad 10th gen
  [744, 1133, 2], // iPad mini 6/7
  [768, 1024, 2], // older iPads
];

export const SPLASH_SCREENS = [
  ...PHONES.map(([w, h, dpr]) => ({ w, h, dpr, orientation: "portrait" })),
  ...TABLETS.flatMap(([w, h, dpr]) => [
    { w, h, dpr, orientation: "portrait" },
    { w, h, dpr, orientation: "landscape" },
  ]),
].map((s) => ({ ...s, file: `${s.w}x${s.h}@${s.dpr}x-${s.orientation}.png` }));

export function splashMedia(s) {
  return `screen and (device-width: ${s.w}px) and (device-height: ${s.h}px) and (-webkit-device-pixel-ratio: ${s.dpr}) and (orientation: ${s.orientation})`;
}
