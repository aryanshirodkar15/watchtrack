import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { clientIp, isRateLimited, recordAttempt } from "@/lib/ratelimit";

export const { handlers, signIn, signOut, auth } = NextAuth({
  // Required when running behind a proxy or on a non-canonical host.
  trustHost: true,
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      authorize: async (credentials, request) => {
        const email = credentials?.email as string | undefined;
        const password = credentials?.password as string | undefined;
        if (!email || !password || password.length > 128) return null;

        // Lock out brute-force guessing: 10 failed logins per IP per
        // 15 minutes. Successful logins don't count against the limit.
        const ip = clientIp(request as Request);
        if (await isRateLimited(`login:${ip}`, 10)) return null;

        const found = await db
          .select()
          .from(users)
          .where(eq(users.email, email.toLowerCase()))
          .get();

        const valid = found
          ? await bcrypt.compare(password, found.passwordHash)
          : false;
        if (!found || !valid) {
          await recordAttempt(`login:${ip}`, 15 * 60 * 1000);
          return null;
        }

        return { id: found.id, name: found.name, email: found.email };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) token.id = user.id;
      return token;
    },
    session({ session, token }) {
      if (session.user) (session.user as { id?: string }).id = token.id as string;
      return session;
    },
  },
});
