import type { OfficialDoor, OfficialWindowHostKind, ProjectSceneV2, Storey, Vec2 } from "./types";
import { officialOpeningsOverlap } from "./official-opening-overlap";
import {
  officialClampWindowOffsetM,
  officialPickWallAt,
  officialWallHeightM,
  officialWindowCentreOnWall,
  officialWindowEdge,
  officialWindowHostPolygon,
  officialWindowsOf,
  officialWindowPlanEnds,
  officialRebindWindowsOnHost,
} from "./official-windows";
import { officialRoomEdges } from "./official-room-vertex";

export const OFFICIAL_DEFAULT_DOOR_WIDTH_M = 0.9;
export const OFFICIAL_DEFAULT_DOOR_HEIGHT_M = 2.1;
/** Threshold height above the finished floor; same field as a window sill, default flush (0 mm). */
export const OFFICIAL_DEFAULT_DOOR_THRESHOLD_M = 0;
export const OFFICIAL_MIN_DOOR_WIDTH_M = 0.1;
export const OFFICIAL_MIN_DOOR_HEIGHT_M = 0.1;
export const OFFICIAL_MIN_DOOR_THRESHOLD_M = 0;

export const ADD_DOOR_HINT_STATUS = "Click a wall to place a door. / 請在牆上點一下以放置門。";
export const DOOR_ADDED_STATUS = "Door added. / 已加入門。";
export const DOOR_DELETED_STATUS = "Door deleted. / 已刪除門。";
export const DOOR_REFUSE_WALL_STATUS = "Door must sit on a wall. / 門必須落在牆上。";
export const DOOR_REFUSE_SIZE_STATUS = "Door size is not valid. / 門的尺寸無效。";
export const DOOR_REFUSE_FIT_STATUS = "This door does not fit on the wall. / 此門無法放進這段牆。";
export const DOOR_REFUSE_HEIGHT_STATUS =
  "Threshold and height must fit within the wall height. / 門檻高度與門高必須落在牆高之內。";
export const DOOR_REFUSE_OVERLAP_STATUS =
  "This door would overlap another door or window on the same wall. / 此門會與同一面牆上的另一道門或窗戶重疊。";

export type OfficialDoorRefuseReason = "wall" | "size" | "fit" | "height" | "overlap";

export type OfficialAddDoorInput = {
  id: string;
  storeyId: string;
  point: Vec2;
  maxDistanceM: number;
  preferHostId?: string | null;
  widthM?: number;
  heightM?: number;
  sillHeightM?: number;
};

export type OfficialAddDoorResult =
  | { ok: true; scene: ProjectSceneV2; door: OfficialDoor; status: string }
  | { ok: false; scene: ProjectSceneV2; status: string; reason: OfficialDoorRefuseReason };

function finitePositive(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n);
}

