import { roomWorkplaneGridOffsets } from "./official-grid-offset";
import type {
  CalcOptions,
  CalcResults,
  DirectOccluder,
  LuminaireInstance,
  RoomSpec,
} from "../../solver/src/types";
import { computeUgr } from "../../solver/src/ugr";
import { solveEnclosureRadiosity } from "../../solver/src/radiosity";
import type { PhotometricData } from "../../photometry/src/types";
import type { FixtureInstance, OfficialEnergySettings, OfficialFurniture, RoomV2 } from "./types";
import { officialFurnitureSolverContribution } from "./official-furniture";
import { officialFixtureContributesToNormal } from "./emergency-fixtures";
import { officialFixtureAimTiltDeg } from "./official-aim-tilt";
import { pointInPolygon, roomAreaM2, roomBounds } from "./geometry";
import {
  DEFAULT_ANNUAL_OPERATING_HOURS,
  DEFAULT_CONSTANT_ILLUMINANCE_FACTOR,
  DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR,
  DEFAULT_OCCUPANCY_FACTOR,
  clampAnnualOperatingHours,
  clampOfficialEnergyFactor,
  officialEffectiveOccupancyFactor,
  officialEffectiveConstantIlluminanceFactorForRoom,
  officialNormalizeEnergySettings,
} from "./official-energy";
import { ugrAllObserverPositionsInRoom } from "./official-ugr-user-observers";

/**
 * Build solver options for one room.
 * Uses AABB of polygon as RoomSpec width/depth; luminaires and the optional
 * floor polygon are shifted into AABB-local coordinates. Electric workplane
 * interreflection uses that local polygon. Grid points outside the world
 * polygon are still zeroed after calc via clipResultsToPolygon.
 */
function resolveEnergyForCalc(
  energy?: number | Partial<OfficialEnergySettings>
): OfficialEnergySettings {
  if (energy == null) {
    return officialNormalizeEnergySettings(undefined);
  }
  if (typeof energy === "number") {
    return officialNormalizeEnergySettings({ annualOperatingHours: energy });
  }
  return officialNormalizeEnergySettings(energy);
}

export function roomToCalcOptions(
  room: RoomV2,
  instances: FixtureInstance[],
  photometryById: Record<string, PhotometricData>,
  wattsById: Record<string, number | null | undefined>,
  /**
   * Official energy settings, or a bare annual-hours number for older callers.
   * Fo / Fc / Fd default to 1.0 when omitted so parent energy numbers stay unchanged.
   */
  energy?: number | Partial<OfficialEnergySettings>,
  /**
   * Optional furniture in this project; only objects for `room.id` are used.
   * Empty / omitted keeps rooms without furniture identical to the prior solver.
   */
  furniture?: OfficialFurniture[] | null,
  /** Optional lighting-scene dim factors by instanceId (0–1). Missing = 1. */
  dimByInstanceId?: Record<string, number> | null
): CalcOptions {
  const b = roomBounds(room);
  const luminaires: LuminaireInstance[] = [];
  const energySettings = resolveEnergyForCalc(energy);

  for (const inst of instances) {
    if (inst.roomId !== room.id) continue;
    if (!officialFixtureContributesToNormal(inst)) continue;
    const photo = photometryById[inst.luminaireId];
    if (!photo || !Array.isArray(photo.intensities)) continue;
    // Local coords relative to room AABB origin
    luminaires.push({
      id: inst.instanceId,
      name: inst.name,
      position: {
        x: inst.position.x - b.minX,
        y: inst.position.y - b.minY,
        z: inst.position.z,
      },
      rotationDeg: inst.rotationDeg,
      tiltDeg: officialFixtureAimTiltDeg(inst),
      dimFactor:
        dimByInstanceId && dimByInstanceId[inst.instanceId] != null
          ? Math.min(1, Math.max(0, dimByInstanceId[inst.instanceId]!))
          : 1,
      photometry: photo,
      watts: wattsById[inst.luminaireId] ?? photo.watts,
    });
  }

  // Same AABB-local frame as luminaires (world − min). Radiosity uses this
  // polygon rather than the bounding-box rectangle.
  const localPolygon = room.polygon.map((p) => ({
    x: p.x - b.minX,
    y: p.y - b.minY,
  }));

  const furnitureContribution = officialFurnitureSolverContribution(
    Array.isArray(furniture) ? furniture : [],
    room.id,
    b.minX,
    b.minY
  );

  return {
    room: roomSpecFromV2(room),
    luminaires,
    grid: {
      spacing: room.calc.gridSpacing,
      ...(roomWorkplaneGridOffsets(room) ?? {}),
    },
    interreflection: room.calc.interreflection,
    bounces: room.calc.bounces,
    polygon: localPolygon,
    computeUgr: room.calc.computeUgr,
    annualOperatingHours: energySettings.annualOperatingHours,
    occupancyFactor: officialEffectiveOccupancyFactor(energySettings),
    // User-set Fc when constant illuminance control is off; simplified (1 + MF) / 2 when on.
    constantIlluminanceFactor: officialEffectiveConstantIlluminanceFactorForRoom(
      energySettings,
      room
    ),
    daylightDependencyFactor: energySettings.daylightDependencyFactor,
    ...(furnitureContribution.occluders.length
      ? { occluders: furnitureContribution.occluders }
      : {}),
    ...(furnitureContribution.furnitureRadiosityPatches.length
      ? { furnitureRadiosityPatches: furnitureContribution.furnitureRadiosityPatches }
      : {}),
  };
}

