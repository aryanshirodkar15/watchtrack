"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Icon from "@/components/Icon";

// Avatar button that opens a small frosted menu: profile, admin (owner
// only), and sign out. Replaces the separate avatar and power buttons.
export default function AccountMenu({
  name,
  email,
  isAdmin,
  signOutAction,
}: {
  name: string;
  email: string;
  isAdmin: boolean;
  signOutAction: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  const initials =
    name
      .split(/\s+/)
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "W";

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const item =
    "flex items-center gap-3 px-3.5 py-2.5 text-[15px] w-full text-left transition-colors hover:bg-white/[0.07]";

  return (
    <div ref={wrap} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account"
        className="header-chip w-9 h-9 text-[13px] font-semibold"
        style={{
          background: "linear-gradient(145deg, var(--bulb), color-mix(in srgb, var(--bulb) 50%, #000))",
          color: "#fff",
        }}
      >
        {initials}
      </button>

      {open && (
        <div role="menu" className="popover liquid pop-in absolute right-0 mt-2 w-64 overflow-hidden z-50" data-lg-blur="22" style={{ ["--lg-tint" as string]: "rgba(30,30,34,0.74)" }}>
          <div className="px-3.5 pt-3.5 pb-3" style={{ borderBottom: "1px solid var(--ink-line)" }}>
            <p className="text-[15px] font-semibold truncate">{name}</p>
            <p className="text-[13px] truncate" style={{ color: "var(--muted)" }}>
              {email}
            </p>
          </div>
          <div className="py-1.5">
            <Link href="/profile" role="menuitem" className={item} onClick={() => setOpen(false)}>
              <Icon name="person" size={19} style={{ color: "var(--muted)" }} />
              Profile
            </Link>
            {isAdmin && (
              <Link href="/admin" role="menuitem" className={item} onClick={() => setOpen(false)}>
                <Icon name="shield" size={19} style={{ color: "var(--muted)" }} />
                Admin
              </Link>
            )}
            <Link href="/welcome?more=1" role="menuitem" className={item} onClick={() => setOpen(false)}>
              <Icon name="sparkles" size={19} style={{ color: "var(--muted)" }} />
              Quick-add titles
            </Link>
          </div>
          <form action={signOutAction} className="py-1.5" style={{ borderTop: "1px solid var(--ink-line)" }}>
            <button role="menuitem" className={item} style={{ color: "var(--bad)" }}>
              <Icon name="power" size={19} />
              Sign out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
