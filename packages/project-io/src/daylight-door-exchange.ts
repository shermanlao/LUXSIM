/**
 * Daylight IRC exchange between rooms through official doors.
 *
 * Reuses the electric door exchange's door matching
 * (`findOfficialDoorRoomCouplings`) and aperture placement
 * (`apertureInRoomLocal`): an official door whose opening lies on a wall shared
 * by two rooms on the same storey is a transmitting aperture. A door that opens
 * to the outside couples nothing, and no exterior daylight is added through a
 * door.
 *
 * Each room's daylight enclosure radiosity is the same daylight-driven mesh as
 * single-room daylight IRC (`solveEnclosureRadiosityFromDirect` with the
 * daylight IRC driver of `calculateDaylight`). Daylight leaving a room through
 * the door (enclosure gather on that side plus that room's direct daylight and
 * ERC on a receiver facing into the room) becomes a Lambertian exitance source
 * facing into the neighbour. Coupling iterations equal the bounce count (1–5).
 *
 * Official daylight always includes IRC and is not gated by the electric
 * Interreflection flag, so this daylight door exchange ignores that flag too.
 * Rooms with no coupled door keep the single-room daylight IRC exactly.
 * Design-assist only — not certified.
 */
import {
  gatherIndirectAtPoint,
  solveEnclosureRadiosityFromDirect,
  type EnclosureRadiosity,
  type RadiosityApertureSource,
} from "../../solver/src/radiosity";
import { daylightIrcDriver, type DaylightIrcDriver } from "../../solver/src/daylight";
import type { DaylightCalcOptions, RoomSpec } from "../../solver/src/types";
import type { ProjectSceneV2, RoomV2, Vec2 } from "./types";
import { roomBounds } from "./geometry";
import { officialFurnitureSolverContribution } from "./official-furniture";
import {
  apertureInRoomLocal,
  findOfficialDoorRoomCouplings,
  type OfficialDoorRoomCoupling,
} from "./door-radiosity-exchange";

export type RoomDaylightIrcBundle = {
  /** Daylight enclosure after door coupling (null when every reflectance is 0). */
  enclosure: EnclosureRadiosity | null;
  originX: number;
  originY: number;
  /** Door apertures received by this room (AABB-local). Empty = no door light. */
  apertures: RadiosityApertureSource[];
};

export type SolveDaylightDoorCoupledInput = {
  scene: ProjectSceneV2;
  storeyId: string;
  /** Builds the official daylight options of one room (windows may be empty). */
  optionsForRoom: (room: RoomV2) => DaylightCalcOptions;
  /** Rooms that have their own official daylight openings (windows / skylights). */
  hasDaylightSources: (room: RoomV2) => boolean;
};

function clampBounces(n: number): number {
  return Math.max(1, Math.min(5, Math.round(n)));
}

function localPolygon(room: RoomV2): Vec2[] {
  const b = roomBounds(room);
  return room.polygon.map((p) => ({ x: p.x - b.minX, y: p.y - b.minY }));
}

/**
 * Design-assist daylight exitance leaving a room through a door: daylight
 * enclosure gather (patches only) plus that room's direct daylight and ERC on a
 * receiver facing into the room at the opening. Mirrors the electric
 * `measureDoorExitanceFromEnclosure`.
 */
export function measureDoorDaylightExitance(
  enclosure: EnclosureRadiosity | null,
  driver: DaylightIrcDriver,
  apertureLocalFacingIn: Omit<RadiosityApertureSource, "exitance"> & { exitance?: number }
): number {
  const normal = apertureLocalFacingIn.normal;
  const point = apertureLocalFacingIn.centroid;
  let e = 0;
  if (enclosure) {
    e += gatherIndirectAtPoint(
      point,
      enclosure.patches,
      enclosure.B,
      enclosure.polygon,
      normal,
      null,
      enclosure.occluders
    );
  }
  const direct = driver.directAt(point, normal);
  if (Number.isFinite(direct) && direct > 0) e += direct;
  if (driver.ercBoostLux > 0) e += driver.ercBoostLux;
  return Number.isFinite(e) && e > 0 ? e : 0;
}

function solveRoomDaylightEnclosure(
  room: RoomSpec,
  polygon: Vec2[],
  driver: DaylightIrcDriver,
  apertures: RadiosityApertureSource[],
  occluders?: ReturnType<typeof officialFurnitureSolverContribution>["occluders"]
): EnclosureRadiosity | null {
  const ercPatch = driver.ercBoostLux > 0 ? driver.ercBoostLux : 0;
  return solveEnclosureRadiosityFromDirect({
    room,
    bounces: driver.bounces,
    polygon,
    patchDirect: (point, normal) => driver.directAt(point, normal) + ercPatch,
    apertures,
    occluders,
  });
}

/**
 * Solve daylight IRC enclosure radiosity for the rooms of a storey that are
 * coupled through official doors. Returns only rooms that receive door
 * daylight (apertures non-empty); every other room is absent and keeps the
 * single-room daylight IRC path unchanged.
 *
 * A coupled component is solved only when at least one of its rooms has its own
 * daylight openings.
 */
