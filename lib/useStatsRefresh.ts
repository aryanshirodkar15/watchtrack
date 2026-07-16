"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

// The dashboard's hours, counters, genre bars, and shelves are rendered on
// the server, so a client-side library change leaves them stale until a
// manual reload. Call this after any add, rate, or removal to re-run them
// in place; React keeps client state, so an open deck or search stays put.
//
// Debounced because a fast swipe streak would otherwise fire one server
// round-trip per card.
export function useStatsRefresh(delayMs = 700) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  return useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => router.refresh(), delayMs);
  }, [router, delayMs]);
}
