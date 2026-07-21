// Owner gate for the admin dashboard. ADMIN_EMAIL names the one account
// allowed in; when it is unset the dashboard is off for everyone, so a
// missing env var fails closed rather than open.
export function isAdmin(email: string | null | undefined): boolean {
  const admin = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!admin || !email) return false;
  return email.trim().toLowerCase() === admin;
}