function asFiniteNumber(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string" && raw.trim()) {
    const n = Number(raw);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function interval(opening: Pick<OfficialDoor, "offsetM" | "widthM">): { lo: number; hi: number } {
  const half = opening.widthM / 2;
  return { lo: opening.offsetM - half, hi: opening.offsetM + half };
}

export function officialDoorsOf(scene: ProjectSceneV2): OfficialDoor[] {
  return Array.isArray(scene.doors) ? scene.doors : [];
}

export function officialDoorsOnStorey(scene: ProjectSceneV2, storeyId: string): OfficialDoor[] {
  return officialDoorsOf(scene).filter((d) => d.storeyId === storeyId);
}

export function officialDoorsForHost(
  scene: ProjectSceneV2,
  hostKind: OfficialWindowHostKind,
  hostId: string
): OfficialDoor[] {
  return officialDoorsOf(scene).filter((d) => d.hostKind === hostKind && d.hostId === hostId);
}

function newDoorId(existing: OfficialDoor[]): string {
  let id = `door_${Math.random().toString(36).slice(2, 10)}`;
  const used = new Set(existing.map((d) => d.id));
  while (used.has(id)) id = `door_${Math.random().toString(36).slice(2, 10)}`;
  return id;
}

export function officialDoorRefuseStatus(reason: OfficialDoorRefuseReason): string {
  if (reason === "wall") return DOOR_REFUSE_WALL_STATUS;
  if (reason === "size") return DOOR_REFUSE_SIZE_STATUS;
  if (reason === "fit") return DOOR_REFUSE_FIT_STATUS;
  if (reason === "height") return DOOR_REFUSE_HEIGHT_STATUS;
  return DOOR_REFUSE_OVERLAP_STATUS;
}

/**
 * Validate a door against its host wall and other openings on that wall.
 * Does not change the room polygon.
 */
export function officialValidateDoor(
  scene: ProjectSceneV2,
  door: OfficialDoor,
  others?: OfficialDoor[]
): OfficialDoorRefuseReason | null {
  if (
    !door.id ||
    !door.storeyId ||
    (door.hostKind !== "room" && door.hostKind !== "storey") ||
    !door.hostId ||
    !Number.isInteger(door.wallIndex) ||
    door.wallIndex < 0
  ) {
    return "wall";
  }
  if (door.hostKind === "storey" && door.hostId !== door.storeyId) return "wall";
  if (door.hostKind === "room") {
    const room = scene.rooms.find((r) => r.id === door.hostId);
    if (!room || room.storeyId !== door.storeyId) return "wall";
  } else if (!scene.storeys.some((s) => s.id === door.storeyId)) {
    return "wall";
  }
  const widthOk = finitePositive(door.widthM) && door.widthM >= OFFICIAL_MIN_DOOR_WIDTH_M;
  const heightOk = finitePositive(door.heightM) && door.heightM >= OFFICIAL_MIN_DOOR_HEIGHT_M;
  const thresholdOk =
    typeof door.sillHeightM === "number" &&
    Number.isFinite(door.sillHeightM) &&
    door.sillHeightM >= OFFICIAL_MIN_DOOR_THRESHOLD_M;
  if (!widthOk || !heightOk || !thresholdOk) return "size";

  const wallHeight = officialWallHeightM(scene, door.hostKind, door.hostId);
  if (wallHeight == null) return "wall";
  if (door.sillHeightM + door.heightM > wallHeight + 1e-6) return "height";

  const polygon = officialWindowHostPolygon(scene, door);
  if (!polygon) return "wall";
  const edge = officialWindowEdge(polygon, door.wallIndex);
  if (!edge) return "wall";
  const { lo, hi } = interval(door);
  if (lo < -1e-6 || hi > edge.lengthM + 1e-6) return "fit";

  const peerDoors = (others ?? officialDoorsOf(scene)).filter((d) => d.id !== door.id);
  if (peerDoors.some((peer) => officialOpeningsOverlap(door, peer))) return "overlap";
  if (officialWindowsOf(scene).some((window) => officialOpeningsOverlap(door, window))) return "overlap";
  return null;
}

export function officialNormalizeDoors(raw: unknown, scene: ProjectSceneV2): OfficialDoor[] {
  if (!Array.isArray(raw)) return [];
  const out: OfficialDoor[] = [];
  const used = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Partial<OfficialDoor> & { id?: unknown };
    const hostKind: OfficialWindowHostKind | null =
      rec.hostKind === "room" || rec.hostKind === "storey" ? rec.hostKind : null;
    if (!hostKind) continue;
    let id = typeof rec.id === "string" ? rec.id.trim() : "";
    if (!id || used.has(id)) id = newDoorId([...out]);
    const wallIndex = asFiniteNumber(rec.wallIndex);
    if (wallIndex == null || !Number.isInteger(wallIndex)) continue;
    const door: OfficialDoor = {
      id,
      storeyId: typeof rec.storeyId === "string" ? rec.storeyId : "",
      hostKind,
      hostId: typeof rec.hostId === "string" ? rec.hostId : "",
      wallIndex,
      offsetM: asFiniteNumber(rec.offsetM) ?? 0,
      widthM: asFiniteNumber(rec.widthM) ?? 0,
      heightM: asFiniteNumber(rec.heightM) ?? 0,
      sillHeightM: asFiniteNumber(rec.sillHeightM) ?? 0,
    };
    if (officialValidateDoor(scene, door, out)) continue;
    used.add(id);
    out.push(door);
  }
  return out;
}

