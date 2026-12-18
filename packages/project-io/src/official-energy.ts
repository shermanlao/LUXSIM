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
import type { ReportLang } from "./report-lang";
import {
  getAssistTemplate,
  lightingStandardFromUi,
} from "./lighting-standards";
import { officialApplyContextModifier } from "./official-context-modifier";
import { resolveMaintenanceFactor } from "./maintenance-factor";
import { roomAreaM2 } from "./geometry";
import type {
  OfficialConstantIlluminanceControl,
  OfficialDaylightControlType,
  OfficialOccupancyControlType,
  OfficialEnergySettings,
  OfficialRoomEnergyOverrides,
  ProjectSceneV2,
  ResultsV2,
  RoomV2,
} from "./types";

export type { OfficialDaylightControlType };
export type { OfficialOccupancyControlType };
export type { OfficialConstantIlluminanceControl };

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

/**
 * Daylight control types offered for automatic daylight-linked dimming, in UI order.
 * Each maps to one documented simplified daylight control factor FDC:
 * - "none": no daylight-responsive control → FDC 0, so Fd = 1 − FDS × 0 = 1
 *   (no daylight saving from control).
 * - "automatic-on-off": automatic switching → FDC 0.6, lower than continuous
 *   dimming because switching only turns lamps off once daylight alone reaches
 *   the target and does not dim the electric light gradually.
 * - "automatic-continuous-dimming": FDC 0.9, the value used since the first
 *   automatic-dimming slice (simplified continuous constant-illuminance dimming).
 * Simplified constants, not the tabulated per-class FDC values of a full standard.
 */
export const OFFICIAL_DAYLIGHT_CONTROL_TYPES: readonly OfficialDaylightControlType[] = [
  "none",
  "automatic-on-off",
  "automatic-continuous-dimming",
];

/** Official default daylight control type: automatic continuous dimming (FDC 0.9). */
export const DEFAULT_DAYLIGHT_CONTROL_TYPE: OfficialDaylightControlType =
  "automatic-continuous-dimming";

/** Simplified FDC for "no daylight control": 0 → derived Fd = 1. */
export const NO_DAYLIGHT_CONTROL_FACTOR = 0;

/** Simplified FDC for automatic on/off daylight control: 0.6 (lower than continuous dimming 0.9). */
export const AUTOMATIC_ON_OFF_DAYLIGHT_CONTROL_FACTOR = 0.6;

export function parseOfficialDaylightControlType(raw: unknown): OfficialDaylightControlType {
  if (typeof raw === "string") {
    const v = raw.trim();
    if ((OFFICIAL_DAYLIGHT_CONTROL_TYPES as readonly string[]).includes(v)) {
      return v as OfficialDaylightControlType;
    }
  }
  return DEFAULT_DAYLIGHT_CONTROL_TYPE;
}

/** Simplified daylight control factor FDC for a daylight control type. */
export function officialDaylightControlFactor(type: unknown): number {
  switch (parseOfficialDaylightControlType(type)) {
    case "none":
      return NO_DAYLIGHT_CONTROL_FACTOR;
    case "automatic-on-off":
      return AUTOMATIC_ON_OFF_DAYLIGHT_CONTROL_FACTOR;
    default:
      return AUTOMATIC_DAYLIGHT_CONTROL_FACTOR;
  }
}

/** Bilingual label "English / 中文" for a daylight control type. */
export function officialDaylightControlTypeLabel(type: unknown): string {
  switch (parseOfficialDaylightControlType(type)) {
    case "none":
      return "No daylight control / 無日光控制";
    case "automatic-on-off":
      return "Automatic on/off / 自動開關";
    default:
      return "Automatic continuous dimming / 自動連續調光";
  }
}

/** English label for a daylight control type (Full PDF). */
export function officialDaylightControlTypeLabelEn(type: unknown): string {
  switch (parseOfficialDaylightControlType(type)) {
    case "none":
      return "No daylight control";
    case "automatic-on-off":
      return "Automatic on/off";
    default:
      return "Automatic continuous dimming";
  }
}

/** Chinese label for a daylight control type (Full PDF). */
export function officialDaylightControlTypeLabelZh(type: unknown): string {
  switch (parseOfficialDaylightControlType(type)) {
    case "none":
      return "無日光控制";
    case "automatic-on-off":
      return "自動開關";
    default:
      return "自動連續調光";
  }
}

/**
 * Occupancy control types offered for the occupancy factor Fo, in UI order.
 * Each maps to one documented simplified occupancy controls function factor FOC
 * (EN 15193-1 Annex E values):
 * - "manual-on-off": manual on/off switch → effective Fo = user-set Fo (default).
 * - "automatic-on-dimmed": automatic presence detection, auto on / dimmed to a
 *   reduced level or off when absent → FOC 0.95.
 * - "automatic-on-auto-off": automatic presence detection, auto on / auto off →
 *   FOC 0.90.
 * Simplified constants, not the full standard's control-condition checks.
 */
export const OFFICIAL_OCCUPANCY_CONTROL_TYPES: readonly OfficialOccupancyControlType[] = [
  "manual-on-off",
  "automatic-on-dimmed",
  "automatic-on-auto-off",
];

/** Official default occupancy control type: manual on/off (user-set Fo kept exactly). */
export const DEFAULT_OCCUPANCY_CONTROL_TYPE: OfficialOccupancyControlType = "manual-on-off";

/** Simplified FOC for manual on/off: 1.00 → effective Fo = user-set Fo. */
export const MANUAL_ON_OFF_OCCUPANCY_CONTROL_FACTOR = 1;

/** Simplified FOC for automatic presence detection, auto on / dimmed or off: 0.95. */
export const AUTOMATIC_ON_DIMMED_OCCUPANCY_CONTROL_FACTOR = 0.95;

/** Simplified FOC for automatic presence detection, auto on / auto off: 0.90. */
export const AUTOMATIC_ON_AUTO_OFF_OCCUPANCY_CONTROL_FACTOR = 0.9;

/**
 * User-set Fo at or below this value is inverted on the steep branch of the manual
 * on/off curve (FA ≥ 0.9). Manual Fo = 3 × (1 − FA) there, so Fo 0.3 ↔ FA 0.9.
 */
export const MANUAL_OCCUPANCY_STEEP_BRANCH_FO = 0.3;

export function parseOfficialOccupancyControlType(raw: unknown): OfficialOccupancyControlType {
  if (typeof raw === "string") {
    const v = raw.trim();
    if ((OFFICIAL_OCCUPANCY_CONTROL_TYPES as readonly string[]).includes(v)) {
      return v as OfficialOccupancyControlType;
    }
  }
  return DEFAULT_OCCUPANCY_CONTROL_TYPE;
}

/** Simplified occupancy controls function factor FOC for an occupancy control type. */
export function officialOccupancyControlFactor(type: unknown): number {
  switch (parseOfficialOccupancyControlType(type)) {
    case "automatic-on-dimmed":
      return AUTOMATIC_ON_DIMMED_OCCUPANCY_CONTROL_FACTOR;
    case "automatic-on-auto-off":
      return AUTOMATIC_ON_AUTO_OFF_OCCUPANCY_CONTROL_FACTOR;
    default:
      return MANUAL_ON_OFF_OCCUPANCY_CONTROL_FACTOR;
  }
}

/** Bilingual label "English / 中文" for an occupancy control type. */
export function officialOccupancyControlTypeLabel(type: unknown): string {
  switch (parseOfficialOccupancyControlType(type)) {
    case "automatic-on-dimmed":
      return "Automatic presence detection: auto on / dimmed or off / 自動在室偵測：自動開啟／調暗或關閉";
    case "automatic-on-auto-off":
      return "Automatic presence detection: auto on / auto off / 自動在室偵測：自動開啟／自動關閉";
    default:
      return "Manual on/off / 手動開關";
  }
}

/** English label for an occupancy control type (Full PDF). */
export function officialOccupancyControlTypeLabelEn(type: unknown): string {
  switch (parseOfficialOccupancyControlType(type)) {
    case "automatic-on-dimmed":
      return "Automatic presence detection: auto on / dimmed or off";
    case "automatic-on-auto-off":
      return "Automatic presence detection: auto on / auto off";
    default:
      return "Manual on/off";
  }
}

/** Chinese label for an occupancy control type (Full PDF). */
export function officialOccupancyControlTypeLabelZh(type: unknown): string {
  switch (parseOfficialOccupancyControlType(type)) {
    case "automatic-on-dimmed":
      return "自動在室偵測：自動開啟／調暗或關閉";
    case "automatic-on-auto-off":
      return "自動在室偵測：自動開啟／自動關閉";
    default:
      return "手動開關";
  }
}

export type OfficialOccupancyFactorResolution = {
  /** Effective Fo used for annual energy and simplified LENI. */
  effectiveOccupancyFactor: number;
  /** User-set Fo from scene.energy (never overwritten by the control type). */
  userOccupancyFactor: number;
  occupancyControlType: OfficialOccupancyControlType;
  /** Simplified FOC of the chosen control type. */
  occupancyControlFactor: number;
  /**
   * Absence factor FA implied by the user-set Fo read as the manual on/off Fo;
   * null for manual control or when user Fo = 1 (absence not indicated).
   */
  impliedAbsenceFactor: number | null;
  /** True when an automatic presence-detection control is selected. */
  automatic: boolean;
  /**
   * User-set absence factor FA (0–1) when scene.energy stores one; null when not set.
   * When set, the effective Fo is derived from this FA.
   */
  absenceFactor: number | null;
};

/**
 * Simplified EN 15193-1 Annex E occupancy dependency factor for FOC and FA:
 *   Fo = 1 − (1 − FOC) × FA / 0.2        0 ≤ FA < 0.2
 *   Fo = FOC + 0.2 − FA                  0.2 ≤ FA < 0.9
 *   Fo = (7 − 10 × FOC) × (FA − 1)       0.9 ≤ FA ≤ 1
 * For manual on/off (FOC 1) this is Fo = 1 (FA < 0.2), 1.2 − FA (0.2–0.9),
 * 3 × (1 − FA) (FA ≥ 0.9).
 */
function annexEOccupancyFactor(foc: number, fa: number): number {
  if (fa < 0.2) return 1 - ((1 - foc) * fa) / 0.2;
  if (fa < 0.9) return foc + 0.2 - fa;
  return (7 - 10 * foc) * (fa - 1);
}

/** Absence factor FA implied by a manual on/off Fo below 1 (inverse of the manual curve). */
function impliedAbsenceFromManualFo(foManual: number): number {
  if (foManual > MANUAL_OCCUPANCY_STEEP_BRANCH_FO) return 1.2 - foManual;
  return 1 - foManual / 3;
}

export type OfficialOccupancyFactorSettings = Pick<
  OfficialEnergySettings,
  "occupancyFactor" | "occupancyControlType" | "absenceFactor"
>;

/**
 * Optional stored absence factor FA (0–1), or null when not set.
 * Missing, null, blank, or non-numeric values mean "not set" (behaviour unchanged).
 * Numeric values are clamped to 0–1.
 */
export function officialAbsenceFactor(
  settings: Pick<OfficialEnergySettings, "absenceFactor"> | null | undefined
): number | null {
  const raw = settings?.absenceFactor as unknown;
  if (raw === undefined || raw === null) return null;
  if (typeof raw === "string" && raw.trim() === "") return null;
  if (typeof raw !== "number" && typeof raw !== "string") return null;
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n)) return null;
  return Math.min(MAX_ENERGY_FACTOR, Math.max(MIN_ENERGY_FACTOR, n));
}

/**
 * Optional FA field parse for the editor: blank / in-progress sign → null (not set,
 * clears the stored FA); typed negatives → 0; otherwise clamp to 0–1.
 * Non-numeric text → null (not set).
 */
export function parseOfficialAbsenceFactorInput(raw: unknown): number | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed === "" || trimmed === "-" || trimmed === "+") return null;
    if (/^-/.test(trimmed)) return MIN_ENERGY_FACTOR;
    if (!Number.isFinite(Number(trimmed))) return null;
  }
  if (typeof raw === "number" && Number.isFinite(raw) && raw < 0) return MIN_ENERGY_FACTOR;
  return officialAbsenceFactor({ absenceFactor: raw as number });
}

/** Store an optional FA (clamped 0–1), or remove it when null (back to the FA-not-set behaviour). */
export function officialEnergyWithAbsenceFactor(
  settings: OfficialEnergySettings,
  absenceFactor: number | null
): OfficialEnergySettings {
  const energy = officialNormalizeEnergySettings(settings);
  const { absenceFactor: _old, ...rest } = energy;
  void _old;
  const next = absenceFactor == null ? null : officialAbsenceFactor({ absenceFactor });
  if (next == null) return rest;
  return { ...rest, absenceFactor: next };
}

/**
 * Effective occupancy factor Fo from the user-set Fo and the occupancy control type.
 * - Manual on/off (default): effective Fo = user-set Fo exactly.
 * - Automatic presence detection: the user-set Fo is read as the manual on/off Fo,
 *   inverted to the implied absence factor FA, and the simplified Annex E curve for
 *   the automatic FOC gives the effective Fo. Closed form:
 *     user Fo = 1        → effective Fo = 1 (absence not indicated; no room-use
 *                          absence schedule is assumed)
 *     0.3 < user Fo < 1  → effective Fo = user Fo + FOC − 1
 *     user Fo ≤ 0.3      → effective Fo = user Fo × (10 × FOC − 7) / 3
 *   With FOC 0.95 (auto on / dimmed or off): user Fo − 0.05, or × 0.8333.
 *   With FOC 0.90 (auto on / auto off): user Fo − 0.10, or × 0.6667.
 * Simplified; not the full EN 15193 occupancy model (no room-type FA table, no
 * sensor coverage / hold-time / control-group checks).
 *
 * Optional absence factor FA (scene.energy.absenceFactor): when set, the effective
 * Fo is taken directly from the same simplified Annex E curve for the selected
 * occupancy control (manual on/off included), for every control type. The user-set
 * Fo is kept but not used for the effective Fo. FA 0 → Fo 1; FA 1 → Fo 0.
 * When FA is not set, the behaviour above is unchanged.
 */
export function officialResolveOccupancyFactor(
  settings: OfficialOccupancyFactorSettings | null | undefined
): OfficialOccupancyFactorResolution {
  const userFo = clampOfficialEnergyFactor(settings?.occupancyFactor, DEFAULT_OCCUPANCY_FACTOR);
  const type = parseOfficialOccupancyControlType(settings?.occupancyControlType);
  const foc = officialOccupancyControlFactor(type);
  const absenceFactor = officialAbsenceFactor(settings);
  if (absenceFactor != null) {
    // Optional FA set: it takes precedence over the user-set Fo for every control type,
    // including manual on/off (the user Fo itself is kept unchanged in scene.energy).
    const fromFa = Math.max(
      0,
      Math.min(1, Math.round(annexEOccupancyFactor(foc, absenceFactor) * 1e6) / 1e6)
    );
    return {
      effectiveOccupancyFactor: fromFa,
      userOccupancyFactor: userFo,
      occupancyControlType: type,
      occupancyControlFactor: foc,
      impliedAbsenceFactor: null,
      automatic: type !== "manual-on-off",
      absenceFactor,
    };
  }
  if (type === "manual-on-off") {
    return {
      effectiveOccupancyFactor: userFo,
      userOccupancyFactor: userFo,
      occupancyControlType: type,
      occupancyControlFactor: foc,
      impliedAbsenceFactor: null,
      automatic: false,
      absenceFactor: null,
    };
  }
  if (userFo >= 1) {
    return {
      effectiveOccupancyFactor: userFo,
      userOccupancyFactor: userFo,
      occupancyControlType: type,
      occupancyControlFactor: foc,
      impliedAbsenceFactor: null,
      automatic: true,
      absenceFactor: null,
    };
  }
  const fa = impliedAbsenceFromManualFo(userFo);
  const effective = clampOfficialEnergyFactor(
    Math.round(annexEOccupancyFactor(foc, fa) * 1e6) / 1e6,
    DEFAULT_OCCUPANCY_FACTOR
  );
  return {
    effectiveOccupancyFactor: Math.min(effective, userFo),
    userOccupancyFactor: userFo,
    occupancyControlType: type,
    occupancyControlFactor: foc,
    impliedAbsenceFactor: fa,
    automatic: true,
    absenceFactor: null,
  };
}

/** Room shape carrying the optional per-room energy overrides. */
export type OfficialRoomEnergyLike = { energy?: OfficialRoomEnergyOverrides | null } | null | undefined;

/**
 * Optional stored room absence factor FA (0–1) from room.energy.absenceFactor,
 * or null when the room has no override (use the project FA / existing Fo logic).
 */
export function officialRoomAbsenceFactor(room: OfficialRoomEnergyLike): number | null {
  const energy = room?.energy;
  if (!energy || typeof energy !== "object") return null;
  return officialAbsenceFactor(energy);
}

/** Store a room FA override (clamped 0–1) on the room, or remove it when null ("Use project"). */
export function officialRoomWithAbsenceFactor<T extends { energy?: OfficialRoomEnergyOverrides }>(
  room: T,
  absenceFactor: number | null
): T {
  const next = absenceFactor == null ? null : officialAbsenceFactor({ absenceFactor });
  const { energy: oldEnergy, ...rest } = room;
  const { absenceFactor: _old, ...energyRest } = oldEnergy ?? {};
  void _old;
  if (next == null) {
    if (Object.keys(energyRest).length === 0) return rest as T;
    return { ...(rest as T), energy: energyRest };
  }
  return { ...(rest as T), energy: { ...energyRest, absenceFactor: next } };
}

export type OfficialRoomAbsenceFactorSource = "room" | "project" | "none";

/**
 * Precedence for a room's absence factor FA:
 * room FA if set → project FA if set → none (existing Fo logic).
 */
export function officialAbsenceFactorForRoom(
  settings: Pick<OfficialEnergySettings, "absenceFactor"> | null | undefined,
  room: OfficialRoomEnergyLike
): { absenceFactor: number | null; source: OfficialRoomAbsenceFactorSource } {
  const roomFa = officialRoomAbsenceFactor(room);
  if (roomFa != null) return { absenceFactor: roomFa, source: "room" };
  const projectFa = officialAbsenceFactor(settings);
  if (projectFa != null) return { absenceFactor: projectFa, source: "project" };
  return { absenceFactor: null, source: "none" };
}

/**
 * Optional stored room annual operating hours (0–8760 h/a) from
 * room.energy.annualOperatingHours, or null when the room has no override
 * (use the project annual operating hours).
 */
export function officialRoomAnnualOperatingHours(room: OfficialRoomEnergyLike): number | null {
  const energy = room?.energy;
  if (!energy || typeof energy !== "object") return null;
  const raw = energy.annualOperatingHours as unknown;
  if (raw === undefined || raw === null) return null;
  if (typeof raw === "string" && raw.trim() === "") return null;
  if (typeof raw !== "number" && typeof raw !== "string") return null;
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n)) return null;
  return Math.min(MAX_ANNUAL_OPERATING_HOURS, Math.max(MIN_ANNUAL_OPERATING_HOURS, n));
}

/**
 * Optional room annual hours field parse for the editor: blank / in-progress sign →
 * null (not set, clears the room hours); typed negatives → 0; otherwise clamp 0–8760.
 * Non-numeric text → null (not set).
 */
export function parseOfficialRoomAnnualOperatingHoursInput(raw: unknown): number | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed === "" || trimmed === "-" || trimmed === "+") return null;
    if (/^-/.test(trimmed)) return MIN_ANNUAL_OPERATING_HOURS;
    if (!Number.isFinite(Number(trimmed))) return null;
  }
  if (typeof raw === "number" && Number.isFinite(raw) && raw < 0) {
    return MIN_ANNUAL_OPERATING_HOURS;
  }
  return officialRoomAnnualOperatingHours({ energy: { annualOperatingHours: raw as number } });
}

/** Store a room annual hours override (clamped 0–8760) on the room, or remove it when null ("Use project"). */
export function officialRoomWithAnnualOperatingHours<
  T extends { energy?: OfficialRoomEnergyOverrides },
>(room: T, annualOperatingHours: number | null): T {
  const next =
    annualOperatingHours == null
      ? null
      : officialRoomAnnualOperatingHours({ energy: { annualOperatingHours } });
  const { energy: oldEnergy, ...rest } = room;
  const { annualOperatingHours: _old, ...energyRest } = oldEnergy ?? {};
  void _old;
  if (next == null) {
    if (Object.keys(energyRest).length === 0) return rest as T;
    return { ...(rest as T), energy: energyRest };
  }
  return { ...(rest as T), energy: { ...energyRest, annualOperatingHours: next } };
}

/**
 * Raw stored room day/night split from room.energy.daytimeOperatingHours /
 * room.energy.nighttimeOperatingHours, or null when the room has no split
 * (use the project daytime share).
 */
function officialRoomStoredHoursSplit(
  room: OfficialRoomEnergyLike
): { daytime: number | null; nighttime: number | null } | null {
  const energy = room?.energy as Record<string, unknown> | undefined;
  if (!energy || typeof energy !== "object") return null;
  const daytime = storedFiniteHours(energy.daytimeOperatingHours);
  const nighttime = storedFiniteHours(energy.nighttimeOperatingHours);
  if (daytime == null && nighttime == null) return null;
  return { daytime, nighttime };
}

/** True when the room stores its own daytime / nighttime split. */
export function officialRoomHasHoursSplitOverride(room: OfficialRoomEnergyLike): boolean {
  return officialRoomStoredHoursSplit(room) != null;
}

/** True when any of the rooms stores its own daytime / nighttime split. */
export function officialRoomsHaveHoursSplitOverride(
  rooms: readonly OfficialRoomEnergyLike[] | null | undefined
): boolean {
  return !!rooms && rooms.some((room) => officialRoomHasHoursSplitOverride(room));
}

export type OfficialRoomHoursSplit = {
  /** Annual hours of the room: room annual hours when set, otherwise project annual hours. */
  annualOperatingHours: number;
  daytimeOperatingHours: number;
  nighttimeOperatingHours: number;
};

/**
 * Annual hours of one room: the room annual operating hours when set, otherwise the
 * project annual operating hours (for a stored project split, tD + tN).
 */
export function officialRoomEffectiveAnnualOperatingHours(
  settings: OfficialEnergySettings,
  room: OfficialRoomEnergyLike
): number {
  const roomHours = officialRoomAnnualOperatingHours(room);
  if (roomHours != null) return roomHours;
  return officialOperatingHoursSplit(officialNormalizeEnergySettings(settings)).annualOperatingHours;
}

/**
 * The room's own day/night split scaled to the room's annual hours, or null when the
 * room stores no split. tD + tN = room annual hours (room hours override, otherwise
 * project annual hours). When both sides are stored, the stored daytime share is kept;
 * when only one side is stored, that side is clamped to the annual hours and the other
 * is the remainder.
 */
