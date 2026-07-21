"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

export type Updates = {
  friendRequests: number;
  friendRecs: number;
  unreadMessages: number;
};

type Ctx = {
  updates: Updates;
  /** Poll immediately, e.g. right after an action that changes the counts. */
  refresh: () => void;
};

const LiveUpdatesContext = createContext<Ctx>({
  updates: { friendRequests: 0, friendRecs: 0, unreadMessages: 0 },
  refresh: () => {},
});

export const useLiveUpdates = () => useContext(LiveUpdatesContext);

// One poller for the whole app. It only runs while the tab is visible and
// re-checks the moment you come back to it, which is what makes the app
// feel live without hammering the database in background tabs.
export default function LiveUpdatesProvider({
  children,
  // 15s: a friend request landing should feel immediate, and the endpoint is
  // two counts against indexed columns, so this stays cheap even with the
  // whole group online. Hidden tabs poll nothing at all.
  intervalMs = 15000,
}: {
  children: React.ReactNode;
  intervalMs?: number;
}) {
  const [updates, setUpdates] = useState<Updates>({
    friendRequests: 0,
    friendRecs: 0,
    unreadMessages: 0,
  });
  const inFlight = useRef(false);

  const poll = useCallback(async () => {
    if (document.visibilityState !== "visible" || inFlight.current) return;
    inFlight.current = true;
    try {
      const res = await fetch("/api/updates");
      if (!res.ok) return;
      const d = await res.json();
      if (typeof d.friendRequests === "number") {
        setUpdates({
          friendRequests: d.friendRequests,
          friendRecs: d.friendRecs,
          unreadMessages: d.unreadMessages ?? 0,
        });
      }
    } catch {
      // offline or a blip; the next tick tries again
    } finally {
      inFlight.current = false;
    }
  }, []);

  useEffect(() => {
    poll();
    const timer = setInterval(poll, intervalMs);
    const onVisible = () => {
      if (document.visibilityState === "visible") poll();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [poll, intervalMs]);

  return (
    <LiveUpdatesContext.Provider value={{ updates, refresh: poll }}>
      {children}
    </LiveUpdatesContext.Provider>
  );
}
