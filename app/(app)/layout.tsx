import { redirect } from "next/navigation";
import Link from "next/link";
import { auth, signOut } from "@/lib/auth";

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
        <div className="max-w-5xl mx-auto px-6 h-14 flex items-center gap-8">
          <Link href="/dashboard" className="display text-xl tracking-wide">
            WATCH<span style={{ color: "var(--bulb)" }}>TRACK</span>
          </Link>

          <nav className="flex items-center gap-6 text-sm">
            <Link href="/dashboard" className="hover:opacity-70">Dashboard</Link>
            <Link href="/library" className="hover:opacity-70">Library</Link>
            <Link href="/search" className="hover:opacity-70">Add titles</Link>
          </nav>

          <form
            className="ml-auto"
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/login" });
            }}
          >
            <button className="text-sm hover:opacity-70" style={{ color: "var(--muted)" }}>
              Sign out
            </button>
          </form>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-10">{children}</main>
    </div>
  );
}
