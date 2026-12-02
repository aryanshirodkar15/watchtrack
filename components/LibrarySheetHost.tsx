"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { useRouter } from "next/navigation";
import LibrarySheet, { type LibraryItem } from "@/components/LibrarySheet";
import type { Provider } from "@/components/ProviderBadges";
import { useStatsRefresh } from "@/lib/useStatsRefresh";

// One edit sheet for the whole app. Anywhere a title you track appears
// (Home's shelves, a title page), tapping it opens the same sheet as the
// Library: status, rating, watch date, rewatches, and episodes and
// seasons for a series. Server-rendered pages refresh when it closes, so
// shelves pick up the change.

type Target = { id: string } | { tmdbId: number; mediaType: string };
type Opener = (target: Target, onChange?: (item: LibraryItem | null) => void) => void;

const Ctx = createContext<Opener | null>(null);

// Pages that keep their own copy of the library (the Library grid) listen
// for this to stay in step with edits made in the shared sheet.
export const LIBRARY_CHANGED = "watchtrack:library-changed";
const announce = () => window.dispatchEvent(new Event(LIBRARY_CHANGED));

export function useLibrarySheet(): Opener {
  const open = useContext(Ctx);
  if (!open) throw new Error("useLibrarySheet must be used inside LibrarySheetHost");
  return open;
}

export default function LibrarySheetHost({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const refreshStats = useStatsRefresh();
  const [item, setItem] = useState<LibraryItem | null>(null);
  const [providers, setProviders] = useState<Provider[] | undefined>();
  const [changed, setChanged] = useState(false);
  const [listener, setListener] = useState<((i: LibraryItem | null) => void) | null>(null);

  const open = useCallback<Opener>(async (target, onChange) => {
    const d = await fetch("/api/library").then((r) => r.json()).catch(() => ({ items: [] }));
    const items: LibraryItem[] = d.items ?? [];
    const found =
      "id" in target
        ? items.find((i) => i.id === target.id)
        : items.find((i) => i.tmdbId === target.tmdbId && i.mediaType === target.mediaType);
    if (!found) return;
    setItem(found);
    setChanged(false);
    setProviders(undefined);
    setListener(() => onChange ?? null);
    fetch("/api/tmdb/providers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ titles: [{ tmdbId: found.tmdbId, mediaType: found.mediaType }] }),
    })
      .then((r) => r.json())
      .then((p) => setProviders(p.providers?.[`${found.mediaType}-${found.tmdbId}`]))
      .catch(() => {});
  }, []);

  const close = useCallback(() => {
    setItem(null);
    if (changed) router.refresh();
  }, [changed, router]);

  async function patch(changes: Partial<LibraryItem>) {
    if (!item) return;
    const next = { ...item, ...changes };
    setItem(next);
    setChanged(true);
    listener?.(next);
    await fetch(`/api/library/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(changes),
    });
    announce();
    refreshStats();
  }

  async function remove() {
    if (!item) return;
    const id = item.id;
    setItem(null);
    listener?.(null);
    await fetch(`/api/library/${id}`, { method: "DELETE" });
    announce();
    refreshStats();
    router.refresh();
  }

  return (
    <Ctx.Provider value={open}>
      {children}
      {item && (
        <LibrarySheet
          item={item}
          providers={providers}
          onPatch={patch}
          onRemove={remove}
          onClose={close}
          onProgress={({ episodesWatched, completed }) => {
            const next = { ...item, episodesWatched, status: completed ? "completed" : item.status };
            setItem(next);
            setChanged(true);
            listener?.(next);
            announce();
            refreshStats();
          }}
        />
      )}
    </Ctx.Provider>
  );
}
