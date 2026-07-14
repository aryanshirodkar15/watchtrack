// Shared username rules: 3-20 chars, lowercase letters, digits, underscores.
// Normalize before validating so "MovieBuff" and "moviebuff" are the same
// handle.
export function normalizeUsername(raw: string) {
  return raw.trim().toLowerCase().replace(/^@/, "");
}

export function usernameError(username: string): string | null {
  if (username.length < 3 || username.length > 20) {
    return "Username must be 3-20 characters.";
  }
  if (!/^[a-z0-9_]+$/.test(username)) {
    return "Username can only use lowercase letters, numbers, and underscores.";
  }
  return null;
}
