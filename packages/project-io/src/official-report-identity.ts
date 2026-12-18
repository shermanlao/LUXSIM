/**
 * Project-level company identity for the Full PDF report: a company name and
 * an optional company logo, shown on the report cover and in the page footer.
 * Stored in scene.ui. Absent values keep the previous report layout.
 */
import type { ProjectSceneV2 } from "./types";

export const OFFICIAL_REPORT_COMPANY_NAME_MAX = 80;
/** Logo data URL length cap (about 600 KB of base64). */
export const OFFICIAL_REPORT_LOGO_MAX_CHARS = 800_000;

export function normalizeOfficialReportCompanyName(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const text = raw.replace(/\s+/g, " ").trim().slice(0, OFFICIAL_REPORT_COMPANY_NAME_MAX);
  return text ? text : undefined;
}

export function normalizeOfficialReportLogo(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  if (raw.length > OFFICIAL_REPORT_LOGO_MAX_CHARS) return undefined;
  if (!/^data:image\/(png|jpeg|jpg);base64,[A-Za-z0-9+/=]+$/.test(raw)) return undefined;
  return raw;
}

export function officialReportCompanyName(scene: ProjectSceneV2): string | undefined {
  return normalizeOfficialReportCompanyName(scene.ui?.reportCompanyName);
}

export function officialReportLogo(scene: ProjectSceneV2): string | undefined {
  return normalizeOfficialReportLogo(scene.ui?.reportCompanyLogo);
}
