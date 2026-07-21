"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLiveUpdates } from "@/components/LiveUpdates";

const LINKS = [
  { href: "/dashboard", label: "Dashboard", short: "Home" },
  { href: "/library", label: "Library", short: "Library" },
  { href: "/friends", label: "Friends", short: "Friends" },
  { href: "/groups", label: "Groups", short: "Groups" },
];

export default function NavLinks() {
  const pathname = usePathname();
  const { updates } = useLiveUpdates();

  // Pending friend requests and unread chat messages both light up the
  // Friends tab, since both live there.
  const badgeFor = (href: string) =>
    href === "/friends" ? updates.friendRequests + updates.unreadMessages : 0;

  return (
    <nav className="flex items-center gap-1 text-xs sm:text-sm overflow-x-auto">
      {LINKS.map((link) => {
        const badge = badgeFor(link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            className="nav-link relative"
            data-active={pathname.startsWith(link.href)}
          >
            <span className="sm:hidden">{link.short}</span>
            <span className="hidden sm:inline">{link.label}</span>
            {badge > 0 && (
              <span
                className="badge-pulse mono absolute -top-1.5 -right-1.5 min-w-[15px] h-[15px] flex items-center justify-center text-[9px] leading-none px-1 font-bold"
                style={{ background: "var(--bulb)", color: "var(--ink)" }}
                aria-label={`${badge} waiting: friend requests or unread messages`}
              >
                {badge > 9 ? "9+" : badge}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
