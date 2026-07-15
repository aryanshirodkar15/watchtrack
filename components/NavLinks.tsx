"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/dashboard", label: "Dashboard", short: "Home" },
  { href: "/library", label: "Library", short: "Shelf" },
  { href: "/search", label: "Add titles", short: "Add" },
  { href: "/friends", label: "Friends", short: "Friends" },
  { href: "/groups", label: "Groups", short: "Groups" },
];

export default function NavLinks() {
  const pathname = usePathname();
  return (
    <nav className="flex items-center gap-1 text-xs sm:text-sm overflow-x-auto">
      {LINKS.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          className="nav-link"
          data-active={pathname.startsWith(link.href)}
        >
          <span className="sm:hidden">{link.short}</span>
          <span className="hidden sm:inline">{link.label}</span>
        </Link>
      ))}
    </nav>
  );
}
