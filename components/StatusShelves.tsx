import Link from "next/link";

type ShelfItem = {
  id: string;
  tmdbId: number;
  mediaType: string;
  title: string;
  posterPath: string | null;
  status: string;
  updatedAt: string | null;
};

// Completed leads: the dashboard's job is answering "what have I watched?"
const SHELVES = [
  { status: "completed", label: "COMPLETED" },
  { status: "watching", label: "WATCHING" },
  { status: "watchlist", label: "WATCHLIST" },
  { status: "dropped", label: "DROPPED" },
];

// Poster thumbnails grouped by status, most recently touched first. Each
// shelf links into the library pre-filtered to that status.
export default function StatusShelves({ items }: { items: ShelfItem[] }) {
  const shelves = SHELVES.map((shelf) => ({
    ...shelf,
    items: items
      .filter((i) => i.status === shelf.status)
      .sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "")),
  })).filter((shelf) => shelf.items.length > 0);

  if (shelves.length === 0) return null;

  return (
    <section className="space-y-10">
      {shelves.map((shelf) => (
        <div key={shelf.status} data-reveal>
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="display text-2xl">
              {shelf.label}{" "}
              <span className="mono text-sm align-middle" style={{ color: "var(--muted)" }}>
                {shelf.items.length}
              </span>
            </h2>
            <Link
              href={`/library?filter=${shelf.status}`}
              className="text-xs underline"
              style={{ color: "var(--bulb)" }}
            >
              View all
            </Link>
          </div>
          <div data-stagger className="flex gap-3 overflow-x-auto pb-2">
            {shelf.items.map((item) => (
              <Link
                key={item.id}
                href={`/title/${item.mediaType}/${item.tmdbId}`}
                title={item.title}
                className="poster w-24 shrink-0 aspect-[2/3]"
              >
                {item.posterPath ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`https://image.tmdb.org/t/p/w200${item.posterPath}`}
                    alt={item.title}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="block p-2 text-[11px] leading-tight font-semibold">
                    {item.title}
                  </span>
                )}
              </Link>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
