/**
 * Measuring grid on the Full PDF Lighting Plan, for locating positions on site.
 *
 * Grid lines follow the project coordinates (metres), so each line is labelled
 * with its X or Y coordinate. Lines are spaced at a chosen spacing; every 5th
 * line is drawn stronger.
 */
import type { ProjectSceneV2 } from "./types";

export const OFFICIAL_MEASURING_GRID_SPACINGS_M = [0.5, 1, 2, 5] as const;
export const OFFICIAL_MEASURING_GRID_DEFAULT_SPACING_M = 1;

export function officialMeasuringGridEnabled(scene: ProjectSceneV2): boolean {
  return scene.ui?.reportMeasuringGrid === true;
}

export function officialMeasuringGridSpacingM(scene: ProjectSceneV2): number {
  const raw = Number(scene.ui?.reportMeasuringGridSpacingM);
  if ((OFFICIAL_MEASURING_GRID_SPACINGS_M as readonly number[]).includes(raw)) return raw;
  return OFFICIAL_MEASURING_GRID_DEFAULT_SPACING_M;
}

export function normalizeOfficialMeasuringGridSpacingM(raw: unknown): number | undefined {
  if (raw === undefined || raw === null) return undefined;
  const n = Number(raw);
  return (OFFICIAL_MEASURING_GRID_SPACINGS_M as readonly number[]).includes(n) ? n : undefined;
}

/** Grid line coordinates from the first multiple of spacing at or above min to max. */
export function officialMeasuringGridLines(min: number, max: number, spacing: number): { value: number; major: boolean }[] {
  const out: { value: number; major: boolean }[] = [];
  if (!(spacing > 0) || !(max >= min)) return out;
  const startIndex = Math.ceil(min / spacing - 1e-9);
  const endIndex = Math.floor(max / spacing + 1e-9);
  if (endIndex - startIndex > 2000) return out;
  for (let i = startIndex; i <= endIndex; i += 1) {
    const value = Math.round(i * spacing * 1000) / 1000;
    out.push({ value: Object.is(value, -0) ? 0 : value, major: ((i % 5) + 5) % 5 === 0 });
  }
  return out;
}

export function formatMeasuringGridLabel(value: number): string {
  const v = Math.round(value * 100) / 100;
  return Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0$/, "");
}
