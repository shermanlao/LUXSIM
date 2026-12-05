/**
 * Official lighting energy assessment (installed power × annual hours × Fo × Fc × Fd).
 * Simplified LENI = annual energy / floor area. Not a full EN 15193 / DIN V 18599
 * control model — occupancy / absence (Fo), constant-illuminance (Fc), and a
 * user-settable daylight dependency factor (Fd) are included. Automatic
 * daylight-linked dimming / control simulation is not in this increment.
 */

import type { OfficialEnergySettings, ProjectSceneV2 } from "./types";

export type { OfficialEnergySettings };

/** Typical commercial / office annual operating hours used as the official default. */
export const DEFAULT_ANNUAL_OPERATING_HOURS = 2500;

export const MIN_ANNUAL_OPERATING_HOURS = 0;
export const MAX_ANNUAL_OPERATING_HOURS = 8760;

/** Official default occupancy / absence factor Fo (1.0 = no reduction). */
export const DEFAULT_OCCUPANCY_FACTOR = 1;

/** Official default constant-illuminance factor Fc (1.0 = no reduction). */
export const DEFAULT_CONSTANT_ILLUMINANCE_FACTOR = 1;

/** Official default daylight dependency factor Fd (1.0 = no reduction). */
export const DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR = 1;

export const MIN_ENERGY_FACTOR = 0;
export const MAX_ENERGY_FACTOR = 1;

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
  /** Occupancy / absence factor Fo used for the assessment. */
  occupancyFactor: number;
  /** Constant-illuminance factor Fc used for the assessment. */
  constantIlluminanceFactor: number;
  /** Daylight dependency factor Fd used for the assessment. */
  daylightDependencyFactor: number;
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

export function clampOfficialEnergyFactor(raw: unknown, fallback: number = DEFAULT_OCCUPANCY_FACTOR): number {
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(MAX_ENERGY_FACTOR, Math.max(MIN_ENERGY_FACTOR, n));
}

/**
 * Official Fo / Fc field parse: coerce typed negatives to 0, clamp to 0–1.
 */
export function parseOfficialEnergyFactorInput(
  raw: unknown,
  fallback: number = DEFAULT_OCCUPANCY_FACTOR
): number {
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed === "" || trimmed === "-" || trimmed === "+") {
      return MIN_ENERGY_FACTOR;
    }
    if (/^-/.test(trimmed)) return MIN_ENERGY_FACTOR;
  }
  if (typeof raw === "number" && Number.isFinite(raw) && raw < 0) {
    return MIN_ENERGY_FACTOR;
  }
  return clampOfficialEnergyFactor(raw, fallback);
}

export function defaultOfficialEnergySettings(): OfficialEnergySettings {
  return {
    annualOperatingHours: DEFAULT_ANNUAL_OPERATING_HOURS,
    occupancyFactor: DEFAULT_OCCUPANCY_FACTOR,
    constantIlluminanceFactor: DEFAULT_CONSTANT_ILLUMINANCE_FACTOR,
    daylightDependencyFactor: DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR,
  };
}

export function officialNormalizeEnergySettings(raw: unknown): OfficialEnergySettings {
  const base = defaultOfficialEnergySettings();
  if (!raw || typeof raw !== "object") return base;
  const rec = raw as Partial<OfficialEnergySettings>;
  return {
    annualOperatingHours: clampAnnualOperatingHours(rec.annualOperatingHours),
    occupancyFactor: clampOfficialEnergyFactor(
      rec.occupancyFactor,
      DEFAULT_OCCUPANCY_FACTOR
    ),
    constantIlluminanceFactor: clampOfficialEnergyFactor(
      rec.constantIlluminanceFactor,
      DEFAULT_CONSTANT_ILLUMINANCE_FACTOR
    ),
    daylightDependencyFactor: clampOfficialEnergyFactor(
      rec.daylightDependencyFactor,
      DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR
    ),
  };
}

export function officialEnergyOf(scene: ProjectSceneV2): OfficialEnergySettings {
  return officialNormalizeEnergySettings(scene.energy);
}

export function officialAnnualOperatingHours(scene: ProjectSceneV2): number {
  return officialEnergyOf(scene).annualOperatingHours;
}

export function officialOccupancyFactor(scene: ProjectSceneV2): number {
  return officialEnergyOf(scene).occupancyFactor;
}

export function officialConstantIlluminanceFactor(scene: ProjectSceneV2): number {
  return officialEnergyOf(scene).constantIlluminanceFactor;
}

export function officialDaylightDependencyFactor(scene: ProjectSceneV2): number {
  return officialEnergyOf(scene).daylightDependencyFactor;
}

/**
 * Deterministic energy metrics from official installed watts, room area, hours, Fo, Fc, and Fd.
 * Zero fixtures (0 W) → null LPD / energy / LENI (official empty — not invented numbers).
 * Fo, Fc, or Fd of 0 → energy and LENI are 0 (not invented positive numbers) when power > 0.
 * Installed power and LPD are never multiplied by Fo / Fc / Fd.
 */
export function officialLightingEnergyMetrics(
  totalWatts: number,
  areaM2: number,
  annualOperatingHours: number = DEFAULT_ANNUAL_OPERATING_HOURS,
  occupancyFactor: number = DEFAULT_OCCUPANCY_FACTOR,
  constantIlluminanceFactor: number = DEFAULT_CONSTANT_ILLUMINANCE_FACTOR,
  daylightDependencyFactor: number = DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR
): OfficialLightingEnergyMetrics {
  const hours = clampAnnualOperatingHours(annualOperatingHours);
  const fo = clampOfficialEnergyFactor(occupancyFactor, DEFAULT_OCCUPANCY_FACTOR);
  const fc = clampOfficialEnergyFactor(
    constantIlluminanceFactor,
    DEFAULT_CONSTANT_ILLUMINANCE_FACTOR
  );
  const fd = clampOfficialEnergyFactor(
    daylightDependencyFactor,
    DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR
  );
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
      occupancyFactor: fo,
      constantIlluminanceFactor: fc,
      daylightDependencyFactor: fd,
    };
  }
  const lpd = area > 0 ? watts / area : null;
  const annualEnergyKwh = (watts * hours * fo * fc * fd) / 1000;
  const leni = area > 0 ? annualEnergyKwh / area : null;
  return {
    installedPowerW: watts,
    lpd,
    annualEnergyKwh,
    leni,
    annualOperatingHours: hours,
    occupancyFactor: fo,
    constantIlluminanceFactor: fc,
    daylightDependencyFactor: fd,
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
  annualOperatingHours: number,
  occupancyFactor: number = DEFAULT_OCCUPANCY_FACTOR,
  constantIlluminanceFactor: number = DEFAULT_CONSTANT_ILLUMINANCE_FACTOR,
  daylightDependencyFactor: number = DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR
): {
  power: string;
  energy: string;
  leni: string;
  hoursSub: string;
} {
  const m = officialLightingEnergyMetrics(
    totalWatts ?? 0,
    areaM2 ?? 0,
    annualOperatingHours,
    occupancyFactor,
    constantIlluminanceFactor,
    daylightDependencyFactor
  );
  return {
    power: formatInstalledPowerW(m.installedPowerW > 0 ? m.installedPowerW : null),
    energy: formatAnnualEnergyKwh(m.annualEnergyKwh),
    leni: formatLeni(m.leni),
    hoursSub: `${m.annualOperatingHours.toFixed(0)} h/a`,
  };
}
