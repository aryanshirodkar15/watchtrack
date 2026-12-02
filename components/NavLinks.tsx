"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useLiveUpdates } from "@/components/LiveUpdates";
import Icon, { type IconName } from "@/components/Icon";
import { useSearchOverlay } from "@/components/SearchOverlay";

const LINKS: { href: string; label: string; icon: IconName }[] = [
  { href: "/dashboard", label: "Home", icon: "home" },
  { href: "/search", label: "Search", icon: "search" },
  { href: "/library", label: "Library", icon: "library" },
  { href: "/friends", label: "Friends", icon: "friends" },
  { href: "/groups", label: "Groups", icon: "groups" },
];

// Pending friend requests and unread chat messages both live on the
// Friends page, so both light up its badge.
function useBadges() {
  const { updates } = useLiveUpdates();
  return (href: string) =>
    href === "/friends" ? updates.friendRequests + updates.unreadMessages : 0;
}

function Badge({ count, className = "" }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span
      className={`badge-pulse tnum absolute min-w-[17px] h-[17px] px-1 r-pill flex items-center justify-center text-[11px] leading-none font-semibold ${className}`}
      style={{ background: "var(--bad)", color: "#fff" }}
      aria-label={`${count} waiting: friend requests or unread messages`}
    >
      {count > 9 ? "9+" : count}
    </span>
  );
}

// Desktop: quiet text links in the frosted header.
export function DesktopNav({ isAdmin = false }: { isAdmin?: boolean }) {
  const pathname = usePathname();
  const badgeFor = useBadges();
  // Search lives in the top bar's own field (HeaderSearch), not as a link.
  const base = LINKS.filter((l) => l.href !== "/search");
  const links = isAdmin
    ? [...base, { href: "/admin", label: "Admin", icon: "shield" as IconName }]
    : base;
  return (
    <nav className="hidden md:flex items-center gap-1" aria-label="Main">
      {links.map((link) => {
        const active = pathname.startsWith(link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            className="nav-link relative"
            data-active={active}
            aria-current={active ? "page" : undefined}
          >
            {link.label}
            <Badge count={badgeFor(link.href)} className="-top-1 -right-1" />
          </Link>
        );
      })}
    </nav>
  );
}

// Phones get the tabs without Search: as in iOS 26's own apps, search is
// an action, not a place, so it floats as its own glass button beside the
// tab bar, one tap away on every screen.
const PHONE_TABS = LINKS.filter((l) => l.href !== "/search");

// Phones: a floating glass capsule near the bottom, where a thumb can
// reach it, with a liquid lens that flows to the active tab, and the
// round search button beside it.
export function TabBar() {
  const pathname = usePathname();
  const badgeFor = useBadges();
  const index = PHONE_TABS.findIndex((l) => pathname.startsWith(l.href));
  const search = useSearchOverlay();
  const searching = pathname.startsWith("/search") || search.isOpen;
  const [moving, setMoving] = useState(false);
  const [pressed, setPressed] = useState(false);
  const last = useRef(index);
  useEffect(() => {
    if (last.current === index) return;
    const wasVisible = last.current >= 0;
    last.current = index;
    if (!wasVisible || index < 0) return;
    setMoving(true);
    const t = setTimeout(() => setMoving(false), 640);
    return () => clearTimeout(t);
  }, [index]);

  return (
    <nav className="tabbar md:hidden" aria-label="Main">
      <div className="tabbar-row">
      <div className="tabbar-pill glass glass-frost" data-lg-blur="22" style={{ ["--tabs" as string]: PHONE_TABS.length }}>
        <span
          aria-hidden
          className="tab-lens"
          data-moving={moving}
          data-pressed={pressed}
          style={{ ["--i" as string]: Math.max(index, 0), opacity: index < 0 ? 0 : 1 }}
        >
          <span />
        </span>
        <div className="grid h-[54px]" style={{ gridTemplateColumns: `repeat(${PHONE_TABS.length}, minmax(0, 1fr))` }}>
          {PHONE_TABS.map((link, i) => {
            const active = i === index;
            return (
              <Link
                key={link.href}
                href={link.href}
                className="flex flex-col items-center justify-center gap-[3px]"
                style={{ color: active ? "var(--bulb)" : "rgba(235,235,245,0.6)" }}
                aria-current={active ? "page" : undefined}
                onPointerDown={() => active && setPressed(true)}
                onPointerUp={() => setPressed(false)}
                onPointerLeave={() => setPressed(false)}
                onPointerCancel={() => setPressed(false)}
              >
                <span className="relative">
                  <Icon name={link.icon} size={24} strokeWidth={active ? 2 : 1.7} filled={active} />
                  <Badge count={badgeFor(link.href)} className="-top-1.5 -right-2.5" />
                </span>
                <span className="text-[10px] font-medium leading-none tracking-[0.01em]">
                  {link.label}
                </span>
              </Link>
            );
          })}
        </div>
      </div>
      <Link
        href="/search"
        className="tabbar-search glass glass-frost"
        data-lg-blur="22"
        data-active={searching}
        aria-label="Search"
        aria-current={searching ? "page" : undefined}
        onClick={(e) => {
          e.preventDefault();
          search.open();
        }}
      >
        <Icon name="search" size={24} strokeWidth={searching ? 2.4 : 1.9} />
      </Link>
      </div>
    </nav>
  );
}

export default DesktopNav;

// Desktop: search as a compact glass field in the top bar, beside the
// profile button, on every page. It opens search in place; "/" does too.
export function HeaderSearch() {
  const search = useSearchOverlay();
  return (
    <button
      type="button"
      onClick={search.open}
      className="header-search glass-lite hidden md:flex"
      data-active={search.isOpen}
      aria-label="Search films, series and people"
    >
      <Icon name="search" size={16} strokeWidth={2} />
      <span>Search</span>
      <kbd>/</kbd>
    </button>
  );
}
