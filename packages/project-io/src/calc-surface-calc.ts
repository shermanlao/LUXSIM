/**
 * Calculate illuminance on official user-drawn horizontal calculation surfaces.
 *
 * Reuses the workplane solver path at the surface height (upward / +Z normal,
 * same as a floor-like workplane). Grid spacing and first-point inset match the
 * official workplane; samples are clipped to the surface polygon. Does not
 * modify room workplane, wall, ceiling-grid, or task-area results.
 *
 * A surface at room height still calculates only that user polygon — it is not
 * a second automatic ceiling grid (those use downward normals on the full room).
 */
import type { PhotometricData } from "../../photometry/src/types";
import type { CalcResults } from "../../solver/src/types";
import { calculate } from "../../solver/src/calculate";
import { roomToCalcOptions } from "./room-adapter";
import { evaluatePlaneAssist } from "./en12464";
import { lightingStandardFromUi } from "./lighting-standards";
import { officialCalcSurfacesForRoom } from "./official-calc-surfaces";
import { clipResultsToTaskPolygon } from "./task-area-calc";
import type {
  CalcSurfaceResult,
  FixtureInstance,
  OfficialCalcSurface,
  OfficialEnergySettings,
  ProjectSceneV2,
  RoomV2,
} from "./types";

export interface CalculateCalcSurfacesInput {
  room: RoomV2;
  surfaces: OfficialCalcSurface[];
  instances: FixtureInstance[];
  photometry: Record<string, PhotometricData>;
  wattsById?: Record<string, number | null | undefined>;
  energy?: number | Partial<OfficialEnergySettings>;
  /** Optional furniture; remapped onto the temporary surface-room id for occlusion. */
  furniture?: import("./types").OfficialFurniture[] | null;
  /** Optional solver hook (tests / client). Defaults to packages/solver calculate. */
  runSolver?: (opts: ReturnType<typeof roomToCalcOptions>) => CalcResults | Promise<CalcResults>;
  /** Project lighting standard id for plane assist. */
  standardId?: string | null;
}

/**
 * Temporary room whose polygon is the calc surface and whose workplane height
 * is the surface height, so the official workplane grid + inset apply there.
 */
export function calcSurfaceAsCalcRoom(
  room: RoomV2,
  surface: OfficialCalcSurface
): RoomV2 {
  return {
    ...room,
    id: `${room.id}__calcSurface__${surface.id}`,
    name: surface.name,
    polygon: surface.polygon.map((p) => ({ x: p.x, y: p.y })),
    workplaneHeightM: surface.heightM,
  };
}

export function calcSurfaceResultFromCalc(
  room: RoomV2,
  surface: OfficialCalcSurface,
  calc: CalcResults,
  standardId?: string | null
): CalcSurfaceResult {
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
    id: `${room.id}-calcSurface-${surface.id}`,
    roomId: room.id,
    calcSurfaceId: surface.id,
    name: surface.name,
    polygon: surface.polygon.map((p) => ({ x: p.x, y: p.y })),
    heightM: surface.heightM,
    /** Upward into the useful lit volume (floor-like / workplane-like). */
    normal: { x: 0, y: 0, z: 1 },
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

export async function calculateRoomCalcSurfaces(
  input: CalculateCalcSurfacesInput
): Promise<CalcSurfaceResult[]> {
  const { room, surfaces, instances, photometry, wattsById, energy, furniture, standardId } = input;
  if (!surfaces.length) return [];
  const runSolver = input.runSolver ?? ((opts) => calculate(opts));
  const roomInstances = instances.filter((i) => i.roomId === room.id);
  const out: CalcSurfaceResult[] = [];

  for (const surface of surfaces) {
    if (surface.roomId !== room.id) continue;
    const surfaceRoom = calcSurfaceAsCalcRoom(room, surface);
    const mapped = roomInstances.map((inst) => ({
      ...inst,
      roomId: surfaceRoom.id,
    }));
    const furnitureMapped = (Array.isArray(furniture) ? furniture : [])
      .filter((f) => f.roomId === room.id)
      .map((f) => ({ ...f, roomId: surfaceRoom.id }));
    const opts = roomToCalcOptions(
      surfaceRoom,
      mapped,
      photometry,
      wattsById ?? {},
      energy,
      furnitureMapped
    );
    if (!opts.luminaires.length) continue;
    let calc = await Promise.resolve(runSolver(opts));
    calc = clipResultsToTaskPolygon(surfaceRoom, calc);
    out.push(calcSurfaceResultFromCalc(room, surface, calc, standardId));
  }
  return out;
}

/** Calculate every calc surface belonging to the room that is present on the scene. */
export async function calculateSceneRoomCalcSurfaces(
  scene: ProjectSceneV2,
  room: RoomV2,
  instances: FixtureInstance[],
  photometry: Record<string, PhotometricData>,
  wattsById?: Record<string, number | null | undefined>,
  energy?: number | Partial<OfficialEnergySettings>,
  runSolver?: CalculateCalcSurfacesInput["runSolver"]
): Promise<CalcSurfaceResult[]> {
  return calculateRoomCalcSurfaces({
    room,
    surfaces: officialCalcSurfacesForRoom(scene, room.id),
    instances,
    photometry,
    wattsById,
    energy,
    furniture: scene.furniture ?? [],
    runSolver,
    standardId: lightingStandardFromUi(scene.ui),
  });
}
