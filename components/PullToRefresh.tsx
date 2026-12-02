"use client";

import { useEffect, useRef, useState } from "react";
import Icon from "@/components/Icon";

// Pull to refresh, for the home-screen app only: there is no browser
// toolbar there, so no reload button. At the top of a page, drag down and a
// glass bubble follows your thumb, its arrow turning as you pull; let go
// past the line and the page reloads. Browser tabs keep their own refresh,
// so this stays out of the way there.

const THRESHOLD = 80; // px of (damped) pull needed to refresh
const MAX = 130;

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

// Is the touch inside something that scrolls on its own and is not at its
// top (a sheet, a chat thread)? Then the pull belongs to it, not the page.
function insideScrolledBox(target: EventTarget | null) {
  let el = target as HTMLElement | null;
  while (el && el !== document.body) {
    if (el.scrollTop > 0) return true;
    el = el.parentElement;
  }
  return false;
}

export default function PullToRefresh() {
  const [enabled, setEnabled] = useState(false);
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const active = useRef(false);
  const pullRef = useRef(0);

  useEffect(() => {
    // Read once on mount: whether this is the home-screen app never changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEnabled(isStandalone());
  }, []);

  useEffect(() => {
    if (!enabled) return;

    const onStart = (e: TouchEvent) => {
      if (refreshing || e.touches.length !== 1) return;
      if (window.scrollY > 0 || document.querySelector('[role="dialog"]')) return;
      if (insideScrolledBox(e.target)) return;
      start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      active.current = false;
    };
    const onMove = (e: TouchEvent) => {
      const s = start.current;
      if (!s) return;
      const dx = e.touches[0].clientX - s.x;
      const dy = e.touches[0].clientY - s.y;
      if (!active.current) {
        // Only a clearly downward drag counts, so sideways swipes (the deck,
        // shelves) never trigger it.
        if (dy < 8) {
          if (dy < -4 || Math.abs(dx) > 10) start.current = null;
          return;
        }
        if (Math.abs(dx) > dy) {
          start.current = null;
          return;
        }
        active.current = true;
      }
      // Rubber-band damping: easy at first, then heavier.
      const damped = Math.min(MAX, MAX * (1 - Math.exp(-Math.max(0, dy) / 160)));
      pullRef.current = damped;
      setPull(damped);
    };
    const onEnd = () => {
      if (!start.current) return;
      start.current = null;
      const was = pullRef.current;
      pullRef.current = 0;
      if (active.current && was >= THRESHOLD) {
        setRefreshing(true);
        setPull(THRESHOLD);
        // A beat for the spin to register, then reload everything fresh.
        setTimeout(() => window.location.reload(), 350);
      } else {
        setPull(0);
      }
      active.current = false;
    };

    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd, { passive: true });
    window.addEventListener("touchcancel", onEnd, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, [enabled, refreshing]);

  if (!enabled) return null;
  const progress = Math.min(1, pull / THRESHOLD);
  const ready = progress >= 1;
  return (
    <div
      aria-hidden={!refreshing}
      role={refreshing ? "status" : undefined}
      className="ptr"
      data-dragging={pull > 0 && !refreshing}
      style={{
        transform: `translate(-50%, ${pull - 56}px) scale(${0.6 + 0.4 * progress})`,
        opacity: pull > 4 || refreshing ? 1 : 0,
      }}
    >
      <span className="ptr-bubble glass" data-ready={ready}>
        <span
          className={refreshing ? "ptr-spin" : undefined}
          style={{ display: "flex", transform: refreshing ? undefined : `rotate(${progress * 300}deg)` }}
        >
          <Icon name="refresh" size={20} strokeWidth={2.2} />
        </span>
      </span>
      {refreshing && <span className="sr-only">Refreshing</span>}
    </div>
  );
}
