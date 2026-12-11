/**
 * Official lighting energy assessment (installed power × annual hours × Fo × Fc × Fd).
 * Simplified LENI = annual energy / floor area. Occupancy / absence (Fo),
 * constant-illuminance (Fc), and daylight dependency (Fd) are included.
 *
 * Fd is user-set by default. When automatic daylight-linked dimming is on, Fd is
 * derived from each room's already calculated daylight with a simplified
 * EN 15193-style daylight dependency (Fd = 1 − FDS × FDC). This is not a full
 * EN 15193, DIN V 18599, climate/orientation, shading-control, or HVAC model,
 * and it is not a certification claim.
 */

import type { CalcResults, DaylightResults } from "../../solver/src/types";
import {
  getAssistTemplate,
  lightingStandardFromUi,
} from "./lighting-standards";
import type { OfficialEnergySettings, ProjectSceneV2, ResultsV2, RoomV2 } from "./types";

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

/** Official default: automatic daylight-linked dimming off (user-set Fd). */
export const DEFAULT_AUTOMATIC_DAYLIGHT_DIMMING = false;

/**
 * Fallback maintained target Ēm (lx) when the room has no lighting-standard assist
 * template. Matches a typical office task value used only for the simplified Fd
 * derivation — not a certification claim.
 */
export const DEFAULT_MAINTAINED_TARGET_LUX = 500;

/**
 * Simplified daylight control factor FDC for automatic continuous photoelectric
 * dimming to the maintained target (EN 15193-style control term). Fixed for this
 * first slice; not a tabulated per-class control library.
 */
export const AUTOMATIC_DAYLIGHT_CONTROL_FACTOR = 0.9;

/**
 * Cap on the simplified daylight supply factor FDS (0–1). Limits how much of the
 * annual operating hours can be treated as daylit savings in this first slice.
 */
export const AUTOMATIC_DAYLIGHT_SUPPLY_CAP = 0.8;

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

export type OfficialDaylightDependencySource =
  | "user"
  | "automatic-daylight"
  | "user-fallback-no-daylight";

