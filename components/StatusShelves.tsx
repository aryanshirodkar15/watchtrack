"use client";

import Shelf from "@/components/Shelf";
import PosterCard from "@/components/PosterCard";
import { useLibrarySheet } from "@/components/LibrarySheetHost";

type ShelfItem = {
  id: string;
  tmdbId: number;
  mediaType: string;
  title: string;
  posterPath: string | null;
  status: string;
  updatedAt: string | null;
  episodesWatched?: number;
  totalEpisodes?: number | null;
};

// One library status as a shelf, most recently touched first.
// The header links into the library pre-filtered to that status. Series in
// progress show how far through they are. Tapping a poster opens the edit
// sheet (episodes, status, rating), with a link on to the title page.
export function StatusShelf({
  items,
  status,
  title,
  subtitle,
}: {
  items: ShelfItem[];
  status: "completed" | "watching" | "watchlist" | "dropped";
  title: string;
  subtitle?: string;
}) {
  const list = items
    .filter((i) => i.status === status)
    .sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));
  const openSheet = useLibrarySheet();
  if (list.length === 0) return null;

  return (
    <Shelf title={title} href={`/library?filter=${status}`} subtitle={subtitle}>
      {list.map((item) => {
        const progress =
          status === "watching" && item.totalEpisodes
            ? (item.episodesWatched ?? 0) / item.totalEpisodes
            : null;
        return (
          <PosterCard
            key={item.id}
            href={`/title/${item.mediaType}/${item.tmdbId}`}
            title={item.title}
            posterPath={item.posterPath}
            onOpen={() => openSheet({ id: item.id })}
            progress={progress}
            subcaption={
              status === "watching" && item.totalEpisodes
                ? `${item.episodesWatched ?? 0} of ${item.totalEpisodes} episodes`
                : undefined
            }
          />
        );
      })}
    </Shelf>
  );
}

// Kept for any caller that still wants every status at once.
export default function StatusShelves({ items }: { items: ShelfItem[] }) {
  return (
    <div className="space-y-12">
      <StatusShelf items={items} status="watching" title="Continue watching" />
      <StatusShelf items={items} status="watchlist" title="Watchlist" />
      <StatusShelf items={items} status="completed" title="Recently watched" />
      <StatusShelf items={items} status="dropped" title="Dropped" />
    </div>
  );
}
