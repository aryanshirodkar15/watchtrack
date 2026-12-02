// The launch intro for the home-screen app, and its matching launch image.
//
// iOS shows a still launch image (public/splash/*.png, made from this same
// design by scripts/make-splash.mjs) while the app loads. The page then
// opens on this overlay, drawn identically, so the image hands straight
// over to it: a shine sweeps across the W tile, it gives a little liquid
// pop, then it swells and dissolves into the app underneath. About a
// second, once per launch (not on returning to the app), only in the
// home-screen app, and only a fade under Reduce Motion.
//
// The overlay is server-rendered and switched on by a tiny inline script
// before the first paint (LAUNCH_SCRIPT), so the app never flashes in
// between. The animation is pure CSS, so it finishes even if JavaScript
// is slow; the script just removes the attribute afterwards.

export const LAUNCH_SCRIPT = `(function(){try{
var d=document.documentElement;
var app=window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
if(!app||sessionStorage.getItem('wt-launched'))return;
sessionStorage.setItem('wt-launched','1');
d.setAttribute('data-launch','');
setTimeout(function(){d.removeAttribute('data-launch')},1500);
}catch(e){}})();`;

// The W tile, as in app/icon.svg, at a fixed amber so it matches the
// launch image (which iOS caches, so it cannot follow the genre color).
export function LaunchTile() {
  return (
    <svg viewBox="0 0 32 32" width="112" height="112" aria-hidden>
      <defs>
        <linearGradient id="launch-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffb340" />
          <stop offset="0.55" stopColor="#ff8a0a" />
          <stop offset="1" stopColor="#e0480a" />
        </linearGradient>
        <linearGradient id="launch-gloss" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.45" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <clipPath id="launch-clip">
          <rect width="32" height="32" rx="8" />
        </clipPath>
      </defs>
      <g clipPath="url(#launch-clip)">
        <rect width="32" height="32" fill="url(#launch-bg)" />
        <ellipse cx="16" cy="1" rx="20" ry="11" fill="url(#launch-gloss)" />
        <polyline points="6,11.5 10.5,23.5 15.5,14.5 20.5,23.5 27,7.5" fill="none" stroke="#7a2400" strokeOpacity="0.28"
          strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" transform="translate(0 1)" />
        <polyline points="6,11.5 10.5,23.5 15.5,14.5 20.5,23.5 27,7.5" fill="none" stroke="#fff"
          strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="0.5" y="0.5" width="31" height="31" rx="7.5" fill="none" stroke="#fff" strokeOpacity="0.3" />
      </g>
    </svg>
  );
}

export default function LaunchIntro() {
  return (
    <div className="launch-intro" aria-hidden>
      <span className="launch-tile">
        <LaunchTile />
        <span className="launch-shine" />
      </span>
    </div>
  );
}
