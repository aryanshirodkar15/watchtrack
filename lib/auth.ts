import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import {
  clientIp,
  isRateLimited,
  recordAttempt,
  rateKey,
  LOGIN_FAILS_PER_ACCOUNT,
  LOGIN_FAILS_PER_IP,
  LOGIN_WINDOW_MS,
} from "@/lib/ratelimit";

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

        // Brute force is guessing one person's password, so the account is
        // what gets the tight limit. The network limit is loose on purpose:
        // a shared office or campus address is one IP for everyone, and a
        // few colleagues mistyping must not lock the rest out. Successful
        // logins never count against either.
        const accountKey = rateKey("login:acct", email);
        const ipKey = rateKey("login:ip", clientIp(request as Request));
        const [accountLocked, networkLocked] = await Promise.all([
          isRateLimited(accountKey, LOGIN_FAILS_PER_ACCOUNT),
          isRateLimited(ipKey, LOGIN_FAILS_PER_IP),
        ]);
        if (accountLocked || networkLocked) return null;

        const found = await db
          .select()
          .from(users)
          .where(eq(users.email, email.toLowerCase()))
          .get();

        const valid = found
          ? await bcrypt.compare(password, found.passwordHash)
          : false;
        if (!found || !valid) {
          await Promise.all([
            recordAttempt(accountKey, LOGIN_WINDOW_MS),
            recordAttempt(ipKey, LOGIN_WINDOW_MS),
          ]);
          return null;
        }

        // Right password, unconfirmed address. Checked after the password so
        // this never reveals which emails have accounts.
        if (found.emailVerified == null) {
          throw new CredentialsSignin("EmailNotVerified");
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
