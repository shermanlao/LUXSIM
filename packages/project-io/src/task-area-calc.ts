/**
 * Calculate illuminance on official user-drawn task areas.
 * Reuses the workplane solver path: same grid spacing / first-point inset
 * (spacing/2) on the task-area AABB, then keep only samples inside the
 * task polygon for Ēm / Emin / Emax / Uo. Does not modify room workplane
 * or wall results.
 */
import type { PhotometricData } from "../../photometry/src/types";
import type { CalcResults } from "../../solver/src/types";
import { calculate } from "../../solver/src/calculate";
import { pointInOrOnPolygon, roomAreaM2 } from "./geometry";
import { roomToCalcOptions } from "./room-adapter";
import { evaluatePlaneAssist } from "./en12464";
import { lightingStandardFromUi } from "./lighting-standards";
import { officialTaskAreasForRoom } from "./official-task-areas";
import type {
  FixtureInstance,
  OfficialEnergySettings,
  OfficialTaskArea,
  ProjectSceneV2,
  RoomV2,
  TaskAreaResult,
} from "./types";

export interface CalculateTaskAreasInput {
  room: RoomV2;
  taskAreas: OfficialTaskArea[];
  instances: FixtureInstance[];
  photometry: Record<string, PhotometricData>;
  wattsById?: Record<string, number | null | undefined>;
  energy?: number | Partial<OfficialEnergySettings>;
  /** Optional furniture; remapped onto the temporary task-room id for occlusion. */
  furniture?: import("./types").OfficialFurniture[] | null;
  /** Optional solver hook (tests / client). Defaults to packages/solver calculate. */
  runSolver?: (opts: ReturnType<typeof roomToCalcOptions>) => CalcResults | Promise<CalcResults>;
  /** Project lighting standard id for plane assist (defaults via lightingStandardFromUi). */
  standardId?: string | null;
}

/**
 * Build a temporary room whose polygon is the task area so the official
 * workplane grid + inset + clip path applies to the task polygon only.
 */
export function taskAreaAsCalcRoom(room: RoomV2, taskArea: OfficialTaskArea): RoomV2 {
  return {
    ...room,
    id: `${room.id}__task__${taskArea.id}`,
    name: taskArea.name,
    polygon: taskArea.polygon.map((p) => ({ x: p.x, y: p.y })),
  };
}

/**
 * Clip workplane-style results to the task polygon, excluding outside
 * samples from the summary (zeros are not treated as interior lux).
 */
export function clipResultsToTaskPolygon(
  taskRoom: RoomV2,
  results: CalcResults
): CalcResults {
  // clipResultsToPolygon already skips e<=0 when averaging; use inclusive
  // containment so edge samples of the task polygon count.
  const b = {
    minX: Math.min(...taskRoom.polygon.map((p) => p.x)),
    minY: Math.min(...taskRoom.polygon.map((p) => p.y)),
  };
  const { grid } = results;
  const lux = grid.lux.slice();
  for (let j = 0; j < grid.ny; j += 1) {
    for (let i = 0; i < grid.nx; i += 1) {
      const lx = b.minX + grid.originX + i * grid.spacing;
      const ly = b.minY + grid.originY + j * grid.spacing;
      if (!pointInOrOnPolygon({ x: lx, y: ly }, taskRoom.polygon)) {
        lux[j * grid.nx + i] = 0;
      }
    }
  }
  // Reuse clipResultsToPolygon summary path by temporarily swapping lux,
  // then calling the shared clip (which also recomputes area/energy).
  // Simpler: rebuild summary here the same way.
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
  const areaM2 = roomAreaM2(taskRoom);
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

export function taskAreaResultFromCalc(
  room: RoomV2,
  taskArea: OfficialTaskArea,
  calc: CalcResults,
  standardId?: string | null
): TaskAreaResult {
  const summary = {
    eave: calc.summary.eave,
    emin: calc.summary.emin,
    emax: calc.summary.emax,
    uo: calc.summary.uo,
    areaM2: calc.summary.areaM2,
  };
  const assistCheck = evaluatePlaneAssist({
    templateId: room.calc.en12464TemplateId,
    contextModifierSteps: room.calc.contextModifierSteps,
    standardId,
    maintenanceFactor: room.calc.maintenanceFactor,
    mfBreakdown: room.calc.mfBreakdown,
    summary,
  });
  return {
    id: `${room.id}-task-${taskArea.id}`,
    roomId: room.id,
    taskAreaId: taskArea.id,
    name: taskArea.name,
    polygon: taskArea.polygon.map((p) => ({ x: p.x, y: p.y })),
    workplaneHeightM: room.workplaneHeightM,
    grid: {
      originX: calc.grid.originX,
      originY: calc.grid.originY,
      spacing: calc.grid.spacing,
      nx: calc.grid.nx,
      ny: calc.grid.ny,
      z: calc.grid.z,
      lux: calc.grid.lux.slice(),
    },
    summary,
    ...(assistCheck ? { assistCheck } : {}),
  };
}

export async function calculateRoomTaskAreas(
  input: CalculateTaskAreasInput
): Promise<TaskAreaResult[]> {
  const { room, taskAreas, instances, photometry, wattsById, energy, furniture, standardId } = input;
  if (!taskAreas.length) return [];
  const runSolver = input.runSolver ?? ((opts) => calculate(opts));
  const roomInstances = instances.filter((i) => i.roomId === room.id);
  const out: TaskAreaResult[] = [];

  for (const taskArea of taskAreas) {
    if (taskArea.roomId !== room.id) continue;
    const taskRoom = taskAreaAsCalcRoom(room, taskArea);
    // Map instances onto the task-room id for roomToCalcOptions filtering.
    const mapped = roomInstances.map((inst) => ({
      ...inst,
      roomId: taskRoom.id,
    }));
    const furnitureMapped = (Array.isArray(furniture) ? furniture : [])
      .filter((f) => f.roomId === room.id)
      .map((f) => ({ ...f, roomId: taskRoom.id }));
    const opts = roomToCalcOptions(taskRoom, mapped, photometry, wattsById ?? {}, energy, furnitureMapped);
    if (!opts.luminaires.length) continue;
    let calc = await Promise.resolve(runSolver(opts));
    calc = clipResultsToTaskPolygon(taskRoom, calc);
    out.push(taskAreaResultFromCalc(room, taskArea, calc, standardId));
  }
  return out;
}

/** Calculate every task area belonging to the room that is present on the scene. */
export async function calculateSceneRoomTaskAreas(
  scene: ProjectSceneV2,
  room: RoomV2,
  instances: FixtureInstance[],
  photometry: Record<string, PhotometricData>,
  wattsById?: Record<string, number | null | undefined>,
  energy?: number | Partial<OfficialEnergySettings>,
  runSolver?: CalculateTaskAreasInput["runSolver"]
): Promise<TaskAreaResult[]> {
  return calculateRoomTaskAreas({
    room,
    taskAreas: officialTaskAreasForRoom(scene, room.id),
    instances,
    photometry,
    wattsById,
    energy,
    furniture: scene.furniture ?? [],
    runSolver,
    standardId: lightingStandardFromUi(scene.ui),
  });
}
