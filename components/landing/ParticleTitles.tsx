"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

// Each section's title, drawn as particles. The point cloud is sampled from
// the text itself, so scrolling morphs one word into the next rather than
// cross-fading two pictures of words.
const PARTICLES_DESKTOP = 16000;
const PARTICLES_MOBILE = 7000;

// Draw text to an offscreen canvas and keep the pixels that landed on a
// glyph. Those pixels become particle targets.
function sampleText(text: string, width: number): [number, number, number][] {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];

  canvas.width = 1200;
  canvas.height = 300;

  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Size the type so every word fills the canvas the same amount. Short
  // words grow and long ones shrink; otherwise HOURS would render at half
  // the size of WATCHTRACK.
  // The page's own type: the system UI font where there is one, else Inter,
  // at a heavy weight so the letterforms hold enough particles.
  const family = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
  ctx.font = `800 100px ${family}`;
  const at100 = ctx.measureText(text).width || 1;
  const size = Math.min((canvas.width * 0.88 * 100) / at100, canvas.height * 0.86);
  ctx.font = `800 ${size}px ${family}`;

  ctx.fillText(text, canvas.width / 2, canvas.height / 2);

  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const points: [number, number, number][] = [];
  // Fine sampling: the letterforms come from many small points, not few
  // large ones. Legibility lives in this number and the point size.
  const step = 2;
  const scale = width / canvas.width;

  for (let y = 0; y < canvas.height; y += step) {
    for (let x = 0; x < canvas.width; x += step) {
      if (data[(y * canvas.width + x) * 4] > 128) {
        points.push([
          (x - canvas.width / 2) * scale,
          -(y - canvas.height / 2) * scale,
          (Math.random() - 0.5) * 0.35,
        ]);
      }
    }
  }
  return points;
}

// Every shape needs the same particle count to morph between them, so cycle
// a shuffled copy of the samples and jitter the repeats.
function toBuffer(points: [number, number, number][], count: number): Float32Array {
  const out = new Float32Array(count * 3);
  if (points.length === 0) return out;

  const order = points.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }

  for (let i = 0; i < count; i++) {
    const p = points[order[i % order.length]];
    // Repeats land almost on top of their source point; anything wider
    // halos the glyphs of short words that need many repeats.
    const spread = i >= order.length ? 0.08 : 0;
    out[i * 3] = p[0] + (Math.random() - 0.5) * spread;
    out[i * 3 + 1] = p[1] + (Math.random() - 0.5) * spread;
    out[i * 3 + 2] = p[2] + (Math.random() - 0.5) * spread;
  }
  return out;
}

const VERTEX = /* glsl */ `
  attribute vec3 aFrom;
  attribute vec3 aTo;
  attribute float aSeed;
  uniform float uMix;
  uniform float uTime;
  uniform float uSize;
  varying float vSeed;
  varying float vTurb;

  void main() {
    vec3 pos = mix(aFrom, aTo, uMix);

    // Particles scatter at the midpoint of a morph and settle at both ends,
    // which is what makes a word look like it comes apart and reforms.
    float turb = sin(uMix * 3.14159265);
    pos.x += sin(uTime * 0.9 + aSeed * 21.0) * turb * 1.6;
    pos.y += cos(uTime * 1.1 + aSeed * 17.0) * turb * 1.2;
    pos.z += sin(uTime * 0.7 + aSeed * 13.0) * turb * 2.2;

    // A slow drift so a settled word still breathes.
    pos.x += sin(uTime * 0.35 + aSeed * 6.0) * 0.07;
    pos.y += cos(uTime * 0.4 + aSeed * 8.0) * 0.07;

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = uSize * (0.7 + aSeed * 0.6) * (140.0 / -mv.z);
    gl_Position = projectionMatrix * mv;
    vSeed = aSeed;
    vTurb = turb;
  }
`;

