"use client";

import { useLayoutEffect, useRef } from "react";

let canvas: HTMLCanvasElement | null = null;

// A <select> as wide as the option it is showing, not its longest option
// or an even share of the row: "Film & TV", "All genres" and "By genre"
// each get just the room they need, and picking "Science Fiction" widens
// that one pill. (CSS field-sizing does this, but not in every browser.)
export default function FitSelect(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  const ref = useRef<HTMLSelectElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const text = el.options[el.selectedIndex]?.text ?? "";
      const cs = getComputedStyle(el);
      canvas ??= document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const w = ctx.measureText(text).width + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + 4;
      el.style.width = `${Math.ceil(w)}px`;
    };
    fit();
    // Re-measure once web fonts have loaded, in case a fallback was used.
    document.fonts?.ready.then(fit).catch(() => {});
  }, [props.value]);

  return <select ref={ref} {...props} />;
}
