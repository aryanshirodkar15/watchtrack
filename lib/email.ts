// Transactional email through Brevo. Chosen because it can send from a
// single verified address (a personal inbox) without owning a domain, which
// keeps the project on free infrastructure.

// Overridable so tests can capture mail instead of sending it.
const BREVO_URL = process.env.BREVO_API_URL ?? "https://api.brevo.com/v3/smtp/email";

export function emailConfigured(): boolean {
  return Boolean(process.env.BREVO_API_KEY && process.env.EMAIL_FROM);
}

// Where links in emails should point. Set APP_URL in production; Vercel's
// own variable is the fallback, and localhost keeps development working.
export function appUrl(): string {
  const configured = process.env.APP_URL?.replace(/\/$/, "");
  if (configured) return configured;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}

export async function sendEmail(opts: {
  to: string;
  subject: string;
  html: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const key = process.env.BREVO_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) return { ok: false, error: "Email is not configured." };

  try {
    const res = await fetch(BREVO_URL, {
      method: "POST",
      headers: {
        "api-key": key,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        sender: { name: process.env.EMAIL_FROM_NAME ?? "Watchtrack", email: from },
        to: [{ email: opts.to }],
        subject: opts.subject,
        htmlContent: opts.html,
      }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      return { ok: false, error: `Email provider rejected the send (${res.status}). ${detail}` };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not reach the email provider." };
  }
}

// One plain house style for both emails, so they read as the same app.
export function emailShell(opts: {
  heading: string;
  body: string;
  buttonLabel: string;
  buttonUrl: string;
  footnote: string;
}): string {
  return `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#0b0d12;font-family:Helvetica,Arial,sans-serif;color:#e8e4dc;">
    <table role="presentation" style="max-width:520px;margin:0 auto;background:#12151d;border:1px solid #232a37;">
      <tr><td style="padding:28px;">
        <p style="margin:0 0 20px;font-size:18px;font-weight:bold;letter-spacing:1px;color:#e8e4dc;">
          WATCH<span style="color:#f0a02c;">TRACK</span>
        </p>
        <h1 style="margin:0 0 12px;font-size:22px;color:#e8e4dc;">${opts.heading}</h1>
        <p style="margin:0 0 22px;font-size:14px;line-height:1.6;color:#8b93a3;">${opts.body}</p>
        <a href="${opts.buttonUrl}"
           style="display:inline-block;padding:12px 22px;background:#f0a02c;color:#0b0d12;font-size:14px;font-weight:bold;text-decoration:none;">
          ${opts.buttonLabel}
        </a>
        <p style="margin:22px 0 0;font-size:12px;line-height:1.6;color:#8b93a3;">${opts.footnote}</p>
        <p style="margin:14px 0 0;font-size:11px;line-height:1.6;color:#6b7280;word-break:break-all;">
          If the button does not work, paste this into your browser:<br />${opts.buttonUrl}
        </p>
      </td></tr>
    </table>
    <p style="max-width:520px;margin:14px auto 0;font-size:11px;color:#6b7280;text-align:center;">
      Watchtrack is a personal, non-commercial hobby project.
    </p>
  </body>
</html>`;
}
