"use client";

import Icon from "@/components/Icon";
import { useSearchOverlay } from "@/components/SearchOverlay";

// Home's search entry on desktop: a slim glass pill that opens search in
// place. Phones have the floating search button instead, so it is hidden
// there.
export default function HomeSearchPill() {
  const { open } = useSearchOverlay();
  return (
    <button type="button" onClick={open} className="home-search mt-7" aria-label="Search films, series, people, or describe a plot">
      <Icon name="search" size={19} />
      <span className="truncate">Films, series, people, or describe a plot</span>
      <kbd className="home-search-kbd">/</kbd>
    </button>
  );
}
