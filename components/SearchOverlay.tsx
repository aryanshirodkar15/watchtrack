"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import TitleSearch from "@/components/TitleSearch";
import LibraryMatches from "@/components/LibraryMatches";
import Icon from "@/components/Icon";

// Search, in place. The floating search button, Home's search pill, the
// top bar's Search link and the "/" key all open this glass overlay over
// whatever page you are on, keyboard up, instead of leaving for /search.
// Picking a result goes to that title; closing (the button, Escape, or the
// phone's back gesture) leaves you exactly where you were.

type Ctx = { open: () => void; isOpen: boolean };
const SearchCtx = createContext<Ctx | null>(null);

export function useSearchOverlay(): Ctx {
  const ctx = useContext(SearchCtx);
  if (!ctx) throw new Error("useSearchOverlay must be used inside SearchOverlayHost");
  return ctx;
}

// iOS only raises the keyboard for a focus that happens inside the tap
// itself, and the overlay's input mounts a moment later. Focusing a hidden
// input during the tap opens the keyboard, and it carries over when the
// real search box takes focus.
function primeKeyboard() {
  const proxy = document.createElement("input");
  proxy.setAttribute("aria-hidden", "true");
  proxy.style.cssText = "position:fixed;top:0;left:0;opacity:0;height:0;width:0;font-size:16px;pointer-events:none;";
  document.body.appendChild(proxy);
  proxy.focus();
  setTimeout(() => proxy.remove(), 1200);
}

export default function SearchOverlayHost({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const pathname = usePathname();
  const pushed = useRef(false);

  const open = useCallback(() => {
    if (window.location.pathname.startsWith("/search")) {
      // Already on the search page: just put the cursor in its box.
      document.querySelector<HTMLInputElement>('main input[type="search"], main input')?.focus();
      return;
    }
    primeKeyboard();
    setIsOpen(true);
    // A history entry, so the phone's back gesture closes search rather
    // than leaving the page underneath.
    window.history.pushState({ ...window.history.state, searchOverlay: true }, "");
    pushed.current = true;
  }, []);

  const close = useCallback(() => {
    setIsOpen(false);
    if (pushed.current) {
      pushed.current = false;
      window.history.back();
    }
  }, []);

  // Back gesture closes it.
  useEffect(() => {
    const onPop = () => {
      if (pushed.current) {
        pushed.current = false;
        setIsOpen(false);
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Following a result to its page closes it, without a history step back.
  useEffect(() => {
    pushed.current = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [isOpen, close]);

  return (
    <SearchCtx.Provider value={{ open, isOpen }}>
      {children}
      {isOpen &&
        createPortal(
          <div className="search-overlay fade-in" role="dialog" aria-label="Search">
            <div className="search-overlay-glass liquid" data-lg-blur="24" aria-hidden />
            <div className="search-overlay-body">
              <div className="max-w-3xl mx-auto px-[var(--gutter)]">
                <div className="flex items-center justify-between gap-3 mb-4">
                  <h2 className="title-md">Search</h2>
                  <button onClick={close} className="icon-btn w-9 h-9" aria-label="Close search">
                    <Icon name="x" size={16} strokeWidth={2.4} />
                  </button>
                </div>
                {/* From the Library tab, your own titles come first. */}
                <TitleSearch
                  autoFocus
                  beforeResults={pathname.startsWith("/library") ? (q) => <LibraryMatches query={q} /> : undefined}
                />
              </div>
            </div>
          </div>,
          document.body,
        )}
    </SearchCtx.Provider>
  );
}