export function officialRoomEffectiveHoursSplit(
  settings: OfficialEnergySettings,
  room: OfficialRoomEnergyLike
): OfficialRoomHoursSplit | null {
  const stored = officialRoomStoredHoursSplit(room);
  if (stored == null) return null;
  const annual = officialRoomEffectiveAnnualOperatingHours(settings, room);
  let tD: number;
  if (stored.daytime != null && stored.nighttime != null) {
    const sum = stored.daytime + stored.nighttime;
    const share = sum > 0 ? stored.daytime / sum : DEFAULT_DAYTIME_HOURS_SHARE;
    tD = roundHours(annual * Math.min(1, Math.max(0, share)));
  } else if (stored.daytime != null) {
    tD = Math.min(stored.daytime, annual);
  } else {
    tD = roundHours(annual - Math.min(stored.nighttime as number, annual));
  }
  return {
    annualOperatingHours: annual,
    daytimeOperatingHours: tD,
    nighttimeOperatingHours: roundHours(annual - tD),
  };
}

/**
 * The day/night split that applies to one room, or null when the day/night split is
 * not in use (project condition: automatic daylight dimming on, or a stored project
 * split). Room split when stored, otherwise the room hours with the project share.
 */
export function officialRoomAppliedHoursSplit(
  settings: OfficialEnergySettings,
  room: OfficialRoomEnergyLike
): (OfficialRoomHoursSplit & { source: "room" | "project-share" }) | null {
  const split = officialOperatingHoursSplit(officialNormalizeEnergySettings(settings));
  if (!split.inUse) return null;
  const rs = officialEnergySettingsForRoomHours(settings, room);
  const applied = officialOperatingHoursSplit(rs);
  return {
    annualOperatingHours: applied.annualOperatingHours,
    daytimeOperatingHours: applied.daytimeOperatingHours,
    nighttimeOperatingHours: applied.nighttimeOperatingHours,
    source: officialRoomHasHoursSplitOverride(room) ? "room" : "project-share",
  };
}

function officialRoomWithStoredHoursSplit<T extends { energy?: OfficialRoomEnergyOverrides }>(
  room: T,
  next: { daytimeOperatingHours: number; nighttimeOperatingHours: number } | null
): T {
  const { energy: oldEnergy, ...rest } = room;
  const old = (oldEnergy ?? {}) as Record<string, unknown>;
  const energyRest: Record<string, unknown> = { ...old };
  delete energyRest.daytimeOperatingHours;
  delete energyRest.nighttimeOperatingHours;
  if (next == null) {
    if (Object.keys(energyRest).length === 0) return rest as T;
    return { ...(rest as T), energy: energyRest as OfficialRoomEnergyOverrides };
  }
  return { ...(rest as T), energy: { ...energyRest, ...next } as OfficialRoomEnergyOverrides };
}

/**
 * Room-results report text for a room that stores its own day/night split, or null when
 * the room stores none or the day/night split is not in use (the stored room split then
 * has no effect and is not shown).
 */
export function officialRoomHoursSplitReportText(
  settings: OfficialEnergySettings,
  room: OfficialRoomEnergyLike,
  lang: ReportLang | undefined
): string | null {
  if (!officialRoomHasHoursSplitOverride(room)) return null;
  const applied = officialRoomAppliedHoursSplit(settings, room);
  if (!applied || applied.source !== "room") return null;
  const zh = lang === "zh";
  const tD = formatOfficialOperatingHours(applied.daytimeOperatingHours);
  const tN = formatOfficialOperatingHours(applied.nighttimeOperatingHours);
  const annual = formatOfficialOperatingHours(applied.annualOperatingHours);
  const proj = officialOperatingHoursSplit(officialNormalizeEnergySettings(settings));
  const pD = formatOfficialOperatingHours(proj.daytimeOperatingHours);
  const pN = formatOfficialOperatingHours(proj.nighttimeOperatingHours);
  return zh
    ? `tD ${tD} 小時／年 · tN ${tN} 小時／年（房間分配；tD＋tN＝${annual} 小時／年；專案分配 tD ${pD}／tN ${pN} 不適用於本房間）`
    : `tD ${tD} h/a · tN ${tN} h/a (room split; tD + tN = ${annual} h/a; project split tD ${pD} / tN ${pN} does not apply to this room)`;
}

/**
 * Project / storey scope note when rooms in the scope store their own day/night splits,
 * or null when none does or the day/night split is not in use.
 */
export function officialHoursSplitScopeReportNote(
  settings: OfficialEnergySettings,
  rooms: readonly OfficialRoomEnergyLike[] | null | undefined,
  lang: ReportLang | undefined
): string | null {
  if (!officialRoomsHaveHoursSplitOverride(rooms)) return null;
  if (!officialOperatingHoursSplit(officialNormalizeEnergySettings(settings)).inUse) return null;
  return lang === "zh"
    ? "部分房間使用房間日間／夜間分配（見各房間結果）"
    : "some rooms use a room daytime / nighttime split (see the room results)";
}

/** Remove the room day/night split; the room returns to the project daytime share. */
export function officialRoomWithHoursSplitCleared<T extends { energy?: OfficialRoomEnergyOverrides }>(
  room: T
): T {
  return officialRoomWithStoredHoursSplit(room, null);
}

/**
 * Set the room daytime hours tD: clamped to 0…room annual hours; tN = room annual − tD.
 * null clears the whole room split (project share).
 */
export function officialRoomWithDaytimeOperatingHours<
  T extends { energy?: OfficialRoomEnergyOverrides },
>(room: T, settings: OfficialEnergySettings, daytime: number | null): T {
  if (daytime == null || !Number.isFinite(daytime)) return officialRoomWithHoursSplitCleared(room);
  const annual = officialRoomEffectiveAnnualOperatingHours(settings, room);
  const tD = Math.min(annual, clampAnnualOperatingHours(daytime));
  return officialRoomWithStoredHoursSplit(room, {
    daytimeOperatingHours: tD,
    nighttimeOperatingHours: roundHours(annual - tD),
  });
}

/**
 * Set the room nighttime hours tN: clamped to 0…room annual hours; tD = room annual − tN.
 * null clears the whole room split (project share).
 */
export function officialRoomWithNighttimeOperatingHours<
  T extends { energy?: OfficialRoomEnergyOverrides },
>(room: T, settings: OfficialEnergySettings, nighttime: number | null): T {
  if (nighttime == null || !Number.isFinite(nighttime)) return officialRoomWithHoursSplitCleared(room);
  const annual = officialRoomEffectiveAnnualOperatingHours(settings, room);
  const tN = Math.min(annual, clampAnnualOperatingHours(nighttime));
  return officialRoomWithStoredHoursSplit(room, {
    daytimeOperatingHours: roundHours(annual - tN),
    nighttimeOperatingHours: tN,
  });
}

/**
 * Optional room tD / tN field parse for the editor: blank / in-progress sign → null
 * (clears the room split); typed negatives → 0; otherwise clamp 0–8760.
 */
export function parseOfficialRoomSplitHoursInput(raw: unknown): number | null {
  return parseOfficialRoomAnnualOperatingHoursInput(raw);
}

/** True when any of the rooms stores a room annual operating hours override. */
export function officialRoomsHaveAnnualOperatingHoursOverride(
  rooms: readonly OfficialRoomEnergyLike[] | null | undefined
): boolean {
  return !!rooms && rooms.some((room) => officialRoomAnnualOperatingHours(room) != null);
}

/**
 * True when any of the rooms stores a room energy override that makes the storey /
 * project totals sum the room energies (room FA or room annual operating hours).
 */
export function officialRoomsHaveEnergyOverride(
  rooms: readonly OfficialRoomEnergyLike[] | null | undefined
): boolean {
  return (
    officialRoomsHaveAbsenceFactorOverride(rooms) ||
    officialRoomsHaveAnnualOperatingHoursOverride(rooms) ||
    officialRoomsHaveDaylightControlTypeOverride(rooms) ||
    officialRoomsHaveOccupancyControlTypeOverride(rooms) ||
    officialRoomsHaveConstantIlluminanceControlOverride(rooms) ||
    officialRoomsHaveDaylightDependencyFactorOverride(rooms) ||
    officialRoomsHaveParasiticPowerOverride(rooms) ||
    officialRoomsHaveHoursSplitOverride(rooms)
  );
}

/**
 * Optional stored room daylight control type from room.energy.daylightControlType,
 * or null when the room has no override (use the project daylight control type).
 * Unlike the project setting, a missing or unrecognised room value is "not set",
 * never the default control type.
 */
export function officialRoomDaylightControlType(
  room: OfficialRoomEnergyLike
): OfficialDaylightControlType | null {
  const energy = room?.energy;
  if (!energy || typeof energy !== "object") return null;
  const raw = energy.daylightControlType as unknown;
  if (typeof raw !== "string") return null;
  const v = raw.trim();
  return (OFFICIAL_DAYLIGHT_CONTROL_TYPES as readonly string[]).includes(v)
    ? (v as OfficialDaylightControlType)
    : null;
}

/** Store a room daylight control type on the room, or remove it when null ("Use project"). */
export function officialRoomWithDaylightControlType<
  T extends { energy?: OfficialRoomEnergyOverrides },
>(room: T, daylightControlType: OfficialDaylightControlType | string | null): T {
  const next =
    daylightControlType == null
      ? null
      : officialRoomDaylightControlType({ energy: { daylightControlType: daylightControlType as OfficialDaylightControlType } });
  const { energy: oldEnergy, ...rest } = room;
  const { daylightControlType: _old, ...energyRest } = oldEnergy ?? {};
  void _old;
  if (next == null) {
    if (Object.keys(energyRest).length === 0) return rest as T;
    return { ...(rest as T), energy: energyRest };
  }
  return { ...(rest as T), energy: { ...energyRest, daylightControlType: next } };
}

/** True when any of the rooms stores a room daylight control type override. */
export function officialRoomsHaveDaylightControlTypeOverride(
  rooms: readonly OfficialRoomEnergyLike[] | null | undefined
): boolean {
  return !!rooms && rooms.some((room) => officialRoomDaylightControlType(room) != null);
}

export type OfficialRoomDaylightControlTypeSource = "room" | "project";

/**
 * Precedence for a room's daylight control type:
 * room daylight control type if set → otherwise the project daylight control type.
 */
export function officialDaylightControlTypeForRoom(
  settings: Pick<OfficialEnergySettings, "daylightControlType"> | null | undefined,
  room: OfficialRoomEnergyLike
): { daylightControlType: OfficialDaylightControlType; source: OfficialRoomDaylightControlTypeSource } {
  const roomType = officialRoomDaylightControlType(room);
  if (roomType != null) return { daylightControlType: roomType, source: "room" };
  return { daylightControlType: parseOfficialDaylightControlType(settings?.daylightControlType), source: "project" };
}

export type OfficialDaylightControlTypeScopeSummary = {
  /** True when at least one room in the scope stores a room daylight control type. */
  hasRoomOverride: boolean;
  /** True when the rooms in the scope do not all use the same daylight control type. */
  differs: boolean;
  /** Control type shared by every room in the scope; null when they differ or there are no rooms. */
  sharedDaylightControlType: OfficialDaylightControlType | null;
};

/**
 * Daylight control type across the rooms of a storey or project, for display.
 * Each room's type follows the room → project precedence.
 */
export function officialDaylightControlTypeScopeSummary(
  settings: Pick<OfficialEnergySettings, "daylightControlType"> | null | undefined,
  rooms: readonly (OfficialRoomEnergyLike & object)[]
): OfficialDaylightControlTypeScopeSummary {
  const hasRoomOverride = officialRoomsHaveDaylightControlTypeOverride(rooms);
  const types = new Set<OfficialDaylightControlType>();
  let shared: OfficialDaylightControlType | null = null;
  for (const room of rooms) {
    const t = officialDaylightControlTypeForRoom(settings, room).daylightControlType;
    types.add(t);
    shared = t;
  }
  const differs = types.size > 1;
  return {
    hasRoomOverride,
    differs,
    sharedDaylightControlType: differs ? null : shared,
  };
}

function daylightControlTypeReportLabel(type: OfficialDaylightControlType, lang: ReportLang | undefined): string {
  const label = lang === "zh" ? officialDaylightControlTypeLabelZh(type) : officialDaylightControlTypeLabelEn(type);
  return `${label} (FDC ${officialDaylightControlFactor(type).toFixed(2)})`;
}

/**
 * Full PDF daylight control type text for one room when automatic dimming is on.
 * When the room stores its own daylight control type, the text names the room
 * control type and its FDC (and the project type it replaces). Otherwise the
 * project text is returned unchanged.
 */
export function officialDaylightControlTypeRoomReportText(
  settings: OfficialEnergySettings,
  room: OfficialRoomEnergyLike,
  lang: ReportLang | undefined
): string {
  const roomType = officialRoomDaylightControlType(room);
  if (roomType == null) return officialDaylightControlTypeReportText(settings, lang);
  const projectType = parseOfficialDaylightControlType(settings?.daylightControlType);
  const own = daylightControlTypeReportLabel(roomType, lang);
  if (lang === "zh") {
    return `${own}（房間日光控制類型；專案日光控制類型 ${daylightControlTypeReportLabel(projectType, lang)} 不適用於本房間）`;
  }
  return `${own} (room daylight control type; project daylight control type ${daylightControlTypeReportLabel(projectType, lang)} does not apply to this room)`;
}

/**
 * Full PDF daylight control type text for a storey or the project when automatic
 * dimming is on. When no room in the scope stores a room daylight control type, the
 * project text is returned unchanged. When rooms use different control types, the
 * text says the daylight control type differs by room; when every room uses the
 * same room control type, that type and its FDC are shown.
 */
export function officialDaylightControlTypeScopeReportText(
  settings: OfficialEnergySettings,
  rooms: readonly (OfficialRoomEnergyLike & object)[],
  lang: ReportLang | undefined
): string {
  const summary = officialDaylightControlTypeScopeSummary(settings, rooms);
  if (!summary.hasRoomOverride) return officialDaylightControlTypeReportText(settings, lang);
  if (summary.differs || summary.sharedDaylightControlType == null) {
    return lang === "zh"
      ? "按房間不同（見各房間結果）；合計能耗為各房間能耗"
      : "daylight control type differs by room (see the room results); the total energy is the sum of the room energies";
  }
  const own = daylightControlTypeReportLabel(summary.sharedDaylightControlType, lang);
  return lang === "zh"
    ? `${own}（房間日光控制類型，各房間相同）`
    : `${own} (room daylight control type, same for every room)`;
}

/**
 * Optional stored room occupancy control type from room.energy.occupancyControlType,
 * or null when the room has no override (use the project occupancy control type).
 * Unlike the project setting, a missing or unrecognised room value is "not set",
 * never the default control type.
 */
export function officialRoomOccupancyControlType(
  room: OfficialRoomEnergyLike
): OfficialOccupancyControlType | null {
  const energy = room?.energy;
  if (!energy || typeof energy !== "object") return null;
  const raw = energy.occupancyControlType as unknown;
  if (typeof raw !== "string") return null;
  const v = raw.trim();
  return (OFFICIAL_OCCUPANCY_CONTROL_TYPES as readonly string[]).includes(v)
    ? (v as OfficialOccupancyControlType)
    : null;
}

/** Store a room occupancy control type on the room, or remove it when null ("Use project"). */
export function officialRoomWithOccupancyControlType<
  T extends { energy?: OfficialRoomEnergyOverrides },
>(room: T, occupancyControlType: OfficialOccupancyControlType | string | null): T {
  const next =
    occupancyControlType == null
      ? null
      : officialRoomOccupancyControlType({
          energy: { occupancyControlType: occupancyControlType as OfficialOccupancyControlType },
        });
  const { energy: oldEnergy, ...rest } = room;
  const { occupancyControlType: _old, ...energyRest } = oldEnergy ?? {};
  void _old;
  if (next == null) {
    if (Object.keys(energyRest).length === 0) return rest as T;
    return { ...(rest as T), energy: energyRest };
  }
  return { ...(rest as T), energy: { ...energyRest, occupancyControlType: next } };
}

/** True when any of the rooms stores a room occupancy control type override. */
export function officialRoomsHaveOccupancyControlTypeOverride(
  rooms: readonly OfficialRoomEnergyLike[] | null | undefined
): boolean {
  return !!rooms && rooms.some((room) => officialRoomOccupancyControlType(room) != null);
}

export type OfficialRoomOccupancyControlTypeSource = "room" | "project";

/**
 * Precedence for a room's occupancy control type:
 * room occupancy control type if set → otherwise the project occupancy control type.
 */
export function officialOccupancyControlTypeForRoom(
  settings: Pick<OfficialEnergySettings, "occupancyControlType"> | null | undefined,
  room: OfficialRoomEnergyLike
): { occupancyControlType: OfficialOccupancyControlType; source: OfficialRoomOccupancyControlTypeSource } {
  const roomType = officialRoomOccupancyControlType(room);
  if (roomType != null) return { occupancyControlType: roomType, source: "room" };
  return { occupancyControlType: parseOfficialOccupancyControlType(settings?.occupancyControlType), source: "project" };
}

/**
 * Project energy settings as they apply to one room's annual operating hours.
 * Without a room hours override the settings are returned unchanged. With one:
 * - the annual operating hours become the room hours;
 * - when the day/night split is in use (including whenever automatic daylight
 *   dimming is on), the room keeps the project's daytime share:
 *   tD_room = room hours × project tD / project annual hours, tN_room = room hours − tD_room.
 *   When the project annual hours are 0 the share is undefined; the documented
 *   default daytime share (90 %) is used instead.
 * - when the split is not in use, any stored split is dropped so the annual hours
 *   are exactly the room hours.
 */
export function officialEnergySettingsForRoomHours(
  settings: OfficialEnergySettings,
  room: OfficialRoomEnergyLike
): OfficialEnergySettings {
  const roomHours = officialRoomAnnualOperatingHours(room);
  const roomSplit = officialRoomStoredHoursSplit(room);
  if (roomHours == null && roomSplit == null) return settings;
  if (roomHours == null) {
    // Room day/night split only: applies only when the project day/night split is in use.
    const energy = officialNormalizeEnergySettings(settings);
    const split = officialOperatingHoursSplit(energy);
    if (!split.inUse) return settings;
    const eff = officialRoomEffectiveHoursSplit(settings, room)!;
    return {
      ...energy,
      annualOperatingHours: eff.annualOperatingHours,
      daytimeOperatingHours: eff.daytimeOperatingHours,
      nighttimeOperatingHours: eff.nighttimeOperatingHours,
    };
  }
  const energy = officialNormalizeEnergySettings(settings);
  const split = officialOperatingHoursSplit(energy);
  if (!split.inUse) {
    return { ...withoutHoursSplit(energy), annualOperatingHours: roomHours };
  }
  if (roomSplit != null) {
    const eff = officialRoomEffectiveHoursSplit(settings, room)!;
    return {
      ...energy,
      annualOperatingHours: roomHours,
      daytimeOperatingHours: eff.daytimeOperatingHours,
      nighttimeOperatingHours: eff.nighttimeOperatingHours,
    };
  }
  const share =
    split.annualOperatingHours > 0
      ? split.daytimeOperatingHours / split.annualOperatingHours
      : DEFAULT_DAYTIME_HOURS_SHARE;
  const tD = roundHours(roomHours * Math.min(1, Math.max(0, share)));
  return {
    ...energy,
    annualOperatingHours: roomHours,
    daytimeOperatingHours: tD,
    nighttimeOperatingHours: roundHours(roomHours - tD),
  };
}

/**
 * Unadjusted operating energy (kWh/a) for one room: installed power × that room's
 * annual operating hours / 1000 (room hours when set, otherwise project hours).
 */
export function officialRoomUnadjustedOperatingEnergyKwh(
  installedPowerW: number,
  room: OfficialRoomEnergyLike,
  settings: OfficialEnergySettings | null | undefined
): number {
  const watts =
    typeof installedPowerW === "number" && Number.isFinite(installedPowerW)
      ? Math.max(0, installedPowerW)
      : 0;
  if (!(watts > 0)) return 0;
  const hours = officialEnergySettingsForRoomHours(
    officialNormalizeEnergySettings(settings),
    room
  ).annualOperatingHours;
  return (watts * clampAnnualOperatingHours(hours)) / 1000;
}


/**
 * Project energy settings as they apply to one room: when the room stores its own
 * FA, that FA replaces the project FA (the occupancy control type stays the project
 * setting); when the room stores its own annual operating hours, those hours (and
 * the room day/night split) replace the project hours; when the room stores its own
 * daylight control type, that type replaces the project daylight control type; when
 * the room stores its own occupancy control type, that type replaces the project
 * occupancy control type (the FA precedence is unchanged). Rooms without an
 * override get the settings unchanged.
 */
export function officialEnergySettingsForRoom(
  settings: OfficialEnergySettings,
  room: OfficialRoomEnergyLike
): OfficialEnergySettings {
  const roomFa = officialRoomAbsenceFactor(room);
  const withFa = roomFa == null ? settings : { ...settings, absenceFactor: roomFa };
  const roomControl = officialRoomDaylightControlType(room);
  const withControl =
    roomControl == null ? withFa : { ...withFa, daylightControlType: roomControl };
  const roomOccupancy = officialRoomOccupancyControlType(room);
  const withOccupancy =
    roomOccupancy == null ? withControl : { ...withControl, occupancyControlType: roomOccupancy };
  const withHours = officialEnergySettingsForRoomHours(withOccupancy, room);
  // Room Pci / Pem affect parasitic energy only (not the operating energy factors).
  const pci = officialRoomControlStandbyPowerDensity(room);
  const pem = officialRoomEmergencyChargingPowerDensity(room);
  if (pci == null && pem == null) return withHours;
  return {
    ...(withHours === withOccupancy ? { ...officialNormalizeEnergySettings(withHours) } : withHours),
    ...(pci != null ? { controlStandbyPowerDensity: pci } : {}),
    ...(pem != null ? { emergencyChargingPowerDensity: pem } : {}),
  };
}

/** True when any of the rooms stores a room FA override. */
export function officialRoomsHaveAbsenceFactorOverride(
  rooms: readonly OfficialRoomEnergyLike[] | null | undefined
): boolean {
  return !!rooms && rooms.some((room) => officialRoomAbsenceFactor(room) != null);
}

/**
 * Effective occupancy factor resolution for one room (room FA → project FA →
 * existing Fo logic), with the FA source. Without a room override this is exactly
 * officialResolveOccupancyFactor(settings).
 */
