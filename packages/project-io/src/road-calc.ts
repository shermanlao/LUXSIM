import { officialSceneDimByInstanceId } from "./official-lighting-scenes";
/**
 * Calculate direct horizontal illuminance on official road carriageways.
 * Not a room / not an outdoor free polygon. No enclosure interreflection.
 * Reuses the workplane grid path on the carriageway rectangle.
 */
import type { PhotometricData } from "../../photometry/src/types";
import type { CalcResults } from "../../solver/src/types";
import { calculate } from "../../solver/src/calculate";
import { pointInOrOnPolygon, roomAreaM2 } from "./geometry";
import { roomToCalcOptions } from "./room-adapter";
import {
  ROAD_DEFAULT_GRID_SPACING_M,
  ROAD_DEFAULT_HEIGHT_M,
  ROAD_DEFAULT_LANE_COUNT,
  ROAD_DEFAULT_MAINTENANCE_FACTOR,
  ROAD_DEFAULT_Q0,
  officialClampRoadLaneCount,
  officialClampRoadQ0,
  officialRoadCarriagewayPolygon,
  officialRoadsForStorey,
} from "./official-roads";
import type {
  FixtureInstance,
  OfficialRoad,
  ProjectSceneV2,
  RoadResult,
  RoomV2,
} from "./types";
import { officialFixtureContributesToNormal } from "./emergency-fixtures";

export interface CalculateRoadsInput {
  storeyId: string;
  roads: OfficialRoad[];
  instances: FixtureInstance[];
  photometry: Record<string, PhotometricData>;
  wattsById?: Record<string, number | null | undefined>;
  runSolver?: (opts: ReturnType<typeof roomToCalcOptions>) => CalcResults | Promise<CalcResults>;
  dimByInstanceId?: Record<string, number> | null;
}

export function roadAsCalcRoom(road: OfficialRoad, instances: FixtureInstance[]): RoomV2 | null {
  const polygon = officialRoadCarriagewayPolygon(road);
  if (polygon.length < 3) return null;
  const heightM = Math.max(
    3,
    ...(instances.map((i) => (Number.isFinite(i.position.z) ? i.position.z + 1 : 0))),
    (road.heightM ?? ROAD_DEFAULT_HEIGHT_M) + 1
  );
  return {
    id: `__road__${road.id}`,
    storeyId: road.storeyId,
    name: road.name,
    polygon,
    heightM,
    workplaneHeightM: road.heightM ?? ROAD_DEFAULT_HEIGHT_M,
    reflectance: { floor: 0, ceiling: 0, walls: 0 },
    calc: {
      gridSpacing: road.gridSpacingM ?? ROAD_DEFAULT_GRID_SPACING_M,
      interreflection: false,
      bounces: 0,
      computeUgr: false,
      maintenanceFactor: road.maintenanceFactor ?? ROAD_DEFAULT_MAINTENANCE_FACTOR,
      en12464TemplateId: "",
    },
  };
}

