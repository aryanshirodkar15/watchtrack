import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { users } from "@/db/schema";
import Onboarding from "@/components/Onboarding";

export const metadata = { title: "Welcome | Watchtrack" };

// The first-run picker. The app layout sends anyone not yet onboarded here;
// it lives outside that layout so the redirect can't loop. Once onboarded,
// it is only reachable on purpose (?more=1, "Quick-add titles").
export default async function WelcomePage({
  searchParams,
}: {
  searchParams: Promise<{ more?: string }>;
}) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const { more } = await searchParams;
  const userId = (session.user as { id: string }).id;
  const me = await db
    .select({ onboardedAt: users.onboardedAt })
    .from(users)
    .where(eq(users.id, userId))
    .get();
  if (!me) redirect("/login");

  const wantsMore = more === "1";
  if (me.onboardedAt != null && !wantsMore) redirect("/dashboard");

  return <Onboarding name={session.user.name ?? ""} more={wantsMore && me.onboardedAt != null} />;
}