export function officialResolveOccupancyFactorForRoom(
  settings: OfficialOccupancyFactorSettings | null | undefined,
  room: OfficialRoomEnergyLike
): OfficialOccupancyFactorResolution & { absenceFactorSource: OfficialRoomAbsenceFactorSource } {
  const { absenceFactor, source } = officialAbsenceFactorForRoom(settings, room);
  const roomOccupancy = officialRoomOccupancyControlType(room);
  if (roomOccupancy != null) {
    // Room occupancy control type: the room's effective Fo uses it with the same FA
    // precedence (room FA → project FA → user-set Fo logic).
    const r = officialResolveOccupancyFactor({
      ...(settings ?? {}),
      occupancyFactor: clampOfficialEnergyFactor(settings?.occupancyFactor, DEFAULT_OCCUPANCY_FACTOR),
      occupancyControlType: roomOccupancy,
      absenceFactor: absenceFactor ?? undefined,
    });
    return { ...r, absenceFactorSource: source };
  }
  const base = officialResolveOccupancyFactor(settings);
  if (source !== "room") return { ...base, absenceFactorSource: source };
  const r = officialResolveOccupancyFactor({
    occupancyFactor: base.userOccupancyFactor,
    occupancyControlType: base.occupancyControlType,
    absenceFactor: absenceFactor as number,
  });
  return { ...r, absenceFactorSource: "room" };
}

export type OfficialAbsenceFactorScopeSummary = {
  /** True when at least one room in the scope stores a room FA override. */
  hasRoomOverride: boolean;
  /** True when the rooms in the scope do not all use the same FA (including "no FA"). */
  differs: boolean;
  /** The FA shared by every room in the scope; null when none or when it differs. */
  sharedAbsenceFactor: number | null;
  /** Effective Fo shared by every room; null when the effective Fo differs by room. */
  sharedEffectiveOccupancyFactor: number | null;
};

/**
 * Absence factor FA across the rooms of a storey or project, for display.
 * Each room's FA follows the room → project → none precedence.
 */
export function officialAbsenceFactorScopeSummary(
  settings: OfficialOccupancyFactorSettings | null | undefined,
  rooms: readonly (OfficialRoomEnergyLike & object)[]
): OfficialAbsenceFactorScopeSummary {
  const hasRoomOverride = officialRoomsHaveAbsenceFactorOverride(rooms);
  const fas = new Set<string>();
  const fos = new Set<string>();
  let sharedFa: number | null = null;
  let sharedFo: number | null = null;
  for (const room of rooms) {
    const { absenceFactor } = officialAbsenceFactorForRoom(settings, room);
    const fo = officialResolveOccupancyFactorForRoom(settings, room).effectiveOccupancyFactor;
    fas.add(absenceFactor == null ? "none" : absenceFactor.toFixed(6));
    fos.add(fo.toFixed(6));
    sharedFa = absenceFactor;
    sharedFo = fo;
  }
  const differs = fas.size > 1;
  return {
    hasRoomOverride,
    differs,
    sharedAbsenceFactor: differs ? null : sharedFa,
    sharedEffectiveOccupancyFactor: fos.size > 1 ? null : sharedFo,
  };
}

/** Effective Fo for the settings (user-set Fo for manual on/off). */
export function officialEffectiveOccupancyFactor(
  settings: Pick<OfficialEnergySettings, "occupancyFactor" | "occupancyControlType"> | null | undefined
): number {
  return officialResolveOccupancyFactor(settings).effectiveOccupancyFactor;
}

export function officialOccupancyControlType(
  settings: Pick<OfficialEnergySettings, "occupancyControlType"> | null | undefined
): OfficialOccupancyControlType {
  return parseOfficialOccupancyControlType(settings?.occupancyControlType);
}

function formatFoNumber(v: number): string {
  return (Math.round(v * 1000) / 1000).toFixed(2);
}

/**
 * Full PDF text for the occupancy control, e.g.
 * "Manual on/off" or
 * "Automatic presence detection: auto on / auto off (FOC 0.90); user-set Fo 0.80 → effective Fo 0.70 (simplified)".
 */
export function officialOccupancyControlReportText(
  settings: OfficialOccupancyFactorSettings | null | undefined,
  lang: ReportLang | undefined
): string {
  const r = officialResolveOccupancyFactor(settings);
  const label =
    lang === "zh"
      ? officialOccupancyControlTypeLabelZh(r.occupancyControlType)
      : officialOccupancyControlTypeLabelEn(r.occupancyControlType);
  if (r.absenceFactor != null) {
    const foc = `FOC ${r.occupancyControlFactor.toFixed(2)}`;
    const fa = formatFoNumber(r.absenceFactor);
    const eff = formatFoNumber(r.effectiveOccupancyFactor);
    const user = formatFoNumber(r.userOccupancyFactor);
    return lang === "zh"
      ? `${label}（${foc}）；缺席係數 FA ${fa} → 有效 Fo ${eff}（簡化 EN 15193-1 附錄 E 曲線）；使用者 Fo ${user} 已保留，未用於有效 Fo`
      : `${label} (${foc}); absence factor FA ${fa} → effective Fo ${eff} (simplified EN 15193-1 Annex E curve); user-set Fo ${user} kept, not used for the effective Fo`;
  }
  if (!r.automatic) return label;
  const foc = `FOC ${r.occupancyControlFactor.toFixed(2)}`;
  const user = formatFoNumber(r.userOccupancyFactor);
  const eff = formatFoNumber(r.effectiveOccupancyFactor);
  return lang === "zh"
    ? `${label}（${foc}）；使用者 Fo ${user} → 有效 Fo ${eff}（簡化）`
    : `${label} (${foc}); user-set Fo ${user} → effective Fo ${eff} (simplified)`;
}

/**
 * Full PDF occupancy control text for one room. When the room stores its own FA,
 * the text names the room FA and the effective Fo derived from it. Otherwise the
 * project text (officialOccupancyControlReportText) is returned unchanged.
 */
export function officialOccupancyControlRoomReportText(
  settings: OfficialOccupancyFactorSettings | null | undefined,
  room: OfficialRoomEnergyLike,
  lang: ReportLang | undefined
): string {
  const r = officialResolveOccupancyFactorForRoom(settings, room);
  if (r.absenceFactorSource !== "room" || r.absenceFactor == null) {
    return officialOccupancyControlReportText(settings, lang);
  }
  const label =
    lang === "zh"
      ? officialOccupancyControlTypeLabelZh(r.occupancyControlType)
      : officialOccupancyControlTypeLabelEn(r.occupancyControlType);
  const foc = `FOC ${r.occupancyControlFactor.toFixed(2)}`;
  const fa = formatFoNumber(r.absenceFactor);
  const eff = formatFoNumber(r.effectiveOccupancyFactor);
  const user = formatFoNumber(r.userOccupancyFactor);
  const projectFa = officialAbsenceFactor(settings);
  if (lang === "zh") {
    const proj = projectFa != null ? `；專案缺席係數 FA ${formatFoNumber(projectFa)} 不適用於本房間` : "";
    return `${label}（${foc}）；房間缺席係數 FA ${fa} → 有效 Fo ${eff}（簡化 EN 15193-1 附錄 E 曲線）${proj}；使用者 Fo ${user} 已保留，未用於有效 Fo`;
  }
  const proj = projectFa != null ? `; project absence factor FA ${formatFoNumber(projectFa)} does not apply to this room` : "";
  return `${label} (${foc}); room absence factor FA ${fa} → effective Fo ${eff} (simplified EN 15193-1 Annex E curve)${proj}; user-set Fo ${user} kept, not used for the effective Fo`;
}

/**
 * Full PDF occupancy control text for a storey or the project. When no room in the
 * scope stores a room FA override, the project text is returned unchanged. When
 * rooms use different FA values, the text says the absence factor differs by room;
 * when every room uses the same room FA, that FA and its effective Fo are shown.
 */
export function officialOccupancyControlScopeReportText(
  settings: OfficialOccupancyFactorSettings | null | undefined,
  rooms: readonly (OfficialRoomEnergyLike & object)[],
  lang: ReportLang | undefined
): string {
  const base = officialOccupancyControlReportText(settings, lang);
  const summary = officialAbsenceFactorScopeSummary(settings, rooms);
  if (!summary.hasRoomOverride) return base;
  const r = officialResolveOccupancyFactor(settings);
  const label =
    lang === "zh"
      ? officialOccupancyControlTypeLabelZh(r.occupancyControlType)
      : officialOccupancyControlTypeLabelEn(r.occupancyControlType);
  const foc = `FOC ${r.occupancyControlFactor.toFixed(2)}`;
  if (summary.differs) {
    return lang === "zh"
      ? `${label}（${foc}）；缺席係數 FA 按房間不同（見各房間結果）；合計能耗為各房間能耗`
      : `${label} (${foc}); absence factor FA differs by room (see the room results); the total energy is the sum of the room energies`;
  }
  if (summary.sharedAbsenceFactor == null) return base;
  const fa = formatFoNumber(summary.sharedAbsenceFactor);
  const eff =
    summary.sharedEffectiveOccupancyFactor != null
      ? formatFoNumber(summary.sharedEffectiveOccupancyFactor)
      : "—";
  return lang === "zh"
    ? `${label}（${foc}）；房間缺席係數 FA ${fa} → 有效 Fo ${eff}（各房間相同；簡化 EN 15193-1 附錄 E 曲線）`
    : `${label} (${foc}); room absence factor FA ${fa} → effective Fo ${eff} (same for every room; simplified EN 15193-1 Annex E curve)`;
}

export type OfficialOccupancyControlTypeScopeSummary = {
  /** True when at least one room in the scope stores a room occupancy control type. */
  hasRoomOverride: boolean;
  /** True when the rooms in the scope do not all use the same occupancy control type. */
  differs: boolean;
  /** Control type shared by every room in the scope; null when they differ or there are no rooms. */
  sharedOccupancyControlType: OfficialOccupancyControlType | null;
  /** Effective Fo shared by every room; null when the effective Fo differs by room or there are no rooms. */
  sharedEffectiveOccupancyFactor: number | null;
};

/**
 * Occupancy control type across the rooms of a storey or project, for display.
 * Each room's type follows the room → project precedence; each room's effective Fo
 * uses that type with the FA precedence (room FA → project FA → user-set Fo logic).
 */
export function officialOccupancyControlTypeScopeSummary(
  settings: OfficialOccupancyFactorSettings | null | undefined,
  rooms: readonly (OfficialRoomEnergyLike & object)[]
): OfficialOccupancyControlTypeScopeSummary {
  const hasRoomOverride = officialRoomsHaveOccupancyControlTypeOverride(rooms);
  const types = new Set<OfficialOccupancyControlType>();
  const fos = new Set<string>();
  let shared: OfficialOccupancyControlType | null = null;
  let sharedFo: number | null = null;
  for (const room of rooms) {
    const t = officialOccupancyControlTypeForRoom(settings, room).occupancyControlType;
    const fo = officialResolveOccupancyFactorForRoom(settings, room).effectiveOccupancyFactor;
    types.add(t);
    fos.add(fo.toFixed(6));
    shared = t;
    sharedFo = fo;
  }
  const differs = types.size > 1;
  return {
    hasRoomOverride,
    differs,
    sharedOccupancyControlType: differs ? null : shared,
    sharedEffectiveOccupancyFactor: fos.size > 1 ? null : sharedFo,
  };
}

function occupancyControlTypeReportLabel(type: OfficialOccupancyControlType, lang: ReportLang | undefined): string {
  const label = lang === "zh" ? officialOccupancyControlTypeLabelZh(type) : officialOccupancyControlTypeLabelEn(type);
  return `${label}${lang === "zh" ? "（" : " ("}FOC ${officialOccupancyControlFactor(type).toFixed(2)}${lang === "zh" ? "）" : ")"}`;
}

/**
 * Full PDF occupancy control text for one room. When the room stores its own
 * occupancy control type, the text names the room control type, its FOC, the
 * project type it replaces, and the room's effective Fo (with the room or project
 * FA when one applies). Otherwise the existing room text (room FA or project
 * text) is returned unchanged.
 */
export function officialOccupancyControlTypeRoomReportText(
  settings: OfficialOccupancyFactorSettings | null | undefined,
  room: OfficialRoomEnergyLike,
  lang: ReportLang | undefined
): string {
  const roomType = officialRoomOccupancyControlType(room);
  if (roomType == null) return officialOccupancyControlRoomReportText(settings, room, lang);
  const r = officialResolveOccupancyFactorForRoom(settings, room);
  const projectType = parseOfficialOccupancyControlType(settings?.occupancyControlType);
  const own = occupancyControlTypeReportLabel(roomType, lang);
  const project = occupancyControlTypeReportLabel(projectType, lang);
  const eff = formatFoNumber(r.effectiveOccupancyFactor);
  const user = formatFoNumber(r.userOccupancyFactor);
  const zh = lang === "zh";
  const head = zh
    ? `${own}（房間在室控制類型；專案在室控制類型 ${project} 不適用於本房間）`
    : `${own} (room occupancy control type; project occupancy control type ${project} does not apply to this room)`;
  if (r.absenceFactor != null) {
    const fa = formatFoNumber(r.absenceFactor);
    const faName =
      r.absenceFactorSource === "room"
        ? zh ? "房間缺席係數 FA" : "room absence factor FA"
        : zh ? "專案缺席係數 FA" : "project absence factor FA";
    return zh
      ? `${head}；${faName} ${fa} → 有效 Fo ${eff}（簡化 EN 15193-1 附錄 E 曲線）；使用者 Fo ${user} 已保留，未用於有效 Fo`
      : `${head}; ${faName} ${fa} → effective Fo ${eff} (simplified EN 15193-1 Annex E curve); user-set Fo ${user} kept, not used for the effective Fo`;
  }
  if (!r.automatic) {
    return zh
      ? `${head}；有效 Fo ${eff}＝使用者 Fo`
      : `${head}; effective Fo ${eff} = user-set Fo`;
  }
  return zh
    ? `${head}；使用者 Fo ${user} → 有效 Fo ${eff}（簡化）`
    : `${head}; user-set Fo ${user} → effective Fo ${eff} (simplified)`;
}

/**
 * Full PDF occupancy control text for a storey or the project. When no room in the
 * scope stores a room occupancy control type, the existing scope text (room FA or
 * project text) is returned unchanged. When rooms use different occupancy control
 * types, the text says the occupancy control type differs by room; when every room
 * uses the same control type, that type, its FOC and the shared effective Fo (when
 * the effective Fo is the same for every room) are shown.
 */
export function officialOccupancyControlTypeScopeReportText(
  settings: OfficialOccupancyFactorSettings | null | undefined,
  rooms: readonly (OfficialRoomEnergyLike & object)[],
  lang: ReportLang | undefined
): string {
  const summary = officialOccupancyControlTypeScopeSummary(settings, rooms);
  if (!summary.hasRoomOverride) return officialOccupancyControlScopeReportText(settings, rooms, lang);
  const zh = lang === "zh";
  const faSummary = officialAbsenceFactorScopeSummary(settings, rooms);
  if (summary.differs || summary.sharedOccupancyControlType == null) {
    const faNote = faSummary.hasRoomOverride
      ? zh ? "；缺席係數 FA 見各房間結果" : "; see the room results for the absence factor FA"
      : "";
    return zh
      ? `按房間不同（見各房間結果）${faNote}；合計能耗為各房間能耗`
      : `occupancy control type differs by room (see the room results)${faNote}; the total energy is the sum of the room energies`;
  }
  const own = occupancyControlTypeReportLabel(summary.sharedOccupancyControlType, lang);
  const same = zh ? "房間在室控制類型" : "room occupancy control type";
  if (faSummary.hasRoomOverride && faSummary.differs) {
    return zh
      ? `${own}（${same}）；缺席係數 FA 按房間不同（見各房間結果）；合計能耗為各房間能耗`
      : `${own} (${same}); absence factor FA differs by room (see the room results); the total energy is the sum of the room energies`;
  }
  const eff =
    summary.sharedEffectiveOccupancyFactor != null
      ? formatFoNumber(summary.sharedEffectiveOccupancyFactor)
      : null;
  const fa =
    faSummary.hasRoomOverride && faSummary.sharedAbsenceFactor != null
      ? faSummary.sharedAbsenceFactor
      : officialAbsenceFactor(settings);
  if (eff == null) {
    return zh
      ? `${own}（${same}）；有效 Fo 按房間不同（見各房間結果）`
      : `${own} (${same}); effective Fo differs by room (see the room results)`;
  }
  if (fa != null) {
    const faName = faSummary.hasRoomOverride
      ? zh ? "房間缺席係數 FA" : "room absence factor FA"
      : zh ? "缺席係數 FA" : "absence factor FA";
    return zh
      ? `${own}（${same}）；${faName} ${formatFoNumber(fa)} → 有效 Fo ${eff}（各房間相同）`
      : `${own} (${same}); ${faName} ${formatFoNumber(fa)} → effective Fo ${eff} (same for every room)`;
  }
  return zh
    ? `${own}（${same}）；有效 Fo ${eff}（各房間相同）`
    : `${own} (${same}); effective Fo ${eff} (same for every room)`;
}

export type OfficialOperatingHoursScopeSummary = {
  /** True when at least one room in the scope stores a room annual hours override. */
  hasRoomOverride: boolean;
  /** True when the rooms in the scope do not all use the same annual operating hours. */
  differs: boolean;
  /** Annual hours shared by every room in the scope; null when they differ or there are no rooms. */
  sharedAnnualOperatingHours: number | null;
};

/**
 * Annual operating hours across the rooms of a storey or project, for display.
 * Each room uses its own room hours when set, otherwise the project annual hours.
 */
export function officialOperatingHoursScopeSummary(
  settings: OfficialEnergySettings,
  rooms: readonly (OfficialRoomEnergyLike & object)[]
): OfficialOperatingHoursScopeSummary {
  const projectHours = officialNormalizeEnergySettings(settings).annualOperatingHours;
  const hasRoomOverride = officialRoomsHaveAnnualOperatingHoursOverride(rooms);
  const hours = new Set<string>();
  let shared: number | null = null;
  for (const room of rooms) {
    const h = officialRoomAnnualOperatingHours(room) ?? projectHours;
    hours.add(h.toFixed(3));
    shared = h;
  }
  const differs = hours.size > 1;
  return {
    hasRoomOverride,
    differs,
    sharedAnnualOperatingHours: differs ? null : shared,
  };
}

/**
 * Full PDF annual operating hours text for one room. When the room stores its own
 * hours, the text names the room hours (and the project hours it replaces).
 * Otherwise null (the room line stays as before).
 */
export function officialRoomOperatingHoursReportText(
  settings: OfficialEnergySettings,
  room: OfficialRoomEnergyLike,
  lang: ReportLang | undefined
): string | null {
  const roomHours = officialRoomAnnualOperatingHours(room);
  if (roomHours == null) return null;
  const projectHours = officialNormalizeEnergySettings(settings).annualOperatingHours;
  const h = formatOfficialOperatingHours(roomHours);
  const p = formatOfficialOperatingHours(projectHours);
  return lang === "zh"
    ? `${h} 小時／年（房間年運行時數；專案年運行時數 ${p} 小時／年 不適用於本房間）`
    : `${h} h/a (room annual operating hours; project annual operating hours ${p} h/a do not apply to this room)`;
}

/**
 * Full PDF annual operating hours note for a storey or the project when rooms use
 * different annual operating hours; otherwise null (lines stay as before).
 */
export function officialOperatingHoursScopeReportText(
  settings: OfficialEnergySettings,
  rooms: readonly (OfficialRoomEnergyLike & object)[],
  lang: ReportLang | undefined
): string | null {
  const summary = officialOperatingHoursScopeSummary(settings, rooms);
  if (!summary.hasRoomOverride) return null;
  if (summary.differs) {
    return lang === "zh"
      ? "按房間不同（見各房間結果）；合計能耗為各房間能耗"
      : "operating hours differ by room (see the room results); the total energy is the sum of the room energies";
  }
  if (summary.sharedAnnualOperatingHours == null) return null;
  const h = formatOfficialOperatingHours(summary.sharedAnnualOperatingHours);
  return lang === "zh"
    ? `${h} 小時／年（房間年運行時數，各房間相同）`
    : `${h} h/a (room annual operating hours, same for every room)`;
}

/**
 * Constant illuminance control choices for the effective constant-illuminance
 * factor Fc, in UI order:
 * - "none": off (default) → effective Fc = user-set Fc exactly.
 * - "constant-illuminance": on → effective Fc derived per room from the room's
 *   maintenance factor with the simplified relation Fc = (1 + MF) / 2.
 * Simplified, not a full EN 15193 constant-illuminance model.
 */
export const OFFICIAL_CONSTANT_ILLUMINANCE_CONTROLS: readonly OfficialConstantIlluminanceControl[] = [
  "none",
  "constant-illuminance",
];

/** Official default constant illuminance control: none / off (user-set Fc kept exactly). */
export const DEFAULT_CONSTANT_ILLUMINANCE_CONTROL: OfficialConstantIlluminanceControl = "none";

export function parseOfficialConstantIlluminanceControl(
  raw: unknown
): OfficialConstantIlluminanceControl {
  if (typeof raw === "string") {
    const v = raw.trim();
    if ((OFFICIAL_CONSTANT_ILLUMINANCE_CONTROLS as readonly string[]).includes(v)) {
      return v as OfficialConstantIlluminanceControl;
    }
  }
  return DEFAULT_CONSTANT_ILLUMINANCE_CONTROL;
}

export function officialConstantIlluminanceControl(
  settings: Pick<OfficialEnergySettings, "constantIlluminanceControl"> | null | undefined
): OfficialConstantIlluminanceControl {
  return parseOfficialConstantIlluminanceControl(settings?.constantIlluminanceControl);
}

/** True when constant illuminance control is on. */
export function officialConstantIlluminanceControlOn(
  settings: Pick<OfficialEnergySettings, "constantIlluminanceControl"> | null | undefined
): boolean {
  return officialConstantIlluminanceControl(settings) === "constant-illuminance";
}

/** Bilingual label "English / 中文" for a constant illuminance control choice. */
export function officialConstantIlluminanceControlLabel(control: unknown): string {
  return parseOfficialConstantIlluminanceControl(control) === "constant-illuminance"
    ? "Constant illuminance control / 恆照度控制"
    : "None (off) / 無（關閉）";
}

/** English label for a constant illuminance control choice (Full PDF). */
export function officialConstantIlluminanceControlLabelEn(control: unknown): string {
  return parseOfficialConstantIlluminanceControl(control) === "constant-illuminance"
    ? "Constant illuminance control"
    : "None (off)";
}

/** Chinese label for a constant illuminance control choice (Full PDF). */
export function officialConstantIlluminanceControlLabelZh(control: unknown): string {
  return parseOfficialConstantIlluminanceControl(control) === "constant-illuminance"
    ? "恆照度控制"
    : "無（關閉）";
}

/**
 * Room maintenance factor used by constant illuminance control, from the official
 * MF resolution (CIE 97 breakdown when active, otherwise the stored overall MF).
 * Null when the room stores no usable MF (the official resolution would fall back
 * to its built-in default, which is not used here, so no saving is invented).
 */
