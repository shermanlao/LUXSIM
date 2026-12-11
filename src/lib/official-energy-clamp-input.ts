/**
 * Focused draft helpers for official Energy numeric fields (hours / Fo / Fc / Fd).
 * Keeps an in-progress minus (e.g. typing "-10") as one draft string so the
 * editor can commit parseOfficial*("-10") → 0 instead of swallowing "-" and
 * storing the digits as 10.
 */

import {
  parseOfficialAnnualOperatingHoursInput,
  parseOfficialEnergyFactorInput,
} from "@luxsim/project-io";

/** True when the draft is a finished number (not "", "-", "+", or trailing "."). */
export function isOfficialEnergyNumericDraftComplete(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed === "" || trimmed === "-" || trimmed === "+") return false;
  return /^-?\d+(\.\d+)?$/.test(trimmed);
}

/** Allow only a simple signed decimal draft while typing. */
export function isAllowedOfficialEnergyNumericDraft(raw: string): boolean {
  return raw === "" || /^-?\d*\.?\d*$/.test(raw);
}

/**
 * Simulate the official editor commit path for a typed / filled / pasted / blurred
 * raw string. Does not strip a leading minus — that was the parent UI bug.
 */
export function commitOfficialEnergyHoursFromEditorRaw(raw: string): number {
  return parseOfficialAnnualOperatingHoursInput(raw);
}

export function commitOfficialEnergyFactorFromEditorRaw(
  raw: string,
  fallback?: number
): number {
  return parseOfficialEnergyFactorInput(raw, fallback);
}
