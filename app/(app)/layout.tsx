import { redirect } from "next/navigation";
import Link from "next/link";
import { auth, signOut } from "@/lib/auth";
import NavLinks from "@/components/NavLinks";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  return (
    <div className="relative z-10 min-h-screen">
      <header
        className="sticky top-0 z-20 backdrop-blur"
        style={{
          background: "rgba(13,15,20,0.82)",
          borderBottom: "1px solid var(--ink-line)",
        }}
      >
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center gap-3 sm:gap-8">
          <Link href="/dashboard" className="display text-lg sm:text-xl tracking-wide shrink-0">
            WATCH<span style={{ color: "var(--bulb)" }}>TRACK</span>
          </Link>

          <NavLinks />

          <form
            className="ml-auto shrink-0"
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
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-10">{children}</main>
    </div>
  );
}
