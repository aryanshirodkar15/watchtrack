"use client";

import { useEffect } from "react";

// Liquid glass, in two layers.
//
// 1. Light (every browser): the sheen glides across the bars and sheets as
//    the page scrolls. That is pure CSS (a scroll timeline in globals.css),
//    so the browser runs it without restyling the page each frame.
//
// 2. Refraction (Chromium only: Chrome, Edge, Android), set up here. Each
//    glass panel gets its own SVG displacement filter, sized to it, that
//    bends what is behind it near the edges like the rim of a lens. Content
//    scrolling under a bar visibly warps as it crosses the edge. Safari
//    cannot run SVG filters in backdrop-filter, so there the panels keep
//    layer 1 on a clear frosted base.

const SELECTOR = ".glass, .liquid";

export default function LiquidGlass() {
  useEffect(() => {
    const root = document.documentElement;

    // Layer 1 (light that follows the scroll) is pure CSS now: a scroll
    // timeline in globals.css. Updating variables on <html> every frame from
    // here restyled the whole page per frame and made scrolling stutter.

    // ---------- Layer 2: refraction where the engine allows it ----------
    const canRefract =
      "userAgentData" in navigator && CSS.supports("backdrop-filter", "url(#a) blur(1px)");
    let cleanupRefraction = () => {};
    if (canRefract) {
      root.classList.add("lg-refract");
      cleanupRefraction = startRefraction();
    }

    return () => {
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
// them. One displacement pass: a per-channel prism fringe tripled the cost
// of every frame for little visible gain.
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
    <feDisplacementMap in="SourceGraphic" in2="map" scale="${-s}" xChannelSelector="R" yChannelSelector="G"/>`;
  return f;
}
