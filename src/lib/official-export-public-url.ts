/**
 * Resolve a stored public href against the page the exporter is running on.
 * When the stored host matches the current host, use the page origin so a
 * non-default port (for example 8088) is kept. Never invent a hostname.
 */
export type OfficialPublicPageLocation = {
  protocol: string;
  hostname: string;
  host: string;
  origin: string;
  port: string;
};

function pageLocation(page?: OfficialPublicPageLocation): OfficialPublicPageLocation | undefined {
  if (page) return page;
  if (typeof window !== "undefined" && window.location) {
    const loc = window.location;
    return {
      protocol: loc.protocol,
      hostname: loc.hostname,
      host: loc.host,
      origin: loc.origin,
      port: loc.port,
    };
  }
  return undefined;
}

export function officialPublicHref(
  stored: string | undefined | null,
  page?: OfficialPublicPageLocation
): string | undefined {
  const raw = stored?.trim();
  if (!raw) return undefined;
  const loc = pageLocation(page);
  try {
    const parsed = loc?.origin ? new URL(raw, loc.origin) : new URL(raw);
    if (loc?.hostname && parsed.hostname === loc.hostname) {
      return `${loc.origin}${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
    return parsed.toString();
  } catch {
    return raw;
  }
}
