/**
 * Anti-panic (open-area) emergency calculation: direct floor illuminance on a
 * room polygon from emergency fixtures. Assist 0.5 lx check — not certification.
 */
import type { PhotometricData } from "../../photometry/src/types";
import type { CalcResults } from "../../solver/src/types";
import { calculate } from "../../solver/src/calculate";
import { pointInOrOnPolygon, roomAreaM2 } from "./geometry";
import { roomToCalcOptions } from "./room-adapter";
import {
  EMERGENCY_NO_FIXTURES_STATUS,
  officialFixtureContributesToEmergency,
  officialFixtureEmergencyFluxFactor,
  officialScalePhotometryForEmergency,
} from "./emergency-fixtures";
import {
  ANTI_PANIC_ASSIST_MIN_LX,
  ANTI_PANIC_DEFAULT_GRID_SPACING_M,
  officialAntiPanicAreasForStorey,
} from "./official-anti-panic-areas";
import { officialFurnitureSolverContribution } from "./official-furniture";
import type {
  AntiPanicAreaResult,
  FixtureInstance,
  OfficialAntiPanicArea,
  OfficialFurniture,
  ProjectSceneV2,
  RoomV2,
} from "./types";

export { EMERGENCY_NO_FIXTURES_STATUS };

export interface CalculateAntiPanicAreasInput {
  storeyId: string;
  areas: OfficialAntiPanicArea[];
  rooms: RoomV2[];
  instances: FixtureInstance[];
  photometry: Record<string, PhotometricData>;
  wattsById?: Record<string, number | null | undefined>;
  furniture?: OfficialFurniture[] | null;
  runSolver?: (opts: ReturnType<typeof roomToCalcOptions>) => CalcResults | Promise<CalcResults>;
}

function antiPanicAsCalcRoom(area: OfficialAntiPanicArea, host: RoomV2): RoomV2 {
  return {
    ...host,
    id: `__antipanic__${area.id}`,
    name: area.name,
    polygon: area.polygon.map((p) => ({ x: p.x, y: p.y })),
    workplaneHeightM: 0,
    reflectance: { floor: 0, ceiling: 0, walls: 0 },
    calc: {
      ...host.calc,
      gridSpacing: area.gridSpacingM ?? ANTI_PANIC_DEFAULT_GRID_SPACING_M,
      interreflection: false,
      bounces: 0,
      computeUgr: false,
    },
  };
}

function clipResultsToAntiPanicPolygon(room: RoomV2, results: CalcResults): CalcResults {
  const b = {
    minX: Math.min(...room.polygon.map((p) => p.x)),
    minY: Math.min(...room.polygon.map((p) => p.y)),
  };
  const { grid } = results;
  const lux = grid.lux.slice();
  for (let j = 0; j < grid.ny; j += 1) {
    for (let i = 0; i < grid.nx; i += 1) {
      const lx = b.minX + grid.originX + i * grid.spacing;
      const ly = b.minY + grid.originY + j * grid.spacing;
      if (!pointInOrOnPolygon({ x: lx, y: ly }, room.polygon)) {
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
  return {
    ...results,
    grid: { ...grid, lux },
    summary: {
      ...results.summary,
      eave,
      emin: Number.isFinite(emin) ? emin : 0,
      emax: Number.isFinite(emax) ? emax : 0,
      uo: eave > 1e-6 ? emin / eave : 0,
      areaM2: roomAreaM2(room),
      lpd: null,
      annualEnergyKwh: null,
      leni: null,
      ugr: null,
    },
    ugrObservers: undefined,
  };
}

export async function calculateStoreyAntiPanicAreas(
  input: CalculateAntiPanicAreasInput
): Promise<{ results: AntiPanicAreaResult[]; noEmergencyFixtures: boolean }> {
  const { storeyId, areas, rooms, instances, photometry, wattsById, furniture } = input;
  const emergency = instances.filter(
    (i) => i.storeyId === storeyId && officialFixtureContributesToEmergency(i)
  );
  const noEmergencyFixtures = emergency.length === 0;
  if (!areas.length) return { results: [], noEmergencyFixtures };
  const runSolver = input.runSolver ?? ((opts) => calculate(opts));
  const out: AntiPanicAreaResult[] = [];

  for (const area of areas) {
    if (area.storeyId !== storeyId) continue;
    const host = rooms.find((r) => r.id === area.roomId);
    if (!host) continue;
    const synthetic = antiPanicAsCalcRoom(area, host);
    // Map emergency fixtures onto the synthetic room; scale photometry.
    const mapped: FixtureInstance[] = [];
    const photoScaled: Record<string, PhotometricData> = { ...photometry };
    for (const inst of emergency) {
      const base = photometry[inst.luminaireId];
      if (!base || !Array.isArray(base.intensities)) continue;
      const factor = officialFixtureEmergencyFluxFactor(inst);
      const key = `${inst.luminaireId}__em__${factor}`;
      if (!photoScaled[key]) {
        photoScaled[key] = officialScalePhotometryForEmergency(base, factor);
      }
      mapped.push({
        ...inst,
        roomId: synthetic.id,
        luminaireId: key,
      });
    }
    const furnitureMapped = (Array.isArray(furniture) ? furniture : [])
      .filter((f) => f.roomId === host.id)
      .map((f) => ({ ...f, roomId: synthetic.id }));
    const opts = roomToCalcOptions(
      synthetic,
      mapped,
      photoScaled,
      wattsById ?? {},
      undefined,
      furnitureMapped
    );
    opts.interreflection = false;
    opts.bounces = 0;
    opts.computeUgr = false;
    if (!opts.luminaires.length) continue;
    let calc = await Promise.resolve(runSolver(opts));
    calc = clipResultsToAntiPanicPolygon(synthetic, calc);
    const emin = calc.summary.emin;
    out.push({
      id: `${host.id}-antipanic-${area.id}`,
      storeyId,
      roomId: host.id,
      antiPanicAreaId: area.id,
      name: area.name,
      polygon: area.polygon.map((p) => ({ x: p.x, y: p.y })),
      grid: {
        originX: calc.grid.originX,
        originY: calc.grid.originY,
        spacing: calc.grid.spacing,
        nx: calc.grid.nx,
        ny: calc.grid.ny,
        z: 0,
        lux: calc.grid.lux.slice(),
      },
      summary: {
        eave: calc.summary.eave,
        emin,
        emax: calc.summary.emax,
        uo: calc.summary.uo,
        areaM2: calc.summary.areaM2,
      },
      assistCheck: {
        minLx: ANTI_PANIC_ASSIST_MIN_LX,
        pass: emin >= ANTI_PANIC_ASSIST_MIN_LX - 1e-9,
      },
    });
  }
  return { results: out, noEmergencyFixtures };
}

export async function calculateSceneStoreyAntiPanicAreas(
  scene: ProjectSceneV2,
  storeyId: string,
  instances: FixtureInstance[],
  photometry: Record<string, PhotometricData>,
  wattsById?: Record<string, number | null | undefined>,
  runSolver?: CalculateAntiPanicAreasInput["runSolver"]
): Promise<{ results: AntiPanicAreaResult[]; noEmergencyFixtures: boolean }> {
  return calculateStoreyAntiPanicAreas({
    storeyId,
    areas: officialAntiPanicAreasForStorey(scene, storeyId),
    rooms: scene.rooms,
    instances,
    photometry,
    wattsById,
    furniture: scene.furniture ?? [],
    runSolver,
  });
}
