import TitleSearch from "@/components/TitleSearch";

export const metadata = { title: "Search | Watchtrack" };

// The Search tab: titles, people and directors, or a described plot, with
// the add flow on every result.
export default function SearchPage() {
  return (
    <div className="max-w-3xl">
      <h1 className="title-lg mb-1">Search</h1>
      <p className="text-[15px] mb-6" style={{ color: "var(--muted)" }}>
        Find a film or series to log, or describe one you can&apos;t name.
      </p>
      <TitleSearch autoFocus />
    </div>
  );
}