export function roomSpecFromV2(room: RoomV2): RoomSpec {
  const b = roomBounds(room);
  return {
    width: b.width,
    depth: b.depth,
    height: room.heightM,
    reflectance: room.reflectance,
    workplaneHeight: room.workplaneHeightM,
  };
}

/**
 * Zero lux samples whose world position falls outside the room polygon,
 * recompute Ēm / Uo / LPD from interior samples, and — when luminaires are
 * provided and UGR was requested — refresh the CIE 117 assist so observers
 * sit inside the polygon. Background luminance uses vertical indirect
 * illuminance at the eye when an enclosure can be solved; otherwise the
 * clipped Ēm proxy. Still assist only, not certified UGR.
 */
export function clipResultsToPolygon(
  room: RoomV2,
  results: CalcResults,
  luminaires?: LuminaireInstance[],
  radiosity?: {
    bounces?: number;
    occluders?: DirectOccluder[] | null;
    furnitureRadiosityPatches?: CalcOptions["furnitureRadiosityPatches"];
    apertures?: CalcOptions["radiosityApertures"];
  } | null
): CalcResults {
  const b = roomBounds(room);
  const { grid } = results;
  const lux = grid.lux.slice();
  for (let j = 0; j < grid.ny; j += 1) {
    for (let i = 0; i < grid.nx; i += 1) {
      const lx = b.minX + grid.originX + i * grid.spacing;
      const ly = b.minY + grid.originY + j * grid.spacing;
      if (!pointInPolygon({ x: lx, y: ly }, room.polygon)) {
        lux[j * grid.nx + i] = 0;
      }
    }
  }
  let sum = 0;
  let emin = Infinity;
  let emax = -Infinity;
  let n = 0;
  for (const e of lux) {
    if (e <= 0) continue;
    sum += e;
    n += 1;
    emin = Math.min(emin, e);
    emax = Math.max(emax, e);
  }
  const eave = n > 0 ? sum / n : 0;
  const areaM2 = roomAreaM2(room);
  const totalWatts = results.summary.totalWatts;
  const lpd = totalWatts > 0 && areaM2 > 0 ? totalWatts / areaM2 : null;
  const hours = clampAnnualOperatingHours(
    typeof results.meta?.annualOperatingHours === "number" &&
      Number.isFinite(results.meta.annualOperatingHours)
      ? results.meta.annualOperatingHours
      : DEFAULT_ANNUAL_OPERATING_HOURS
  );
  const occupancyFactor = clampOfficialEnergyFactor(
    typeof results.meta?.occupancyFactor === "number" &&
      Number.isFinite(results.meta.occupancyFactor)
      ? results.meta.occupancyFactor
      : DEFAULT_OCCUPANCY_FACTOR,
    DEFAULT_OCCUPANCY_FACTOR
  );
  const constantIlluminanceFactor = clampOfficialEnergyFactor(
    typeof results.meta?.constantIlluminanceFactor === "number" &&
      Number.isFinite(results.meta.constantIlluminanceFactor)
      ? results.meta.constantIlluminanceFactor
      : DEFAULT_CONSTANT_ILLUMINANCE_FACTOR,
    DEFAULT_CONSTANT_ILLUMINANCE_FACTOR
  );
  const daylightDependencyFactor = clampOfficialEnergyFactor(
    typeof results.meta?.daylightDependencyFactor === "number" &&
      Number.isFinite(results.meta.daylightDependencyFactor)
      ? results.meta.daylightDependencyFactor
      : DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR,
    DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR
  );
  const annualEnergyKwh =
    totalWatts > 0
      ? (totalWatts * hours * occupancyFactor * constantIlluminanceFactor * daylightDependencyFactor) / 1000
      : null;
  const leni =
    annualEnergyKwh != null && areaM2 > 0 ? annualEnergyKwh / areaM2 : null;
  const next: CalcResults = {
    ...results,
    grid: { ...grid, lux },
    summary: {
      ...results.summary,
      eave,
      emin: Number.isFinite(emin) ? emin : 0,
      emax: Number.isFinite(emax) ? emax : 0,
      uo: eave > 1e-6 ? emin / eave : 0,
      areaM2,
      lpd,
      annualEnergyKwh,
      leni,
    },
    meta: {
      ...results.meta,
      annualOperatingHours: hours,
      occupancyFactor,
      constantIlluminanceFactor,
      daylightDependencyFactor,
    },
  };
  const ugrWasRequested =
    Boolean(room.calc.computeUgr) || Boolean(results.ugrObservers?.length);
  const photometryUsable =
    luminaires !== undefined &&
    luminaires.every((lum) => Array.isArray(lum.photometry?.intensities));
  if (ugrWasRequested && photometryUsable && luminaires.length > 0) {
    const spec = roomSpecFromV2(room);
    const localPolygon = room.polygon.map((pt) => ({
      x: pt.x - b.minX,
      y: pt.y - b.minY,
    }));
    const enclosure = solveEnclosureRadiosity({
      room: spec,
      luminaires,
      bounces: radiosity?.bounces ?? room.calc.bounces ?? 2,
      polygon: localPolygon,
      apertures: radiosity?.apertures,
      occluders: radiosity?.occluders,
      furnitureRadiosityPatches: radiosity?.furnitureRadiosityPatches,
    });
    const ugrResult = computeUgr(
      spec,
      luminaires,
      eave,
      ugrAllObserverPositionsInRoom(room),
      enclosure
    );
    next.summary.ugr = ugrResult.ugr;
    next.ugrObservers = ugrResult.observers;
  } else if (ugrWasRequested && luminaires !== undefined && luminaires.length === 0) {
    next.summary.ugr = null;
    next.ugrObservers = undefined;
  }
  return next;
}
