/**
 * Electric room-to-room radiosity exchange through official doors.
 *
 * Couples two rooms on the same storey when an OfficialDoor opening lies on a
 * wall shared by both rooms. The opening is a transmitting aperture: light
 * leaving one enclosure through the door becomes a Lambertian exitance source
 * facing into the neighbour. Coupling iterations equal the bounce count
 * (clamped 1–5). Design-assist only — not certified. Daylight IRC is unchanged
 * (single-room) here; daylight IRC door exchange in daylight-door-exchange.ts
 * reuses this matching and aperture placement. A neighbour with
 * Interreflection off sends nothing; a room with Interreflection off stays
 * direct-only and does not receive door light.
 */
import {
  gatherIndirectAtPoint,
  solveEnclosureRadiosity,
  type EnclosureRadiosity,
  type RadiosityApertureSource,
} from "../../solver/src/radiosity";
import { totalDirectIlluminance } from "../../solver/src/direct";
import type { LuminaireInstance, RoomSpec } from "../../solver/src/types";
import type { ProjectSceneV2, RoomV2, Vec2 } from "./types";
import { roomBounds } from "./geometry";
import { officialDoorsOnStorey, officialDoorPlanEnds } from "./official-doors";
import { officialWindowHostPolygon } from "./official-windows";
import { pointInOrOnPolygon } from "../../solver/src/radiosity";
import { roomSpecFromV2 } from "./room-adapter";
import { officialFurnitureOf, officialFurnitureSolverContribution } from "./official-furniture";
import { officialClampAimTiltDeg } from "./official-aim-tilt";

const PROBE_M = 0.05;
const BOUNDARY_EPS_M = 0.08;
const DOOR_INSET_M = 0.02;

export type OfficialDoorRoomCoupling = {
  doorId: string;
  roomIdA: string;
  roomIdB: string;
  widthM: number;
  heightM: number;
  sillHeightM: number;
  /** Plan midpoint of the opening (world XY). */
  mid: Vec2;
  /** Unit normal pointing into room A. */
  normalIntoA: Vec2;
};

export type RoomRadiosityBundle = {
  enclosure: EnclosureRadiosity;
  originX: number;
  originY: number;
  apertures: RadiosityApertureSource[];
};

function clampBounces(n: number): number {
  return Math.max(1, Math.min(5, Math.round(n)));
}

function distPointToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const len2 = abx * abx + aby * aby;
  if (len2 < 1e-18) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * abx + (p.y - a.y) * aby) / len2;
  t = Math.min(1, Math.max(0, t));
  return Math.hypot(p.x - (a.x + t * abx), p.y - (a.y + t * aby));
}

/** True when both opening ends lie on the polygon boundary (shared-wall check). */
export function doorOpeningOnPolygonBoundary(
  openingA: Vec2,
  openingB: Vec2,
  polygon: Vec2[],
  epsM = BOUNDARY_EPS_M
): boolean {
  if (polygon.length < 2) return false;
  let okA = false;
  let okB = false;
  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i]!;
    const b = polygon[(i + 1) % polygon.length]!;
    if (distPointToSegment(openingA, a, b) <= epsM) okA = true;
    if (distPointToSegment(openingB, a, b) <= epsM) okB = true;
  }
  return okA && okB;
}

function findRoomContaining(
  rooms: RoomV2[],
  point: Vec2,
  exceptId?: string
): RoomV2 | null {
  for (const room of rooms) {
    if (exceptId && room.id === exceptId) continue;
    if (pointInOrOnPolygon(point, room.polygon, BOUNDARY_EPS_M)) return room;
  }
  return null;
}

/**
 * Match official doors on a storey to neighbouring room pairs.
 * A door couples two rooms only when the opening is on a wall shared by both;
 * a door that opens to the outside couples nothing.
 */