export function officialPruneDoors(scene: ProjectSceneV2): ProjectSceneV2 {
  const next = officialNormalizeDoors(officialDoorsOf(scene), scene);
  const prev = officialDoorsOf(scene);
  if (next.length === prev.length && next.every((d, i) => d === prev[i])) return scene;
  return { ...scene, doors: next };
}

export function officialAddDoorAt(scene: ProjectSceneV2, input: OfficialAddDoorInput): OfficialAddDoorResult {
  const hit = officialPickWallAt(scene, input.storeyId, input.point, input.maxDistanceM, input.preferHostId);
  if (!hit) {
    return { ok: false, scene, status: DOOR_REFUSE_WALL_STATUS, reason: "wall" };
  }
  const existing = officialDoorsOf(scene);
  const id = input.id.trim() || newDoorId(existing);
  if (existing.some((d) => d.id === id)) {
    return { ok: false, scene, status: DOOR_REFUSE_SIZE_STATUS, reason: "size" };
  }
  const door: OfficialDoor = {
    id,
    storeyId: hit.storeyId,
    hostKind: hit.hostKind,
    hostId: hit.hostId,
    wallIndex: hit.wallIndex,
    offsetM: hit.offsetM,
    widthM: input.widthM ?? OFFICIAL_DEFAULT_DOOR_WIDTH_M,
    heightM: input.heightM ?? OFFICIAL_DEFAULT_DOOR_HEIGHT_M,
    sillHeightM: input.sillHeightM ?? OFFICIAL_DEFAULT_DOOR_THRESHOLD_M,
  };
  const reason = officialValidateDoor(scene, door, existing);
  if (reason) {
    return { ok: false, scene, status: officialDoorRefuseStatus(reason), reason };
  }
  return {
    ok: true,
    scene: { ...scene, doors: [...existing, door] },
    door,
    status: DOOR_ADDED_STATUS,
  };
}

export function officialUpdateDoor(
  scene: ProjectSceneV2,
  doorId: string,
  patch: Partial<Pick<OfficialDoor, "offsetM" | "widthM" | "heightM" | "sillHeightM" | "wallIndex">>
): OfficialAddDoorResult {
  const existing = officialDoorsOf(scene);
  const current = existing.find((d) => d.id === doorId);
  if (!current) {
    return { ok: false, scene, status: DOOR_REFUSE_WALL_STATUS, reason: "wall" };
  }
  const next: OfficialDoor = { ...current, ...patch };
  const reason = officialValidateDoor(scene, next, existing);
  if (reason) {
    return { ok: false, scene, status: officialDoorRefuseStatus(reason), reason };
  }
  return {
    ok: true,
    scene: { ...scene, doors: existing.map((d) => (d.id === doorId ? next : d)) },
    door: next,
    status: DOOR_ADDED_STATUS,
  };
}

export function officialDeleteDoor(
  scene: ProjectSceneV2,
  doorId: string
): { ok: boolean; scene: ProjectSceneV2; status: string } {
  const existing = officialDoorsOf(scene);
  if (!existing.some((d) => d.id === doorId)) {
    return { ok: false, scene, status: DOOR_REFUSE_WALL_STATUS };
  }
  return {
    ok: true,
    scene: { ...scene, doors: existing.filter((d) => d.id !== doorId) },
    status: DOOR_DELETED_STATUS,
  };
}

