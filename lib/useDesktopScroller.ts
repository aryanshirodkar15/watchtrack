"use client";

import { useEffect } from "react";

// Desktop (a mouse, a wide screen): horizontal rows are awkward when the
// wheel only scrolls the page. This adds, for desktop only:
//  - click and drag to scroll, with a click after a drag swallowed so it
//    does not open the card under the cursor;
//  - a gentle auto-advance: every few seconds, while the row is on screen
//    and the mouse is not over it, it pages forward, and from the end it
//    glides back to the start. Any interaction pauses it for a while.
// Phones and tablets keep native touch scrolling untouched.
export const DESKTOP_QUERY = "(min-width: 768px) and (hover: hover) and (pointer: fine)";

export function useDesktopScroller(
  ref: React.RefObject<HTMLElement | null>,
  // `ready`: flip it when the row first renders (a row that appears after
  // loading), so the behavior attaches then.
  opts: { autoplay?: boolean; intervalMs?: number; ready?: boolean } = {},
) {
  const { autoplay = true, intervalMs = 5000, ready = true } = opts;

  useEffect(() => {
    const el = ref.current;
    if (!el || !window.matchMedia(DESKTOP_QUERY).matches) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let down = false;
    let moved = false;
    let startX = 0;
    let startLeft = 0;
    let hovered = false;
    let visible = false;
    let lastTouch = 0;

    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      down = true;
      moved = false;
      startX = e.clientX;
      startLeft = el.scrollLeft;
      lastTouch = Date.now();
    };
    const onMove = (e: PointerEvent) => {
      if (!down) return;
      const dx = e.clientX - startX;
      if (!moved && Math.abs(dx) > 5) {
        moved = true;
        el.dataset.dragging = "true"; // snapping and smooth scroll off while dragging
        el.setPointerCapture(e.pointerId);
      }
      if (moved) el.scrollLeft = startLeft - dx;
    };
    const onUp = (e: PointerEvent) => {
      if (!down) return;
      down = false;
      if (moved) {
        try {
          el.releasePointerCapture(e.pointerId);
        } catch {}
        delete el.dataset.dragging; // snap settles on the nearest card
      }
      lastTouch = Date.now();
    };
    const onClick = (e: MouseEvent) => {
      if (moved) {
        e.preventDefault();
        e.stopPropagation();
        moved = false;
      }
    };
    const noNativeDrag = (e: DragEvent) => e.preventDefault();
    const onEnter = () => (hovered = true);
    const onLeave = () => {
      hovered = false;
      lastTouch = Date.now();
    };
    const onWheel = () => (lastTouch = Date.now());

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    el.addEventListener("click", onClick, true);
    el.addEventListener("dragstart", noNativeDrag);
    el.addEventListener("mouseenter", onEnter);
    el.addEventListener("mouseleave", onLeave);
    el.addEventListener("wheel", onWheel, { passive: true });

    const io = new IntersectionObserver(([entry]) => (visible = entry.isIntersecting && entry.intersectionRatio > 0.6), {
      threshold: [0, 0.6, 1],
    });
    io.observe(el);

    let timer: ReturnType<typeof setInterval> | undefined;
    if (autoplay && !reduced) {
      timer = setInterval(() => {
        if (!visible || hovered || down || document.hidden) return;
        if (Date.now() - lastTouch < intervalMs * 2) return;
        const max = el.scrollWidth - el.clientWidth;
        if (max <= 4) return;
        if (el.scrollLeft >= max - 4) el.scrollTo({ left: 0, behavior: "smooth" });
        else el.scrollBy({ left: el.clientWidth * 0.85, behavior: "smooth" });
      }, intervalMs);
    }

    return () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("click", onClick, true);
      el.removeEventListener("dragstart", noNativeDrag);
      el.removeEventListener("mouseenter", onEnter);
      el.removeEventListener("mouseleave", onLeave);
      el.removeEventListener("wheel", onWheel);
      io.disconnect();
      if (timer) clearInterval(timer);
    };
  }, [ref, autoplay, intervalMs, ready]);
}
