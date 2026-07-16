import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { emailConfigured } from "@/lib/email";

// Says whether email is wired up in this deployment, and which piece is
// missing if it is not. Reports presence only, never values, so it cannot
// leak the key. Signed in only, since it describes the deployment.
export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const present = (v: string | undefined) => Boolean(v && v.trim());

  return NextResponse.json({
    emailConfigured: emailConfigured(),
    // Every one of these must be true for signup to demand a confirmation.
    vars: {
      SMTP_USER: present(process.env.SMTP_USER),
      SMTP_KEY: present(process.env.SMTP_KEY),
      EMAIL_FROM: present(process.env.EMAIL_FROM),
    },
    // Not secret, and wrong values here are a common cause of dead links.
    smtpHost: process.env.SMTP_HOST ?? "smtp-relay.brevo.com (default)",
    smtpPort: process.env.SMTP_PORT ?? "587 (default)",
    appUrl: process.env.APP_URL ?? null,
    hint: emailConfigured()
      ? "Email is on. Signups must confirm before they can sign in."
      : "Email is off, so new accounts are created already confirmed. Set the false vars above in Vercel, then redeploy.",
  });
}
