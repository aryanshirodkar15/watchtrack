"use client";

import { useEffect } from "react";

// Liquid glass, in two layers.
//
// 1. Light (every browser). While the page scrolls, the glass catches it:
//    the specular sheen glides across each panel, the rim's highlight
//    swings around the edge, and both brighten with scroll speed before
//    settling back. Driven by three CSS variables written onto the glass
//    elements currently on screen, so the CSS in globals.css does the
//    painting and this only does arithmetic.
//
// 2. Refraction (Chromium only: Chrome, Edge, Android). Each glass panel
//    gets its own SVG displacement filter, sized to it, that bends what is
//    behind it near the edges like the rim of a lens, with a touch of
//    color dispersion. Content scrolling under a bar visibly warps as it
//    crosses the edge. Safari cannot run SVG filters in backdrop-filter,
//    so there the panels keep layer 1 on a clear frosted base.

const SELECTOR = ".glass, .liquid";
// Everything that catches the light (the lighting layers in globals.css).
const LIGHT_SELECTOR = ".glass, .liquid, .glass-lite, .icon-btn";

export default function LiquidGlass() {
  useEffect(() => {
    const root = document.documentElement;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // ---------- Layer 1: light that follows the scroll ----------
    // The three lighting variables are written onto the glass elements that
    // are on screen, not onto <html>. Every element inherits from <html>, so
    // writing there restyled the whole page every frame; written on a glass
    // element, only that element and its few children are restyled. Same
    // look, a fraction of the work.
    const onScreen = new Set<HTMLElement>();
    const seen = new WeakSet<HTMLElement>();
    let current = { x: "50%", tilt: "0deg", energy: "0" };
    const apply = (el: HTMLElement) => {
      el.style.setProperty("--lg-x", current.x);
      el.style.setProperty("--lg-tilt", current.tilt);
      el.style.setProperty("--lg-energy", current.energy);
    };
    const visibility = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const el = e.target as HTMLElement;
          if (e.isIntersecting) {
            onScreen.add(el);
            apply(el); // catch up on anything that changed while off screen
          } else {
            onScreen.delete(el);
          }
        }
      },
      { rootMargin: "120px 0px" },
    );
    const track = () => {
      for (const el of document.querySelectorAll<HTMLElement>(LIGHT_SELECTOR)) {
        if (seen.has(el)) continue;
        seen.add(el);
        visibility.observe(el);
      }
      for (const el of onScreen) if (!el.isConnected) onScreen.delete(el);
    };
    let trackPending = 0;
    const tracker = new MutationObserver(() => {
      if (!trackPending) trackPending = requestAnimationFrame(() => ((trackPending = 0), track()));
    });
    tracker.observe(document.body, { childList: true, subtree: true });
    track();

    let lastY = window.scrollY;
    let energy = 0;
    let raf = 0;
    const paint = () => {
      const y = window.scrollY;
      const dy = y - lastY;
      lastY = y;
      // Speed feeds the energy; it then eases back to rest.
      energy = Math.min(1, energy * 0.9 + Math.min(1, Math.abs(dy) / 60) * 0.35);
      raf = energy > 0.01 ? requestAnimationFrame(paint) : 0;
      current = {
        x: `${(50 + 38 * Math.sin(y / 260)).toFixed(1)}%`,
        tilt: `${(28 * Math.sin(y / 340)).toFixed(1)}deg`,
        energy: raf ? energy.toFixed(3) : "0",
      };
      for (const el of onScreen) apply(el);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(paint);
    };
    if (!reduced) window.addEventListener("scroll", onScroll, { passive: true });

    // ---------- Layer 2: refraction where the engine allows it ----------
    const canRefract =
      "userAgentData" in navigator && CSS.supports("backdrop-filter", "url(#a) blur(1px)");
    let cleanupRefraction = () => {};
    if (canRefract) {
      root.classList.add("lg-refract");
      cleanupRefraction = startRefraction();
    }

    return () => {
      window.removeEventListener("scroll", onScroll);
      visibility.disconnect();
      tracker.disconnect();
      cancelAnimationFrame(trackPending);
      cancelAnimationFrame(raf);
      cleanupRefraction();
      root.classList.remove("lg-refract");
    };
  }, []);

  return null;
}

const SVG_NS = "http://www.w3.org/2000/svg";

