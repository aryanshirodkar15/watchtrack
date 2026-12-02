"use client";

import { useEffect } from "react";
import { useSearchOverlay } from "@/components/SearchOverlay";

// Desktop shortcut: press "/" anywhere (outside a text field) to open
// search in place, as hinted on Home's search pill.
export default function SearchShortcut() {
  const { open } = useSearchOverlay();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      if (document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      open();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  return null;
}
