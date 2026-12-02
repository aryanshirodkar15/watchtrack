"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Icon from "@/components/Icon";
import { useDesktopScroller } from "@/lib/useDesktopScroller";

// Gallery shelf: a header ("Title ›" links to see everything), then a row.
// On phones the row runs edge to edge with native momentum and snaps each
// item to the content column. On desktop it sits inside the column, fits a
// whole number of cards across (perRow), can be dragged with the mouse,
// pages itself forward every few seconds, and shows frosted paddles.
export default function Shelf({
  title,
  href,
  subtitle,
  action,
  perRow = 6,
  autoplay = true,
  children,
}: {
  perRow?: number;
  autoplay?: boolean;
  title: string;
  href?: string;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  const row = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);
  useDesktopScroller(row, { autoplay });

  const measure = useCallback(() => {
    const el = row.current;
    if (!el) return;
    setAtStart(el.scrollLeft <= 4);
    setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    measure();
    const el = row.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure, children]);

  // Page by most of the visible column.
  const page = (dir: 1 | -1) => {
    const el = row.current;
    const w = wrap.current?.clientWidth ?? 600;
    el?.scrollBy({ left: dir * Math.max(w * 0.85, 240), behavior: "smooth" });
  };

  return (
    <section data-reveal className="shelf-wrap">
      <div className="flex items-end gap-3 mb-0.5">
        <h2 className="title-md">
          {href ? (
            <Link href={href} className="inline-flex items-center gap-0.5 group">
              {title}
              <Icon
                name="chevron-right"
                size={20}
                strokeWidth={2.4}
                className="transition-transform duration-300 group-hover:translate-x-0.5"
                style={{ color: "var(--muted)" }}
              />
            </Link>
          ) : (
            title
          )}
        </h2>
        {action && <div className="ml-auto flex items-center gap-2 pb-0.5">{action}</div>}
      </div>
      {subtitle && (
        <p className="text-[15px] leading-snug mb-1" style={{ color: "var(--muted)" }}>
          {subtitle}
        </p>
      )}

      <div ref={wrap} className="relative bleed-host" style={{ ["--shelf-per-row" as string]: perRow }}>
        <button
          type="button"
          aria-label={`Scroll ${title} back`}
          className="shelf-paddle glass -left-5"
          disabled={atStart}
          onClick={() => page(-1)}
        >
          <Icon name="chevron-left" size={20} strokeWidth={2.4} />
        </button>
        <div
          ref={row}
          data-stagger
          className="shelf"
          data-fit
          data-at-start={atStart}
          data-at-end={atEnd}
          onScroll={measure}
        >
          {children}
        </div>
        <button
          type="button"
          aria-label={`Scroll ${title} forward`}
          className="shelf-paddle glass -right-5"
          disabled={atEnd}
          onClick={() => page(1)}
        >
          <Icon name="chevron-right" size={20} strokeWidth={2.4} />
        </button>
      </div>
    </section>
  );
}
