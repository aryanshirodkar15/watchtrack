"use client";

import { useEffect, useRef } from "react";

// An iOS-alarm-style wheel. One scrollable column of values that snaps to
// whatever sits under the centre band, with the drum curve and edge fade
// that make the picker feel physical. Touch momentum and snapping come free
// from the browser, so it feels the same on a phone as the real thing.

const ITEM_H = 36; // px per row
const VISIBLE = 5; // rows in view (odd, so one is dead centre)
const PAD = ((VISIBLE - 1) / 2) * ITEM_H; // top/bottom room so ends can centre

function Wheel({
  items,
  value,
  onChange,
  ariaLabel,
  width = "3.2rem",
}: {
  items: string[];
  value: number;
  onChange: (index: number) => void;
  ariaLabel: string;
  width?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const settle = useRef<number | null>(null);
  const raf = useRef(0);
  const scrolling = useRef(false);
  const valueRef = useRef(value);
  valueRef.current = value;

  // Tilt and fade each row by its distance from the centre line. Distance is
  // pure arithmetic off scrollTop, so no per-row DOM reads.
  const paint = () => {
    const el = ref.current;
    if (!el) return;
    const pos = el.scrollTop / ITEM_H;
    const rows = el.querySelectorAll<HTMLElement>("[data-row]");
    rows.forEach((row, i) => {
      const d = i - pos;
      const angle = Math.max(-68, Math.min(68, d * 22));
      row.style.transform = `rotateX(${angle}deg)`;
      row.style.opacity = String(Math.max(0.12, 1 - Math.abs(d) * 0.32));
    });
  };

  const onScroll = () => {
    scrolling.current = true;
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(paint);
    // Read the settled row a beat after scrolling stops, once snap has landed.
    if (settle.current) window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      scrolling.current = false;
      const el = ref.current;
      if (!el) return;
      const idx = Math.max(0, Math.min(items.length - 1, Math.round(el.scrollTop / ITEM_H)));
      if (idx !== valueRef.current) onChange(idx);
    }, 130);
  };

  // Align to the value prop on mount and when it changes from outside. Skip
  // while this wheel is mid-scroll: a sibling wheel committing its own value
  // re-renders this one, and re-asserting scrollTop then would yank the row
  // out from under the user's finger.
  useEffect(() => {
    const el = ref.current;
    if (!el || scrolling.current) return;
    const target = value * ITEM_H;
    if (Math.abs(el.scrollTop - target) > 1) el.scrollTop = target;
    paint();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, items.length]);

  return (
    <div
      className="relative shrink-0"
      style={{ width, height: VISIBLE * ITEM_H, perspective: 700 }}
    >
      <div
        ref={ref}
        onScroll={onScroll}
        role="listbox"
        aria-label={ariaLabel}
        tabIndex={0}
        className="rotor-scroll h-full overflow-y-scroll"
        style={{
          scrollSnapType: "y mandatory",
          paddingTop: PAD,
          paddingBottom: PAD,
          transformStyle: "preserve-3d",
        }}
      >
        {items.map((label, i) => (
          <div
            key={i}
            data-row
            role="option"
            aria-selected={i === value}
            onClick={() => ref.current?.scrollTo({ top: i * ITEM_H, behavior: "smooth" })}
            className="mono flex items-center justify-center tabular-nums cursor-pointer select-none text-lg"
            style={{ height: ITEM_H, scrollSnapAlign: "center", backfaceVisibility: "hidden" }}
          >
            {label}
          </div>
        ))}
      </div>
      {/* The lit centre band the value snaps under. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0"
        style={{
          top: PAD,
          height: ITEM_H,
          borderTop: "1px solid var(--bulb)",
          borderBottom: "1px solid var(--bulb)",
          background: "color-mix(in srgb, var(--bulb) 8%, transparent)",
        }}
      />
    </div>
  );
}

export type Time = { h: number; m: number; s: number };

// Hours (optional column), minutes, seconds. Hours are capped low because
// nothing you point at is four hours in; the column stays short and calm.
export default function TimeRotor({
  hoursMax,
  value,
  onChange,
}: {
  hoursMax: number;
  value: Time;
  onChange: (v: Time) => void;
}) {
  const hours = Array.from({ length: hoursMax + 1 }, (_, i) => String(i));
  const twoDigits = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));

  return (
    <div className="flex items-start justify-center gap-1">
      <Column label="hr">
        <Wheel
          items={hours}
          value={value.h}
          onChange={(h) => onChange({ ...value, h })}
          ariaLabel="Hours"
          width="2.6rem"
        />
      </Column>
      <Separator />
      <Column label="min">
        <Wheel
          items={twoDigits}
          value={value.m}
          onChange={(m) => onChange({ ...value, m })}
          ariaLabel="Minutes"
        />
      </Column>
      <Separator />
      <Column label="sec">
        <Wheel
          items={twoDigits}
          value={value.s}
          onChange={(s) => onChange({ ...value, s })}
          ariaLabel="Seconds"
        />
      </Column>
    </div>
  );
}

function Column({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center">
      {children}
      <span className="mono text-[9px] uppercase tracking-[0.2em] mt-1" style={{ color: "var(--muted)" }}>
        {label}
      </span>
    </div>
  );
}

function Separator() {
  return (
    <span
      className="mono text-lg self-center"
      style={{ height: VISIBLE * ITEM_H, display: "flex", alignItems: "center", color: "var(--muted)" }}
    >
      :
    </span>
  );
}
