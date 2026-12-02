import { formatShareOrigin, VIEW_SHARE_PATH } from "@/lib/project-share";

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


/** True when the host is a literal IPv4 or IPv6 address, not a hostname. */
export function officialHostnameIsRawIp(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[/, "").replace(/\]$/, "");
  if (!host) return false;
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return true;
  return host.includes(":");
}

/** Share token from a view-only URL or path. Does not invent a host. */
export function officialShareTokenFromViewUrl(shareUrl: string): string | null {
  const raw = shareUrl.trim();
  if (!raw) return null;
  try {
    const url = raw.includes("://") ? new URL(raw) : new URL(raw, "http://official.invalid");
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const prefix = `${VIEW_SHARE_PATH}/`;
    const idx = path.lastIndexOf(prefix);
    if (idx < 0) return null;
    const after = path.slice(idx + prefix.length);
    if (!after || after.includes("/")) return null;
    return officialEmbedTokenFromParam(decodeURIComponent(after));
  } catch {
    return null;
  }
}

export function officialEscapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Address written into official embed copy. Uses the current site origin when
 * it is a hostname; otherwise a site-relative /embed path. Never writes a raw
 * IP address or invents a hostname.
 */
export function officialEmbedSrcForCopy(shareUrl: string, currentOrigin?: string | null): string | null {
  const token = officialShareTokenFromViewUrl(shareUrl);
  if (!token) return null;
  const rawOrigin = formatShareOrigin(currentOrigin) ?? null;
  let origin: string | null = rawOrigin;
  if (!origin) {
    try {
      if (shareUrl.includes("://")) origin = new URL(shareUrl).origin;
    } catch {
      origin = null;
    }
  }
  if (!origin) return projectEmbedPath(token);
  try {
    const originUrl = new URL(origin.includes("://") ? origin : `http://${origin}`);
    if (officialHostnameIsRawIp(originUrl.hostname)) return projectEmbedPath(token);
    return projectEmbedUrl(originUrl.origin, token);
  } catch {
    return projectEmbedPath(token);
  }
}

/** Official iframe snippet pointing at the read-only embed view. */
export function officialEmbedIframeSnippet(src: string): string {
  const safe = officialEscapeHtmlAttr(src);
  return `<iframe src="${safe}" title="LUXSIM" width="800" height="600" style="border:0;width:100%;height:600px;" loading="lazy" allowfullscreen></iframe>`;
}
