import { officialSceneDimByInstanceId } from "./official-lighting-scenes";
/**
 * Calculate direct horizontal illuminance on official outdoor areas.
 * Not a room: no walls / ceiling, no enclosure interreflection.
 * Uses the same AABB grid + first-point inset (spacing/2) path as workplanes,
 * then keeps only samples inside the outdoor polygon for Eavg / Emin / Emax / Uo.
 * Does not modify indoor room, radiosity, daylight, or energy results.
 */
import type { PhotometricData } from "../../photometry/src/types";
import type { CalcResults } from "../../solver/src/types";
import { calculate } from "../../solver/src/calculate";
import { pointInOrOnPolygon, roomAreaM2 } from "./geometry";
import { roomToCalcOptions } from "./room-adapter";
import {
  OUTDOOR_AREA_DEFAULT_GRID_SPACING_M,
  OUTDOOR_AREA_DEFAULT_HEIGHT_M,
  OUTDOOR_AREA_DEFAULT_MAINTENANCE_FACTOR,
  officialOutdoorAreasForStorey,
} from "./official-outdoor-areas";
import type {
  FixtureInstance,
  OfficialOutdoorArea,
  OutdoorAreaResult,
  ProjectSceneV2,
  RoomV2,
} from "./types";
import { officialFixtureContributesToNormal } from "./emergency-fixtures";

export interface CalculateOutdoorAreasInput {
  storeyId: string;
  outdoorAreas: OfficialOutdoorArea[];
  instances: FixtureInstance[];
  photometry: Record<string, PhotometricData>;
  wattsById?: Record<string, number | null | undefined>;
  /** Optional solver hook (tests / client). Defaults to packages/solver calculate. */
  runSolver?: (opts: ReturnType<typeof roomToCalcOptions>) => CalcResults | Promise<CalcResults>;
  dimByInstanceId?: Record<string, number> | null;
}

/**
 * Build a temporary room whose polygon is the outdoor area so the official
 * workplane grid + inset + clip path applies. Interreflection and UGR stay off.
 */
export function outdoorAreaAsCalcRoom(
  outdoorArea: OfficialOutdoorArea,
  instances: FixtureInstance[]
): RoomV2 {
  const heightM = Math.max(
    3,
    ...(instances.map((i) => (Number.isFinite(i.position.z) ? i.position.z + 1 : 0))),
    (outdoorArea.heightM ?? OUTDOOR_AREA_DEFAULT_HEIGHT_M) + 1
  );
  return {
    id: `__outdoor__${outdoorArea.id}`,
    storeyId: outdoorArea.storeyId,
    name: outdoorArea.name,
    polygon: outdoorArea.polygon.map((p) => ({ x: p.x, y: p.y })),
    heightM,
    workplaneHeightM: outdoorArea.heightM ?? OUTDOOR_AREA_DEFAULT_HEIGHT_M,
    reflectance: { floor: 0, ceiling: 0, walls: 0 },
    calc: {
      gridSpacing: outdoorArea.gridSpacingM ?? OUTDOOR_AREA_DEFAULT_GRID_SPACING_M,
      interreflection: false,
      bounces: 0,
      computeUgr: false,
      maintenanceFactor:
        outdoorArea.maintenanceFactor ?? OUTDOOR_AREA_DEFAULT_MAINTENANCE_FACTOR,
      en12464TemplateId: "",
    },
  };
}

/**
 * Clip workplane-style results to the outdoor polygon, excluding outside
 * samples from the summary (zeros are not treated as interior lux).
 */
