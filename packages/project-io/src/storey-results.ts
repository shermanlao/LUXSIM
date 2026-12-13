import type { CalcResults } from "../../solver/src/types";
import { roomAreaM2 } from "./geometry";
import { resolveMaintenanceFactor } from "./maintenance-factor";
import {
  DEFAULT_ANNUAL_OPERATING_HOURS,
  DEFAULT_CONSTANT_ILLUMINANCE_FACTOR,
  DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR,
  DEFAULT_OCCUPANCY_FACTOR,
  clampAnnualOperatingHours,
  clampOfficialEnergyFactor,
  officialLightingEnergyMetricsForSettings,
  officialApplyParasiticEnergy,
  officialEnergyHasParasiticInputs,
  officialEffectiveOccupancyFactor,
  officialConstantIlluminanceControlOn,
  officialEffectiveConstantIlluminanceFactorForRoom,
  officialNormalizeEnergySettings,
  officialEnergySettingsForRoom,
  officialRoomsHaveEnergyOverride,
  officialRoomsHaveAnnualOperatingHoursOverride,
  officialRoomsHaveParasiticPowerOverride,
  officialRoomsHaveConstantIlluminanceControlOverride,
  officialRoomDaylightDependencyFactor,
  officialRoomsHaveDaylightDependencyFactorOverride,
  officialParasiticEnergyForRoom,
  officialApplySummedParasiticEnergy,
  officialOperatingHoursSplit,
  officialResolveDaylightDependencyForRoom,
  officialRoomUnadjustedOperatingEnergyKwh,
} from "./official-energy";
import type { OfficialLightingEnergyMetrics } from "./official-energy";
import type { OfficialEnergySettings, ResultsV2, RoomV2 } from "./types";

export type StoreyResultsAggregate = {
  results: CalcResults;
  maintenanceFactor: number;
  /**
   * Storey energy metrics including simplified parasitic energy, present only when
   * parasitic energy > 0 was added to summary.annualEnergyKwh / leni.
   */
  parasiticMetrics?: OfficialLightingEnergyMetrics;
  /**
   * Storey energy metrics for presentation when the storey total sums room energies
   * (room annual operating hours). Includes unadjustedOperatingEnergyKwh. When
   * parasitic energy is also present, this is the same object as parasiticMetrics.
   */
  energyMetrics?: OfficialLightingEnergyMetrics;
};

export type AggregateStoreyEnergyContext = {
  settings: OfficialEnergySettings;
  lightingStandardId?: string | null;
};

/**
 * Floor-level totals for the editor results strip when a storey (not a room)
 * is selected. Ēm is area-weighted, Emin is the lowest room Emin, Uo is
 * Emin/Ēm, LPD is total watts over total area, and UGR is the highest
 * room UGR (assist only — UGR is not physically additive).
 *
 * When energyContext is supplied and automatic daylight-linked dimming is on,
 * each room uses its derived Fd (or the user-set Fd when that room has no
 * daylight). Otherwise the last room's meta Fd / the user-set project Fd is used.
 */