export type OfficialDaylightDependencyResolution = {
  daylightDependencyFactor: number;
  source: OfficialDaylightDependencySource;
  /** Simplified daylight supply factor FDS when derived; otherwise null. */
  daylightSupplyFactor: number | null;
  /** Simplified daylight control factor FDC when derived; otherwise null. */
  daylightControlFactor: number | null;
  /** Daylight-to-target ratio used for FDS; otherwise null. */
  daylightRatio: number | null;
  /** Maintained target Ēm (lx) used for the ratio; otherwise null. */
  maintainedTargetLux: number | null;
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

export function parseOfficialAutomaticDaylightDimming(raw: unknown): boolean {
  if (typeof raw === "boolean") return raw;
  if (raw === 1 || raw === "1" || raw === "true") return true;
  return false;
}

export function defaultOfficialEnergySettings(): OfficialEnergySettings {
  return {
    annualOperatingHours: DEFAULT_ANNUAL_OPERATING_HOURS,
    occupancyFactor: DEFAULT_OCCUPANCY_FACTOR,
    constantIlluminanceFactor: DEFAULT_CONSTANT_ILLUMINANCE_FACTOR,
    daylightDependencyFactor: DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR,
    automaticDaylightDimming: DEFAULT_AUTOMATIC_DAYLIGHT_DIMMING,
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
    automaticDaylightDimming:
      rec.automaticDaylightDimming === undefined
        ? DEFAULT_AUTOMATIC_DAYLIGHT_DIMMING
        : parseOfficialAutomaticDaylightDimming(rec.automaticDaylightDimming),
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

export function officialAutomaticDaylightDimming(scene: ProjectSceneV2): boolean {
  return officialEnergyOf(scene).automaticDaylightDimming;
}

/**
 * Maintained target Ēm (lx) for simplified Fd derivation: room lighting-standard
 * assist template when set, otherwise the official 500 lx fallback.
 */
export function officialMaintainedTargetLuxForRoom(
  room: RoomV2,
  lightingStandardId?: string | null
): number {
  const standard = lightingStandardFromUi({
    lightingStandard: lightingStandardId ?? undefined,
  });
  const template = getAssistTemplate(standard, room.calc.en12464TemplateId);
  if (template && typeof template.em === "number" && Number.isFinite(template.em) && template.em > 0) {
    return template.em;
  }
  return DEFAULT_MAINTAINED_TARGET_LUX;
}

function finiteNonNeg(raw: unknown): number | null {
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

/**
 * Simplified EN 15193-style daylight dependency:
 *   FDS = min(supplyCap, daylightRatio) × supplyCap / supplyCap
 *       = clamp(daylightRatio, 0, 1) × AUTOMATIC_DAYLIGHT_SUPPLY_CAP
 *   FDC = AUTOMATIC_DAYLIGHT_CONTROL_FACTOR (automatic continuous dimming)
 *   Fd  = clamp(1 − FDS × FDC, 0, 1)
 *
 * daylightRatio uses max(
 *   daylightMeanLux / Em,
 *   DF_avg × E_outdoor / Em   when DF is available (overcast)
 * ).
 * When automatic dimming is off, or when no usable daylight has been calculated,
 * the user-set Fd is kept (no invented daylight saving).
 */
export function officialResolveDaylightDependencyFactor(input: {
  automaticDaylightDimming: boolean;
  userDaylightDependencyFactor: number;
  daylightMeanLux?: number | null;
  daylightFactorAve?: number | null;
  outdoorHorizontalLux?: number | null;
  maintainedTargetLux?: number | null;
}): OfficialDaylightDependencyResolution {
  const userFd = clampOfficialEnergyFactor(
    input.userDaylightDependencyFactor,
    DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR
  );
  if (!input.automaticDaylightDimming) {
    return {
      daylightDependencyFactor: userFd,
      source: "user",
      daylightSupplyFactor: null,
      daylightControlFactor: null,
      daylightRatio: null,
      maintainedTargetLux: null,
    };
  }

  const maintained =
    finiteNonNeg(input.maintainedTargetLux) && (input.maintainedTargetLux as number) > 0
      ? (input.maintainedTargetLux as number)
      : DEFAULT_MAINTAINED_TARGET_LUX;

  const meanLux = finiteNonNeg(input.daylightMeanLux);
  const dfAve = finiteNonNeg(input.daylightFactorAve);
  const outdoor = finiteNonNeg(input.outdoorHorizontalLux);

  let ratio: number | null = null;
  if (meanLux != null) {
    ratio = meanLux / maintained;
  }
  if (dfAve != null && outdoor != null) {
    const fromDf = (dfAve * outdoor) / maintained;
    ratio = ratio == null ? fromDf : Math.max(ratio, fromDf);
  }

  if (ratio == null) {
    return {
      daylightDependencyFactor: userFd,
      source: "user-fallback-no-daylight",
      daylightSupplyFactor: null,
      daylightControlFactor: null,
      daylightRatio: null,
      maintainedTargetLux: maintained,
    };
  }

  const clampedRatio = Math.min(1, Math.max(0, ratio));
  const fds = clampedRatio * AUTOMATIC_DAYLIGHT_SUPPLY_CAP;
  const fdc = AUTOMATIC_DAYLIGHT_CONTROL_FACTOR;
  const fd = clampOfficialEnergyFactor(1 - fds * fdc, DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR);

  return {
    daylightDependencyFactor: fd,
    source: "automatic-daylight",
    daylightSupplyFactor: fds,
    daylightControlFactor: fdc,
    daylightRatio: clampedRatio,
    maintainedTargetLux: maintained,
  };
}

export function officialResolveDaylightDependencyForRoom(
  settings: OfficialEnergySettings,
  room: RoomV2,
  daylight: DaylightResults | null | undefined,
  lightingStandardId?: string | null
): OfficialDaylightDependencyResolution {
  const energy = officialNormalizeEnergySettings(settings);
  const maintainedTargetLux = officialMaintainedTargetLuxForRoom(room, lightingStandardId);
  if (!daylight) {
    return officialResolveDaylightDependencyFactor({
      automaticDaylightDimming: energy.automaticDaylightDimming,
      userDaylightDependencyFactor: energy.daylightDependencyFactor,
      maintainedTargetLux,
    });
  }
  return officialResolveDaylightDependencyFactor({
    automaticDaylightDimming: energy.automaticDaylightDimming,
    userDaylightDependencyFactor: energy.daylightDependencyFactor,
    daylightMeanLux: daylight.summary?.eave,
    daylightFactorAve: daylight.summary?.dfAve,
    outdoorHorizontalLux:
      daylight.outdoorHorizontalLux ?? daylight.designOutdoorHorizontalLux,
    maintainedTargetLux,
  });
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

/**
 * Patch annual energy / LENI / Fd onto already-calculated electric results without
 * changing the illuminance grid. Used after daylight is available in the same Calc.
 */
export function applyOfficialEnergyFactorsToCalcResults(
  results: CalcResults,
  settings: OfficialEnergySettings,
  daylightDependencyFactor: number
): CalcResults {
  const energy = officialNormalizeEnergySettings(settings);
  const fd = clampOfficialEnergyFactor(
    daylightDependencyFactor,
    DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR
  );
  const watts = results.summary.totalWatts;
  const area = results.summary.areaM2;
  const metrics = officialLightingEnergyMetrics(
    watts,
    area,
    energy.annualOperatingHours,
    energy.occupancyFactor,
    energy.constantIlluminanceFactor,
    fd
  );
  return {
    ...results,
    summary: {
      ...results.summary,
      annualEnergyKwh: metrics.annualEnergyKwh,
      leni: metrics.leni,
    },
    meta: {
      ...results.meta,
      annualOperatingHours: metrics.annualOperatingHours,
      occupancyFactor: metrics.occupancyFactor,
      constantIlluminanceFactor: metrics.constantIlluminanceFactor,
      daylightDependencyFactor: metrics.daylightDependencyFactor,
    },
  };
}

/**
 * Power-weighted effective Fd across rooms on a storey (or the whole project when
 * storeyId is omitted). When automatic dimming is off, returns the user-set Fd.
 * Rooms without daylight keep the user-set Fd; no invented daylight saving.
 */
export function officialEffectiveDaylightDependencyFactorForRooms(
  rooms: RoomV2[],
  results: ResultsV2,
  settings: OfficialEnergySettings,
  options?: { storeyId?: string; lightingStandardId?: string | null }
): OfficialDaylightDependencyResolution {
  const energy = officialNormalizeEnergySettings(settings);
  if (!energy.automaticDaylightDimming) {
    return officialResolveDaylightDependencyFactor({
      automaticDaylightDimming: false,
      userDaylightDependencyFactor: energy.daylightDependencyFactor,
    });
  }

  let wattsSum = 0;
  let weightedFd = 0;
  let anyAuto = false;
  let anyFallback = false;
  let lastAuto: OfficialDaylightDependencyResolution | null = null;

  for (const room of rooms) {
    if (options?.storeyId && room.storeyId !== options.storeyId) continue;
    const calc = results.byRoomId[room.id];
    if (!calc) continue;
    const watts =
      typeof calc.summary.totalWatts === "number" && Number.isFinite(calc.summary.totalWatts)
        ? Math.max(0, calc.summary.totalWatts)
        : 0;
    const daylight = results.daylightByRoomId?.[room.id];
    const resolved = officialResolveDaylightDependencyForRoom(
      energy,
      room,
      daylight,
      options?.lightingStandardId
    );
    if (resolved.source === "automatic-daylight") {
      anyAuto = true;
      lastAuto = resolved;
    } else if (resolved.source === "user-fallback-no-daylight") {
      anyFallback = true;
    }
    if (watts > 0) {
      wattsSum += watts;
      weightedFd += watts * resolved.daylightDependencyFactor;
    }
  }

  if (wattsSum <= 0) {
    if (anyAuto && lastAuto) return lastAuto;
    return officialResolveDaylightDependencyFactor({
      automaticDaylightDimming: true,
      userDaylightDependencyFactor: energy.daylightDependencyFactor,
      maintainedTargetLux: DEFAULT_MAINTAINED_TARGET_LUX,
    });
  }

  const fd = clampOfficialEnergyFactor(weightedFd / wattsSum, DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR);
  if (anyAuto) {
    return {
      daylightDependencyFactor: fd,
      source: "automatic-daylight",
      daylightSupplyFactor: lastAuto?.daylightSupplyFactor ?? null,
      daylightControlFactor: AUTOMATIC_DAYLIGHT_CONTROL_FACTOR,
      daylightRatio: lastAuto?.daylightRatio ?? null,
      maintainedTargetLux: lastAuto?.maintainedTargetLux ?? DEFAULT_MAINTAINED_TARGET_LUX,
    };
  }
  return {
    daylightDependencyFactor: fd,
    source: anyFallback ? "user-fallback-no-daylight" : "user",
    daylightSupplyFactor: null,
    daylightControlFactor: null,
    daylightRatio: null,
    maintainedTargetLux: anyFallback ? DEFAULT_MAINTAINED_TARGET_LUX : null,
  };
}

/**
 * Project-level energy metrics. When automatic daylight-linked dimming is on and
 * room results exist, sums each calculated room's watts × hours × Fo × Fc × Fd_room
 * so rooms without daylight keep the user-set Fd while daylit rooms use derived Fd.
 * Falls back to the single project Fd × total installed watts when there are no
 * per-room results yet.
 */
export function officialProjectLightingEnergyMetrics(
  scene: ProjectSceneV2,
  results: ResultsV2,
  totalWattsFallback: number,
  totalAreaM2: number
): OfficialLightingEnergyMetrics {
  const energy = officialEnergyOf(scene);
  if (!energy.automaticDaylightDimming) {
    return officialLightingEnergyMetrics(
      totalWattsFallback,
      totalAreaM2,
      energy.annualOperatingHours,
      energy.occupancyFactor,
      energy.constantIlluminanceFactor,
      energy.daylightDependencyFactor
    );
  }

  let wattsSum = 0;
  let energySum = 0;
  let anyRoom = false;
  const lightingStandardId = scene.ui?.lightingStandard;

  for (const room of scene.rooms) {
    const calc = results.byRoomId[room.id];
    if (!calc) continue;
    const watts =
      typeof calc.summary.totalWatts === "number" && Number.isFinite(calc.summary.totalWatts)
        ? Math.max(0, calc.summary.totalWatts)
        : 0;
    if (watts <= 0) continue;
    anyRoom = true;
    const daylight = results.daylightByRoomId?.[room.id];
    const resolved = officialResolveDaylightDependencyForRoom(
      energy,
      room,
      daylight,
      lightingStandardId
    );
    const m = officialLightingEnergyMetrics(
      watts,
      0,
      energy.annualOperatingHours,
      energy.occupancyFactor,
      energy.constantIlluminanceFactor,
      resolved.daylightDependencyFactor
    );
    wattsSum += watts;
    energySum += m.annualEnergyKwh ?? 0;
  }

  if (!anyRoom) {
    return officialLightingEnergyMetrics(
      totalWattsFallback,
      totalAreaM2,
      energy.annualOperatingHours,
      energy.occupancyFactor,
      energy.constantIlluminanceFactor,
      energy.daylightDependencyFactor
    );
  }

  const area =
    typeof totalAreaM2 === "number" && Number.isFinite(totalAreaM2) && totalAreaM2 > 0
      ? totalAreaM2
      : 0;
  const denom =
    (wattsSum *
      energy.annualOperatingHours *
      energy.occupancyFactor *
      energy.constantIlluminanceFactor) /
    1000;
  const effectiveFd =
    wattsSum > 0 && denom > 0
      ? clampOfficialEnergyFactor(energySum / denom, DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR)
      : energy.daylightDependencyFactor;

  return {
    installedPowerW: wattsSum,
    lpd: area > 0 && wattsSum > 0 ? wattsSum / area : null,
    annualEnergyKwh: wattsSum > 0 ? energySum : null,
    leni: wattsSum > 0 && area > 0 ? energySum / area : null,
    annualOperatingHours: energy.annualOperatingHours,
    occupancyFactor: energy.occupancyFactor,
    constantIlluminanceFactor: energy.constantIlluminanceFactor,
    daylightDependencyFactor: effectiveFd,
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

export function formatOfficialDaylightDependencyFactor(fd: number): string {
  return clampOfficialEnergyFactor(fd, DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR).toFixed(2);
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