export function officialUsableRoomMaintenanceFactor(
  room: Pick<RoomV2, "calc"> | null | undefined
): number | null {
  const calc = room?.calc;
  if (!calc) return null;
  const resolved = resolveMaintenanceFactor({
    maintenanceFactor: calc.maintenanceFactor,
    mfBreakdown: calc.mfBreakdown,
  });
  if (resolved.source === "default") return null;
  if (!Number.isFinite(resolved.mf) || resolved.mf <= 0) return null;
  return resolved.mf;
}

export type OfficialConstantIlluminanceSource =
  /** Control off: user-set Fc. */
  | "user"
  /** Control on and room MF usable: Fc = (1 + MF) / 2. */
  | "constant-illuminance"
  /** Control on but the room has no usable MF: user-set Fc kept. */
  | "user-fallback-no-mf";

export type OfficialConstantIlluminanceResolution = {
  /** Effective Fc used for annual energy and simplified LENI. */
  effectiveConstantIlluminanceFactor: number;
  /** User-set Fc from scene.energy (never overwritten by the control). */
  userConstantIlluminanceFactor: number;
  constantIlluminanceControl: OfficialConstantIlluminanceControl;
  /** Room MF used for the derivation; null when not derived. */
  maintenanceFactor: number | null;
  source: OfficialConstantIlluminanceSource;
};

/**
 * Simplified constant-illuminance factor: Fc = (1 + MF) / 2, clamped to 0–1.
 * (EN 15193-style relation between the maintenance factor and Fc.)
 */
export function officialConstantIlluminanceFactorFromMaintenanceFactor(mf: number): number {
  return clampOfficialEnergyFactor(
    Math.round(((1 + mf) / 2) * 1e6) / 1e6,
    DEFAULT_CONSTANT_ILLUMINANCE_FACTOR
  );
}

/**
 * Effective Fc for one room.
 * - Control none / off (default): effective Fc = user-set Fc exactly.
 * - Control on: Fc = (1 + MF) / 2 from the room's usable MF, clamped to 0–1.
 * - Control on, room without a usable MF: user-set Fc kept (no invented saving).
 * Simplified; not a full EN 15193 constant-illuminance / dimming-curve model.
 */
export function officialResolveConstantIlluminanceForRoom(
  settings:
    | Pick<OfficialEnergySettings, "constantIlluminanceFactor" | "constantIlluminanceControl">
    | null
    | undefined,
  room: (Pick<RoomV2, "calc"> & { energy?: OfficialRoomEnergyOverrides | null }) | null | undefined
): OfficialConstantIlluminanceResolution {
  const userFc = clampOfficialEnergyFactor(
    settings?.constantIlluminanceFactor,
    DEFAULT_CONSTANT_ILLUMINANCE_FACTOR
  );
  // Room constant illuminance control if set, otherwise the project choice.
  const control = officialConstantIlluminanceControlForRoom(settings, room).constantIlluminanceControl;
  if (control !== "constant-illuminance") {
    return {
      effectiveConstantIlluminanceFactor: userFc,
      userConstantIlluminanceFactor: userFc,
      constantIlluminanceControl: control,
      maintenanceFactor: null,
      source: "user",
    };
  }
  const mf = officialUsableRoomMaintenanceFactor(room);
  if (mf == null) {
    return {
      effectiveConstantIlluminanceFactor: userFc,
      userConstantIlluminanceFactor: userFc,
      constantIlluminanceControl: control,
      maintenanceFactor: null,
      source: "user-fallback-no-mf",
    };
  }
  return {
    effectiveConstantIlluminanceFactor: officialConstantIlluminanceFactorFromMaintenanceFactor(mf),
    userConstantIlluminanceFactor: userFc,
    constantIlluminanceControl: control,
    maintenanceFactor: mf,
    source: "constant-illuminance",
  };
}

/** Effective Fc for one room (user-set Fc when the control is off). */
export function officialEffectiveConstantIlluminanceFactorForRoom(
  settings:
    | Pick<OfficialEnergySettings, "constantIlluminanceFactor" | "constantIlluminanceControl">
    | null
    | undefined,
  room: (Pick<RoomV2, "calc"> & { energy?: OfficialRoomEnergyOverrides | null }) | null | undefined
): number {
  return officialResolveConstantIlluminanceForRoom(settings, room)
    .effectiveConstantIlluminanceFactor;
}

export type OfficialConstantIlluminanceRoomsResolution = {
  /** Power-weighted effective Fc across the calculated rooms. */
  effectiveConstantIlluminanceFactor: number;
  userConstantIlluminanceFactor: number;
  constantIlluminanceControl: OfficialConstantIlluminanceControl;
  /** True when the control is on. */
  on: boolean;
  /** Calculated rooms whose Fc was derived from MF. */
  derivedRooms: number;
  /** Calculated rooms without a usable MF (user-set Fc kept). */
  fallbackRooms: number;
};

/**
 * Power-weighted effective Fc across calculated rooms (one storey when storeyId is
 * given). Control off → user-set Fc. Control on with no calculated rooms → user-set Fc.
 */
export function officialEffectiveConstantIlluminanceFactorForRooms(
  rooms: RoomV2[],
  results: ResultsV2,
  settings: OfficialEnergySettings,
  options?: { storeyId?: string }
): OfficialConstantIlluminanceRoomsResolution {
  const energy = officialNormalizeEnergySettings(settings);
  const userFc = energy.constantIlluminanceFactor;
  const control = officialConstantIlluminanceControl(energy);
  const base = {
    userConstantIlluminanceFactor: userFc,
    constantIlluminanceControl: control,
  };
  const roomOverride = officialRoomsHaveConstantIlluminanceControlOverride(rooms);
  const scope = roomOverride ? rooms.filter((room) => !(options?.storeyId && room.storeyId !== options.storeyId)) : [];
  const anyRoomOn = scope.some(
    (room) =>
      officialConstantIlluminanceControlForRoom(energy, room).constantIlluminanceControl ===
      "constant-illuminance"
  );
  if (roomOverride ? !anyRoomOn : control !== "constant-illuminance") {
    return { ...base, effectiveConstantIlluminanceFactor: userFc, on: false, derivedRooms: 0, fallbackRooms: 0 };
  }
  let wattsSum = 0;
  let weighted = 0;
  let count = 0;
  let plainSum = 0;
  let derivedRooms = 0;
  let fallbackRooms = 0;
  for (const room of rooms) {
    if (options?.storeyId && room.storeyId !== options.storeyId) continue;
    const calc = results.byRoomId[room.id];
    if (!calc) continue;
    const r = officialResolveConstantIlluminanceForRoom(energy, room);
    if (r.source === "constant-illuminance") derivedRooms += 1;
    else if (r.source === "user-fallback-no-mf") fallbackRooms += 1;
    count += 1;
    plainSum += r.effectiveConstantIlluminanceFactor;
    const watts =
      typeof calc.summary.totalWatts === "number" && Number.isFinite(calc.summary.totalWatts)
        ? Math.max(0, calc.summary.totalWatts)
        : 0;
    if (watts > 0) {
      wattsSum += watts;
      weighted += watts * r.effectiveConstantIlluminanceFactor;
    }
  }
  const fc =
    wattsSum > 0 ? weighted / wattsSum : count > 0 ? plainSum / count : userFc;
  return {
    ...base,
    effectiveConstantIlluminanceFactor: clampOfficialEnergyFactor(
      Math.round(fc * 1e6) / 1e6,
      DEFAULT_CONSTANT_ILLUMINANCE_FACTOR
    ),
    on: true,
    derivedRooms,
    fallbackRooms,
  };
}

function formatFcNumber(v: number): string {
  return (Math.round(v * 1000) / 1000).toFixed(2);
}

/**
 * Full PDF text for constant illuminance control of one room, e.g.
 * "None (off)" or
 * "Constant illuminance control (simplified Fc = (1 + MF) / 2): MF 0.80 → effective Fc 0.90"
 * or "Constant illuminance control: no usable maintenance factor — user-set Fc 1.00 kept".
 */
export function officialConstantIlluminanceRoomReportText(
  settings: OfficialEnergySettings,
  room: (Pick<RoomV2, "calc"> & { energy?: OfficialRoomEnergyOverrides | null }) | null | undefined,
  lang: ReportLang | undefined
): string {
  const r = officialResolveConstantIlluminanceForRoom(settings, room);
  const zh = lang === "zh";
  const label = zh
    ? officialConstantIlluminanceControlLabelZh(r.constantIlluminanceControl)
    : officialConstantIlluminanceControlLabelEn(r.constantIlluminanceControl);
  if (r.source === "user") return label;
  if (r.source === "user-fallback-no-mf") {
    const user = formatFcNumber(r.userConstantIlluminanceFactor);
    return zh
      ? `${label}：沒有可用的維護係數 — 沿用使用者 Fc ${user}`
      : `${label}: no usable maintenance factor — user-set Fc ${user} kept`;
  }
  const mf = (r.maintenanceFactor ?? 0).toFixed(2);
  const eff = formatFcNumber(r.effectiveConstantIlluminanceFactor);
  return zh
    ? `${label}（簡化 Fc＝（1＋MF）÷2）：MF ${mf} → 有效 Fc ${eff}`
    : `${label} (simplified Fc = (1 + MF) / 2): MF ${mf} → effective Fc ${eff}`;
}

/**
 * Full PDF text for constant illuminance control at project level, e.g.
 * "Constant illuminance control (simplified Fc = (1 + MF) / 2 per room); user-set Fc 1.00;
 *  effective Fc 0.90 (power-weighted)".
 */
export function officialConstantIlluminanceProjectReportText(
  rooms: RoomV2[],
  results: ResultsV2,
  settings: OfficialEnergySettings,
  lang: ReportLang | undefined
): string {
  if (officialRoomsHaveConstantIlluminanceControlOverride(rooms)) {
    return officialConstantIlluminanceControlScopeReportText(settings, rooms, results, lang);
  }
  const r = officialEffectiveConstantIlluminanceFactorForRooms(rooms, results, settings);
  const zh = lang === "zh";
  const label = zh
    ? officialConstantIlluminanceControlLabelZh(r.constantIlluminanceControl)
    : officialConstantIlluminanceControlLabelEn(r.constantIlluminanceControl);
  if (!r.on) return label;
  const user = formatFcNumber(r.userConstantIlluminanceFactor);
  const eff = formatFcNumber(r.effectiveConstantIlluminanceFactor);
  const fb =
    r.fallbackRooms > 0
      ? zh
        ? `；${r.fallbackRooms} 個房間沒有可用的維護係數，沿用使用者 Fc`
        : `; ${r.fallbackRooms} room(s) without a usable maintenance factor keep the user-set Fc`
      : "";
  return zh
    ? `${label}（每房簡化 Fc＝（1＋MF）÷2）；使用者 Fc ${user}；有效 Fc ${eff}（按功率加權）${fb}`
    : `${label} (simplified Fc = (1 + MF) / 2 per room); user-set Fc ${user}; effective Fc ${eff} (power-weighted)${fb}`;
}

/**
 * Optional stored room constant illuminance control from
 * room.energy.constantIlluminanceControl, or null when the room has no override
 * (use the project constant illuminance control). A missing or unrecognised room
 * value is "not set", never the default "none".
 */
export function officialRoomConstantIlluminanceControl(
  room: OfficialRoomEnergyLike
): OfficialConstantIlluminanceControl | null {
  const energy = room?.energy;
  if (!energy || typeof energy !== "object") return null;
  const raw = energy.constantIlluminanceControl as unknown;
  if (typeof raw !== "string") return null;
  const v = raw.trim();
  return (OFFICIAL_CONSTANT_ILLUMINANCE_CONTROLS as readonly string[]).includes(v)
    ? (v as OfficialConstantIlluminanceControl)
    : null;
}

/** Store a room constant illuminance control on the room, or remove it when null ("Use project"). */
export function officialRoomWithConstantIlluminanceControl<
  T extends { energy?: OfficialRoomEnergyOverrides },
>(room: T, constantIlluminanceControl: OfficialConstantIlluminanceControl | string | null): T {
  const next =
    constantIlluminanceControl == null
      ? null
      : officialRoomConstantIlluminanceControl({
          energy: {
            constantIlluminanceControl: constantIlluminanceControl as OfficialConstantIlluminanceControl,
          },
        });
  const { energy: oldEnergy, ...rest } = room;
  const { constantIlluminanceControl: _old, ...energyRest } = oldEnergy ?? {};
  void _old;
  if (next == null) {
    if (Object.keys(energyRest).length === 0) return rest as T;
    return { ...(rest as T), energy: energyRest };
  }
  return { ...(rest as T), energy: { ...energyRest, constantIlluminanceControl: next } };
}

/**
 * Optional stored room daylight dependency factor Fd (0–1) from
 * room.energy.daylightDependencyFactor, or null when the room has no override
 * ("Use project"). A missing, blank, or non-numeric room value is "not set".
 */
export function officialRoomDaylightDependencyFactor(room: OfficialRoomEnergyLike): number | null {
  const energy = room?.energy;
  if (!energy || typeof energy !== "object") return null;
  const raw = energy.daylightDependencyFactor as unknown;
  if (raw === undefined || raw === null) return null;
  if (typeof raw === "string" && raw.trim() === "") return null;
  if (typeof raw !== "number" && typeof raw !== "string") return null;
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n)) return null;
  return clampOfficialEnergyFactor(n, DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR);
}

/**
 * Optional room Fd field parse for the editor: blank / in-progress sign → null
 * (not set, clears the room Fd); typed negatives → 0; otherwise clamp 0–1.
 * Non-numeric text → null (not set).
 */
export function parseOfficialRoomDaylightDependencyFactorInput(raw: unknown): number | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed === "" || trimmed === "-" || trimmed === "+") return null;
    if (/^-/.test(trimmed)) return MIN_ENERGY_FACTOR;
    if (!Number.isFinite(Number(trimmed))) return null;
  }
  if (typeof raw === "number" && Number.isFinite(raw) && raw < 0) return MIN_ENERGY_FACTOR;
  return officialRoomDaylightDependencyFactor({ energy: { daylightDependencyFactor: raw as number } });
}

/** Store a room Fd override (clamped 0–1) on the room, or remove it when null ("Use project"). */
export function officialRoomWithDaylightDependencyFactor<
  T extends { energy?: OfficialRoomEnergyOverrides },
>(room: T, daylightDependencyFactor: number | null): T {
  const next =
    daylightDependencyFactor == null
      ? null
      : officialRoomDaylightDependencyFactor({ energy: { daylightDependencyFactor } });
  const { energy: oldEnergy, ...rest } = room;
  const { daylightDependencyFactor: _old, ...energyRest } = oldEnergy ?? {};
  void _old;
  if (next == null) {
    if (Object.keys(energyRest).length === 0) return rest as T;
    return { ...(rest as T), energy: energyRest };
  }
  return { ...(rest as T), energy: { ...energyRest, daylightDependencyFactor: next } };
}

/** True when any of the rooms stores a room daylight dependency factor Fd override. */
export function officialRoomsHaveDaylightDependencyFactorOverride(
  rooms: readonly OfficialRoomEnergyLike[] | null | undefined
): boolean {
  return !!rooms && rooms.some((room) => officialRoomDaylightDependencyFactor(room) != null);
}

export type OfficialRoomDaylightDependencyFactorSource =
  /** Automatic dimming off: the room Fd is used. */
  | "room"
  /** Automatic dimming off: no room Fd, the project Fd is used. */
  | "project"
  /** Automatic dimming on, daylight calculated: derived Fd; the room Fd is not used. */
  | "derived"
  /** Automatic dimming on, no daylight: the room Fd is used as the fallback. */
  | "room-fallback-no-daylight"
  /** Automatic dimming on, no daylight: the project Fd is the fallback. */
  | "project-fallback-no-daylight";

/**
 * Where one room's effective Fd comes from, taking the optional room Fd into account.
 * `source` is the source of officialResolveDaylightDependencyForRoom for that room.
 */
export function officialDaylightDependencyFactorSourceForRoom(
  settings: Pick<OfficialEnergySettings, "automaticDaylightDimming"> | null | undefined,
  room: OfficialRoomEnergyLike,
  source: OfficialDaylightDependencySource
): OfficialRoomDaylightDependencyFactorSource {
  const roomFd = officialRoomDaylightDependencyFactor(room);
  if (source === "automatic-daylight") return "derived";
  const noDaylight =
    source === "user-fallback-no-daylight" ||
    (source !== "user" && !!officialNormalizeEnergySettings(settings).automaticDaylightDimming);
  if (noDaylight) return roomFd != null ? "room-fallback-no-daylight" : "project-fallback-no-daylight";
  return roomFd != null ? "room" : "project";
}

/** True when any of the rooms stores a room constant illuminance control override. */
export function officialRoomsHaveConstantIlluminanceControlOverride(
  rooms: readonly OfficialRoomEnergyLike[] | null | undefined
): boolean {
  return !!rooms && rooms.some((room) => officialRoomConstantIlluminanceControl(room) != null);
}

export type OfficialDaylightDependencyFactorScopeSummary = {
  /** True when at least one room in the scope stores a room Fd. */
  hasRoomOverride: boolean;
  /** True when the rooms in the scope do not all use the same effective Fd. */
  differs: boolean;
  /** Effective Fd shared by every room in the scope; null when they differ or there are no rooms. */
  sharedDaylightDependencyFactor: number | null;
  /** Calculated rooms in the scope whose room Fd is stored but not used (derived Fd from daylight). */
  roomFdNotUsedRooms: number;
};

/**
 * Effective Fd across the calculated rooms of a storey or project, for display.
 * Each room's effective Fd follows officialResolveDaylightDependencyForRoom.
 */
export function officialDaylightDependencyFactorScopeSummary(
  rooms: RoomV2[],
  results: ResultsV2,
  settings: OfficialEnergySettings,
  options?: { storeyId?: string; lightingStandardId?: string | null }
): OfficialDaylightDependencyFactorScopeSummary {
  const energy = officialNormalizeEnergySettings(settings);
  const scope = options?.storeyId ? rooms.filter((room) => room.storeyId === options.storeyId) : rooms;
  const hasRoomOverride = officialRoomsHaveDaylightDependencyFactorOverride(scope);
  const values = new Set<string>();
  let shared: number | null = null;
  let roomFdNotUsedRooms = 0;
  for (const room of scope) {
    const calc = results.byRoomId[room.id];
    if (!calc) continue;
    const resolved = officialResolveDaylightDependencyForRoom(
      energy,
      room,
      results.daylightByRoomId?.[room.id],
      options?.lightingStandardId
    );
    values.add(resolved.daylightDependencyFactor.toFixed(6));
    shared = resolved.daylightDependencyFactor;
    if (
      resolved.source === "automatic-daylight" &&
      officialRoomDaylightDependencyFactor(room) != null
    ) {
      roomFdNotUsedRooms += 1;
    }
  }
  const differs = values.size > 1;
  return {
    hasRoomOverride,
    differs,
    sharedDaylightDependencyFactor: differs || values.size === 0 ? null : shared,
    roomFdNotUsedRooms,
  };
}

/**
 * Full PDF Fd text for one room when the room stores a room Fd. Null when the room
 * has no room Fd (the Fd line stays as before).
 * `resolved` is officialResolveDaylightDependencyForRoom for that room.
 */
export function officialDaylightDependencyFactorRoomReportText(
  settings: OfficialEnergySettings,
  room: OfficialRoomEnergyLike,
  resolved: Pick<OfficialDaylightDependencyResolution, "daylightDependencyFactor" | "source">,
  lang: ReportLang | undefined
): string | null {
  const roomFd = officialRoomDaylightDependencyFactor(room);
  if (roomFd == null) return null;
  const energy = officialNormalizeEnergySettings(settings);
  const zh = lang === "zh";
  const own = roomFd.toFixed(2);
  const project = energy.daylightDependencyFactor.toFixed(2);
  const eff = resolved.daylightDependencyFactor.toFixed(2);
  const src = officialDaylightDependencyFactorSourceForRoom(energy, room, resolved.source);
  if (src === "derived") {
    return zh
      ? `${eff}（由日光推導；房間 Fd ${own} 不覆寫由日光推導的 Fd，本房間不使用）`
      : `${eff} (derived from daylight; room Fd ${own} does not override the Fd derived from daylight and is not used for this room)`;
  }
  if (src === "room-fallback-no-daylight") {
    return zh
      ? `${own}（未有日光 — 房間 Fd；專案 Fd ${project} 不適用於本房間）`
      : `${own} (no daylight — room Fd; project Fd ${project} does not apply to this room)`;
  }
  return zh
    ? `${own}（房間 Fd；專案 Fd ${project} 不適用於本房間）`
    : `${own} (room Fd; project Fd ${project} does not apply to this room)`;
}

/**
 * Full PDF Fd note for a storey or the project when some room in the scope stores a
 * room Fd. Null when no room in the scope stores a room Fd (lines stay as before).
 * `fdText` is the Fd text already shown for the scope.
 */
export function officialDaylightDependencyFactorScopeReportText(
  rooms: RoomV2[],
  results: ResultsV2,
  settings: OfficialEnergySettings,
  lang: ReportLang | undefined,
  fdText: string,
  options?: { storeyId?: string; lightingStandardId?: string | null }
): string | null {
  const summary = officialDaylightDependencyFactorScopeSummary(rooms, results, settings, options);
  if (!summary.hasRoomOverride) return null;
  const zh = lang === "zh";
  if (summary.differs) {
    return zh
      ? "按房間不同（見各房間結果）；合計能耗為各房間能耗"
      : "Fd differs by room (see the room results); the total energy is the sum of the room energies";
  }
  const shared =
    summary.sharedDaylightDependencyFactor != null
      ? summary.sharedDaylightDependencyFactor.toFixed(2)
      : fdText;
  const notUsed =
    summary.roomFdNotUsedRooms > 0
      ? zh
        ? `；${summary.roomFdNotUsedRooms} 個有日光的房間使用由日光推導的 Fd，不使用房間 Fd`
        : `; ${summary.roomFdNotUsedRooms} room(s) with daylight use the Fd derived from daylight, not the room Fd`
      : "";
  return zh
    ? `${shared}（房間 Fd，各房間相同）${notUsed}`
    : `${shared} (room Fd, same for every room)${notUsed}`;
}

export type OfficialRoomConstantIlluminanceControlSource = "room" | "project";

/**
 * Precedence for a room's constant illuminance control:
 * room choice if set → otherwise the project choice.
 */
