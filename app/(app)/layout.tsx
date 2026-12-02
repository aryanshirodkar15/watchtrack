import { redirect } from "next/navigation";
import Link from "next/link";
import { eq } from "drizzle-orm";
import { auth, signOut } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { db } from "@/db";
import { users } from "@/db/schema";
import { CURRENT_UPDATE } from "@/lib/whatsNew";
import { DesktopNav, HeaderSearch, TabBar } from "@/components/NavLinks";
import AccountMenu from "@/components/AccountMenu";
import AutoHideHeader from "@/components/AutoHideHeader";
import LiveUpdatesProvider from "@/components/LiveUpdates";
import LibrarySheetHost from "@/components/LibrarySheetHost";
import SearchShortcut from "@/components/SearchShortcut";
import SearchOverlayHost from "@/components/SearchOverlay";
import Footer from "@/components/Footer";
import { AppMark } from "@/components/BrandMark";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  // Two gates, both outside this layout so neither can loop:
  // 1. Mandatory once-only What's New for anyone behind on releases.
  // 2. The first-run title picker for anyone whose home would be empty.
  // One PK lookup covers both, so it stays cheap on every navigation.
  const userId = (session.user as { id: string }).id;
  const me = await db
    .select({ seenUpdate: users.seenUpdate, onboardedAt: users.onboardedAt })
    .from(users)
    .where(eq(users.id, userId))
    .get();
  if (me && me.seenUpdate !== CURRENT_UPDATE) redirect("/whats-new");
  if (me && me.onboardedAt == null) redirect("/welcome");

  const admin = isAdmin(session.user.email);

  async function doSignOut() {
    "use server";
    await signOut({ redirectTo: "/login" });
  }

  return (
    <LiveUpdatesProvider>
      <LibrarySheetHost>
      <SearchOverlayHost>
      <SearchShortcut />
      <div className="relative z-10 min-h-screen flex flex-col with-tabbar">
        <AutoHideHeader>
          {/* The glass is its own layer so the account menu, which opens
              inside the header, can still see and blur the page behind. */}
          <div aria-hidden className="glass glass-frost absolute inset-0 -z-10" data-lg-blur="22" />
          <div className="max-w-6xl mx-auto px-[var(--gutter)] h-[52px] flex items-center gap-6">
            <Link href="/dashboard" className="flex items-center gap-2.5 shrink-0" aria-label="Watchtrack home">
              <AppMark />
              <span className="text-[17px] font-semibold tracking-[-0.02em]">Watchtrack</span>
            </Link>

            <DesktopNav isAdmin={admin} />

            <div className="ml-auto flex items-center gap-3">
              <HeaderSearch />
              <AccountMenu
                name={session.user.name ?? "You"}
                email={session.user.email ?? ""}
                isAdmin={admin}
                signOutAction={doSignOut}
              />
            </div>
          </div>
        </AutoHideHeader>

        <main className="flex-1 w-full max-w-6xl mx-auto px-[var(--gutter)] pt-6 sm:pt-10 pb-6">
          {children}
        </main>
        <Footer />
      </div>
      <TabBar />
      </SearchOverlayHost>
      </LibrarySheetHost>
    </LiveUpdatesProvider>
  );
}

