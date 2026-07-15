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

  // Pending friend requests get a live count next to the Friends tab.
  const badgeFor = (href: string) =>
    href === "/friends" && updates.friendRequests > 0 ? updates.friendRequests : 0;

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
                className="mono absolute -top-0.5 -right-1 text-[9px] leading-none px-1 py-0.5 font-semibold"
                style={{ background: "var(--bulb)", color: "var(--ink)" }}
                aria-label={`${badge} pending friend requests`}
              >
                {badge}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
