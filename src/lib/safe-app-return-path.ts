/** Same-origin return paths after sign-in or registration. No open redirects. */

export function safeAppReturnPath(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) return null;
  if (trimmed.includes("://")) return null;
  const path = trimmed.split("?")[0]?.split("#")[0] ?? "";
  if (/^\/invite\/[A-Za-z0-9_-]+\/?$/.test(path)) {
    return path.replace(/\/+$/, "");
  }
  if (/^\/projects\/[A-Za-z0-9_-]+\/?$/.test(path)) {
    return path.replace(/\/+$/, "");
  }
  return null;
}

export function loginHrefWithReturn(returnPath?: string | null): string {
  const safe = safeAppReturnPath(returnPath);
  return safe ? `/login?next=${encodeURIComponent(safe)}` : "/login";
}

export function registerHrefWithReturn(returnPath?: string | null): string {
  const safe = safeAppReturnPath(returnPath);
  return safe ? `/register?next=${encodeURIComponent(safe)}` : "/register";
}