export function officialRebindDoorsOnHost(
  scene: ProjectSceneV2,
  host: { hostKind: OfficialWindowHostKind; hostId: string },
  oldPolygon: Vec2[] | null | undefined,
  newPolygon: Vec2[]
): ProjectSceneV2 {
  const existing = officialDoorsOf(scene);
  if (!existing.length) return scene;
  const hosted = existing.filter((d) => d.hostKind === host.hostKind && d.hostId === host.hostId);
  if (!hosted.length) return scene;
  const nextDoors = existing.map((door) => {
    if (door.hostKind !== host.hostKind || door.hostId !== host.hostId) return door;
    const source = oldPolygon && oldPolygon.length >= 2 ? oldPolygon : newPolygon;
    const centre =
      officialWindowCentreOnWall(source, door.wallIndex, door.offsetM) ??
      officialWindowCentreOnWall(newPolygon, door.wallIndex, door.offsetM);
    if (!centre) return null;
    let best: { wallIndex: number; offsetM: number; wallLengthM: number; distanceM: number } | null = null;
    for (const edge of officialRoomEdges(newPolygon)) {
      const lengthM = Math.hypot(edge.b.x - edge.a.x, edge.b.y - edge.a.y);
      if (!(lengthM > 0)) continue;
      const t = Math.max(
        0,
        Math.min(1, ((centre.x - edge.a.x) * (edge.b.x - edge.a.x) + (centre.y - edge.a.y) * (edge.b.y - edge.a.y)) / (lengthM * lengthM))
      );
      const closest = { x: edge.a.x + (edge.b.x - edge.a.x) * t, y: edge.a.y + (edge.b.y - edge.a.y) * t };
      const distanceM = Math.hypot(centre.x - closest.x, centre.y - closest.y);
      const offsetM = Math.hypot(closest.x - edge.a.x, closest.y - edge.a.y);
      if (!best || distanceM < best.distanceM) {
        best = { wallIndex: edge.edgeIndex, offsetM, wallLengthM: lengthM, distanceM };
      }
    }
    if (!best) return null;
    const rebound: OfficialDoor = {
      ...door,
      wallIndex: best.wallIndex,
      offsetM: officialClampWindowOffsetM(best.offsetM, door.widthM, best.wallLengthM),
    };
    const others = existing.filter((d) => d.id !== door.id);
    if (officialValidateDoor(scene, rebound, others)) {
      if (door.widthM > best.wallLengthM && best.wallLengthM >= OFFICIAL_MIN_DOOR_WIDTH_M) {
        const shrunk: OfficialDoor = {
          ...rebound,
          widthM: best.wallLengthM,
          offsetM: officialClampWindowOffsetM(best.offsetM, best.wallLengthM, best.wallLengthM),
        };
        if (!officialValidateDoor(scene, shrunk, others)) return shrunk;
      }
      return null;
    }
    return rebound;
  });
  const kept = nextDoors.filter((d): d is OfficialDoor => d != null);
  return { ...scene, doors: kept };
}

export function officialDoorOpeningSpec(door: OfficialDoor): {
  wallIndex: number;
  offsetM: number;
  widthM: number;
  sillHeightM: number;
  heightM: number;
} {
  return {
    wallIndex: door.wallIndex,
    offsetM: door.offsetM,
    widthM: door.widthM,
    sillHeightM: door.sillHeightM,
    heightM: door.heightM,
  };
}

export function officialDoorPlanEnds(
  polygon: Vec2[],
  door: Pick<OfficialDoor, "wallIndex" | "offsetM" | "widthM">
) {
  return officialWindowPlanEnds(polygon, door);
}

export function officialCopyDoorsForStorey(
  scene: ProjectSceneV2,
  sourceStoreyId: string,
  nextStorey: Storey,
  roomIdMap: Map<string, string>,
  nextDoorId: () => string
): OfficialDoor[] {
  const copied: OfficialDoor[] = [];
  const used = new Set(officialDoorsOf(scene).map((d) => d.id));
  for (const door of officialDoorsOnStorey(scene, sourceStoreyId)) {
    let hostId = door.hostId;
    if (door.hostKind === "room") {
      const mapped = roomIdMap.get(door.hostId);
      if (!mapped) continue;
      hostId = mapped;
    } else {
      hostId = nextStorey.id;
    }
    const id = nextDoorId();
    if (!id || used.has(id)) continue;
    used.add(id);
    copied.push({ ...door, id, storeyId: nextStorey.id, hostId });
  }
  return copied;
}

/** Rebind windows then doors after a host polygon change. */
export function officialRebindOpeningsOnHost(
  scene: ProjectSceneV2,
  host: { hostKind: OfficialWindowHostKind; hostId: string },
  oldPolygon: Vec2[] | null | undefined,
  newPolygon: Vec2[]
): ProjectSceneV2 {
  return officialRebindDoorsOnHost(
    officialRebindWindowsOnHost(scene, host, oldPolygon, newPolygon),
    host,
    oldPolygon,
    newPolygon
  );
}