export function officialConstantIlluminanceControlForRoom(
  settings: Pick<OfficialEnergySettings, "constantIlluminanceControl"> | null | undefined,
  room: OfficialRoomEnergyLike
): {
  constantIlluminanceControl: OfficialConstantIlluminanceControl;
  source: OfficialRoomConstantIlluminanceControlSource;
} {
  const roomChoice = officialRoomConstantIlluminanceControl(room);
  if (roomChoice != null) return { constantIlluminanceControl: roomChoice, source: "room" };
  return {
    constantIlluminanceControl: parseOfficialConstantIlluminanceControl(settings?.constantIlluminanceControl),
    source: "project",
  };
}

export type OfficialConstantIlluminanceControlScopeSummary = {
  /** True when at least one room in the scope stores a room constant illuminance control. */
  hasRoomOverride: boolean;
  /** True when the rooms in the scope do not all use the same constant illuminance control. */
  differs: boolean;
  /** Choice shared by every room in the scope; null when they differ or there are no rooms. */
  sharedConstantIlluminanceControl: OfficialConstantIlluminanceControl | null;
};

/**
 * Constant illuminance control across the rooms of a storey or project, for display.
 * Each room's choice follows the room → project precedence.
 */
export function officialConstantIlluminanceControlScopeSummary(
  settings: Pick<OfficialEnergySettings, "constantIlluminanceControl"> | null | undefined,
  rooms: readonly (OfficialRoomEnergyLike & object)[]
): OfficialConstantIlluminanceControlScopeSummary {
  const hasRoomOverride = officialRoomsHaveConstantIlluminanceControlOverride(rooms);
  const choices = new Set<OfficialConstantIlluminanceControl>();
  let shared: OfficialConstantIlluminanceControl | null = null;
  for (const room of rooms) {
    const c = officialConstantIlluminanceControlForRoom(settings, room).constantIlluminanceControl;
    choices.add(c);
    shared = c;
  }
  const differs = choices.size > 1;
  return {
    hasRoomOverride,
    differs,
    sharedConstantIlluminanceControl: differs ? null : shared,
  };
}

function constantIlluminanceControlReportLabel(
  control: OfficialConstantIlluminanceControl,
  lang: ReportLang | undefined
): string {
  return lang === "zh"
    ? officialConstantIlluminanceControlLabelZh(control)
    : officialConstantIlluminanceControlLabelEn(control);
}

/**
 * Full PDF constant illuminance control text for one room. When the room stores its
 * own choice, the text names the room choice, the project choice it replaces, and
 * the room's effective Fc (MF derivation, no-usable-MF fallback, or user-set Fc).
 * Otherwise the existing room text is returned unchanged.
 */
export function officialConstantIlluminanceControlRoomReportText(
  settings: OfficialEnergySettings,
  room: Pick<RoomV2, "calc"> & { energy?: OfficialRoomEnergyOverrides | null },
  lang: ReportLang | undefined
): string {
  const roomChoice = officialRoomConstantIlluminanceControl(room);
  if (roomChoice == null) return officialConstantIlluminanceRoomReportText(settings, room, lang);
  const r = officialResolveConstantIlluminanceForRoom(settings, room);
  const zh = lang === "zh";
  const own = constantIlluminanceControlReportLabel(roomChoice, lang);
  const project = constantIlluminanceControlReportLabel(
    parseOfficialConstantIlluminanceControl(settings?.constantIlluminanceControl),
    lang
  );
  const user = formatFcNumber(r.userConstantIlluminanceFactor);
  const eff = formatFcNumber(r.effectiveConstantIlluminanceFactor);
  const head = zh
    ? `${own}（房間恆照度控制；專案恆照度控制 ${project} 不適用於本房間）`
    : `${own} (room constant illuminance control; project constant illuminance control ${project} does not apply to this room)`;
  if (r.source === "user") {
    return zh ? `${head}；有效 Fc ${eff}＝使用者 Fc` : `${head}; effective Fc ${eff} = user-set Fc`;
  }
  if (r.source === "user-fallback-no-mf") {
    return zh
      ? `${head}：沒有可用的維護係數 — 沿用使用者 Fc ${user}`
      : `${head}: no usable maintenance factor — user-set Fc ${user} kept`;
  }
  const mf = (r.maintenanceFactor ?? 0).toFixed(2);
  return zh
    ? `${head}（簡化 Fc＝（1＋MF）÷2）：MF ${mf} → 有效 Fc ${eff}；使用者 Fc ${user}`
    : `${head} (simplified Fc = (1 + MF) / 2): MF ${mf} → effective Fc ${eff}; user-set Fc ${user}`;
}

/**
 * Full PDF constant illuminance control text for a storey or the project when some
 * room stores a room constant illuminance control. When rooms use different choices,
 * the text says the constant illuminance control differs by room; otherwise it shows
 * the shared choice and the power-weighted effective Fc.
 */
export function officialConstantIlluminanceControlScopeReportText(
  settings: OfficialEnergySettings,
  rooms: RoomV2[],
  results: ResultsV2,
  lang: ReportLang | undefined,
  options?: { storeyId?: string }
): string {
  const scope = options?.storeyId ? rooms.filter((room) => room.storeyId === options.storeyId) : rooms;
  const summary = officialConstantIlluminanceControlScopeSummary(settings, scope);
  const zh = lang === "zh";
  // No room override in this scope: same wording as the project constant-illuminance text
  // (do not call officialConstantIlluminanceProjectReportText — that redirects here when any
  // room in the full room list has an override, including rooms outside this storey).
  if (!summary.hasRoomOverride) {
    const r = officialEffectiveConstantIlluminanceFactorForRooms(rooms, results, settings, options);
    const label = zh
      ? officialConstantIlluminanceControlLabelZh(r.constantIlluminanceControl)
      : officialConstantIlluminanceControlLabelEn(r.constantIlluminanceControl);
    if (!r.on) return label;
    const user = formatFcNumber(r.userConstantIlluminanceFactor);
    const eff = formatFcNumber(r.effectiveConstantIlluminanceFactor);
    const fb =
      r.fallbackRooms > 0
        ? zh
          ? `；${r.fallbackRooms} 個房間沒有可用的維護係數，沿用使用者 Fc`
          : `; ${r.fallbackRooms} room(s) without a usable maintenance factor keep the user-set Fc`
        : "";
    return zh
      ? `${label}（每房簡化 Fc＝（1＋MF）÷2）；使用者 Fc ${user}；有效 Fc ${eff}（按功率加權）${fb}`
      : `${label} (simplified Fc = (1 + MF) / 2 per room); user-set Fc ${user}; effective Fc ${eff} (power-weighted)${fb}`;
  }
  if (summary.differs || summary.sharedConstantIlluminanceControl == null) {
    return zh
      ? "按房間不同（見各房間結果）；合計能耗為各房間能耗"
      : "constant illuminance control differs by room (see the room results); the total energy is the sum of the room energies";
  }
  const own = constantIlluminanceControlReportLabel(summary.sharedConstantIlluminanceControl, lang);
  const same = zh ? "房間恆照度控制，各房間相同" : "room constant illuminance control, same for every room";
  if (summary.sharedConstantIlluminanceControl !== "constant-illuminance") {
    const user = formatFcNumber(
      officialNormalizeEnergySettings(settings).constantIlluminanceFactor
    );
    return zh
      ? `${own}（${same}）；有效 Fc ${user}＝使用者 Fc`
      : `${own} (${same}); effective Fc ${user} = user-set Fc`;
  }
  const r = officialEffectiveConstantIlluminanceFactorForRooms(rooms, results, settings, options);
  const user = formatFcNumber(r.userConstantIlluminanceFactor);
  const eff = formatFcNumber(r.effectiveConstantIlluminanceFactor);
  const fb =
    r.fallbackRooms > 0
      ? zh
        ? `；${r.fallbackRooms} 個房間沒有可用的維護係數，沿用使用者 Fc`
        : `; ${r.fallbackRooms} room(s) without a usable maintenance factor keep the user-set Fc`
      : "";
  return zh
    ? `${own}（${same}；每房簡化 Fc＝（1＋MF）÷2）；使用者 Fc ${user}；有效 Fc ${eff}（按功率加權）${fb}`
    : `${own} (${same}; simplified Fc = (1 + MF) / 2 per room); user-set Fc ${user}; effective Fc ${eff} (power-weighted)${fb}`;
}

/**
 * Documented default daytime share of the annual operating hours when the user has
 * not entered a day/night split: 90 % daytime (tD), 10 % nighttime (tN).
 * For the official 2500 h/a default this is tD 2250 h / tN 250 h, the typical
 * office operating-time split used by lighting-energy standards (EN 15193-style).
 * It is an operating-time assumption, not climate data.
 */
export const DEFAULT_DAYTIME_HOURS_SHARE = 0.9;

export const MIN_ENERGY_FACTOR = 0;
export const MAX_ENERGY_FACTOR = 1;

/** Hours in a year, used for the simplified parasitic / standby hours. */
export const HOURS_PER_YEAR = 8760;

/** Official default control standby power density Pci (W/m²): 0 (no parasitic energy). */
export const DEFAULT_CONTROL_STANDBY_POWER_DENSITY = 0;

/** Official default emergency-lighting charging power density Pem (W/m²): 0. */
export const DEFAULT_EMERGENCY_CHARGING_POWER_DENSITY = 0;

export const MIN_PARASITIC_POWER_DENSITY = 0;
/** Sanity cap for a typed parasitic power density (W/m²); not a standard value. */
export const MAX_PARASITIC_POWER_DENSITY = 100;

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
  /** Occupancy / absence factor Fo used for the assessment (effective Fo). */
  occupancyFactor: number;
  /** User-set Fo, present only when an automatic occupancy control is selected. */
  userOccupancyFactor?: number;
  /** Occupancy control type, present only when an automatic occupancy control is selected. */
  occupancyControlType?: OfficialOccupancyControlType;
  /** Constant-illuminance factor Fc used for the assessment. */
  constantIlluminanceFactor: number;
  /** Daylight dependency factor Fd used for the assessment. */
  daylightDependencyFactor: number;
  /** Daytime operating hours tD (h/a) when the day/night split is in use; otherwise null. */
  daytimeOperatingHours?: number | null;
  /** Nighttime operating hours tN (h/a) when the day/night split is in use; otherwise null. */
  nighttimeOperatingHours?: number | null;
  /** True when Fd was applied to the daytime hours only (day/night split in use). */
  hoursSplitInUse?: boolean;
  /**
   * Operating lighting energy (kWh/a) before parasitic energy. Present only when
   * parasitic energy is included (parasiticInUse). Null when power is 0.
   */
  operatingEnergyKwh?: number | null;
  /**
   * Simplified parasitic / standby energy (kWh/a) for this area. Present only when
   * parasitic energy is included; absent when both parasitic inputs are 0.
   */
  parasiticEnergyKwh?: number | null;
  /** True when parasitic energy > 0 was added to annualEnergyKwh and leni. */
  parasiticInUse?: boolean;
  /**
   * Unadjusted operating energy (kWh/a) when it cannot be recovered as
   * installedPowerW × annualOperatingHours / 1000 (for example when rooms use
   * different annual operating hours and the total is the sum of the room
   * unadjusted energies). Presentation only.
   */
  unadjustedOperatingEnergyKwh?: number | null;
};

export type OfficialOperatingHoursSplit = {
  /** Annual operating hours t = tD + tN (h/a). */
  annualOperatingHours: number;
  /** Daytime operating hours tD (h/a). */
  daytimeOperatingHours: number;
  /** Nighttime operating hours tN (h/a). */
  nighttimeOperatingHours: number;
  /** True when the user stored a split in scene.energy. */
  userSet: boolean;
  /** True when the split is applied to energy (automatic dimming on, or user-set split). */
  inUse: boolean;
};

export type OfficialDaylightDependencySource =
  | "user"
  | "automatic-daylight"
  | "user-fallback-no-daylight";

/**
 * Which daylight figure the derived Fd ratio γ is based on:
 * - "daylight-factor": average daylight factor DF_avg × design outdoor illuminance
 *   (an annual, overcast-based daylight basis; preferred whenever DF is available)
 *   Clear / intermediate sky results use the energy-only overcast average DF
 *   stored with the result when it is available.
 * - "daylight-mean": the calculated daylight mean illuminance (used only when no
 *   average daylight factor is available at all, e.g. a clear / intermediate
 *   result calculated with automatic dimming off, or before the energy-only
 *   overcast DF existed — recalculate daylight with dimming on to get DF)
 * - "mixed": aggregated rooms use both bases
 */
export type OfficialDaylightDependencyBasis =
  | "daylight-factor"
  | "daylight-mean"
  | "mixed";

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
  /** Daylight basis of the derived ratio γ; null when Fd is not derived from daylight. */
  daylightBasis: OfficialDaylightDependencyBasis | null;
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
    daylightControlType: DEFAULT_DAYLIGHT_CONTROL_TYPE,
    controlStandbyPowerDensity: DEFAULT_CONTROL_STANDBY_POWER_DENSITY,
    emergencyChargingPowerDensity: DEFAULT_EMERGENCY_CHARGING_POWER_DENSITY,
    occupancyControlType: DEFAULT_OCCUPANCY_CONTROL_TYPE,
    constantIlluminanceControl: DEFAULT_CONSTANT_ILLUMINANCE_CONTROL,
  };
}

/** Clamp a parasitic power density (W/m²) to 0–100; non-numeric → fallback (default 0). */
export function clampOfficialParasiticPowerDensity(
  raw: unknown,
  fallback: number = DEFAULT_CONTROL_STANDBY_POWER_DENSITY
): number {
  if (raw === undefined || raw === null) return fallback;
  if (typeof raw === "string" && raw.trim() === "") return fallback;
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(MAX_PARASITIC_POWER_DENSITY, Math.max(MIN_PARASITIC_POWER_DENSITY, n));
}

/** Official parasitic power-density field parse: typed negatives / blanks → 0; clamp 0–100. */
export function parseOfficialParasiticPowerDensityInput(raw: unknown): number {
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed === "" || trimmed === "-" || trimmed === "+") return MIN_PARASITIC_POWER_DENSITY;
    if (/^-/.test(trimmed)) return MIN_PARASITIC_POWER_DENSITY;
  }
  if (typeof raw === "number" && Number.isFinite(raw) && raw < 0) {
    return MIN_PARASITIC_POWER_DENSITY;
  }
  return clampOfficialParasiticPowerDensity(raw, DEFAULT_CONTROL_STANDBY_POWER_DENSITY);
}

export function officialNormalizeEnergySettings(raw: unknown): OfficialEnergySettings {
  const base = defaultOfficialEnergySettings();
  if (!raw || typeof raw !== "object") return base;
  const rec = raw as Partial<OfficialEnergySettings>;
  const out: OfficialEnergySettings = {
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
    daylightControlType: parseOfficialDaylightControlType(rec.daylightControlType),
    controlStandbyPowerDensity: clampOfficialParasiticPowerDensity(
      rec.controlStandbyPowerDensity,
      DEFAULT_CONTROL_STANDBY_POWER_DENSITY
    ),
    emergencyChargingPowerDensity: clampOfficialParasiticPowerDensity(
      rec.emergencyChargingPowerDensity,
      DEFAULT_EMERGENCY_CHARGING_POWER_DENSITY
    ),
    occupancyControlType: parseOfficialOccupancyControlType(rec.occupancyControlType),
    constantIlluminanceControl: parseOfficialConstantIlluminanceControl(
      rec.constantIlluminanceControl
    ),
  };
  const absenceFactor = officialAbsenceFactor(rec);
  if (absenceFactor != null) out.absenceFactor = absenceFactor;
  const split = storedHoursSplit(rec, out.annualOperatingHours);
  if (!split) return out;
  return {
    ...out,
    annualOperatingHours: split.daytimeOperatingHours + split.nighttimeOperatingHours,
    daytimeOperatingHours: split.daytimeOperatingHours,
    nighttimeOperatingHours: split.nighttimeOperatingHours,
  };
}

