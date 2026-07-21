import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";

// Whether an account has accepted the terms. Chat is gated on this: old
// accounts predate the terms and must accept before they can read or send
// messages. New accounts accept at sign-up.
export async function hasAcceptedTerms(userId: string): Promise<boolean> {
  const row = await db
    .select({ at: users.termsAcceptedAt })
    .from(users)
    .where(eq(users.id, userId))
    .get();
  return !!(row && row.at);
}