export function findOfficialDoorRoomCouplings(
  scene: ProjectSceneV2,
  storeyId: string
): OfficialDoorRoomCoupling[] {
  const rooms = scene.rooms.filter((r) => r.storeyId === storeyId);
  const out: OfficialDoorRoomCoupling[] = [];
  const seen = new Set<string>();

  for (const door of officialDoorsOnStorey(scene, storeyId)) {
    const hostPoly = officialWindowHostPolygon(scene, door);
    if (!hostPoly || hostPoly.length < 3) continue;
    const ends = officialDoorPlanEnds(hostPoly, door);
    if (!ends) continue;
    const mid = {
      x: (ends.a.x + ends.b.x) / 2,
      y: (ends.a.y + ends.b.y) / 2,
    };
    const nx = ends.inward.x;
    const ny = ends.inward.y;
    const nLen = Math.hypot(nx, ny) || 1;
    const inward = { x: nx / nLen, y: ny / nLen };
    const outProbe = {
      x: mid.x - inward.x * PROBE_M,
      y: mid.y - inward.y * PROBE_M,
    };
    const inProbe = {
      x: mid.x + inward.x * PROBE_M,
      y: mid.y + inward.y * PROBE_M,
    };

    let roomA: RoomV2 | null = null;
    let roomB: RoomV2 | null = null;
    let normalIntoA = inward;

    if (door.hostKind === "room") {
      roomA = rooms.find((r) => r.id === door.hostId) ?? null;
      if (!roomA) continue;
      roomB = findRoomContaining(rooms, outProbe, roomA.id);
      // Confirm shared wall: opening on neighbour boundary.
      if (
        roomB &&
        !doorOpeningOnPolygonBoundary(ends.a, ends.b, roomB.polygon)
      ) {
        roomB = null;
      }
    } else {
      // Storey-contour door: couple only if both sides are rooms.
      const rIn = findRoomContaining(rooms, inProbe);
      const rOut = findRoomContaining(rooms, outProbe);
      if (rIn && rOut && rIn.id !== rOut.id) {
        roomA = rIn;
        roomB = rOut;
        normalIntoA = inward;
        if (
          !doorOpeningOnPolygonBoundary(ends.a, ends.b, roomA.polygon) ||
          !doorOpeningOnPolygonBoundary(ends.a, ends.b, roomB.polygon)
        ) {
          roomA = null;
          roomB = null;
        }
      }
    }

    if (!roomA || !roomB) continue;
    const key = [door.id, roomA.id, roomB.id].sort().join("|");
    if (seen.has(key)) continue;
    seen.add(key);

    out.push({
      doorId: door.id,
      roomIdA: roomA.id,
      roomIdB: roomB.id,
      widthM: door.widthM,
      heightM: door.heightM,
      sillHeightM: door.sillHeightM,
      mid,
      normalIntoA,
    });
  }
  return out;
}

function localLuminairesForRoom(
  room: RoomV2,
  luminairesWorld: LuminaireInstance[]
): LuminaireInstance[] {
  const b = roomBounds(room);
  return luminairesWorld.map((l) => ({
    ...l,
    position: {
      x: l.position.x - b.minX,
      y: l.position.y - b.minY,
      z: l.position.z,
    },
  }));
}

function localPolygon(room: RoomV2): Vec2[] {
  const b = roomBounds(room);
  return room.polygon.map((p) => ({ x: p.x - b.minX, y: p.y - b.minY }));
}

export function apertureInRoomLocal(
  coupling: OfficialDoorRoomCoupling,
  roomId: string,
  originX: number,
  originY: number,
  exitance: number
): RadiosityApertureSource {
  const intoA = roomId === coupling.roomIdA;
  const nx = intoA ? coupling.normalIntoA.x : -coupling.normalIntoA.x;
  const ny = intoA ? coupling.normalIntoA.y : -coupling.normalIntoA.y;
  const z =
    Math.max(0, coupling.sillHeightM) + Math.max(coupling.heightM, 0.01) / 2;
  return {
    centroid: {
      x: coupling.mid.x - originX + nx * DOOR_INSET_M,
      y: coupling.mid.y - originY + ny * DOOR_INSET_M,
      z,
    },
    normal: { x: nx, y: ny, z: 0 },
    area: Math.max(coupling.widthM, 0.01) * Math.max(coupling.heightM, 0.01),
    exitance: exitance > 0 && Number.isFinite(exitance) ? exitance : 0,
    // Opening rectangle for the exact point → rectangle aperture form factor.
    widthM: Math.max(coupling.widthM, 0.01),
    heightM: Math.max(coupling.heightM, 0.01),
  };
}

/**
 * Measure design-assist exitance leaving a room through a door: enclosure
 * gather (patches only) plus direct from that room's luminaires, on a receiver
 * facing into the room at the opening.
 */
export function measureDoorExitanceFromEnclosure(
  enclosure: EnclosureRadiosity | null,
  luminairesLocal: LuminaireInstance[],
  apertureLocalFacingIn: Omit<RadiosityApertureSource, "exitance"> & {
    exitance?: number;
  },
  occluders?: import("../../solver/src/types").DirectOccluder[] | null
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
  if (luminairesLocal.length) {
    e += totalDirectIlluminance(point, normal, luminairesLocal, occluders);
  }
  return Number.isFinite(e) && e > 0 ? e : 0;
}