export function solveDaylightDoorCoupledIrcByRoom(
  input: SolveDaylightDoorCoupledInput
): Map<string, RoomDaylightIrcBundle> {
  const { scene, storeyId } = input;
  const result = new Map<string, RoomDaylightIrcBundle>();
  const couplings = findOfficialDoorRoomCouplings(scene, storeyId);
  if (!couplings.length) return result;

  const rooms = scene.rooms.filter((r) => r.storeyId === storeyId);
  const roomById = new Map(rooms.map((r) => [r.id, r] as const));

  // Connected components over door couplings.
  const parent = new Map<string, string>();
  const find = (id: string): string => {
    let p = parent.get(id) ?? id;
    while (p !== (parent.get(p) ?? p)) p = parent.get(p) ?? p;
    return p;
  };
  const union = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };
  const validCouplings: OfficialDoorRoomCoupling[] = couplings.filter(
    (c) => roomById.has(c.roomIdA) && roomById.has(c.roomIdB)
  );
  for (const c of validCouplings) {
    if (!parent.has(c.roomIdA)) parent.set(c.roomIdA, c.roomIdA);
    if (!parent.has(c.roomIdB)) parent.set(c.roomIdB, c.roomIdB);
    union(c.roomIdA, c.roomIdB);
  }
  const litRoots = new Set<string>();
  for (const id of parent.keys()) {
    const room = roomById.get(id)!;
    if (input.hasDaylightSources(room)) litRoots.add(find(id));
  }
  const activeIds = new Set<string>();
  for (const id of parent.keys()) {
    if (litRoots.has(find(id))) activeIds.add(id);
  }
  if (!activeIds.size) return result;

  type RoomState = {
    room: RoomV2;
    spec: RoomSpec;
    polygon: Vec2[];
    originX: number;
    originY: number;
    bounces: number;
    driver: DaylightIrcDriver;
    enclosure: EnclosureRadiosity | null;
    apertures: RadiosityApertureSource[];
    occluders: ReturnType<typeof officialFurnitureSolverContribution>["occluders"];
  };
  const states = new Map<string, RoomState>();
  for (const id of activeIds) {
    const room = roomById.get(id)!;
    const b = roomBounds(room);
    const options = input.optionsForRoom(room);
    const driver = daylightIrcDriver(options);
    const state: RoomState = {
      room,
      spec: options.room,
      polygon: localPolygon(room),
      originX: b.minX,
      originY: b.minY,
      bounces: clampBounces(driver.bounces ?? 2),
      driver,
      enclosure: null,
      apertures: [],
      occluders: officialFurnitureSolverContribution(scene.furniture ?? [], room.id, b.minX, b.minY)
        .occluders,
    };
    // Initial single-room daylight solve (no apertures). The electric
    // Interreflection flag is intentionally not consulted.
    state.enclosure = solveRoomDaylightEnclosure(state.spec, state.polygon, driver, [], state.occluders);
    states.set(id, state);
  }

  const activeCouplings = validCouplings.filter(
    (c) => states.has(c.roomIdA) && states.has(c.roomIdB)
  );

  let nIter = 2;
  for (const c of activeCouplings) {
    nIter = Math.max(nIter, states.get(c.roomIdA)!.bounces, states.get(c.roomIdB)!.bounces);
  }
  nIter = clampBounces(nIter);

  for (let iter = 0; iter < nIter; iter += 1) {
    const nextApertures = new Map<string, RadiosityApertureSource[]>();
    for (const id of states.keys()) nextApertures.set(id, []);

    for (const c of activeCouplings) {
      const stateA = states.get(c.roomIdA)!;
      const stateB = states.get(c.roomIdB)!;
      const exitFromA = measureDoorDaylightExitance(
        stateA.enclosure,
        stateA.driver,
        apertureInRoomLocal(c, c.roomIdA, stateA.originX, stateA.originY, 0)
      );
      const exitFromB = measureDoorDaylightExitance(
        stateB.enclosure,
        stateB.driver,
        apertureInRoomLocal(c, c.roomIdB, stateB.originX, stateB.originY, 0)
      );
      if (exitFromA > 0) {
        nextApertures
          .get(c.roomIdB)!
          .push(apertureInRoomLocal(c, c.roomIdB, stateB.originX, stateB.originY, exitFromA));
      }
      if (exitFromB > 0) {
        nextApertures
          .get(c.roomIdA)!
          .push(apertureInRoomLocal(c, c.roomIdA, stateA.originX, stateA.originY, exitFromB));
      }
    }

    for (const [id, state] of states) {
      const ap = nextApertures.get(id) ?? [];
      state.apertures = ap;
      state.enclosure = solveRoomDaylightEnclosure(
        state.spec,
        state.polygon,
        state.driver,
        ap,
        state.occluders
      );
    }
  }

  for (const [id, state] of states) {
    if (!state.apertures.length) continue;
    result.set(id, {
      enclosure: state.enclosure,
      originX: state.originX,
      originY: state.originY,
      apertures: state.apertures,
    });
  }
  return result;
}