export function aggregateStoreyResults(
  rooms: RoomV2[],
  results: ResultsV2,
  storeyId: string,
  energyContext?: AggregateStoreyEnergyContext
): StoreyResultsAggregate | null {
  const parts: { summary: CalcResults["summary"]; meta: CalcResults["meta"] | undefined; area: number; mf: number; room: RoomV2 }[] = [];

  for (const room of rooms) {
    if (room.storeyId !== storeyId) continue;
    const res = results.byRoomId[room.id];
    if (!res) continue;
    const area = res.summary.areaM2 > 0 ? res.summary.areaM2 : roomAreaM2(room);
    if (!(area > 0)) continue;
    const mf = resolveMaintenanceFactor({
      maintenanceFactor: room.calc.maintenanceFactor,
      mfBreakdown: room.calc.mfBreakdown,
    }).mf;
    parts.push({ summary: res.summary, meta: res.meta, area, mf, room });
  }

  if (!parts.length) return null;

  const areaM2 = parts.reduce((sum, p) => sum + p.area, 0);
  const eaveSum = parts.reduce((sum, p) => sum + p.summary.eave * p.area, 0);
  const eave = eaveSum / areaM2;
  const emin = Math.min(...parts.map((p) => p.summary.emin));
  const emax = Math.max(...parts.map((p) => p.summary.emax));
  const uo = eave > 1e-6 ? emin / eave : 0;
  const totalWatts = parts.reduce((sum, p) => sum + p.summary.totalWatts, 0);
  const lpd = totalWatts > 0 && areaM2 > 0 ? totalWatts / areaM2 : null;
  const hoursList = parts
    .map((p) => p.meta?.annualOperatingHours)
    .filter((h): h is number => typeof h === "number" && Number.isFinite(h));
  const energy = energyContext
    ? officialNormalizeEnergySettings(energyContext.settings)
    : null;
  const annualOperatingHours = clampAnnualOperatingHours(
    energy?.annualOperatingHours ??
      (hoursList.length ? hoursList[hoursList.length - 1]! : DEFAULT_ANNUAL_OPERATING_HOURS)
  );
  const foList = parts
    .map((p) => p.meta?.occupancyFactor)
    .filter((f): f is number => typeof f === "number" && Number.isFinite(f));
  // Effective Fo: the user-set Fo for manual on/off; derived for automatic occupancy control.
  const occupancyFactor = energy
    ? officialEffectiveOccupancyFactor(energy)
    : clampOfficialEnergyFactor(
        foList.length ? foList[foList.length - 1]! : DEFAULT_OCCUPANCY_FACTOR,
        DEFAULT_OCCUPANCY_FACTOR
      );
  const fcList = parts
    .map((p) => p.meta?.constantIlluminanceFactor)
    .filter((f): f is number => typeof f === "number" && Number.isFinite(f));
  // Constant illuminance control on: each room's effective Fc from its MF; the storey
  // value is the power-weighted effective Fc. Off: the user-set Fc, unchanged.
  const fcOn = energy ? officialConstantIlluminanceControlOn(energy) : false;
  let constantIlluminanceFactor = clampOfficialEnergyFactor(
    energy?.constantIlluminanceFactor ??
      (fcList.length ? fcList[fcList.length - 1]! : DEFAULT_CONSTANT_ILLUMINANCE_FACTOR),
    DEFAULT_CONSTANT_ILLUMINANCE_FACTOR
  );

  let daylightDependencyFactor: number;
  let annualEnergyKwh: number | null;
  let leni: number | null;
  let storeyParasitic: OfficialLightingEnergyMetrics | null = null;

  const splitInUse = energy ? officialOperatingHoursSplit(energy).inUse : false;
  const parasiticSet = energy ? officialEnergyHasParasiticInputs(energy) : false;
  // Room FA / room annual hours overrides can give rooms different effective Fo or
  // hours: sum the room energies.
  const roomOverride = energy
    ? officialRoomsHaveEnergyOverride(parts.map((p) => p.room))
    : false;
  const roomFcOverride = energy
    ? officialRoomsHaveConstantIlluminanceControlOverride(parts.map((p) => p.room))
    : false;
  const roomHoursOverride = energy
    ? officialRoomsHaveAnnualOperatingHoursOverride(parts.map((p) => p.room))
    : false;
  // Room Pci / Pem on this storey: parasitic per room with each room's own densities.
  const roomParasiticPowerOverride = energy
    ? officialRoomsHaveParasiticPowerOverride(parts.map((p) => p.room))
    : false;
  const perRoomParasitic = roomHoursOverride || roomParasiticPowerOverride;
  // Project parasitic set, or a room on this storey sets its own Pci / Pem.
  const parasiticMaybe = parasiticSet || roomParasiticPowerOverride;
  let roomParasiticSum = 0;
  let unadjustedSum = 0;

  if (energy && (energy.automaticDaylightDimming || splitInUse || fcOn || roomOverride)) {
    let energySum = 0;
    let wattsForFd = 0;
    let weightedFd = 0;
    let resolvedFdForWeight = energy.daylightDependencyFactor;
    let weightedFc = 0;
    let fcCount = 0;
    let fcPlainSum = 0;
    for (const p of parts) {
      const watts = p.summary.totalWatts;
      if (perRoomParasitic) {
        roomParasiticSum += officialParasiticEnergyForRoom(
          p.room,
          { summary: { ...p.summary, areaM2: p.area } },
          energy
        );
      }
      const daylight = results.daylightByRoomId?.[p.room.id];
      const resolved = officialResolveDaylightDependencyForRoom(
        energy,
        p.room,
        daylight,
        energyContext?.lightingStandardId
      );
      // Dimming off: the resolved Fd is the room Fd when set, otherwise the project Fd.
      const fd =
        energy.automaticDaylightDimming || officialRoomDaylightDependencyFactor(p.room) != null
          ? resolved.daylightDependencyFactor
          : clampOfficialEnergyFactor(
              energy.daylightDependencyFactor,
              DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR
            );
      const roomFc =
        fcOn || roomFcOverride
          ? officialEffectiveConstantIlluminanceFactorForRoom(energy, p.room)
          : energy.constantIlluminanceFactor;
      const m = officialLightingEnergyMetricsForSettings(
        watts,
        0,
        officialEnergySettingsForRoom(energy, p.room),
        fd,
        roomFc
      );
      resolvedFdForWeight = fd;
      if (fcOn || roomFcOverride) {
        fcCount += 1;
        fcPlainSum += roomFc;
      }
      if (watts > 0) {
        wattsForFd += watts;
        weightedFd += watts * resolvedFdForWeight;
        weightedFc += watts * roomFc;
        // Operating energy only: with area 0 no parasitic is added here.
        energySum += m.operatingEnergyKwh !== undefined ? m.operatingEnergyKwh ?? 0 : m.annualEnergyKwh ?? 0;
        if (roomHoursOverride) {
          unadjustedSum += officialRoomUnadjustedOperatingEnergyKwh(watts, p.room, energy);
        }
      }
    }
    daylightDependencyFactor = clampOfficialEnergyFactor(
      wattsForFd > 0 ? weightedFd / wattsForFd : energy.daylightDependencyFactor,
      DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR
    );
    annualEnergyKwh = totalWatts > 0 ? energySum : null;
    leni = annualEnergyKwh != null && areaM2 > 0 ? annualEnergyKwh / areaM2 : null;
    if (fcOn || roomFcOverride) {
      constantIlluminanceFactor = clampOfficialEnergyFactor(
        Math.round(
          (wattsForFd > 0
            ? weightedFc / wattsForFd
            : fcCount > 0
              ? fcPlainSum / fcCount
              : energy.constantIlluminanceFactor) * 1e6
        ) / 1e6,
        DEFAULT_CONSTANT_ILLUMINANCE_FACTOR
      );
    }
    if (
      !energy.automaticDaylightDimming &&
      !officialRoomsHaveDaylightDependencyFactorOverride(parts.map((p) => p.room))
    ) {
      daylightDependencyFactor = clampOfficialEnergyFactor(
        energy.daylightDependencyFactor,
        DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR
      );
    }
  } else {
    const fdList = parts
      .map((p) => p.meta?.daylightDependencyFactor)
      .filter((f): f is number => typeof f === "number" && Number.isFinite(f));
    daylightDependencyFactor = clampOfficialEnergyFactor(
      energy?.daylightDependencyFactor ??
        (fdList.length ? fdList[fdList.length - 1]! : DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR),
      DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR
    );
    annualEnergyKwh =
      totalWatts > 0
        ? (totalWatts * annualOperatingHours * occupancyFactor * constantIlluminanceFactor * daylightDependencyFactor) / 1000
        : null;
    leni =
      annualEnergyKwh != null && areaM2 > 0 ? annualEnergyKwh / areaM2 : null;
  }
  let storeyEnergyMetrics: OfficialLightingEnergyMetrics | null = null;
  if (energy && parasiticMaybe && perRoomParasitic) {
    // Rooms with their own hours can have different parasitic hours: sum per room.
    const withParasitic = officialApplySummedParasiticEnergy(
      {
        installedPowerW: totalWatts,
        lpd,
        annualEnergyKwh,
        leni,
        annualOperatingHours,
        occupancyFactor,
        constantIlluminanceFactor,
        daylightDependencyFactor,
        // Only room annual hours change the unadjusted operating energy; with only room
        // Pci / Pem the unadjusted energy stays installed power × project hours / 1000.
        ...(roomHoursOverride && totalWatts > 0 ? { unadjustedOperatingEnergyKwh: unadjustedSum } : {}),
      },
      energy,
      roomParasiticSum,
      areaM2,
      roomParasiticPowerOverride
    );
    annualEnergyKwh = withParasitic.annualEnergyKwh;
    leni = withParasitic.leni;
    storeyParasitic = withParasitic;
    storeyEnergyMetrics = withParasitic;
  } else if (energy && parasiticMaybe) {
    // Rooms were summed with area 0 (operating energy only); add the storey parasitic once.
    const withParasitic = officialApplyParasiticEnergy(
      {
        installedPowerW: totalWatts,
        lpd,
        annualEnergyKwh,
        leni,
        annualOperatingHours,
        occupancyFactor,
        constantIlluminanceFactor,
        daylightDependencyFactor,
      },
      energy,
      areaM2
    );
    annualEnergyKwh = withParasitic.annualEnergyKwh;
    leni = withParasitic.leni;
    storeyParasitic = withParasitic;
  } else if (energy && roomHoursOverride && totalWatts > 0) {
    // No parasitic: still expose the summed unadjusted operating energy for the breakdown.
    const split = officialOperatingHoursSplit(energy);
    storeyEnergyMetrics = {
      installedPowerW: totalWatts,
      lpd,
      annualEnergyKwh,
      leni,
      annualOperatingHours,
      occupancyFactor,
      constantIlluminanceFactor,
      daylightDependencyFactor,
      daytimeOperatingHours: split.inUse ? split.daytimeOperatingHours : null,
      nighttimeOperatingHours: split.inUse ? split.nighttimeOperatingHours : null,
      hoursSplitInUse: split.inUse,
      unadjustedOperatingEnergyKwh: unadjustedSum,
    };
  }
  const ugrs = parts
    .map((p) => p.summary.ugr)
    .filter((u): u is number => u != null && Number.isFinite(u));
  const ugr = ugrs.length ? Math.max(...ugrs) : null;

  const maintainedSum = parts.reduce((sum, p) => sum + p.summary.eave * p.mf * p.area, 0);
  const maintenanceFactor =
    eaveSum > 1e-6 ? maintainedSum / eaveSum : parts.reduce((sum, p) => sum + p.mf * p.area, 0) / areaM2;

  const latestAt = parts
    .map((p) => p.meta?.calculatedAt)
    .filter(Boolean)
    .sort()
    .at(-1) ?? new Date().toISOString();

  return {
    maintenanceFactor,
    ...(storeyParasitic?.parasiticInUse ? { parasiticMetrics: storeyParasitic } : {}),
    ...(storeyEnergyMetrics ? { energyMetrics: storeyEnergyMetrics } : {}),
    results: {
      version: 1,
      grid: { originX: 0, originY: 0, spacing: 0, nx: 0, ny: 0, z: 0, lux: [] },
      summary: {
        eave,
        emin,
        emax,
        uo,
        ugr,
        lpd,
        totalWatts,
        areaM2,
        annualEnergyKwh,
        leni,
      },
      meta: {
        interreflection: parts.every((p) => Boolean(p.meta?.interreflection)),
        bounces: Math.max(0, ...parts.map((p) => p.meta?.bounces ?? 0)),
        calculatedAt: latestAt,
        disclaimer: parts[0]!.meta?.disclaimer ?? "",
        annualOperatingHours,
        occupancyFactor,
        constantIlluminanceFactor,
        daylightDependencyFactor,
      },
    },
  };
}