export type SolveDoorCoupledRadiosityInput = {
  scene: ProjectSceneV2;
  storeyId: string;
  /**
   * World-frame luminaires keyed by room id (only that room's fixtures).
   * Missing rooms are treated as having no luminaires.
   */
  luminairesByRoomId: Record<string, LuminaireInstance[]>;
  /** Optional subset; default all rooms on the storey. */
  roomIds?: string[];
};

/**
 * Solve electric enclosure radiosity for rooms on a storey, coupling through
 * official doors. Rooms with Interreflection off are omitted (direct-only).
 * Coupling iteration count equals each room pair's max bounce count (1–5).
 * Rooms with no coupled door match the single-room solve exactly.
 */
export function solveDoorCoupledRadiosityByRoom(
  input: SolveDoorCoupledRadiosityInput
): Map<string, RoomRadiosityBundle | null> {
  const { scene, storeyId, luminairesByRoomId } = input;
  const rooms = scene.rooms.filter((r) => r.storeyId === storeyId);
  const roomFilter =
    input.roomIds && input.roomIds.length
      ? new Set(input.roomIds)
      : null;
  const couplings = findOfficialDoorRoomCouplings(scene, storeyId);
  const coupledIds = new Set<string>();
  for (const c of couplings) {
    coupledIds.add(c.roomIdA);
    coupledIds.add(c.roomIdB);
  }

  const result = new Map<string, RoomRadiosityBundle | null>();

  type RoomState = {
    room: RoomV2;
    spec: RoomSpec;
    polygon: Vec2[];
    luminaires: LuminaireInstance[];
    originX: number;
    originY: number;
    bounces: number;
    enclosure: EnclosureRadiosity | null;
    apertures: RadiosityApertureSource[];
    occluders: ReturnType<typeof officialFurnitureSolverContribution>["occluders"];
    furnitureRadiosityPatches: ReturnType<typeof officialFurnitureSolverContribution>["furnitureRadiosityPatches"];
  };

  const states = new Map<string, RoomState>();
  for (const room of rooms) {
    // Include requested rooms and any door-coupled partners needed for exchange.
    if (roomFilter && !roomFilter.has(room.id) && !coupledIds.has(room.id)) {
      continue;
    }
    const b = roomBounds(room);
    const worldLums = luminairesByRoomId[room.id] ?? [];
    const furnitureContribution = officialFurnitureSolverContribution(
      officialFurnitureOf(scene),
      room.id,
      b.minX,
      b.minY
    );
    const state: RoomState = {
      room,
      spec: roomSpecFromV2(room),
      polygon: localPolygon(room),
      luminaires: localLuminairesForRoom(room, worldLums),
      originX: b.minX,
      originY: b.minY,
      bounces: clampBounces(room.calc.bounces ?? 2),
      enclosure: null,
      apertures: [],
      occluders: furnitureContribution.occluders,
      furnitureRadiosityPatches: furnitureContribution.furnitureRadiosityPatches,
    };
    states.set(room.id, state);
  }

  // Initial single-room solves (no apertures) — bit-identical for uncoupled rooms.
  for (const [id, state] of states) {
    if (!state.room.calc.interreflection) {
      result.set(id, null);
      continue;
    }
    state.enclosure = solveEnclosureRadiosity({
      room: state.spec,
      luminaires: state.luminaires,
      bounces: state.bounces,
      polygon: state.polygon,
      occluders: state.occluders,
      furnitureRadiosityPatches: state.furnitureRadiosityPatches,
    });
  }

  const relevantCouplings = couplings.filter(
    (c) => states.has(c.roomIdA) && states.has(c.roomIdB)
  );

  if (relevantCouplings.length) {
    let nIter = 2;
    for (const c of relevantCouplings) {
      const a = states.get(c.roomIdA)!;
      const b = states.get(c.roomIdB)!;
      nIter = Math.max(nIter, a.bounces, b.bounces);
    }
    nIter = clampBounces(nIter);

    for (let iter = 0; iter < nIter; iter += 1) {
      const nextApertures = new Map<string, RadiosityApertureSource[]>();
      for (const id of states.keys()) nextApertures.set(id, []);

      for (const c of relevantCouplings) {
        const stateA = states.get(c.roomIdA)!;
        const stateB = states.get(c.roomIdB)!;

        // Prefer: neighbour with Interreflection off sends nothing.
        let exitFromA = 0;
        if (stateA.room.calc.interreflection) {
          const probeA = apertureInRoomLocal(
            c,
            c.roomIdA,
            stateA.originX,
            stateA.originY,
            0
          );
          exitFromA = measureDoorExitanceFromEnclosure(
            stateA.enclosure,
            stateA.luminaires,
            probeA,
            stateA.occluders
          );
        }
        let exitFromB = 0;
        if (stateB.room.calc.interreflection) {
          const probeB = apertureInRoomLocal(
            c,
            c.roomIdB,
            stateB.originX,
            stateB.originY,
            0
          );
          exitFromB = measureDoorExitanceFromEnclosure(
            stateB.enclosure,
            stateB.luminaires,
            probeB,
            stateB.occluders
          );
        }

        if (stateB.room.calc.interreflection && exitFromA > 0) {
          nextApertures.get(c.roomIdB)!.push(
            apertureInRoomLocal(
              c,
              c.roomIdB,
              stateB.originX,
              stateB.originY,
              exitFromA
            )
          );
        }
        if (stateA.room.calc.interreflection && exitFromB > 0) {
          nextApertures.get(c.roomIdA)!.push(
            apertureInRoomLocal(
              c,
              c.roomIdA,
              stateA.originX,
              stateA.originY,
              exitFromB
            )
          );
        }
      }

      for (const [id, state] of states) {
        if (!state.room.calc.interreflection) continue;
        if (!coupledIds.has(id)) continue;
        const ap = nextApertures.get(id) ?? [];
        state.apertures = ap;
        state.enclosure = solveEnclosureRadiosity({
          room: state.spec,
          luminaires: state.luminaires,
          bounces: state.bounces,
          polygon: state.polygon,
          apertures: ap,
          occluders: state.occluders,
          furnitureRadiosityPatches: state.furnitureRadiosityPatches,
        });
      }
    }
  }

  for (const [id, state] of states) {
    if (roomFilter && !roomFilter.has(id)) continue;
    if (!state.room.calc.interreflection) {
      result.set(id, null);
      continue;
    }
    if (!state.enclosure) {
      // Still expose apertures for aperture-only gather (zero-ρ + door).
      if (state.apertures.length) {
        const empty: EnclosureRadiosity = {
          polygon: state.polygon,
          patches: [],
          B: [],
          apertures: state.apertures,
        };
        result.set(id, {
          enclosure: empty,
          originX: state.originX,
          originY: state.originY,
          apertures: state.apertures,
        });
      } else {
        result.set(id, null);
      }
      continue;
    }
    result.set(id, {
      enclosure: state.enclosure,
      originX: state.originX,
      originY: state.originY,
      apertures: state.apertures,
    });
  }

  return result;
}

