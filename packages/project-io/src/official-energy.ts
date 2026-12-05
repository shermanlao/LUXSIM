/**
 * Official lighting energy assessment (installed power × annual hours).
 * Simplified LENI = annual energy / floor area. Not a full EN 15193 / DIN V 18599
 * control or daylight-linked energy model — no occupancy/absence or dimming factors.
 */

import type { OfficialEnergySettings, ProjectSceneV2 } from "./types";

export type { OfficialEnergySettings };

/** Typical commercial / office annual operating hours used as the official default. */
export const DEFAULT_ANNUAL_OPERATING_HOURS = 2500;

export const MIN_ANNUAL_OPERATING_HOURS = 0;
export const MAX_ANNUAL_OPERATING_HOURS = 8760;

export type OfficialLightingEnergyMetrics = {
  /** Installed lighting power (W). Always a finite number (≥ 0). */
  installedPowerW: number;
  /** Lighting power density (W/m²). Null when power is 0 or area is unusable. */
  lpd: number | null;
  /** Annual lighting energy (kWh/a). Null when power is 0. */
  annualEnergyKwh: number | null;
  /**
   * Simplified LENI (kWh/m²·a) = annual energy / area.
   * Null when power is 0 or area is unusable.
   */
  leni: number | null;
  /** Hours used for the assessment (h/a). */
  annualOperatingHours: number;
};

export function clampAnnualOperatingHours(raw: unknown): number {
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n)) return DEFAULT_ANNUAL_OPERATING_HOURS;
  return Math.min(MAX_ANNUAL_OPERATING_HOURS, Math.max(MIN_ANNUAL_OPERATING_HOURS, n));
}

/**
 * Official energy-hours field parse: coerce typed negatives (and leading "-") to 0,
 * keep the 0–8760 clamp, and fall back to the default only for non-numeric blanks
 * that are not an in-progress minus sign.
 */
export function parseOfficialAnnualOperatingHoursInput(raw: unknown): number {
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed === "" || trimmed === "-" || trimmed === "+") {
      return MIN_ANNUAL_OPERATING_HOURS;
    }
    if (/^-/.test(trimmed)) return MIN_ANNUAL_OPERATING_HOURS;
  }
  if (typeof raw === "number" && Number.isFinite(raw) && raw < 0) {
    return MIN_ANNUAL_OPERATING_HOURS;
  }
  return clampAnnualOperatingHours(raw);
}

export function defaultOfficialEnergySettings(): OfficialEnergySettings {
  return { annualOperatingHours: DEFAULT_ANNUAL_OPERATING_HOURS };
}

export function officialNormalizeEnergySettings(raw: unknown): OfficialEnergySettings {
  const base = defaultOfficialEnergySettings();
  if (!raw || typeof raw !== "object") return base;
  const rec = raw as Partial<OfficialEnergySettings>;
  return {
    annualOperatingHours: clampAnnualOperatingHours(rec.annualOperatingHours),
  };
}

export function officialEnergyOf(scene: ProjectSceneV2): OfficialEnergySettings {
  return officialNormalizeEnergySettings(scene.energy);
}

export function officialAnnualOperatingHours(scene: ProjectSceneV2): number {
  return officialEnergyOf(scene).annualOperatingHours;
}

/**
 * Deterministic energy metrics from official installed watts, room area, and hours.
 * Zero fixtures (0 W) → null LPD / energy / LENI (official empty — not invented numbers).
 */
export function officialLightingEnergyMetrics(
  totalWatts: number,
  areaM2: number,
  annualOperatingHours: number = DEFAULT_ANNUAL_OPERATING_HOURS
): OfficialLightingEnergyMetrics {
  const hours = clampAnnualOperatingHours(annualOperatingHours);
  const watts =
    typeof totalWatts === "number" && Number.isFinite(totalWatts) && totalWatts > 0
      ? totalWatts
      : 0;
  const area = typeof areaM2 === "number" && Number.isFinite(areaM2) && areaM2 > 0 ? areaM2 : 0;
  if (watts <= 0) {
    return {
      installedPowerW: 0,
      lpd: null,
      annualEnergyKwh: null,
      leni: null,
      annualOperatingHours: hours,
    };
  }
  const lpd = area > 0 ? watts / area : null;
  const annualEnergyKwh = (watts * hours) / 1000;
  const leni = area > 0 ? annualEnergyKwh / area : null;
  return {
    installedPowerW: watts,
    lpd,
    annualEnergyKwh,
    leni,
    annualOperatingHours: hours,
  };
}

export function formatInstalledPowerW(watts: number | null | undefined): string {
  if (watts == null || !Number.isFinite(watts) || watts <= 0) return "—";
  return `${watts.toFixed(1)} W`;
}

export function formatAnnualEnergyKwh(kwh: number | null | undefined): string {
  if (kwh == null || !Number.isFinite(kwh)) return "—";
  return `${kwh.toFixed(1)} kWh/a`;
}

export function formatLeni(leni: number | null | undefined): string {
  if (leni == null || !Number.isFinite(leni)) return "—";
  return `${leni.toFixed(2)} kWh/m²·a`;
}

export function resultsStripEnergyMetrics(
  totalWatts: number | null | undefined,
  areaM2: number | null | undefined,
  annualOperatingHours: number
): {
  power: string;
  energy: string;
  leni: string;
  hoursSub: string;
} {
  const m = officialLightingEnergyMetrics(
    totalWatts ?? 0,
    areaM2 ?? 0,
    annualOperatingHours
  );
  return {
    power: formatInstalledPowerW(m.installedPowerW > 0 ? m.installedPowerW : null),
    energy: formatAnnualEnergyKwh(m.annualEnergyKwh),
    leni: formatLeni(m.leni),
    hoursSub: `${m.annualOperatingHours.toFixed(0)} h/a`,
  };
}
