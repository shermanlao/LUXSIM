/**
 * Project-level company identity for the Full PDF report: a company name and
 * an optional company logo, shown on the report cover and in the page footer.
 * Stored in scene.ui. Absent values keep the previous report layout.
 * Optional report layout fields (client, project reference, prepared / checked
 * by, footer note) are defined below.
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

/**
 * Optional project-level report layout fields beyond the company name and logo:
 * client / customer name, project number or reference, prepared by, checked by
 * (shown on the Full PDF cover), and a custom footer note (shown in the page
 * footer). Stored in scene.ui like the company fields. Absent values keep the
 * previous report layout.
 */
export const OFFICIAL_REPORT_LAYOUT_FIELDS = [
  "reportClientName",
  "reportProjectReference",
  "reportPreparedBy",
  "reportCheckedBy",
  "reportFooterNote",
] as const;

export type OfficialReportLayoutField = (typeof OFFICIAL_REPORT_LAYOUT_FIELDS)[number];

export const OFFICIAL_REPORT_LAYOUT_TEXT_MAX = 80;
export const OFFICIAL_REPORT_FOOTER_NOTE_MAX = 120;

export function officialReportLayoutFieldMax(field: OfficialReportLayoutField): number {
  return field === "reportFooterNote" ? OFFICIAL_REPORT_FOOTER_NOTE_MAX : OFFICIAL_REPORT_LAYOUT_TEXT_MAX;
}

export function normalizeOfficialReportLayoutText(raw: unknown, max = OFFICIAL_REPORT_LAYOUT_TEXT_MAX): string | undefined {
  if (typeof raw !== "string") return undefined;
  const text = raw.replace(/\s+/g, " ").trim().slice(0, max).trim();
  return text ? text : undefined;
}

export function officialReportLayoutText(
  scene: ProjectSceneV2,
  field: OfficialReportLayoutField
): string | undefined {
  return normalizeOfficialReportLayoutText(scene.ui?.[field], officialReportLayoutFieldMax(field));
}

/** Normalised layout fields present on a stored scene.ui (used by load normalisation). */
export function normalizedOfficialReportLayoutFields(
  ui: Partial<Record<OfficialReportLayoutField, unknown>> | undefined
): Partial<Record<OfficialReportLayoutField, string>> {
  const out: Partial<Record<OfficialReportLayoutField, string>> = {};
  for (const field of OFFICIAL_REPORT_LAYOUT_FIELDS) {
    const value = normalizeOfficialReportLayoutText(ui?.[field], officialReportLayoutFieldMax(field));
    if (value !== undefined) out[field] = value;
  }
  return out;
}