/**
 * World-frame luminaires for one room from fixture instances + photometry.
 * Positions stay in world XY (z unchanged); door coupling shifts to local.
 */
export function worldLuminairesForRoom(
  room: RoomV2,
  instances: { roomId: string | null; instanceId: string; name: string; position: { x: number; y: number; z: number }; rotationDeg: number; luminaireId: string; aimTiltDeg?: number }[],
  photometry: Record<string, { intensities?: unknown } & object>,
  wattsById?: Record<string, number | null | undefined>
): LuminaireInstance[] {
  const out: LuminaireInstance[] = [];
  for (const inst of instances) {
    if (inst.roomId !== room.id) continue;
    const photo = photometry[inst.luminaireId];
    // Empty or incomplete photometry objects are truthy but crash radiosity/direct
    // sampling when intensities are missing — treat them as absent.
    if (!photo || !Array.isArray((photo as { intensities?: unknown }).intensities)) continue;
    out.push({
      id: inst.instanceId,
      name: inst.name,
      position: { ...inst.position },
      rotationDeg: inst.rotationDeg,
      tiltDeg: officialClampAimTiltDeg(inst.aimTiltDeg ?? 0),
      photometry: photo as LuminaireInstance["photometry"],
      watts: wattsById?.[inst.luminaireId] ?? (photo as { watts?: number | null }).watts,
    });
  }
  return out;
}

/** Local-frame apertures for calculate() / radiosity gather. */
export function localAperturesFromBundle(
  bundle: RoomRadiosityBundle | null | undefined
): RadiosityApertureSource[] | undefined {
  if (!bundle?.apertures.length) return undefined;
  return bundle.apertures;
}
