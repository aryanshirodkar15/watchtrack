import { redirect } from "next/navigation";
import Link from "next/link";
import { auth, signOut } from "@/lib/auth";
import NavLinks from "@/components/NavLinks";
import LiveUpdatesProvider from "@/components/LiveUpdates";
import Footer from "@/components/Footer";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const name = session.user.name ?? "You";
  const initials =
    name
      .split(/\s+/)
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "W";

  return (
    <LiveUpdatesProvider>
      <div className="relative z-10 min-h-screen">
        <header className="sticky top-0 z-20">
          <div
            className="backdrop-blur-md"
            style={{
              background: "rgba(11, 13, 18, 0.72)",
              borderBottom: "1px solid var(--ink-line)",
            }}
          >
            <div className="max-w-5xl mx-auto px-3 sm:px-6 h-14 flex items-center gap-2 sm:gap-5">
              {/* Mark + wordmark. The mark alone carries small screens. */}
              <Link href="/dashboard" className="flex items-center gap-2 shrink-0" title="Watchtrack">
                <span
                  className="w-7 h-7 flex items-center justify-center display text-base leading-none"
                  style={{ background: "var(--bulb)", color: "var(--ink)" }}
                >
                  W
                </span>
                <span className="display text-lg tracking-wide hidden md:inline">
                  WATCH<span style={{ color: "var(--bulb)" }}>TRACK</span>
                </span>
              </Link>

              <span className="hidden sm:block h-5 w-px shrink-0" style={{ background: "var(--ink-line)" }} />

              <NavLinks />

              <div className="ml-auto shrink-0 flex items-center gap-2">
                <Link
                  href="/profile"
                  className="header-chip w-8 h-8 mono text-[10px] font-semibold"
                  title={`${name}: profile`}
                  aria-label="Profile"
                >
                  {initials}
                </Link>
                <form
                  action={async () => {
                    "use server";
                    await signOut({ redirectTo: "/login" });
                  }}
                >
                  <button
                    className="header-chip w-8 h-8 text-xs"
                    title="Sign out"
                    aria-label="Sign out"
                  >
                    ⏻
                  </button>
                </form>
              </div>
            </div>
          </div>
          {/* Accent hairline that fades out across the page. */}
          <div
            className="h-px w-full"
            style={{
              background:
                "linear-gradient(to right, var(--bulb), color-mix(in srgb, var(--bulb) 20%, transparent) 40%, transparent 75%)",
              opacity: 0.5,
            }}
          />
        </header>

        <main className="max-w-5xl mx-auto px-4 sm:px-6 py-10">{children}</main>
        <Footer />
      </div>
    </LiveUpdatesProvider>
  );
}