export function clipResultsToRoadPolygon(roadRoom: RoomV2, results: CalcResults): CalcResults {
  const b = {
    minX: Math.min(...roadRoom.polygon.map((p) => p.x)),
    minY: Math.min(...roadRoom.polygon.map((p) => p.y)),
  };
  const { grid } = results;
  const lux = grid.lux.slice();
  for (let j = 0; j < grid.ny; j += 1) {
    for (let i = 0; i < grid.nx; i += 1) {
      const lx = b.minX + grid.originX + i * grid.spacing;
      const ly = b.minY + grid.originY + j * grid.spacing;
      if (!pointInOrOnPolygon({ x: lx, y: ly }, roadRoom.polygon)) {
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
  const areaM2 = roomAreaM2(roadRoom);
  return {
    ...results,
    grid: { ...grid, lux },
    summary: {
      ...results.summary,
      eave,
      emin: Number.isFinite(emin) ? emin : 0,
      emax: Number.isFinite(emax) ? emax : 0,
      uo: eave > 1e-6 ? emin / eave : 0,
      areaM2,
      lpd: null,
      annualEnergyKwh: null,
      leni: null,
      ugr: null,
    },
    ugrObservers: undefined,
  };
}


/** Per-lane direct horizontal illuminance from an already-clipped carriageway grid. */
export function roadLaneSummariesFromGrid(
  road: OfficialRoad,
  grid: {
    originX: number;
    originY: number;
    spacing: number;
    nx: number;
    ny: number;
    lux: number[];
  },
  polygon: { x: number; y: number }[]
): Array<{
  laneIndex: number;
  eave: number;
  emin: number;
  emax: number;
  uo: number;
  sampleCount: number;
}> {
  const lanes = officialClampRoadLaneCount(road.laneCount ?? ROAD_DEFAULT_LANE_COUNT);
  const dx = road.centreEnd.x - road.centreStart.x;
  const dy = road.centreEnd.y - road.centreStart.y;
  const len = Math.hypot(dx, dy);
  if (!(len > 1e-9) || !(road.widthM > 0) || lanes < 1 || !polygon.length) {
    return [];
  }
  const nxDir = -dy / len;
  const nyDir = dx / len;
  const half = road.widthM / 2;
  const laneW = road.widthM / lanes;
  const minX = Math.min(...polygon.map((p) => p.x));
  const minY = Math.min(...polygon.map((p) => p.y));
  const sums = Array.from({ length: lanes }, () => 0);
  const mins = Array.from({ length: lanes }, () => Infinity);
  const maxs = Array.from({ length: lanes }, () => -Infinity);
  const counts = Array.from({ length: lanes }, () => 0);
  for (let j = 0; j < grid.ny; j += 1) {
    for (let i = 0; i < grid.nx; i += 1) {
      const e = grid.lux[j * grid.nx + i] ?? 0;
      if (!(e > 0)) continue;
      const lx = minX + grid.originX + i * grid.spacing;
      const ly = minY + grid.originY + j * grid.spacing;
      const lat =
        (lx - road.centreStart.x) * nxDir + (ly - road.centreStart.y) * nyDir;
      let idx = Math.floor((lat + half) / laneW);
      if (idx < 0) idx = 0;
      if (idx >= lanes) idx = lanes - 1;
      sums[idx]! += e;
      counts[idx]! += 1;
      mins[idx] = Math.min(mins[idx]!, e);
      maxs[idx] = Math.max(maxs[idx]!, e);
    }
  }
  const out: Array<{
    laneIndex: number;
    eave: number;
    emin: number;
    emax: number;
    uo: number;
    sampleCount: number;
  }> = [];
  for (let i = 0; i < lanes; i += 1) {
    const n = counts[i]!;
    const eave = n > 0 ? sums[i]! / n : 0;
    const emin = n > 0 && Number.isFinite(mins[i]!) ? mins[i]! : 0;
    const emax = n > 0 && Number.isFinite(maxs[i]!) ? maxs[i]! : 0;
    out.push({
      laneIndex: i + 1,
      eave,
      emin,
      emax,
      uo: eave > 1e-6 ? emin / eave : 0,
      sampleCount: n,
    });
  }
  return out;
}

export function roadResultFromCalc(road: OfficialRoad, calc: CalcResults): RoadResult {
  const polygon = officialRoadCarriagewayPolygon(road);
  const laneCount = officialClampRoadLaneCount(road.laneCount ?? ROAD_DEFAULT_LANE_COUNT);
  const grid = {
    originX: calc.grid.originX,
    originY: calc.grid.originY,
    spacing: calc.grid.spacing,
    nx: calc.grid.nx,
    ny: calc.grid.ny,
    z: calc.grid.z,
    lux: calc.grid.lux.slice(),
  };
  return {
    id: `road-${road.id}`,
    storeyId: road.storeyId,
    roadId: road.id,
    name: road.name,
    polygon,
    centreStart: { x: road.centreStart.x, y: road.centreStart.y },
    centreEnd: { x: road.centreEnd.x, y: road.centreEnd.y },
    widthM: road.widthM,
    heightM: road.heightM ?? ROAD_DEFAULT_HEIGHT_M,
    grid,
    summary: {
      eave: calc.summary.eave,
      emin: calc.summary.emin,
      emax: calc.summary.emax,
      uo: calc.summary.uo,
      areaM2: calc.summary.areaM2,
    },
    laneCount,
    laneSummaries: roadLaneSummariesFromGrid(road, grid, polygon),
    maintenanceFactor: road.maintenanceFactor ?? ROAD_DEFAULT_MAINTENANCE_FACTOR,
    luminanceEstimate: (() => {
      const q0 = officialClampRoadQ0(road.q0ReducedLuminance ?? ROAD_DEFAULT_Q0);
      return {
        q0,
        lavg: q0 * calc.summary.eave,
        notCertified: true as const,
        method: "simplified-q0-eave" as const,
      };
    })(),
  };
}

export function roadStoreyInstances(
  instances: FixtureInstance[],
  storeyId: string
): FixtureInstance[] {
  return instances.filter(
    (i) => i.storeyId === storeyId && officialFixtureContributesToNormal(i)
  );
}

export async function calculateStoreyRoads(
  input: CalculateRoadsInput
): Promise<RoadResult[]> {
  const { storeyId, roads, instances, photometry, wattsById, dimByInstanceId } = input;
  if (!roads.length) return [];
  const runSolver = input.runSolver ?? ((opts) => calculate(opts));
  const storeyInstances = roadStoreyInstances(instances, storeyId);
  if (!storeyInstances.length) return [];
  const out: RoadResult[] = [];
  for (const road of roads) {
    if (road.storeyId !== storeyId) continue;
    const roadRoom = roadAsCalcRoom(road, storeyInstances);
    if (!roadRoom) continue;
    const mapped = storeyInstances.map((inst) => ({ ...inst, roomId: roadRoom.id }));
    const opts = roomToCalcOptions(roadRoom, mapped, photometry, wattsById ?? {}, undefined, null, dimByInstanceId);
    if (!opts.luminaires.length) continue;
    opts.interreflection = false;
    opts.bounces = 0;
    opts.computeUgr = false;
    let calc = await Promise.resolve(runSolver(opts));
    calc = clipResultsToRoadPolygon(roadRoom, calc);
    out.push(roadResultFromCalc(road, calc));
  }
  return out;
}

export async function calculateSceneStoreyRoads(
  scene: ProjectSceneV2,
  storeyId: string,
  instances: FixtureInstance[],
  photometry: Record<string, PhotometricData>,
  wattsById?: Record<string, number | null | undefined>,
  runSolver?: CalculateRoadsInput["runSolver"]
): Promise<RoadResult[]> {
  return calculateStoreyRoads({
    storeyId,
    roads: officialRoadsForStorey(scene, storeyId),
    instances,
    photometry,
    wattsById,
    runSolver,
    dimByInstanceId: officialSceneDimByInstanceId(scene),
  });
}