function storedFiniteHours(raw: unknown): number | null {
  if (typeof raw !== "number" && typeof raw !== "string") return null;
  if (typeof raw === "string" && raw.trim() === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  return Math.min(MAX_ANNUAL_OPERATING_HOURS, Math.max(MIN_ANNUAL_OPERATING_HOURS, n));
}

function roundHours(h: number): number {
  return Math.round(h * 1000) / 1000;
}

/**
 * Stored user split, or null when the project has no user-set split.
 * Rule: tD, tN ≥ 0; when both are stored, annual hours = tD + tN (scaled down
 * proportionally only if the sum would exceed 8760 h/a). When only one is stored,
 * the other is the remainder of the stored annual hours (never below 0).
 */
function storedHoursSplit(
  rec: Partial<OfficialEnergySettings>,
  annual: number
): { daytimeOperatingHours: number; nighttimeOperatingHours: number } | null {
  const d = storedFiniteHours(rec.daytimeOperatingHours);
  const n = storedFiniteHours(rec.nighttimeOperatingHours);
  if (d == null && n == null) return null;
  if (d != null && n != null) {
    const sum = d + n;
    if (sum > MAX_ANNUAL_OPERATING_HOURS) {
      const tD = roundHours((d * MAX_ANNUAL_OPERATING_HOURS) / sum);
      return { daytimeOperatingHours: tD, nighttimeOperatingHours: roundHours(MAX_ANNUAL_OPERATING_HOURS - tD) };
    }
    return { daytimeOperatingHours: d, nighttimeOperatingHours: n };
  }
  if (d != null) {
    const tD = Math.min(d, annual);
    return { daytimeOperatingHours: tD, nighttimeOperatingHours: roundHours(annual - tD) };
  }
  const tN = Math.min(n as number, annual);
  return { daytimeOperatingHours: roundHours(annual - tN), nighttimeOperatingHours: tN };
}

export function officialEnergyHasUserHoursSplit(settings: OfficialEnergySettings): boolean {
  return (
    storedFiniteHours(settings.daytimeOperatingHours) != null ||
    storedFiniteHours(settings.nighttimeOperatingHours) != null
  );
}

/**
 * Day/night split for the settings.
 * - Stored split: the user's tD / tN (annual = tD + tN).
 * - No stored split: documented default tD = 90 % × annual hours, tN = annual − tD.
 * - In use when automatic daylight-linked dimming is on, or when the user stored a split.
 */
export function officialOperatingHoursSplit(
  settings: OfficialEnergySettings
): OfficialOperatingHoursSplit {
  const energy = officialNormalizeEnergySettings(settings);
  const userSet = officialEnergyHasUserHoursSplit(energy);
  const annual = energy.annualOperatingHours;
  let tD: number;
  let tN: number;
  if (userSet) {
    tD = energy.daytimeOperatingHours ?? 0;
    tN = energy.nighttimeOperatingHours ?? 0;
  } else {
    tD = roundHours(annual * DEFAULT_DAYTIME_HOURS_SHARE);
    tN = roundHours(annual - tD);
  }
  return {
    annualOperatingHours: userSet ? roundHours(tD + tN) : annual,
    daytimeOperatingHours: tD,
    nighttimeOperatingHours: tN,
    userSet,
    inUse: energy.automaticDaylightDimming || userSet,
  };
}

function withoutHoursSplit(energy: OfficialEnergySettings): OfficialEnergySettings {
  const { daytimeOperatingHours: _d, nighttimeOperatingHours: _n, ...rest } = energy;
  void _d;
  void _n;
  return rest;
}

/** Edit annual hours. A stored split keeps its daytime share and is rescaled to the new total. */
export function officialEnergyWithAnnualOperatingHours(
  settings: OfficialEnergySettings,
  hours: number
): OfficialEnergySettings {
  const energy = officialNormalizeEnergySettings(settings);
  const annual = clampAnnualOperatingHours(hours);
  if (!officialEnergyHasUserHoursSplit(energy)) {
    return { ...energy, annualOperatingHours: annual };
  }
  const split = officialOperatingHoursSplit(energy);
  const share =
    split.annualOperatingHours > 0
      ? split.daytimeOperatingHours / split.annualOperatingHours
      : DEFAULT_DAYTIME_HOURS_SHARE;
  const tD = roundHours(annual * share);
  return {
    ...energy,
    annualOperatingHours: annual,
    daytimeOperatingHours: tD,
    nighttimeOperatingHours: roundHours(annual - tD),
  };
}

/** Edit daytime hours tD: clamped to 0…annual hours; tN = annual − tD; annual unchanged. */
export function officialEnergyWithDaytimeOperatingHours(
  settings: OfficialEnergySettings,
  daytime: number
): OfficialEnergySettings {
  const energy = officialNormalizeEnergySettings(settings);
  const split = officialOperatingHoursSplit(energy);
  const annual = split.annualOperatingHours;
  const tD = Math.min(annual, clampAnnualOperatingHours(daytime));
  return {
    ...energy,
    annualOperatingHours: annual,
    daytimeOperatingHours: tD,
    nighttimeOperatingHours: roundHours(annual - tD),
  };
}

/** Edit nighttime hours tN: clamped to 0…annual hours; tD = annual − tN; annual unchanged. */
export function officialEnergyWithNighttimeOperatingHours(
  settings: OfficialEnergySettings,
  nighttime: number
): OfficialEnergySettings {
  const energy = officialNormalizeEnergySettings(settings);
  const split = officialOperatingHoursSplit(energy);
  const annual = split.annualOperatingHours;
  const tN = Math.min(annual, clampAnnualOperatingHours(nighttime));
  return {
    ...energy,
    annualOperatingHours: annual,
    daytimeOperatingHours: roundHours(annual - tN),
    nighttimeOperatingHours: tN,
  };
}

/** Store the displayed split (the documented default when none is stored). */
export function officialEnergyWithHoursSplitEnabled(
  settings: OfficialEnergySettings
): OfficialEnergySettings {
  const energy = officialNormalizeEnergySettings(settings);
  const split = officialOperatingHoursSplit(energy);
  return {
    ...energy,
    annualOperatingHours: split.annualOperatingHours,
    daytimeOperatingHours: split.daytimeOperatingHours,
    nighttimeOperatingHours: split.nighttimeOperatingHours,
  };
}

/** Remove a stored split; annual hours are kept. */
export function officialEnergyWithHoursSplitCleared(
  settings: OfficialEnergySettings
): OfficialEnergySettings {
  return withoutHoursSplit(officialNormalizeEnergySettings(settings));
}

/**
 * Hours multiplier that Fd-weighted energy uses:
 * - split not in use: annual hours × Fd (previous behaviour)
 * - split in use: tD × Fd + tN (Fd reduces daytime lighting only)
 */
export function officialEnergyHoursFactorForSettings(
  settings: OfficialEnergySettings,
  daylightDependencyFactor: number
): { hoursFactor: number; split: OfficialOperatingHoursSplit } {
  const fd = clampOfficialEnergyFactor(
    daylightDependencyFactor,
    DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR
  );
  const split = officialOperatingHoursSplit(settings);
  const hoursFactor = split.inUse
    ? split.daytimeOperatingHours * fd + split.nighttimeOperatingHours
    : split.annualOperatingHours * fd;
  return { hoursFactor, split };
}

/** Settings-aware energy metrics (applies the day/night split when it is in use). */
export function officialLightingEnergyMetricsForSettings(
  totalWatts: number,
  areaM2: number,
  settings: OfficialEnergySettings,
  daylightDependencyFactor: number,
  /**
   * Effective Fc to use instead of settings.constantIlluminanceFactor (constant
   * illuminance control derived per room). Omitted → the settings Fc, unchanged.
   */
  constantIlluminanceFactorOverride?: number
): OfficialLightingEnergyMetrics {
  const normalized = officialNormalizeEnergySettings(settings);
  const energy: OfficialEnergySettings =
    typeof constantIlluminanceFactorOverride === "number" &&
    Number.isFinite(constantIlluminanceFactorOverride)
      ? {
          ...normalized,
          constantIlluminanceFactor: clampOfficialEnergyFactor(
            constantIlluminanceFactorOverride,
            DEFAULT_CONSTANT_ILLUMINANCE_FACTOR
          ),
        }
      : normalized;
  const { split } = officialEnergyHoursFactorForSettings(energy, daylightDependencyFactor);
  const occupancy = officialResolveOccupancyFactor(energy);
  const withOccupancyControl = (
    m: OfficialLightingEnergyMetrics
  ): OfficialLightingEnergyMetrics =>
    occupancy.automatic
      ? {
          ...m,
          userOccupancyFactor: occupancy.userOccupancyFactor,
          occupancyControlType: occupancy.occupancyControlType,
        }
      : m;
  const base = withOccupancyControl(officialLightingEnergyMetrics(
    totalWatts,
    areaM2,
    energy.annualOperatingHours,
    occupancy.effectiveOccupancyFactor,
    energy.constantIlluminanceFactor,
    daylightDependencyFactor
  ));
  if (!split.inUse) {
    return officialApplyParasiticEnergy(
      { ...base, daytimeOperatingHours: null, nighttimeOperatingHours: null, hoursSplitInUse: false },
      energy,
      areaM2
    );
  }
  const annualEnergyKwh =
    base.annualEnergyKwh == null
      ? null
      : (base.installedPowerW *
          split.daytimeOperatingHours *
          occupancy.effectiveOccupancyFactor *
          energy.constantIlluminanceFactor *
          base.daylightDependencyFactor) /
          1000 +
        (base.installedPowerW *
          split.nighttimeOperatingHours *
          occupancy.effectiveOccupancyFactor *
          energy.constantIlluminanceFactor) /
          1000;
  const area = typeof areaM2 === "number" && Number.isFinite(areaM2) && areaM2 > 0 ? areaM2 : 0;
  const result: OfficialLightingEnergyMetrics = withOccupancyControl({
    ...base,
    annualOperatingHours: split.annualOperatingHours,
    annualEnergyKwh,
    leni: annualEnergyKwh != null && area > 0 ? annualEnergyKwh / area : null,
    daytimeOperatingHours: split.daytimeOperatingHours,
    nighttimeOperatingHours: split.nighttimeOperatingHours,
    hoursSplitInUse: true,
  });
  return officialApplyParasiticEnergy(result, energy, areaM2);
}

export function formatOfficialOperatingHours(hours: number): string {
  const n = clampAnnualOperatingHours(hours);
  const r = Math.round(n * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

/** Bilingual-free compact split text, e.g. "tD 2250 h · tN 250 h". */
export function formatOfficialHoursSplit(
  daytimeOperatingHours: number,
  nighttimeOperatingHours: number
): string {
  return `tD ${formatOfficialOperatingHours(daytimeOperatingHours)} h · tN ${formatOfficialOperatingHours(nighttimeOperatingHours)} h`;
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

export function officialDaylightControlType(
  settings: OfficialEnergySettings | null | undefined
): OfficialDaylightControlType {
  return parseOfficialDaylightControlType(settings?.daylightControlType);
}

/**
 * Full PDF text for the daylight control type, e.g.
 * "Automatic continuous dimming (FDC 0.90)". Only meaningful while automatic
 * daylight-linked dimming is on; callers omit it when automatic dimming is off.
 */
export function officialDaylightControlTypeReportText(
  settings: OfficialEnergySettings | null | undefined,
  lang: ReportLang | undefined
): string {
  const type = officialDaylightControlType(settings);
  const label =
    lang === "zh"
      ? officialDaylightControlTypeLabelZh(type)
      : officialDaylightControlTypeLabelEn(type);
  return `${label} (FDC ${officialDaylightControlFactor(type).toFixed(2)})`;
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
  const template = officialApplyContextModifier(
    getAssistTemplate(standard, room.calc.en12464TemplateId),
    room.calc.contextModifierSteps
  );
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
 *   FDC = officialDaylightControlFactor(daylightControlType): 0.9 continuous
 *         dimming (default), 0.6 automatic on/off, 0 no daylight control
 *   Fd  = clamp(1 − FDS × FDC, 0, 1)
 *
 * daylightRatio (annual daylight basis):
 *   DF_avg × E_design,outdoor / Em   when the daylight result has an average
 *                                   daylight factor (overcast DF)
 *   DF_energy × E_design,outdoor / Em
 *                                   clear / intermediate sky result that
 *                                   carries the energy-only overcast average
 *                                   DF (energyOvercastDfAve), × its overcast
 *                                   design outdoor illuminance
 *   daylightMeanLux / Em             otherwise (no DF at all, e.g. a clear /
 *                                   intermediate result calculated with
 *                                   automatic dimming off, or before the
 *                                   energy-only overcast DF existed —
 *                                   recalculate with dimming on for DF)
 * A sunny or clear-sky instantaneous mean therefore no longer raises the annual
 * daylight saving when an average daylight factor is available.
 * When automatic dimming is off, or when no usable daylight has been calculated,
 * the user-set Fd is kept (no invented daylight saving).
 */
export function officialResolveDaylightDependencyFactor(input: {
  automaticDaylightDimming: boolean;
  userDaylightDependencyFactor: number;
  daylightMeanLux?: number | null;
  daylightFactorAve?: number | null;
  outdoorHorizontalLux?: number | null;
  /**
   * Design outdoor horizontal illuminance (overcast design Eext, lx) used with
   * the average daylight factor. Missing → outdoorHorizontalLux.
   */
  designOutdoorHorizontalLux?: number | null;
  /**
   * Energy-only CIE overcast average DF stored on a clear / intermediate sky
   * result. Used only when daylightFactorAve is null.
   */
  energyOvercastDfAve?: number | null;
  /** Overcast design outdoor illuminance (lx) for energyOvercastDfAve. */
  energyOvercastDesignOutdoorLux?: number | null;
  maintainedTargetLux?: number | null;
  /**
   * Daylight control type that selects the simplified FDC. Missing → automatic
   * continuous dimming (FDC 0.9), matching earlier slices.
   */
  daylightControlType?: OfficialDaylightControlType | string | null;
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
      daylightBasis: null,
    };
  }

  const maintained =
    finiteNonNeg(input.maintainedTargetLux) && (input.maintainedTargetLux as number) > 0
      ? (input.maintainedTargetLux as number)
      : DEFAULT_MAINTAINED_TARGET_LUX;

  const meanLux = finiteNonNeg(input.daylightMeanLux);
  // Only a real numeric DF counts; null (clear / intermediate sky) is not DF 0.
  const dfAve =
    typeof input.daylightFactorAve === "number" ? finiteNonNeg(input.daylightFactorAve) : null;
  let designOutdoor =
    positiveOrNull(input.designOutdoorHorizontalLux) ??
    positiveOrNull(input.outdoorHorizontalLux);
  let dfForRatio = dfAve;
  if (dfAve == null) {
    // Clear / intermediate: DF display is null, but the result may carry the
    // energy-only overcast DF. Its own design outdoor illuminance is the
    // overcast design Eext; the clear-sky outdoor horizontal is not used.
    const energyDf =
      typeof input.energyOvercastDfAve === "number"
        ? finiteNonNeg(input.energyOvercastDfAve)
        : null;
    const energyDesign = positiveOrNull(input.energyOvercastDesignOutdoorLux);
    if (energyDf != null && energyDesign != null) {
      dfForRatio = energyDf;
      designOutdoor = energyDesign;
    }
  }

  let ratio: number | null = null;
  let basis: OfficialDaylightDependencyBasis | null = null;
  if (dfForRatio != null && designOutdoor != null) {
    ratio = (dfForRatio * designOutdoor) / maintained;
    basis = "daylight-factor";
  } else if (meanLux != null) {
    ratio = meanLux / maintained;
    basis = "daylight-mean";
  }

  if (ratio == null) {
    return {
      daylightDependencyFactor: userFd,
      source: "user-fallback-no-daylight",
      daylightSupplyFactor: null,
      daylightControlFactor: null,
      daylightRatio: null,
      maintainedTargetLux: maintained,
      daylightBasis: null,
    };
  }

  const clampedRatio = Math.min(1, Math.max(0, ratio));
  const fds = clampedRatio * AUTOMATIC_DAYLIGHT_SUPPLY_CAP;
  const fdc = officialDaylightControlFactor(input.daylightControlType);
  const fd = clampOfficialEnergyFactor(1 - fds * fdc, DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR);

  return {
    daylightDependencyFactor: fd,
    source: "automatic-daylight",
    daylightSupplyFactor: fds,
    daylightControlFactor: fdc,
    daylightRatio: clampedRatio,
    maintainedTargetLux: maintained,
    daylightBasis: basis,
  };
}

function positiveOrNull(raw: unknown): number | null {
  const n = finiteNonNeg(raw);
  return n != null && n > 0 ? n : null;
}

/** Bilingual label for a daylight basis, e.g. "Daylight factor DF / 日光係數 DF". */
export function officialDaylightDependencyBasisLabel(
  basis: OfficialDaylightDependencyBasis | null | undefined
): string {
  switch (basis) {
    case "daylight-factor":
      return "Daylight factor DF / 日光係數 DF";
    case "daylight-mean":
      return "Daylight mean (recalculate for DF) / 日光平均照度（重新計算以取得 DF）";
    case "mixed":
      return "Daylight factor DF and daylight mean (recalculate for DF) / 日光係數 DF 及日光平均照度（重新計算以取得 DF）";
    default:
      return "";
  }
}

/** Report label for a daylight basis in one language; empty when there is no basis. */
export function officialDaylightDependencyBasisReportText(
  basis: OfficialDaylightDependencyBasis | null | undefined,
  lang: "zh" | "en" | undefined
): string {
  const label = officialDaylightDependencyBasisLabel(basis);
  if (!label) return "";
  const [en, zh] = label.split(" / ");
  return lang === "zh" ? zh! : en!;
}

/**
 * Display-only daylight supply class from zone daylight factor D (percent),
 * matching EN 15193-1:2017 classification as summarised by Kamińska
 * (Energies 2020, 13, 4916, Table 3). Does not change Fd, FDS, FDC, energy, or LENI.
 * - Strong: D ≥ 3%
 * - Medium: 3% > D ≥ 2%
 * - Weak: 2% > D ≥ 1%
 * - None: D < 1%
 */
export type OfficialDaylightSupplyClass = "strong" | "medium" | "weak" | "none";

export type OfficialDaylightSupplyClassDisplay =
  | { kind: "hidden" }
  | { kind: "no-daylight" }
  | { kind: "unavailable" }
  | { kind: "mixed-classes" }
  | { kind: "class"; supplyClass: OfficialDaylightSupplyClass; dfPercent: number };

/** Strong-class threshold: D ≥ 3% (DF fraction 0.03). */
export const DAYLIGHT_SUPPLY_STRONG_DF_PERCENT = 3;
/** Medium-class lower bound: D ≥ 2%. */
export const DAYLIGHT_SUPPLY_MEDIUM_DF_PERCENT = 2;
/** Weak-class lower bound: D ≥ 1%. */
export const DAYLIGHT_SUPPLY_WEAK_DF_PERCENT = 1;

/**
 * Overcast average DF (fraction) used as the annual Fd daylight-factor basis:
 * summary.dfAve when present, else energyOvercastDfAve when that energy-only
 * overcast DF is usable (same gate as officialResolveDaylightDependencyFactor).
 * Null when the Fd path would fall back to daylight mean or no daylight.
 */
export function officialDaylightSupplyDfFraction(
  daylight: DaylightResults | null | undefined
): number | null {
  if (!daylight) return null;
  return officialDaylightSupplyDfFractionFromInputs({
    daylightFactorAve: daylight.summary?.dfAve,
    energyOvercastDfAve: daylight.energyOvercastDfAve,
    energyOvercastDesignOutdoorLux: daylight.energyOvercastDesignOutdoorLux,
    designOutdoorHorizontalLux: daylight.designOutdoorHorizontalLux,
    outdoorHorizontalLux: daylight.outdoorHorizontalLux,
  });
}

export function officialDaylightSupplyDfFractionFromInputs(input: {
  daylightFactorAve?: number | null;
  energyOvercastDfAve?: number | null;
  energyOvercastDesignOutdoorLux?: number | null;
  designOutdoorHorizontalLux?: number | null;
  outdoorHorizontalLux?: number | null;
}): number | null {
  const dfAve =
    typeof input.daylightFactorAve === "number" ? finiteNonNeg(input.daylightFactorAve) : null;
  let designOutdoor =
    positiveOrNull(input.designOutdoorHorizontalLux) ??
    positiveOrNull(input.outdoorHorizontalLux);
  let dfForRatio = dfAve;
  if (dfAve == null) {
    const energyDf =
      typeof input.energyOvercastDfAve === "number"
        ? finiteNonNeg(input.energyOvercastDfAve)
        : null;
    const energyDesign = positiveOrNull(input.energyOvercastDesignOutdoorLux);
    if (energyDf != null && energyDesign != null) {
      dfForRatio = energyDf;
      designOutdoor = energyDesign;
    }
  }
  if (dfForRatio != null && designOutdoor != null) return dfForRatio;
  return null;
}

/** Classify zone daylight factor D (as a fraction, e.g. 0.034 = 3.4%). */
export function officialClassifyDaylightSupplyClass(
  dfFraction: number
): OfficialDaylightSupplyClass {
  const dPercent = dfFraction * 100;
  if (dPercent >= DAYLIGHT_SUPPLY_STRONG_DF_PERCENT) return "strong";
  if (dPercent >= DAYLIGHT_SUPPLY_MEDIUM_DF_PERCENT) return "medium";
  if (dPercent >= DAYLIGHT_SUPPLY_WEAK_DF_PERCENT) return "weak";
  return "none";
}

export function officialDaylightSupplyClassWord(
  supplyClass: OfficialDaylightSupplyClass
): string {
  switch (supplyClass) {
    case "strong":
      return "strong / 強";
    case "medium":
      return "medium / 中";
    case "weak":
      return "weak / 弱";
    case "none":
      return "none / 無";
  }
}

/**
 * Resolve the display-only daylight supply class. Never changes calculated numbers.
 * Hidden when automatic dimming is off; no-daylight keeps the existing labelling;
 * unavailable when Fd used the daylight-mean basis (recalculate for DF).
 */
export function officialResolveDaylightSupplyClassDisplay(input: {
  automaticDaylightDimming: boolean;
  source: OfficialDaylightDependencySource;
  daylightBasis: OfficialDaylightDependencyBasis | null;
  dfFraction?: number | null;
}): OfficialDaylightSupplyClassDisplay {
  if (!input.automaticDaylightDimming) return { kind: "hidden" };
  if (input.source === "user-fallback-no-daylight") return { kind: "no-daylight" };
  if (input.source !== "automatic-daylight") return { kind: "hidden" };
  if (input.daylightBasis === "daylight-mean" || input.daylightBasis === "mixed") {
    return { kind: "unavailable" };
  }
  if (input.daylightBasis !== "daylight-factor") return { kind: "unavailable" };
  const df =
    typeof input.dfFraction === "number" && Number.isFinite(input.dfFraction)
      ? input.dfFraction
      : null;
  if (df == null) return { kind: "unavailable" };
  return {
    kind: "class",
    supplyClass: officialClassifyDaylightSupplyClass(df),
    dfPercent: df * 100,
  };
}

/** Bilingual label for the results strip (English / 中文). Empty when hidden or no-daylight. */
export function officialDaylightSupplyClassDisplayLabel(
  display: OfficialDaylightSupplyClassDisplay
): string {
  switch (display.kind) {
    case "hidden":
    case "no-daylight":
      return "";
    case "unavailable":
      return "Daylight supply class unavailable (recalculate for DF) / 日光供應級別未能判定（重新計算以取得 DF）";
    case "mixed-classes":
      return "Daylight supply: mixed (by room) / 日光供應：混合（按房間）";
    case "class": {
      const word = officialDaylightSupplyClassWord(display.supplyClass);
      const [enWord, zhWord] = word.split(" / ");
      const df = display.dfPercent.toFixed(1);
      return `Daylight supply: ${enWord} (DF ${df}%) / 日光供應：${zhWord}（DF ${df}%）`;
    }
  }
}

/** Single-language report text; empty when the class line should be omitted. */
export function officialDaylightSupplyClassReportText(
  display: OfficialDaylightSupplyClassDisplay,
  lang: "zh" | "en" | undefined
): string {
  const label = officialDaylightSupplyClassDisplayLabel(display);
  if (!label) return "";
  const [en, zh] = label.split(" / ");
  return lang === "zh" ? zh! : en!;
}

export function officialDaylightSupplyClassDisplayForRoom(
  settings: OfficialEnergySettings,
  room: RoomV2,
  daylight: DaylightResults | null | undefined,
  lightingStandardId?: string | null
): OfficialDaylightSupplyClassDisplay {
  const energy = officialNormalizeEnergySettings(settings);
  const resolved = officialResolveDaylightDependencyForRoom(
    energy,
    room,
    daylight,
    lightingStandardId
  );
  return officialResolveDaylightSupplyClassDisplay({
    automaticDaylightDimming: energy.automaticDaylightDimming,
    source: resolved.source,
    daylightBasis: resolved.daylightBasis,
    dfFraction: officialDaylightSupplyDfFraction(daylight),
  });
}

/**
 * Storey / project display for the daylight supply class. Same class across all
 * DF-based rooms → that class with power-weighted average DF%; mixed classes →
 * mixed-classes; any daylight-mean basis → unavailable; only no-daylight rooms →
 * no-daylight. Display only — does not change Fd or energy.
 */
export function officialDaylightSupplyClassDisplayForRooms(
  rooms: RoomV2[],
  results: ResultsV2,
  settings: OfficialEnergySettings,
  options?: { storeyId?: string; lightingStandardId?: string | null }
): OfficialDaylightSupplyClassDisplay {
  const energy = officialNormalizeEnergySettings(settings);
  if (!energy.automaticDaylightDimming) return { kind: "hidden" };

  let anyClass = false;
  let anyUnavailable = false;
  let anyNoDaylight = false;
  let anyAuto = false;
  const classes = new Set<OfficialDaylightSupplyClass>();
  let wattsSum = 0;
  let weightedDf = 0;

  for (const room of rooms) {
    if (options?.storeyId && room.storeyId !== options.storeyId) continue;
    const calc = results.byRoomId[room.id];
    if (!calc) continue;
    const daylight = results.daylightByRoomId?.[room.id];
    const display = officialDaylightSupplyClassDisplayForRoom(
      energy,
      room,
      daylight,
      options?.lightingStandardId
    );
    if (display.kind === "hidden") continue;
    if (display.kind === "no-daylight") {
      anyNoDaylight = true;
      continue;
    }
    anyAuto = true;
    if (display.kind === "unavailable" || display.kind === "mixed-classes") {
      anyUnavailable = true;
      continue;
    }
    anyClass = true;
    classes.add(display.supplyClass);
    const watts =
      typeof calc.summary.totalWatts === "number" && Number.isFinite(calc.summary.totalWatts)
        ? Math.max(0, calc.summary.totalWatts)
        : 0;
    if (watts > 0) {
      wattsSum += watts;
      weightedDf += watts * (display.dfPercent / 100);
    } else {
      // Still count the DF once so a zero-watt room can show a class alone.
      wattsSum += 1;
      weightedDf += display.dfPercent / 100;
    }
  }

  if (anyUnavailable) return { kind: "unavailable" };
  if (anyClass) {
    if (classes.size > 1) return { kind: "mixed-classes" };
    const supplyClass = [...classes][0]!;
    const dfFraction = wattsSum > 0 ? weightedDf / wattsSum : null;
    if (dfFraction == null) return { kind: "unavailable" };
    return {
      kind: "class",
      supplyClass,
      dfPercent: dfFraction * 100,
    };
  }
  if (anyNoDaylight || anyAuto) return { kind: "no-daylight" };
  return { kind: "hidden" };
}

export function officialProjectDaylightSupplyClassDisplay(
  scene: ProjectSceneV2,
  results: ResultsV2
): OfficialDaylightSupplyClassDisplay {
  return officialDaylightSupplyClassDisplayForRooms(
    scene.rooms,
    results,
    officialEnergyOf(scene),
    { lightingStandardId: scene.ui?.lightingStandard }
  );
}

function resolveDaylightDependencyForRoomWithoutRoomFd(
  settings: OfficialEnergySettings,
  room: RoomV2,
  daylight: DaylightResults | null | undefined,
  lightingStandardId?: string | null
): OfficialDaylightDependencyResolution {
  const energy = officialNormalizeEnergySettings(settings);
  const maintainedTargetLux = officialMaintainedTargetLuxForRoom(room, lightingStandardId);
  // Room daylight control type if set, otherwise the control type of the settings.
  const daylightControlType = officialDaylightControlTypeForRoom(energy, room).daylightControlType;
  if (!daylight) {
    return officialResolveDaylightDependencyFactor({
      automaticDaylightDimming: energy.automaticDaylightDimming,
      userDaylightDependencyFactor: energy.daylightDependencyFactor,
      maintainedTargetLux,
      daylightControlType,
    });
  }
  return officialResolveDaylightDependencyFactor({
    automaticDaylightDimming: energy.automaticDaylightDimming,
    userDaylightDependencyFactor: energy.daylightDependencyFactor,
    daylightMeanLux: daylight.summary?.eave,
    daylightFactorAve: daylight.summary?.dfAve,
    energyOvercastDfAve: daylight.energyOvercastDfAve,
    energyOvercastDesignOutdoorLux: daylight.energyOvercastDesignOutdoorLux,
    outdoorHorizontalLux: daylight.outdoorHorizontalLux,
    designOutdoorHorizontalLux: daylight.designOutdoorHorizontalLux,
    maintainedTargetLux,
    daylightControlType,
  });
}

/**
 * Effective Fd of one room, with the optional room Fd
 * (room.energy.daylightDependencyFactor):
 * - automatic dimming off: room Fd if set, otherwise the project Fd;
 * - automatic dimming on, daylight calculated: the derived Fd (the room Fd does
 *   not override derived daylight control);
 * - automatic dimming on, no daylight: room Fd if set, otherwise the project Fd
 *   fallback.
 * Rooms without a room Fd get exactly the previous resolution.
 */
export function officialResolveDaylightDependencyForRoom(
  settings: OfficialEnergySettings,
  room: RoomV2,
  daylight: DaylightResults | null | undefined,
  lightingStandardId?: string | null
): OfficialDaylightDependencyResolution {
  const resolved = resolveDaylightDependencyForRoomWithoutRoomFd(
    settings,
    room,
    daylight,
    lightingStandardId
  );
  const roomFd = officialRoomDaylightDependencyFactor(room);
  if (roomFd == null || resolved.source === "automatic-daylight") return resolved;
  return { ...resolved, daylightDependencyFactor: roomFd };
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
  daylightDependencyFactor: number,
  /** Room whose MF drives Fc when constant illuminance control is on (and whose room FA, if any, applies). */
  room?: (Pick<RoomV2, "calc"> & { energy?: RoomV2["energy"] }) | null
): CalcResults {
  const energy = officialEnergySettingsForRoom(officialNormalizeEnergySettings(settings), room);
  const fd = clampOfficialEnergyFactor(
    daylightDependencyFactor,
    DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR
  );
  const watts = results.summary.totalWatts;
  const area = results.summary.areaM2;
  const metrics = officialLightingEnergyMetricsForSettings(
    watts,
    area,
    energy,
    fd,
    room && officialConstantIlluminanceControlOn(energy)
      ? officialEffectiveConstantIlluminanceFactorForRoom(energy, room)
      : room && officialRoomConstantIlluminanceControl(room) === "constant-illuminance"
        ? officialEffectiveConstantIlluminanceFactorForRoom(settings, room)
      : undefined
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
  if (
    !energy.automaticDaylightDimming &&
    !officialRoomsHaveDaylightDependencyFactorOverride(
      options?.storeyId ? rooms.filter((room) => room.storeyId === options.storeyId) : rooms
    )
  ) {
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
  const bases = new Set<OfficialDaylightDependencyBasis>();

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
      if (resolved.daylightBasis) bases.add(resolved.daylightBasis);
    } else if (resolved.source === "user-fallback-no-daylight") {
      anyFallback = true;
    }
    if (watts > 0) {
      wattsSum += watts;
      weightedFd += watts * resolved.daylightDependencyFactor;
    }
  }

  if (wattsSum <= 0) {
    if (anyAuto && lastAuto) return { ...lastAuto, daylightBasis: aggregateDaylightBasis(bases) };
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
      daylightControlFactor: lastAuto?.daylightControlFactor ?? officialDaylightControlFactor(energy.daylightControlType),
      daylightRatio: lastAuto?.daylightRatio ?? null,
      maintainedTargetLux: lastAuto?.maintainedTargetLux ?? DEFAULT_MAINTAINED_TARGET_LUX,
      daylightBasis: aggregateDaylightBasis(bases),
    };
  }
  return {
    daylightDependencyFactor: fd,
    source: anyFallback ? "user-fallback-no-daylight" : "user",
    daylightSupplyFactor: null,
    daylightControlFactor: null,
    daylightRatio: null,
    maintainedTargetLux: anyFallback ? DEFAULT_MAINTAINED_TARGET_LUX : null,
    daylightBasis: null,
  };
}

function aggregateDaylightBasis(
  bases: Set<OfficialDaylightDependencyBasis>
): OfficialDaylightDependencyBasis | null {
  if (bases.size === 0) return null;
  if (bases.size > 1 || bases.has("mixed")) return "mixed";
  return [...bases][0]!;
}

/**
 * Daylight basis of the project-level effective Fd across all calculated rooms
 * (for the Full PDF project summary). Null when automatic dimming is off or no
 * room derives Fd from daylight.
 */
export function officialProjectDaylightDependencyBasis(
  scene: ProjectSceneV2,
  results: ResultsV2
): OfficialDaylightDependencyBasis | null {
  const energy = officialEnergyOf(scene);
  if (!energy.automaticDaylightDimming) return null;
  const bases = new Set<OfficialDaylightDependencyBasis>();
  for (const room of scene.rooms) {
    if (!results.byRoomId[room.id]) continue;
    const resolved = officialResolveDaylightDependencyForRoom(
      energy,
      room,
      results.daylightByRoomId?.[room.id],
      scene.ui?.lightingStandard
    );
    if (resolved.source === "automatic-daylight" && resolved.daylightBasis) {
      bases.add(resolved.daylightBasis);
    }
  }
  return aggregateDaylightBasis(bases);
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
  const split = officialOperatingHoursSplit(energy);
  const occupancy = officialResolveOccupancyFactor(energy);
  const fcOn = officialConstantIlluminanceControlOn(energy);
  // Room FA / room annual hours overrides can give rooms different effective Fo or
  // hours, so the project total then sums the room energies (like the
  // automatic-dimming / Fc-control paths).
  const roomOverride = officialRoomsHaveEnergyOverride(scene.rooms);
  const roomHoursOverride = officialRoomsHaveAnnualOperatingHoursOverride(scene.rooms);
  const roomFcOverride = officialRoomsHaveConstantIlluminanceControlOverride(scene.rooms);
  // Room Pci / Pem: parasitic per room with each room's own densities (and tp).
  const roomParasiticPowerOverride = officialRoomsHaveParasiticPowerOverride(scene.rooms);
  const perRoomParasitic = roomHoursOverride || roomParasiticPowerOverride;
  if (!energy.automaticDaylightDimming && !fcOn && !roomOverride) {
    return officialLightingEnergyMetricsForSettings(
      totalWattsFallback,
      totalAreaM2,
      energy,
      energy.daylightDependencyFactor
    );
  }

  let wattsSum = 0;
  let energySum = 0;
  let unadjustedSum = 0;
  let weightedFd = 0;
  let weightedFc = 0;
  let anyRoom = false;
  let roomParasiticSum = 0;
  const lightingStandardId = scene.ui?.lightingStandard;

  for (const room of scene.rooms) {
    const calc = results.byRoomId[room.id];
    if (!calc) {
      // Not calculated: no operating energy, but its floor area still has parasitic energy.
      if (perRoomParasitic) {
        roomParasiticSum += officialParasiticEnergyForRoom(room, null, energy);
      }
      continue;
    }
    const watts =
      typeof calc.summary.totalWatts === "number" && Number.isFinite(calc.summary.totalWatts)
        ? Math.max(0, calc.summary.totalWatts)
        : 0;
    if (watts <= 0 && !perRoomParasitic) continue;
    if (watts > 0) anyRoom = true;
    if (perRoomParasitic) {
      // Per-room parasitic: each room's floor area × its own tp (room hours when set).
      roomParasiticSum += officialParasiticEnergyForRoom(room, calc, energy);
    }
    if (watts <= 0) continue;
    const daylight = results.daylightByRoomId?.[room.id];
    const resolved = officialResolveDaylightDependencyForRoom(
      energy,
      room,
      daylight,
      lightingStandardId
    );
    const roomFc =
      fcOn || roomFcOverride
        ? officialEffectiveConstantIlluminanceFactorForRoom(energy, room)
        : energy.constantIlluminanceFactor;
    const m = officialLightingEnergyMetricsForSettings(
      watts,
      0,
      officialEnergySettingsForRoom(energy, room),
      resolved.daylightDependencyFactor,
      roomFc
    );
    wattsSum += watts;
    weightedFc += watts * roomFc;
    weightedFd += watts * m.daylightDependencyFactor;
    // Operating energy only: with area 0 no parasitic is added here.
    energySum += m.operatingEnergyKwh !== undefined ? m.operatingEnergyKwh ?? 0 : m.annualEnergyKwh ?? 0;
    if (roomHoursOverride) {
      unadjustedSum += officialRoomUnadjustedOperatingEnergyKwh(watts, room, energy);
    }
  }

  if (!anyRoom) {
    // No calculated rooms: no room MF to derive Fc from, so the user-set Fc is kept.
    const fallback = officialLightingEnergyMetricsForSettings(
      totalWattsFallback,
      totalAreaM2,
      energy,
      energy.daylightDependencyFactor
    );
    if (!perRoomParasitic) return fallback;
    // Room hours set but no calculated room power: operating energy as above (project
    // hours), parasitic per room from each room's floor area and its own tp.
    const operatingOnly: OfficialLightingEnergyMetrics = { ...fallback };
    if (fallback.parasiticInUse) {
      operatingOnly.annualEnergyKwh = fallback.operatingEnergyKwh ?? null;
      operatingOnly.leni =
        operatingOnly.annualEnergyKwh != null && totalAreaM2 > 0
          ? operatingOnly.annualEnergyKwh / totalAreaM2
          : fallback.leni;
      delete operatingOnly.operatingEnergyKwh;
      delete operatingOnly.parasiticEnergyKwh;
      delete operatingOnly.parasiticInUse;
    }
    return officialApplySummedParasiticEnergy(
      operatingOnly,
      energy,
      roomParasiticSum,
      totalAreaM2,
      roomParasiticPowerOverride
    );
  }

  const area =
    typeof totalAreaM2 === "number" && Number.isFinite(totalAreaM2) && totalAreaM2 > 0
      ? totalAreaM2
      : 0;
  // Power-weighted effective Fd across rooms (unchanged meaning with or without the split).
  const effectiveFd =
    wattsSum > 0
      ? clampOfficialEnergyFactor(weightedFd / wattsSum, DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR)
      : energy.daylightDependencyFactor;

  const operating: OfficialLightingEnergyMetrics = {
    installedPowerW: wattsSum,
    lpd: area > 0 && wattsSum > 0 ? wattsSum / area : null,
    annualEnergyKwh: wattsSum > 0 ? energySum : null,
    leni: wattsSum > 0 && area > 0 ? energySum / area : null,
    annualOperatingHours: split.annualOperatingHours,
    occupancyFactor: occupancy.effectiveOccupancyFactor,
    ...(occupancy.automatic
      ? {
          userOccupancyFactor: occupancy.userOccupancyFactor,
          occupancyControlType: occupancy.occupancyControlType,
        }
      : {}),
    constantIlluminanceFactor:
      (fcOn || roomFcOverride) && wattsSum > 0
        ? clampOfficialEnergyFactor(
            Math.round((weightedFc / wattsSum) * 1e6) / 1e6,
            DEFAULT_CONSTANT_ILLUMINANCE_FACTOR
          )
        : energy.constantIlluminanceFactor,
    daylightDependencyFactor: effectiveFd,
    daytimeOperatingHours: split.inUse ? split.daytimeOperatingHours : null,
    nighttimeOperatingHours: split.inUse ? split.nighttimeOperatingHours : null,
    hoursSplitInUse: split.inUse,
    ...(roomHoursOverride && wattsSum > 0
      ? { unadjustedOperatingEnergyKwh: unadjustedSum }
      : {}),
  };
  if (perRoomParasitic) {
    // Rooms with their own hours can have different parasitic hours, and rooms with
    // their own Pci / Pem different densities: sum per room.
    return officialApplySummedParasiticEnergy(
      operating,
      energy,
      roomParasiticSum,
      totalAreaM2,
      roomParasiticPowerOverride
    );
  }
  // Rooms above were summed with area 0 (operating energy only); add project parasitic once.
  return officialApplyParasiticEnergy(operating, energy, totalAreaM2);
}

function officialRoomParasiticDensity(room: OfficialRoomEnergyLike, key: "controlStandbyPowerDensity" | "emergencyChargingPowerDensity"): number | null {
  const energy = room?.energy;
  if (!energy || typeof energy !== "object") return null;
  const raw = (energy as Record<string, unknown>)[key];
  if (raw === undefined || raw === null) return null;
  if (typeof raw === "string" && raw.trim() === "") return null;
  if (typeof raw !== "number" && typeof raw !== "string") return null;
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n)) return null;
  return Math.min(MAX_PARASITIC_POWER_DENSITY, Math.max(MIN_PARASITIC_POWER_DENSITY, n));
}

/**
 * Optional stored room control standby power density Pci (0–100 W/m²) from
 * room.energy.controlStandbyPowerDensity, or null when the room has no override
 * ("Use project"). A missing, blank, or non-numeric room value is "not set".
 */
export function officialRoomControlStandbyPowerDensity(room: OfficialRoomEnergyLike): number | null {
  return officialRoomParasiticDensity(room, "controlStandbyPowerDensity");
}

/**
 * Optional stored room emergency-lighting charging power density Pem (0–100 W/m²)
 * from room.energy.emergencyChargingPowerDensity, or null when not set.
 */
export function officialRoomEmergencyChargingPowerDensity(room: OfficialRoomEnergyLike): number | null {
  return officialRoomParasiticDensity(room, "emergencyChargingPowerDensity");
}

/**
 * Optional room Pci / Pem field parse for the editor: blank / in-progress sign →
 * null (not set, clears the room value); typed negatives → 0; otherwise clamp 0–100.
 * Non-numeric text → null (not set).
 */
export function parseOfficialRoomParasiticPowerDensityInput(raw: unknown): number | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed === "" || trimmed === "-" || trimmed === "+") return null;
    if (/^-/.test(trimmed)) return MIN_PARASITIC_POWER_DENSITY;
    if (!Number.isFinite(Number(trimmed))) return null;
  }
  if (typeof raw === "number" && Number.isFinite(raw) && raw < 0) {
    return MIN_PARASITIC_POWER_DENSITY;
  }
  return officialRoomParasiticDensity(
    { energy: { controlStandbyPowerDensity: raw as number } },
    "controlStandbyPowerDensity"
  );
}