function startRefraction() {
  const defs = document.createElementNS(SVG_NS, "svg");
  defs.setAttribute("aria-hidden", "true");
  defs.setAttribute("width", "0");
  defs.setAttribute("height", "0");
  defs.style.position = "absolute";
  defs.style.pointerEvents = "none";
  document.body.appendChild(defs);

  let seq = 0;
  const tracked = new Map<HTMLElement, { id: string; key: string }>();

  const update = (el: HTMLElement) => {
    const w = Math.round(el.offsetWidth);
    const h = Math.round(el.offsetHeight);
    if (w < 8 || h < 8) return;
    const radius = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2);
    // A bar that runs edge to edge only bends light along the edges that
    // face the page; its ends and any side against the screen edge stay flat.
    const rect = el.getBoundingClientRect();
    const fullWidth = radius === 0 && w >= window.innerWidth - 1;
    const flat = fullWidth
      ? { top: rect.top <= 1, bottom: rect.bottom >= window.innerHeight - 1 }
      : null;
    const key = `${w}x${h}r${radius}${flat ? `f${+flat.top}${+flat.bottom}` : ""}`;
    let entry = tracked.get(el);
    if (entry?.key === key) return;
    if (!entry) {
      entry = { id: `lg-${++seq}`, key };
      tracked.set(el, entry);
    }
    entry.key = key;

    // Lens band: thicker on large sheets, thinner on slim bars.
    const band = Math.max(10, Math.min(26, Math.min(w, h) * 0.32));
    const strength = Math.max(18, Math.min(46, band * 1.7));
    const filter = buildFilter(entry.id, w, h, radius, band, strength, flat);
    document.getElementById(entry.id)?.remove();
    defs.appendChild(filter);

    const blur = el.dataset.lgBlur ?? "3";
    const value = `blur(${blur}px) saturate(200%) brightness(1.05) url(#${entry.id})`;
    el.style.setProperty("backdrop-filter", value);
    el.style.setProperty("-webkit-backdrop-filter", value);
  };

  const resizeObserver = new ResizeObserver((entries) => {
    for (const e of entries) update(e.target as HTMLElement);
  });

  const scan = () => {
    for (const el of document.querySelectorAll<HTMLElement>(SELECTOR)) {
      if (!tracked.has(el)) {
        update(el);
        resizeObserver.observe(el);
      }
    }
    for (const [el, entry] of tracked) {
      if (!el.isConnected) {
        resizeObserver.unobserve(el);
        document.getElementById(entry.id)?.remove();
        tracked.delete(el);
      }
    }
  };

  let pending = 0;
  const mutationObserver = new MutationObserver(() => {
    if (!pending) pending = requestAnimationFrame(() => ((pending = 0), scan()));
  });
  mutationObserver.observe(document.body, { childList: true, subtree: true });
  scan();

  return () => {
    mutationObserver.disconnect();
    resizeObserver.disconnect();
    cancelAnimationFrame(pending);
    for (const el of tracked.keys()) {
      el.style.removeProperty("backdrop-filter");
      el.style.removeProperty("-webkit-backdrop-filter");
    }
    defs.remove();
  };
}

// A displacement map for a rounded rectangle: neutral grey in the middle,
// and within `band` of the edge a vector pointing out along the edge's
// normal, ramping up toward the rim. The filter samples the backdrop
// inward by that vector, so the edges magnify and bend what is behind
// them. Red, green and blue are displaced by slightly different amounts
// for a faint prism fringe at the very rim.
function buildFilter(
  id: string,
  w: number,
  h: number,
  r: number,
  band: number,
  strength: number,
  flat: { top: boolean; bottom: boolean } | null,
) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(w, h);
  const data = img.data;
  const hw = w / 2;
  const hh = h / 2;
  for (let py = 0; py < h; py++) {
    if (flat) {
      // Edge-to-edge bar: a horizontal lens along its open edges only.
      const fromTop = flat.top ? Infinity : py + 0.5;
      const fromBottom = flat.bottom ? Infinity : h - py - 0.5;
      const depth = Math.min(fromTop, fromBottom);
      let ny = 0;
      if (depth < band) {
        const t = 1 - depth / band;
        ny = (fromTop < fromBottom ? -1 : 1) * t * t * (3 - 2 * t);
      }
      for (let px = 0; px < w; px++) {
        const i = (py * w + px) * 4;
        data[i] = 128;
        data[i + 1] = 128 + ny * 127;
        data[i + 2] = 128;
        data[i + 3] = 255;
      }
      continue;
    }
    for (let px = 0; px < w; px++) {
      // Signed distance to the rounded rect (negative inside).
      const qx = Math.abs(px + 0.5 - hw) - (hw - r);
      const qy = Math.abs(py + 0.5 - hh) - (hh - r);
      const ox = Math.max(qx, 0);
      const oy = Math.max(qy, 0);
      const outside = Math.hypot(ox, oy);
      const sd = outside + Math.min(Math.max(qx, qy), 0) - r;
      const depth = -sd; // distance in from the edge
      let nx = 0;
      let ny = 0;
      if (depth < band) {
        // Outward normal of the nearest edge.
        if (ox > 0 || oy > 0) {
          nx = ox / (outside || 1);
          ny = oy / (outside || 1);
        } else if (qx > qy) {
          nx = 1;
        } else {
          ny = 1;
        }
        nx *= Math.sign(px + 0.5 - hw) || 1;
        ny *= Math.sign(py + 0.5 - hh) || 1;
        const t = 1 - Math.max(0, depth) / band;
        const k = t * t * (3 - 2 * t); // smooth ramp, strongest at the rim
        nx *= k;
        ny *= k;
      }
      const i = (py * w + px) * 4;
      data[i] = 128 + nx * 127;
      data[i + 1] = 128 + ny * 127;
      data[i + 2] = 128;
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const href = canvas.toDataURL();

  const f = document.createElementNS(SVG_NS, "filter");
  f.setAttribute("id", id);
  f.setAttribute("x", "0");
  f.setAttribute("y", "0");
  f.setAttribute("width", String(w));
  f.setAttribute("height", String(h));
  f.setAttribute("filterUnits", "userSpaceOnUse");
  f.setAttribute("primitiveUnits", "userSpaceOnUse");
  f.setAttribute("color-interpolation-filters", "sRGB");
  const s = strength;
  f.innerHTML = `
    <feImage href="${href}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/>
    <feDisplacementMap in="SourceGraphic" in2="map" scale="${-s}" xChannelSelector="R" yChannelSelector="G" result="dr"/>
    <feDisplacementMap in="SourceGraphic" in2="map" scale="${-s * 0.93}" xChannelSelector="R" yChannelSelector="G" result="dg"/>
    <feDisplacementMap in="SourceGraphic" in2="map" scale="${-s * 0.86}" xChannelSelector="R" yChannelSelector="G" result="db"/>
    <feColorMatrix in="dr" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r"/>
    <feColorMatrix in="dg" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g"/>
    <feColorMatrix in="db" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b"/>
    <feBlend in="r" in2="g" mode="screen" result="rg"/>
    <feBlend in="rg" in2="b" mode="screen"/>`;
  return f;
}
