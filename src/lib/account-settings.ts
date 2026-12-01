import {
  DEFAULT_LIGHTING_STANDARD_ID,
  parseLightingStandardId,
  type LightingStandardId,
} from "@luxsim/project-io";
import { isAppLang, type AppLang } from "./app-lang";
import { DEFAULT_SHARE_LINKS_ENABLED, parseShareLinksEnabled } from "./project-share";

export { DEFAULT_LIGHTING_STANDARD_ID, parseLightingStandardId, type LightingStandardId };

export { DEFAULT_SHARE_LINKS_ENABLED, parseShareLinksEnabled };

/** Official default save-reminder interval (15 minutes). Stored as User.autosaveMs. */
export const DEFAULT_AUTOSAVE_MS = 900_000;

export const AUTOSAVE_INTERVALS = [
  { label: "Off", ms: 0 },
  { label: "1 minute", ms: 60_000 },
  { label: "5 minutes", ms: 300_000 },
  { label: "15 minutes", ms: 900_000 },
] as const;

export type AutosaveMs = (typeof AUTOSAVE_INTERVALS)[number]["ms"];

const ALLOWED = new Set<number>(AUTOSAVE_INTERVALS.map((o) => o.ms));

/** Accept only the four account-settings intervals; otherwise null. */
export function parseAutosaveMs(value: unknown): AutosaveMs | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isInteger(n) || !ALLOWED.has(n)) return null;
  return n as AutosaveMs;
}

/** Accept only English or Traditional Chinese; otherwise null (including unset). */
export function parsePreferredLang(value: unknown): AppLang | null {
  return isAppLang(value) ? value : null;
}

type AccountPatchData = {
  autosaveMs?: AutosaveMs;
  shareLinksEnabled?: boolean;
  preferredLang?: AppLang;
  defaultLightingStandard?: LightingStandardId;
};

/** PATCH /api/account writes only the session user — never a client-supplied id. */
export function accountPatchForSessionUser(
  sessionUserId: string | undefined,
  body: unknown
):
  | { ok: true; where: { id: string }; data: AccountPatchData }
  | { ok: false; status: 401 | 400; error: string } {
  if (!sessionUserId) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }
  const raw =
    body && typeof body === "object" && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : null;
  const hasAutosave = raw != null && "autosaveMs" in raw;
  const hasShare = raw != null && "shareLinksEnabled" in raw;
  const hasLang = raw != null && "preferredLang" in raw;
  const hasStandard = raw != null && "defaultLightingStandard" in raw;
  if (!hasAutosave && !hasShare && !hasLang && !hasStandard) {
    return { ok: false, status: 400, error: "No account settings to update" };
  }
  const data: AccountPatchData = {};
  if (hasAutosave) {
    const parsed = parseAutosaveMs(raw?.autosaveMs);
    if (parsed == null) {
      return { ok: false, status: 400, error: "Invalid save reminder interval" };
    }
    data.autosaveMs = parsed;
  }
  if (hasShare) {
    const parsed = parseShareLinksEnabled(raw?.shareLinksEnabled);
    if (parsed == null) {
      return { ok: false, status: 400, error: "Invalid view-only link setting" };
    }
    data.shareLinksEnabled = parsed;
  }
  if (hasLang) {
    const parsed = parsePreferredLang(raw?.preferredLang);
    if (parsed == null) {
      return { ok: false, status: 400, error: "Invalid language preference" };
    }
    data.preferredLang = parsed;
  }
  if (hasStandard) {
    const parsed = parseLightingStandardId(raw?.defaultLightingStandard);
    if (parsed == null) {
      return { ok: false, status: 400, error: "Invalid lighting standard" };
    }
    data.defaultLightingStandard = parsed;
  }
  return {
    ok: true,
    where: { id: sessionUserId },
    data,
  };
}
