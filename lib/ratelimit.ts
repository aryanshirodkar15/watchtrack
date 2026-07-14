import { db } from "@/db";
import { authAttempts } from "@/db/schema";
import { eq } from "drizzle-orm";

// Fixed-window rate limiting backed by the database, so it holds across
// serverless instances. Split into a check and a record step so callers can
// choose to count every attempt (signups) or only failures (logins).

export function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

export async function isRateLimited(key: string, max: number): Promise<boolean> {
  const row = await db.select().from(authAttempts).where(eq(authAttempts.key, key)).get();
  return !!row && row.resetAt > Date.now() && row.count >= max;
}

export async function recordAttempt(key: string, windowMs: number) {
  const now = Date.now();
  const row = await db.select().from(authAttempts).where(eq(authAttempts.key, key)).get();
  if (!row || row.resetAt <= now) {
    await db
      .insert(authAttempts)
      .values({ key, count: 1, resetAt: now + windowMs })
      .onConflictDoUpdate({
        target: authAttempts.key,
        set: { count: 1, resetAt: now + windowMs },
      });
  } else {
    await db
      .update(authAttempts)
      .set({ count: row.count + 1 })
      .where(eq(authAttempts.key, key));
  }
}