export function clipResultsToOutdoorPolygon(
  outdoorRoom: RoomV2,
  results: CalcResults
): CalcResults {
  const b = {
    minX: Math.min(...outdoorRoom.polygon.map((p) => p.x)),
    minY: Math.min(...outdoorRoom.polygon.map((p) => p.y)),
  };
  const { grid } = results;
  const lux = grid.lux.slice();
  for (let j = 0; j < grid.ny; j += 1) {
    for (let i = 0; i < grid.nx; i += 1) {
      const lx = b.minX + grid.originX + i * grid.spacing;
      const ly = b.minY + grid.originY + j * grid.spacing;
      if (!pointInOrOnPolygon({ x: lx, y: ly }, outdoorRoom.polygon)) {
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
  const areaM2 = roomAreaM2(outdoorRoom);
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

export function outdoorAreaResultFromCalc(
  outdoorArea: OfficialOutdoorArea,
  calc: CalcResults
): OutdoorAreaResult {
  return {
    id: `outdoor-${outdoorArea.id}`,
    storeyId: outdoorArea.storeyId,
    outdoorAreaId: outdoorArea.id,
    name: outdoorArea.name,
    polygon: outdoorArea.polygon.map((p) => ({ x: p.x, y: p.y })),
    heightM: outdoorArea.heightM ?? OUTDOOR_AREA_DEFAULT_HEIGHT_M,
    grid: {
      originX: calc.grid.originX,
      originY: calc.grid.originY,
      spacing: calc.grid.spacing,
      nx: calc.grid.nx,
      ny: calc.grid.ny,
      z: calc.grid.z,
      lux: calc.grid.lux.slice(),
    },
    summary: {
      eave: calc.summary.eave,
      emin: calc.summary.emin,
      emax: calc.summary.emax,
      uo: calc.summary.uo,
      areaM2: calc.summary.areaM2,
    },
    maintenanceFactor:
      outdoorArea.maintenanceFactor ?? OUTDOOR_AREA_DEFAULT_MAINTENANCE_FACTOR,
  };
}

/**
 * All luminaires on the storey contribute direct light (no enclosure).
 * Includes fixtures with a null roomId and fixtures assigned to rooms.
 */
export function outdoorAreaStoreyInstances(
  instances: FixtureInstance[],
  storeyId: string
): FixtureInstance[] {
  return instances.filter(
    (i) => i.storeyId === storeyId && officialFixtureContributesToNormal(i)
  );
}

export async function calculateStoreyOutdoorAreas(
  input: CalculateOutdoorAreasInput
): Promise<OutdoorAreaResult[]> {
  const { storeyId, outdoorAreas, instances, photometry, wattsById, dimByInstanceId } = input;
  if (!outdoorAreas.length) return [];
  const runSolver = input.runSolver ?? ((opts) => calculate(opts));
  const storeyInstances = outdoorAreaStoreyInstances(instances, storeyId);
  if (!storeyInstances.length) return [];
  const out: OutdoorAreaResult[] = [];

  for (const outdoorArea of outdoorAreas) {
    if (outdoorArea.storeyId !== storeyId) continue;
    const outdoorRoom = outdoorAreaAsCalcRoom(outdoorArea, storeyInstances);
    const mapped = storeyInstances.map((inst) => ({
      ...inst,
      roomId: outdoorRoom.id,
    }));
    const opts = roomToCalcOptions(outdoorRoom, mapped, photometry, wattsById ?? {}, undefined, null, dimByInstanceId);
    if (!opts.luminaires.length) continue;
    // Force direct-only even if a caller mutated the synthetic room.
    opts.interreflection = false;
    opts.bounces = 0;
    opts.computeUgr = false;
    let calc = await Promise.resolve(runSolver(opts));
    calc = clipResultsToOutdoorPolygon(outdoorRoom, calc);
    out.push(outdoorAreaResultFromCalc(outdoorArea, calc));
  }
  return out;
}

/** Calculate every outdoor area on the storey that is present on the scene. */
export async function calculateSceneStoreyOutdoorAreas(
  scene: ProjectSceneV2,
  storeyId: string,
  instances: FixtureInstance[],
  photometry: Record<string, PhotometricData>,
  wattsById?: Record<string, number | null | undefined>,
  runSolver?: CalculateOutdoorAreasInput["runSolver"]
): Promise<OutdoorAreaResult[]> {
  return calculateStoreyOutdoorAreas({
    storeyId,
    outdoorAreas: officialOutdoorAreasForStorey(scene, storeyId),
    instances,
    photometry,
    wattsById,
    runSolver,
    dimByInstanceId: officialSceneDimByInstanceId(scene),
  });
}
