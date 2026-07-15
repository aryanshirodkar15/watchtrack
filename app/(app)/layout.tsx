import { redirect } from "next/navigation";
import Link from "next/link";
import { auth, signOut } from "@/lib/auth";
import NavLinks from "@/components/NavLinks";
import LiveUpdatesProvider from "@/components/LiveUpdates";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  return (
    <LiveUpdatesProvider>
    <div className="relative z-10 min-h-screen">
      <header
        className="sticky top-0 z-20 backdrop-blur"
        style={{
          background: "rgba(13,15,20,0.82)",
          borderBottom: "1px solid var(--ink-line)",
        }}
      >
        <div className="max-w-5xl mx-auto px-3 sm:px-6 h-14 flex items-center gap-2 sm:gap-8">
          <Link href="/dashboard" className="display text-base sm:text-xl tracking-wide shrink-0">
            WATCH<span style={{ color: "var(--bulb)" }}>TRACK</span>
          </Link>

          <NavLinks />

          <div className="ml-auto shrink-0 flex items-center gap-2 sm:gap-4">
            <Link
              href="/profile"
              className="text-xs sm:text-sm hover:opacity-70"
              style={{ color: "var(--muted)" }}
            >
              Profile
            </Link>
            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/login" });
              }}
            >
              <button className="text-xs sm:text-sm hover:opacity-70" style={{ color: "var(--muted)" }}>
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-10">{children}</main>
    </div>
    </LiveUpdatesProvider>
  );
}
