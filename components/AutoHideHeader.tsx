"use client";

import { useEffect, useRef } from "react";
import { DESKTOP_QUERY } from "@/lib/useDesktopScroller";

// On phones the top bar gets out of the way: scrolling down (content
// moving up) slides it off the top, and the first scroll back up brings
// it down again. Near the top of the page it always shows, and it stays
// put while its account menu is open. On computers, where height is not
// scarce and the bar holds search, it simply stays.
export default function AutoHideHeader({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const desktop = window.matchMedia(DESKTOP_QUERY);
    if (desktop.matches) return;
    let lastY = Math.max(0, window.scrollY);
    let travel = 0; // distance moved in the current direction
    let hidden = false;
    let raf = 0;

    const set = (hide: boolean) => {
      if (hide === hidden) return;
      hidden = hide;
      el.dataset.hidden = String(hide);
    };

    const tick = () => {
      raf = 0;
      const y = Math.max(0, window.scrollY); // ignore iOS overscroll bounce
      const dy = y - lastY;
      lastY = y;
      if (dy === 0) return;
      // Reset the run whenever direction flips, so small jitters do nothing.
      travel = Math.sign(dy) === Math.sign(travel) ? travel + dy : dy;
      if (y < 60) set(false);
      else if (el.querySelector('[role="menu"]')) set(false);
      else if (travel > 12) set(true);
      else if (travel < -8) set(false);
    };

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <header ref={ref} className="topbar autohide sticky z-30" data-hidden="false">
      {children}
    </header>
  );
}
