import { formatShareOrigin } from "@/lib/project-share";

/** Official read-only embed view, derived from the same share token as /view. */
export const VIEW_EMBED_PATH = "/embed";

export const OFFICIAL_EMBED_UNAVAILABLE_TITLE_EN = "This share is not available";
export const OFFICIAL_EMBED_UNAVAILABLE_TITLE_ZH = "此分享無法使用";
export const OFFICIAL_EMBED_UNAVAILABLE_BODY_EN =
  "This view-only share is missing, has been turned off, or is not valid.";
export const OFFICIAL_EMBED_UNAVAILABLE_BODY_ZH =
  "此只讀分享不存在、已關閉，或已失效。";

export function officialEmbedTokenFromParam(token: string | null | undefined): string | null {
  const trimmed = token?.trim() ?? "";
  return trimmed ? trimmed : null;
}

export function officialIsEmbedPath(pathname: string | null | undefined): boolean {
  const raw = (pathname ?? "").split("?")[0]?.split("#")[0] ?? "";
  const path = raw.replace(/\/+$/, "") || "/";
  return path === VIEW_EMBED_PATH || path.startsWith(`${VIEW_EMBED_PATH}/`);
}

export function projectEmbedPath(token: string): string {
  return `${VIEW_EMBED_PATH}/${encodeURIComponent(token)}`;
}

/** Absolute embed URL when an origin is already known. Does not invent a host. */
export function projectEmbedUrl(origin: string, token: string): string {
  const base = formatShareOrigin(origin) ?? origin;
  return `${base}${projectEmbedPath(token)}`;
}

/**
 * Clickjacking headers: only the official embed route may be framed by any
 * site. The rest of the app, including /view, signed-in editor, account, and
 * admin, stays same-origin only.
 */
export function officialFrameAncestorsCsp(pathname: string): string {
  return officialIsEmbedPath(pathname) ? "frame-ancestors *" : "frame-ancestors 'self'";
}

/** Omit on the embed route so X-Frame-Options cannot override frame-ancestors. */
export function officialXFrameOptions(pathname: string): "SAMEORIGIN" | null {
  return officialIsEmbedPath(pathname) ? null : "SAMEORIGIN";
}

export function officialFrameHeadersForPath(pathname: string): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Security-Policy": officialFrameAncestorsCsp(pathname),
  };
  const xfo = officialXFrameOptions(pathname);
  if (xfo) headers["X-Frame-Options"] = xfo;
  return headers;
}