function officialRoomWithParasiticDensity<T extends { energy?: OfficialRoomEnergyOverrides }>(
  room: T,
  key: "controlStandbyPowerDensity" | "emergencyChargingPowerDensity",
  value: number | null
): T {
  const next = value == null ? null : officialRoomParasiticDensity({ energy: { [key]: value } }, key);
  const { energy: oldEnergy, ...rest } = room;
  const old = (oldEnergy ?? {}) as Record<string, unknown>;
  const energyRest: Record<string, unknown> = { ...old };
  delete energyRest[key];
  if (next == null) {
    if (Object.keys(energyRest).length === 0) return rest as T;
    return { ...(rest as T), energy: energyRest as OfficialRoomEnergyOverrides };
  }
  return { ...(rest as T), energy: { ...energyRest, [key]: next } as OfficialRoomEnergyOverrides };
}

/** Store a room Pci override (clamped 0–100) on the room, or remove it when null ("Use project"). */
export function officialRoomWithControlStandbyPowerDensity<
  T extends { energy?: OfficialRoomEnergyOverrides },
>(room: T, controlStandbyPowerDensity: number | null): T {
  return officialRoomWithParasiticDensity(room, "controlStandbyPowerDensity", controlStandbyPowerDensity);
}

/** Store a room Pem override (clamped 0–100) on the room, or remove it when null ("Use project"). */
export function officialRoomWithEmergencyChargingPowerDensity<
  T extends { energy?: OfficialRoomEnergyOverrides },
>(room: T, emergencyChargingPowerDensity: number | null): T {
  return officialRoomWithParasiticDensity(room, "emergencyChargingPowerDensity", emergencyChargingPowerDensity);
}

/** True when the room stores a room Pci or a room Pem. */
export function officialRoomHasParasiticPowerOverride(room: OfficialRoomEnergyLike): boolean {
  return (
    officialRoomControlStandbyPowerDensity(room) != null ||
    officialRoomEmergencyChargingPowerDensity(room) != null
  );
}

/** True when any of the rooms stores a room Pci or a room Pem override. */
export function officialRoomsHaveParasiticPowerOverride(
  rooms: readonly OfficialRoomEnergyLike[] | null | undefined
): boolean {
  return !!rooms && rooms.some((room) => officialRoomHasParasiticPowerOverride(room));
}

/**
 * Settings used for one room's parasitic energy: the room's Pci when set, otherwise
 * the project Pci; the same for Pem; plus the room's annual hours when set. Rooms
 * without room Pci / Pem get the hours-adjusted settings unchanged.
 */
export function officialEnergySettingsForRoomParasitic(
  settings: OfficialEnergySettings,
  room: OfficialRoomEnergyLike
): OfficialEnergySettings {
  const withHours = officialEnergySettingsForRoomHours(settings, room);
  const pci = officialRoomControlStandbyPowerDensity(room);
  const pem = officialRoomEmergencyChargingPowerDensity(room);
  if (pci == null && pem == null) return withHours;
  const base = withHours === settings ? officialNormalizeEnergySettings(settings) : withHours;
  return {
    ...base,
    ...(pci != null ? { controlStandbyPowerDensity: pci } : {}),
    ...(pem != null ? { emergencyChargingPowerDensity: pem } : {}),
  };
}

export type OfficialParasiticPowerScopeSummary = {
  /** True when at least one room in the scope stores a room Pci or Pem. */
  hasRoomOverride: boolean;
  /** True when the rooms in the scope do not all use the same effective Pci + Pem pair. */
  differs: boolean;
  /** Effective Pci shared by every room; null when they differ or there are no rooms. */
  sharedControlStandbyPowerDensity: number | null;
  /** Effective Pem shared by every room; null when they differ or there are no rooms. */
  sharedEmergencyChargingPowerDensity: number | null;
};

/** Effective Pci / Pem across the rooms of a storey or project, for display. */
export function officialParasiticPowerScopeSummary(
  settings: OfficialEnergySettings,
  rooms: readonly OfficialRoomEnergyLike[] | null | undefined
): OfficialParasiticPowerScopeSummary {
  const energy = officialNormalizeEnergySettings(settings);
  const list = rooms ?? [];
  const hasRoomOverride = officialRoomsHaveParasiticPowerOverride(list);
  const pairs = list.map((room) => ({
    pci: officialRoomControlStandbyPowerDensity(room) ?? energy.controlStandbyPowerDensity ?? 0,
    pem: officialRoomEmergencyChargingPowerDensity(room) ?? energy.emergencyChargingPowerDensity ?? 0,
  }));
  const first = pairs[0];
  const same =
    !!first &&
    pairs.every((p) => Math.abs(p.pci - first.pci) < 1e-9 && Math.abs(p.pem - first.pem) < 1e-9);
  return {
    hasRoomOverride,
    differs: hasRoomOverride && !same,
    sharedControlStandbyPowerDensity: same && first ? first.pci : null,
    sharedEmergencyChargingPowerDensity: same && first ? first.pem : null,
  };
}

/**
 * Simplified parasitic energy (kWh/a) of one room: (Pci + Pem) × room floor area ×
 * tp_room / 1000, with tp_room = max(0, 8760 − room annual hours) using the room's
 * own annual hours when set, otherwise the project annual hours. Power densities
 * stay the project settings. The room floor area is the calculated area when
 * available, otherwise the polygon area.
 */
export function officialParasiticEnergyForRoom(
  room: RoomV2,
  calc: Pick<CalcResults, "summary"> | null | undefined,
  settings: OfficialEnergySettings
): number {
  // Room Pci / Pem when set, otherwise the project densities; room hours when set.
  const roomSettings = officialEnergySettingsForRoomParasitic(settings, room);
  const calcArea = calc?.summary?.areaM2;
  const area =
    typeof calcArea === "number" && Number.isFinite(calcArea) && calcArea > 0
      ? calcArea
      : roomAreaM2(room);
  return officialParasiticEnergy(roomSettings, area).parasiticEnergyKwh;
}

/**
 * Add an already-summed per-room parasitic energy to operating metrics.
 * Same rules as officialApplyParasiticEnergy: unchanged when the parasitic sum is 0.
 */
export function officialApplySummedParasiticEnergy(
  metrics: OfficialLightingEnergyMetrics,
  settings: OfficialEnergySettings | null | undefined,
  parasiticEnergyKwh: number,
  areaM2: number,
  /**
   * True when some room stores a room Pci / Pem: the summed parasitic may then be
   * > 0 even when the project Pci and Pem are 0.
   */
  roomParasiticPowerOverride = false
): OfficialLightingEnergyMetrics {
  if (!settings) return metrics;
  if (!roomParasiticPowerOverride && !officialEnergyHasParasiticInputs(settings)) return metrics;
  if (!(parasiticEnergyKwh > 0)) return metrics;
  const operating = metrics.annualEnergyKwh;
  const total = (operating ?? 0) + parasiticEnergyKwh;
  const area = typeof areaM2 === "number" && Number.isFinite(areaM2) && areaM2 > 0 ? areaM2 : 0;
  return {
    ...metrics,
    annualEnergyKwh: total,
    leni: area > 0 ? total / area : metrics.leni,
    operatingEnergyKwh: operating,
    parasiticEnergyKwh,
    parasiticInUse: true,
  };
}

export type OfficialParasiticEnergy = {
  /** Control standby power density Pci (W/m²). */
  controlStandbyPowerDensity: number;
  /** Emergency-lighting charging power density Pem (W/m²). */
  emergencyChargingPowerDensity: number;
  /** Pci + Pem (W/m²). */
  parasiticPowerDensity: number;
  /** Annual operating hours used (h/a). */
  annualOperatingHours: number;
  /**
   * Simplified parasitic hours tp = max(0, 8760 − annual operating hours): the hours
   * of the year outside lighting operation, when controls stay on standby and
   * emergency luminaires charge.
   */
  parasiticHours: number;
  /** Floor area used (m²); 0 when unusable. */
  areaM2: number;
  /** Parasitic energy (kWh/a) = (Pci + Pem) × area × tp / 1000. */
  parasiticEnergyKwh: number;
  /** True when either input is > 0. */
  inputsSet: boolean;
};

/**
 * Simplified parasitic / standby lighting energy for a floor area.
 * Documented simplified approach (not a full EN 15193 parasitic table):
 *   tp = max(0, 8760 − annual operating hours)
 *   Wp = (Pci + Pem) × area × tp / 1000   (kWh/a)
 * Both inputs default to 0, so Wp = 0 unless the user enters a value.
 */
export function officialParasiticEnergy(
  settings: OfficialEnergySettings | null | undefined,
  areaM2: number
): OfficialParasiticEnergy {
  const energy = officialNormalizeEnergySettings(settings);
  const pci = energy.controlStandbyPowerDensity ?? DEFAULT_CONTROL_STANDBY_POWER_DENSITY;
  const pem = energy.emergencyChargingPowerDensity ?? DEFAULT_EMERGENCY_CHARGING_POWER_DENSITY;
  const density = pci + pem;
  const annual = energy.annualOperatingHours;
  const tp = Math.max(0, HOURS_PER_YEAR - annual);
  const area = typeof areaM2 === "number" && Number.isFinite(areaM2) && areaM2 > 0 ? areaM2 : 0;
  return {
    controlStandbyPowerDensity: pci,
    emergencyChargingPowerDensity: pem,
    parasiticPowerDensity: density,
    annualOperatingHours: annual,
    parasiticHours: tp,
    areaM2: area,
    parasiticEnergyKwh: (density * area * tp) / 1000,
    inputsSet: density > 0,
  };
}

