"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLiveUpdates } from "@/components/LiveUpdates";
import Icon, { type IconName } from "@/components/Icon";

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
  const links = isAdmin
    ? [...LINKS, { href: "/admin", label: "Admin", icon: "shield" as IconName }]
    : LINKS;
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

// Phones: a tab bar pinned to the bottom, where a thumb can reach it.
export function TabBar() {
  const pathname = usePathname();
  const badgeFor = useBadges();
  return (
    <nav className="tabbar glass md:hidden" aria-label="Main">
      <div className="grid grid-cols-5 h-[54px] max-w-lg mx-auto">
        {LINKS.map((link) => {
          const active = pathname.startsWith(link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              className="flex flex-col items-center justify-center gap-[3px] pt-1"
              style={{ color: active ? "var(--bulb)" : "rgba(235,235,245,0.55)" }}
              aria-current={active ? "page" : undefined}
            >
              <span className="relative">
                <Icon name={link.icon} size={25} strokeWidth={active ? 2 : 1.7} filled={active} />
                <Badge count={badgeFor(link.href)} className="-top-1.5 -right-2.5" />
              </span>
              <span className="text-[10.5px] font-medium leading-none tracking-[0.01em]">
                {link.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export default DesktopNav;