const FRAGMENT = /* glsl */ `
  precision mediump float;
  uniform vec3 uAccent;
  uniform vec3 uPaper;
  varying float vSeed;
  varying float vTurb;

  void main() {
    // Round, soft-edged points instead of squares.
    vec2 d = gl_PointCoord - vec2(0.5);
    float dist = dot(d, d);
    if (dist > 0.25) discard;
    float alpha = smoothstep(0.25, 0.02, dist);

    // Mostly paper white with accent flecks, blooming amber mid-morph.
    // Normal blending, so dense glyph areas stay type instead of glare.
    vec3 color = mix(uPaper, uAccent, step(0.8, vSeed) * 0.9 + vTurb * 0.55);
    gl_FragColor = vec4(color, alpha * (0.68 + vSeed * 0.32));
  }
`;

export default function ParticleTitles({ titles }: { titles: string[] }) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    // Narrowed once here: start() is hoisted, so the check above does not
    // carry into it on its own.
    const mount: HTMLDivElement = host;

    let disposed = false;
    let teardown: (() => void) | undefined;

    // The display face arrives over the network. Sampling before it lands
    // would trace the fallback font's glyphs instead.
    const fontsReady = document.fonts?.ready ?? Promise.resolve();
    fontsReady.then(() => {
      if (!disposed) teardown = start();
    });

    return () => {
      disposed = true;
      teardown?.();
    };

    function start() {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mobile = window.innerWidth < 768;
    const COUNT = mobile ? PARTICLES_MOBILE : PARTICLES_DESKTOP;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: !mobile, alpha: true });
    } catch {
      return; // No WebGL: the DOM headings stay visible, unstyled by the class below.
    }

    // Only now that the context exists do we hand the titles over to the
    // particles. Without this class the plain headings render instead.
    document.documentElement.classList.add("webgl-titles");

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 200);
    camera.position.z = 46;

    const css = getComputedStyle(document.body);
    const accent = new THREE.Color(css.getPropertyValue("--bulb").trim() || "#f0a02c");
    const paper = new THREE.Color(css.getPropertyValue("--paper").trim() || "#e8e4dc");

    // Word width in world units, capped to what the camera can actually see
    // at this aspect ratio. A fixed width overflows the frustum on portrait
    // phones and the title runs off both edges of the screen.
    const visibleWidth =
      2 * camera.position.z * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
    const width = Math.min(mobile ? 34 : 52, visibleWidth * 0.92);
    const shapes: Float32Array[] = titles.map((t) => toBuffer(sampleText(t, width), COUNT));

    const geometry = new THREE.BufferGeometry();
    const seeds = new Float32Array(COUNT);
    for (let i = 0; i < COUNT; i++) seeds[i] = Math.random();

    const from = shapes[0].slice();
    const to = (shapes[1] ?? shapes[0]).slice();

    geometry.setAttribute("position", new THREE.BufferAttribute(from.slice(), 3));
    geometry.setAttribute("aFrom", new THREE.BufferAttribute(from, 3));
    geometry.setAttribute("aTo", new THREE.BufferAttribute(to, 3));
    geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));

    const uniforms = {
      uMix: { value: 0 },
      uTime: { value: 0 },
      uSize: { value: mobile ? 1.15 : 0.85 },
      uAccent: { value: accent },
      uPaper: { value: paper },
    };

    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });

    const points = new THREE.Points(geometry, material);
    // The word sits above centre so the copy band along the bottom of each
    // panel never runs through it.
    points.position.y = mobile ? 7 : 4;
    scene.add(points);

    // A far, slow starfield for depth behind the words.
    const dustCount = mobile ? 400 : 1100;
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = (Math.random() - 0.5) * 190;
      dustPos[i * 3 + 1] = (Math.random() - 0.5) * 130;
      dustPos[i * 3 + 2] = -Math.random() * 90 - 20;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
    const dust = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({
        size: 0.28,
        color: paper,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      })
    );
    scene.add(dust);

    const fromAttr = geometry.getAttribute("aFrom") as THREE.BufferAttribute;
    const toAttr = geometry.getAttribute("aTo") as THREE.BufferAttribute;

    const span = Math.max(titles.length - 1, 1);
    let pairIndex = -1;
    let targetExact = 0;
    let currentExact = 0;
    let targetTiltX = 0;
    let targetTiltY = 0;

    // Scroll position, in words: 0 is the first title, 1 the second, and
    // fractions are the morph between them. Measured off the real panel
    // height so every snap point lands exactly on a whole number. Deriving
    // it from total scroll height breaks: the footer after the last panel
    // stretches the range, and no panel ever reaches a whole index.
    function readScroll() {
      const panel = document.querySelector<HTMLElement>(".snap-panel");
      const step = panel ? panel.offsetHeight : window.innerHeight;
      targetExact = Math.min(step > 0 ? window.scrollY / step : 0, span);
    }

    // The eased value lives in the same 0..span space, and the buffer pair
    // is derived from it per frame. Easing the per-pair mix instead breaks
    // at every snap point: the pair flips while the mix is still ~0.9, so
    // each arrival re-scatters an almost-formed word and it sits fuzzy for
    // a second. In this space, crossing a boundary is seamless: mix 0.99 of
    // one pair and 0.01 of the next draw nearly the same picture.
    function applyExact(exact: number) {
      const index = Math.min(Math.floor(exact), span - 1);
      if (index !== pairIndex) {
        pairIndex = index;
        fromAttr.array.set(shapes[index]);
        toAttr.array.set(shapes[Math.min(index + 1, shapes.length - 1)]);
        fromAttr.needsUpdate = true;
        toAttr.needsUpdate = true;
      }
      uniforms.uMix.value = Math.min(exact - index, 1);
    }

    function onPointer(e: PointerEvent) {
      targetTiltY = (e.clientX / window.innerWidth - 0.5) * 0.5;
      targetTiltX = (e.clientY / window.innerHeight - 0.5) * 0.3;
    }

    function onResize() {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    }

    readScroll();
    currentExact = targetExact;
    applyExact(currentExact);

    if (process.env.NODE_ENV !== "production") {
      (window as unknown as Record<string, unknown>).__pt = {
        get mix() { return uniforms.uMix.value; },
        get target() { return targetExact; },
        get pair() { return pairIndex; },
      };
    }

    let raf = 0;
    let running = true;
    const clock = new THREE.Clock();

    let frameCount = 0;
    function frame() {
      raf = requestAnimationFrame(frame);
      if (!running) return;

      // Some embedded browsers never fire the resize event; re-sync cheaply.
      if (++frameCount % 30 === 0) {
        const w = window.innerWidth;
        const h = window.innerHeight;
        const size = renderer.getSize(new THREE.Vector2());
        if (size.x !== w || size.y !== h) onResize();
      }

      const t = clock.getElapsedTime();
      uniforms.uTime.value = reduced ? 0 : t;

      // Ease toward the scroll target so flicks of the wheel glide. Snap
      // the last fraction of the way: an asymptotic tail keeps every point
      // a few pixels off its glyph, which reads as a blurry word.
      currentExact += (targetExact - currentExact) * (reduced ? 1 : 0.095);
      if (Math.abs(targetExact - currentExact) < 0.004) currentExact = targetExact;
      applyExact(currentExact);

      points.rotation.y += (targetTiltY - points.rotation.y) * 0.05;
      points.rotation.x += (targetTiltX - points.rotation.x) * 0.05;
      if (!reduced) dust.rotation.y = t * 0.01;

      renderer.render(scene, camera);
    }
    frame();

    // Stop rendering entirely in a hidden tab.
    const onVisibility = () => {
      running = document.visibilityState === "visible";
      if (running) clock.getDelta();
    };

    window.addEventListener("scroll", readScroll, { passive: true });
    window.addEventListener("resize", onResize);
    window.addEventListener("pointermove", onPointer, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", readScroll);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointer);
      document.removeEventListener("visibilitychange", onVisibility);
      document.documentElement.classList.remove("webgl-titles");
      geometry.dispose();
      material.dispose();
      dustGeo.dispose();
      (dust.material as THREE.Material).dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
    };
    }
  }, [titles]);

  return <div ref={hostRef} aria-hidden className="fixed inset-0 z-0 pointer-events-none" />;
}