/** True when either parasitic power-density input is greater than 0. */
export function officialEnergyHasParasiticInputs(
  settings: OfficialEnergySettings | null | undefined
): boolean {
  return officialParasiticEnergy(settings, 0).inputsSet;
}

/**
 * Add simplified parasitic energy to operating metrics for `areaM2`.
 * Returns the metrics unchanged (no extra fields) when parasitic energy is 0,
 * so both inputs at 0 — or annual hours of 8760, or no usable area — keep the
 * previous annual energy and LENI exactly. When parasitic energy > 0:
 *   annual lighting energy = (operating energy ?? 0) + parasitic energy
 *   LENI = annual lighting energy / area
 * A room / storey with no installed power (operating energy null) then shows its
 * parasitic energy instead of "—".
 */
export function officialApplyParasiticEnergy(
  metrics: OfficialLightingEnergyMetrics,
  settings: OfficialEnergySettings | null | undefined,
  areaM2: number
): OfficialLightingEnergyMetrics {
  if (!settings) return metrics;
  const p = officialParasiticEnergy(settings, areaM2);
  if (!(p.parasiticEnergyKwh > 0)) return metrics;
  const operating = metrics.annualEnergyKwh;
  const total = (operating ?? 0) + p.parasiticEnergyKwh;
  return {
    ...metrics,
    annualEnergyKwh: total,
    leni: p.areaM2 > 0 ? total / p.areaM2 : metrics.leni,
    operatingEnergyKwh: operating,
    parasiticEnergyKwh: p.parasiticEnergyKwh,
    parasiticInUse: true,
  };
}

function formatKwhNumber(kwh: number | null | undefined): string {
  if (kwh == null || !Number.isFinite(kwh)) return "—";
  return kwh.toFixed(1);
}

/**
 * Build energy metrics for breakdown presentation from already-calculated
 * summary totals. Does not recompute annual energy or LENI. When parasitic
 * metrics are present they are returned unchanged.
 */
export function officialEnergyMetricsForBreakdownPresentation(
  summary: {
    totalWatts: number;
    areaM2: number;
    lpd?: number | null;
    annualEnergyKwh?: number | null;
    leni?: number | null;
  },
  meta?: {
    annualOperatingHours?: number;
    occupancyFactor?: number;
    constantIlluminanceFactor?: number;
    daylightDependencyFactor?: number;
  } | null,
  parasiticMetrics?: OfficialLightingEnergyMetrics | null,
  hoursSplit?: {
    daytimeOperatingHours: number;
    nighttimeOperatingHours: number;
    inUse: boolean;
  } | null
): OfficialLightingEnergyMetrics {
  if (parasiticMetrics?.parasiticInUse === true) {
    return parasiticMetrics;
  }
  // Room-hours totals may store unadjustedOperatingEnergyKwh even when there is
  // no parasitic energy; use that full metrics object for the breakdown.
  if (
    parasiticMetrics != null &&
    typeof parasiticMetrics.unadjustedOperatingEnergyKwh === "number" &&
    Number.isFinite(parasiticMetrics.unadjustedOperatingEnergyKwh)
  ) {
    if (hoursSplit?.inUse) {
      return {
        ...parasiticMetrics,
        daytimeOperatingHours: hoursSplit.daytimeOperatingHours,
        nighttimeOperatingHours: hoursSplit.nighttimeOperatingHours,
        hoursSplitInUse: true,
      };
    }
    return {
      ...parasiticMetrics,
      daytimeOperatingHours: parasiticMetrics.daytimeOperatingHours ?? null,
      nighttimeOperatingHours: parasiticMetrics.nighttimeOperatingHours ?? null,
      hoursSplitInUse: parasiticMetrics.hoursSplitInUse ?? false,
    };
  }
  const hours = clampAnnualOperatingHours(
    meta?.annualOperatingHours ?? DEFAULT_ANNUAL_OPERATING_HOURS
  );
  const base: OfficialLightingEnergyMetrics = {
    installedPowerW:
      typeof summary.totalWatts === "number" && Number.isFinite(summary.totalWatts) && summary.totalWatts > 0
        ? summary.totalWatts
        : 0,
    lpd: summary.lpd ?? null,
    annualEnergyKwh: summary.annualEnergyKwh ?? null,
    leni: summary.leni ?? null,
    annualOperatingHours: hours,
    occupancyFactor: clampOfficialEnergyFactor(
      meta?.occupancyFactor ?? DEFAULT_OCCUPANCY_FACTOR,
      DEFAULT_OCCUPANCY_FACTOR
    ),
    constantIlluminanceFactor: clampOfficialEnergyFactor(
      meta?.constantIlluminanceFactor ?? DEFAULT_CONSTANT_ILLUMINANCE_FACTOR,
      DEFAULT_CONSTANT_ILLUMINANCE_FACTOR
    ),
    daylightDependencyFactor: clampOfficialEnergyFactor(
      meta?.daylightDependencyFactor ?? DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR,
      DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR
    ),
  };
  if (hoursSplit?.inUse) {
    return {
      ...base,
      daytimeOperatingHours: hoursSplit.daytimeOperatingHours,
      nighttimeOperatingHours: hoursSplit.nighttimeOperatingHours,
      hoursSplitInUse: true,
    };
  }
  return {
    ...base,
    daytimeOperatingHours: null,
    nighttimeOperatingHours: null,
    hoursSplitInUse: false,
  };
}

/**
 * Unadjusted operating energy (kWh/a) = installed power × annual hours / 1000.
 * Presentation only — does not change annualEnergyKwh or LENI. Null when there
 * is no calculated installed power.
 */
export function officialUnadjustedOperatingEnergyKwh(
  metrics: OfficialLightingEnergyMetrics
): number | null {
  const stored = metrics.unadjustedOperatingEnergyKwh;
  if (typeof stored === "number" && Number.isFinite(stored)) {
    return stored;
  }
  if (!(metrics.installedPowerW > 0)) return null;
  const hours = clampAnnualOperatingHours(metrics.annualOperatingHours);
  return (metrics.installedPowerW * hours) / 1000;
}

/**
 * Operating energy after effective Fo, Fc and Fd (and the day/night split when
 * in use). Presentation only. When parasitic energy is included, uses the
 * stored operatingEnergyKwh; otherwise uses annualEnergyKwh. Null when there
 * is no calculated installed power.
 */
export function officialOperatingEnergyAfterFactorsKwh(
  metrics: OfficialLightingEnergyMetrics
): number | null {
  if (!(metrics.installedPowerW > 0)) return null;
  if (metrics.parasiticInUse === true) {
    const op = metrics.operatingEnergyKwh;
    return op != null && Number.isFinite(op) ? op : null;
  }
  const annual = metrics.annualEnergyKwh;
  return annual != null && Number.isFinite(annual) ? annual : null;
}

/** Parasitic energy for presentation; null when not included or not positive. */
export function officialParasiticEnergyForBreakdown(
  metrics: OfficialLightingEnergyMetrics
): number | null {
  if (metrics.parasiticInUse !== true) return null;
  const p = metrics.parasiticEnergyKwh;
  return p != null && Number.isFinite(p) && p > 0 ? p : null;
}

/**
 * Compact bilingual energy breakdown for the Calculation results strip.
 * Returns null when there is no calculated power and no parasitic total
 * (keeps the existing "—" behaviour).
 */
export function formatOfficialEnergyBreakdownSub(
  metrics: OfficialLightingEnergyMetrics
): string | null {
  const unadj = officialUnadjustedOperatingEnergyKwh(metrics);
  const after = officialOperatingEnergyAfterFactorsKwh(metrics);
  const parasitic = officialParasiticEnergyForBreakdown(metrics);
  const total = metrics.annualEnergyKwh;
  if (unadj == null && after == null && parasitic == null && (total == null || !Number.isFinite(total))) {
    return null;
  }
  const u = formatKwhNumber(unadj);
  const a = formatKwhNumber(after);
  const t = formatKwhNumber(total);
  const partsEn = [`Unadjusted ${u}`, `After Fo·Fc·Fd ${a}`];
  const partsZh = [`未調整 ${u}`, `調整後 ${a}`];
  if (parasitic != null) {
    const p = formatKwhNumber(parasitic);
    partsEn.push(`Parasitic ${p}`);
    partsZh.push(`寄生 ${p}`);
  }
  partsEn.push(`Total ${t} kWh/a`);
  partsZh.push(`合計 ${t} kWh/a`);
  return `${partsEn.join(" · ")} / ${partsZh.join(" · ")}`;
}

/**
 * Full PDF energy-breakdown lines (presentation only). Empty when there is no
 * calculated power and no parasitic total. Does not change annual energy or LENI.
 */
export function officialEnergyBreakdownReportLines(
  metrics: OfficialLightingEnergyMetrics,
  lang: ReportLang | undefined
): string[] {
  const unadj = officialUnadjustedOperatingEnergyKwh(metrics);
  const after = officialOperatingEnergyAfterFactorsKwh(metrics);
  const parasitic = officialParasiticEnergyForBreakdown(metrics);
  const total = metrics.annualEnergyKwh;
  if (unadj == null && after == null && parasitic == null && (total == null || !Number.isFinite(total))) {
    return [];
  }
  const zh = lang === "zh";
  const lines: string[] = [];
  if (zh) {
    lines.push(`未調整運行能耗：${formatAnnualEnergyKwh(unadj)}（裝置功率 × 年運行時數 ÷ 1000）`);
    lines.push(
      metrics.hoursSplitInUse === true
        ? `調整後運行能耗（有效 Fo · Fc · Fd，日間／夜間）：${formatAnnualEnergyKwh(after)}`
        : `調整後運行能耗（有效 Fo · Fc · Fd）：${formatAnnualEnergyKwh(after)}`
    );
    if (parasitic != null) {
      lines.push(`寄生／待機能耗：${formatAnnualEnergyKwh(parasitic)}`);
    }
    lines.push(`年照明能耗（合計）：${formatAnnualEnergyKwh(total)}`);
    lines.push(`簡化 LENI：${formatLeni(metrics.leni)}`);
  } else {
    lines.push(
      `Unadjusted operating energy: ${formatAnnualEnergyKwh(unadj)} (installed power × annual hours / 1000)`
    );
    lines.push(
      metrics.hoursSplitInUse === true
        ? `Operating energy after Fo · Fc · Fd (day/night split): ${formatAnnualEnergyKwh(after)}`
        : `Operating energy after Fo · Fc · Fd: ${formatAnnualEnergyKwh(after)}`
    );
    if (parasitic != null) {
      lines.push(`Parasitic / standby energy: ${formatAnnualEnergyKwh(parasitic)}`);
    }
    lines.push(`Annual lighting energy (total): ${formatAnnualEnergyKwh(total)}`);
    lines.push(`Simplified LENI: ${formatLeni(metrics.leni)}`);
  }
  return lines;
}

/** Compact parasitic breakdown, e.g. "Operating 123.4 + parasitic 5.6 kWh/a". */
export function formatOfficialParasiticEnergySub(
  operatingEnergyKwh: number | null,
  parasiticEnergyKwh: number
): string {
  const op = formatKwhNumber(operatingEnergyKwh ?? 0);
  const par = formatKwhNumber(parasiticEnergyKwh);
  return `Operating ${op} + parasitic ${par} kWh/a / 運行 ${op} ＋ 寄生 ${par} kWh/a`;
}

function formatDensity(v: number): string {
  const r = Math.round(v * 1000) / 1000;
  return String(r);
}

/**
 * Full PDF lines for parasitic energy inputs, or [] when parasitic energy is not included.
 * Lists the two inputs (W/m²) and the hours assumption. Operating / parasitic /
 * total amounts are shown by officialEnergyBreakdownReportLines.
 */
export function officialParasiticEnergyReportLines(
  metrics: OfficialLightingEnergyMetrics,
  settings: OfficialEnergySettings | null | undefined,
  areaM2: number,
  lang: ReportLang | undefined
): string[] {
  if (metrics.parasiticInUse !== true || !((metrics.parasiticEnergyKwh ?? 0) > 0)) return [];
  const p = officialParasiticEnergy(settings, areaM2);
  const zh = lang === "zh";
  const pci = formatDensity(p.controlStandbyPowerDensity);
  const pem = formatDensity(p.emergencyChargingPowerDensity);
  const tp = formatOfficialOperatingHours(p.parasiticHours);
  const annual = formatOfficialOperatingHours(p.annualOperatingHours);
  // Amounts (operating / parasitic / total / LENI) are shown by the energy breakdown.
  if (zh) {
    return [
      `控制待機功率 Pci：${pci} W/m² · 應急照明充電功率 Pem：${pem} W/m²`,
      `寄生時數 tp：8760 − ${annual} = ${tp} 小時／年（照明不運行的時間）`,
    ];
  }
  return [
    `Control standby power Pci: ${pci} W/m² · Emergency-lighting charging power Pem: ${pem} W/m²`,
    `Parasitic hours tp: 8760 − ${annual} = ${tp} h/a (hours outside lighting operation)`,
  ];
}

function formatParasiticDensity(v: number): string {
  return v.toFixed(2);
}

/**
 * Full PDF parasitic lines for one room when the room stores a room Pci or Pem.
 * Null when the room has no room Pci / Pem (the lines stay as before).
 */
export function officialRoomParasiticPowerReportLines(
  metrics: OfficialLightingEnergyMetrics,
  settings: OfficialEnergySettings,
  room: OfficialRoomEnergyLike,
  areaM2: number,
  lang: ReportLang | undefined
): string[] | null {
  const roomPci = officialRoomControlStandbyPowerDensity(room);
  const roomPem = officialRoomEmergencyChargingPowerDensity(room);
  if (roomPci == null && roomPem == null) return null;
  const zh = lang === "zh";
  const project = officialNormalizeEnergySettings(settings);
  const roomSettings = officialEnergySettingsForRoomParasitic(settings, room);
  const p = officialParasiticEnergy(roomSettings, areaM2);
  const pci = formatParasiticDensity(p.controlStandbyPowerDensity);
  const pem = formatParasiticDensity(p.emergencyChargingPowerDensity);
  const projPci = formatParasiticDensity(project.controlStandbyPowerDensity ?? 0);
  const projPem = formatParasiticDensity(project.emergencyChargingPowerDensity ?? 0);
  const tp = formatOfficialOperatingHours(p.parasiticHours);
  const annual = formatOfficialOperatingHours(p.annualOperatingHours);
  const par = metrics.parasiticInUse === true && (metrics.parasiticEnergyKwh ?? 0) > 0
    ? (metrics.parasiticEnergyKwh as number)
    : 0;
  const pciNote = roomPci != null
    ? zh ? `（房間 Pci；專案 Pci ${projPci} 不適用於本房間）` : ` (room Pci; project Pci ${projPci} does not apply to this room)`
    : zh ? "（專案 Pci）" : " (project Pci)";
  const pemNote = roomPem != null
    ? zh ? `（房間 Pem；專案 Pem ${projPem} 不適用於本房間）` : ` (room Pem; project Pem ${projPem} does not apply to this room)`
    : zh ? "（專案 Pem）" : " (project Pem)";
  if (zh) {
    return [
      `控制待機功率 Pci：${pci} W/m²${pciNote} · 應急照明充電功率 Pem：${pem} W/m²${pemNote}`,
      `寄生時數 tp：8760 − ${annual} = ${tp} 小時／年（照明不運行的時間）`,
      `房間寄生能耗：（Pci ＋ Pem）× 樓面面積 × tp ÷ 1000 ＝ ${par.toFixed(1)} kWh/a`,
    ];
  }
  return [
    `Control standby power Pci: ${pci} W/m²${pciNote} · Emergency-lighting charging power Pem: ${pem} W/m²${pemNote}`,
    `Parasitic hours tp: 8760 − ${annual} = ${tp} h/a (hours outside lighting operation)`,
    `Room parasitic energy: (Pci + Pem) × floor area × tp ÷ 1000 = ${par.toFixed(1)} kWh/a`,
  ];
}

/**
 * Full PDF parasitic lines for a storey / project total when some room in the scope
 * stores a room Pci or Pem. Null when no room in the scope stores one.
 */
export function officialParasiticPowerScopeReportLines(
  metrics: OfficialLightingEnergyMetrics,
  settings: OfficialEnergySettings,
  rooms: readonly OfficialRoomEnergyLike[] | null | undefined,
  lang: ReportLang | undefined,
  roomHoursInScope = false
): string[] | null {
  const summary = officialParasiticPowerScopeSummary(settings, rooms);
  if (!summary.hasRoomOverride) return null;
  if (metrics.parasiticInUse !== true || !((metrics.parasiticEnergyKwh ?? 0) > 0)) return [];
  const zh = lang === "zh";
  const project = officialNormalizeEnergySettings(settings);
  const projPci = formatParasiticDensity(project.controlStandbyPowerDensity ?? 0);
  const projPem = formatParasiticDensity(project.emergencyChargingPowerDensity ?? 0);
  const lines: string[] = [];
  if (summary.differs || summary.sharedControlStandbyPowerDensity == null) {
    lines.push(
      zh
        ? `控制待機功率 Pci／應急照明充電功率 Pem：按房間不同（見各房間結果；專案 Pci ${projPci} W/m² · Pem ${projPem} W/m²）`
        : `Control standby power Pci / Emergency-lighting charging power Pem: parasitic power differs by room (see the room results; project Pci ${projPci} W/m² · Pem ${projPem} W/m²)`
    );
  } else {
    const pci = formatParasiticDensity(summary.sharedControlStandbyPowerDensity);
    const pem = formatParasiticDensity(summary.sharedEmergencyChargingPowerDensity ?? 0);
    lines.push(
      zh
        ? `控制待機功率 Pci：${pci} W/m² · 應急照明充電功率 Pem：${pem} W/m²（各房間相同；部分房間使用房間 Pci／Pem）`
        : `Control standby power Pci: ${pci} W/m² · Emergency-lighting charging power Pem: ${pem} W/m² (same for every room; some rooms use a room Pci / Pem)`
    );
  }
  lines.push(
    roomHoursInScope
      ? zh
        ? "寄生能耗按房間計算後相加：每個房間用該房間的 Pci、Pem、樓面面積及 tp＝8760 − 該房間年運行時數（房間未設定時用專案值）"
        : "Parasitic energy is calculated per room and summed: each room uses its own Pci, Pem, floor area and tp = 8760 − that room's annual operating hours (project values when the room has none)"
      : zh
        ? "寄生能耗按房間計算後相加：每個房間用該房間的 Pci、Pem 及樓面面積（房間未設定 Pci／Pem 時用專案值）× tp"
        : "Parasitic energy is calculated per room and summed: each room uses its own Pci, Pem and floor area (project Pci / Pem when the room has none) × tp"
  );
  return lines;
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
  daylightDependencyFactor: number = DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR,
  /** Project energy settings; when given, the day/night split is applied when in use. */
  energySettings?: OfficialEnergySettings | null
): {
  power: string;
  energy: string;
  leni: string;
  /** "Operating … + parasitic …" when parasitic energy > 0 is included; otherwise null. */
  parasiticSub: string | null;
  /**
   * Readable energy breakdown (unadjusted · after Fo·Fc·Fd · parasitic · total).
   * Null when there is no calculated power and no parasitic total ("—" behaviour).
   */
  breakdownSub: string | null;
  hoursSub: string;
  hoursSplitSub: string | null;
} {
  const m = energySettings
    ? officialLightingEnergyMetricsForSettings(
        totalWatts ?? 0,
        areaM2 ?? 0,
        {
          ...officialNormalizeEnergySettings(energySettings),
          annualOperatingHours: clampAnnualOperatingHours(annualOperatingHours),
          occupancyFactor: clampOfficialEnergyFactor(occupancyFactor, DEFAULT_OCCUPANCY_FACTOR),
          constantIlluminanceFactor: clampOfficialEnergyFactor(
            constantIlluminanceFactor,
            DEFAULT_CONSTANT_ILLUMINANCE_FACTOR
          ),
        },
        daylightDependencyFactor
      )
    : officialLightingEnergyMetrics(
        totalWatts ?? 0,
        areaM2 ?? 0,
        annualOperatingHours,
        occupancyFactor,
        constantIlluminanceFactor,
        daylightDependencyFactor
      );
  const parasitic = m.parasiticInUse === true && (m.parasiticEnergyKwh ?? 0) > 0;
  const splitShown =
    m.hoursSplitInUse === true &&
    m.daytimeOperatingHours != null &&
    m.nighttimeOperatingHours != null;
  return {
    power: formatInstalledPowerW(m.installedPowerW > 0 ? m.installedPowerW : null),
    energy: formatAnnualEnergyKwh(m.annualEnergyKwh),
    leni: formatLeni(m.leni),
    parasiticSub: parasitic
      ? formatOfficialParasiticEnergySub(
          m.operatingEnergyKwh ?? null,
          m.parasiticEnergyKwh as number
        )
      : null,
    breakdownSub: formatOfficialEnergyBreakdownSub(m),
    hoursSub: `${m.annualOperatingHours.toFixed(0)} h/a`,
    hoursSplitSub: splitShown
      ? formatOfficialHoursSplit(m.daytimeOperatingHours as number, m.nighttimeOperatingHours as number)
      : null,
  };
}

/**
 * Results-strip energy presentation from already-computed metrics (e.g. a storey
 * total that sums room energies). Same formatting as resultsStripEnergyMetrics.
 */
export function resultsStripEnergyMetricsFromMetrics(m: OfficialLightingEnergyMetrics): {
  power: string;
  energy: string;
  leni: string;
  parasiticSub: string | null;
  breakdownSub: string | null;
  hoursSub: string;
  hoursSplitSub: string | null;
} {
  const parasitic = m.parasiticInUse === true && (m.parasiticEnergyKwh ?? 0) > 0;
  const splitShown =
    m.hoursSplitInUse === true &&
    m.daytimeOperatingHours != null &&
    m.nighttimeOperatingHours != null;
  return {
    power: formatInstalledPowerW(m.installedPowerW > 0 ? m.installedPowerW : null),
    energy: formatAnnualEnergyKwh(m.annualEnergyKwh),
    leni: formatLeni(m.leni),
    parasiticSub: parasitic
      ? formatOfficialParasiticEnergySub(
          m.operatingEnergyKwh ?? null,
          m.parasiticEnergyKwh as number
        )
      : null,
    breakdownSub: formatOfficialEnergyBreakdownSub(m),
    hoursSub: `${m.annualOperatingHours.toFixed(0)} h/a`,
    hoursSplitSub: splitShown
      ? formatOfficialHoursSplit(m.daytimeOperatingHours as number, m.nighttimeOperatingHours as number)
      : null,
  };
}

