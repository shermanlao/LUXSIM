/**
 * Official user-placed UGR assist observers (in addition to the default six).
 * Positions are world plan metres; eye height defaults to seated 1.2 m.
 * Optional per-observer heading uses 0° = plan +Y, clockwise.
 * Summary UGR is the maximum across the default six and every placed observer.
 */
import { UGR_EYE_HEIGHT_M, type UgrObserverPosition } from "../../solver/src/ugr";
export { UGR_EYE_HEIGHT_M };
import { pointInOrOnPolygon, roomBounds } from "./geometry";
import {
  normalizeUgrViewHeadingDeg,
  officialUgrViewHeadingDeg,
  ugrObserverPositionsInRoom,
} from "./ugr-observers";
import type { OfficialUgrUserObserver, ProjectSceneV2, RoomV2, Vec2 } from "./types";

export const UGR_USER_OBSERVER_MIN_HEIGHT_M = 0.5;
export const UGR_USER_OBSERVER_ADDED_STATUS =
  "UGR observer added. / 已加入 UGR 觀測點。";
export const UGR_USER_OBSERVER_MOVED_STATUS =
  "UGR observer moved. / 已移動 UGR 觀測點。";
export const UGR_USER_OBSERVER_UPDATED_STATUS =
  "UGR observer updated. / 已更新 UGR 觀測點。";
export const UGR_USER_OBSERVER_DELETED_STATUS =
  "UGR observer deleted. / 已刪除 UGR 觀測點。";
export const UGR_USER_OBSERVER_REFUSE_NO_ROOM_STATUS =
  "Select a room before placing a UGR observer. / 請先選取房間再放置 UGR 觀測點。";
export const UGR_USER_OBSERVER_REFUSE_OUTSIDE_STATUS =
  "UGR observer refused: the point must lie in the selected room (edge counts as inside). / UGR 觀測點被拒絕：點須落在所選房間內（邊線視為在內）。";
export const UGR_USER_OBSERVER_REFUSE_HEIGHT_STATUS =
  "UGR observer refused: enter an eye height from 500 mm through the room height. / UGR 觀測點被拒絕：請輸入 500 mm 至房間高度之間的眼高。";
export const UGR_USER_OBSERVER_REFUSE_MISSING_STATUS =
  "UGR observer refused: the room or observer is missing. / UGR 觀測點被拒絕：房間或觀測點不存在。";
export const UGR_USER_OBSERVER_REFUSE_EMPTY_NAME_STATUS =
  "UGR observer refused: enter a name. / UGR 觀測點被拒絕：請輸入名稱。";

export type OfficialUgrUserObserverRefuseReason =
  | "no-room"
  | "outside-room"
  | "invalid-height"
  | "missing"
  | "empty-name";

function newId(): string {
  return `ugrObs_${Math.random().toString(36).slice(2, 10)}`;
}

function refuseStatus(reason: OfficialUgrUserObserverRefuseReason): string {
  switch (reason) {
    case "no-room":
      return UGR_USER_OBSERVER_REFUSE_NO_ROOM_STATUS;
    case "outside-room":
      return UGR_USER_OBSERVER_REFUSE_OUTSIDE_STATUS;
    case "invalid-height":
      return UGR_USER_OBSERVER_REFUSE_HEIGHT_STATUS;
    case "empty-name":
      return UGR_USER_OBSERVER_REFUSE_EMPTY_NAME_STATUS;
    default:
      return UGR_USER_OBSERVER_REFUSE_MISSING_STATUS;
  }
}

export function officialUgrUserObserversOf(room: RoomV2): OfficialUgrUserObserver[] {
  return Array.isArray(room.calc.ugrUserObservers) ? room.calc.ugrUserObservers : [];
}

export function officialDefaultUgrUserObserverName(index1Based: number): string {
  const n = Math.max(1, Math.floor(index1Based));
  return `UGR observer ${n} / UGR 觀測點 ${n}`;
}

export function officialNextUgrUserObserverName(room: RoomV2): string {
  const existing = officialUgrUserObserversOf(room);
  let n = existing.length + 1;
  const used = new Set(existing.map((o) => o.name));
  while (used.has(officialDefaultUgrUserObserverName(n))) n += 1;
  return officialDefaultUgrUserObserverName(n);
}

export function officialClampUgrUserObserverHeightM(
  heightM: number,
  roomHeightM: number
): number {
  const hi = Number.isFinite(roomHeightM) && roomHeightM > 0 ? roomHeightM : UGR_EYE_HEIGHT_M;
  const lo = Math.min(UGR_USER_OBSERVER_MIN_HEIGHT_M, hi);
  if (!Number.isFinite(heightM)) return Math.min(UGR_EYE_HEIGHT_M, hi);
  return Math.max(lo, Math.min(hi, heightM));
}

export function officialUgrUserObserverLiesInRoom(
  point: Vec2,
  room: Pick<RoomV2, "polygon">
): boolean {
  if (room.polygon.length < 3) return false;
  return pointInOrOnPolygon(point, room.polygon);
}

/** Normalize persisted user observers; drop invalid rows. Missing → []. */
export function officialNormalizeUgrUserObservers(
  raw: OfficialUgrUserObserver[] | undefined,
  room: RoomV2
): OfficialUgrUserObserver[] {
  if (!Array.isArray(raw) || !raw.length) return [];
  const out: OfficialUgrUserObserver[] = [];
  const seen = new Set<string>();
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const id = typeof row.id === "string" && row.id.trim() ? row.id.trim() : newId();
    if (seen.has(id)) continue;
    const x = typeof row.x === "number" ? row.x : Number(row.x);
    const y = typeof row.y === "number" ? row.y : Number(row.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (!officialUgrUserObserverLiesInRoom({ x, y }, room)) continue;
    const heightM = officialClampUgrUserObserverHeightM(
      typeof row.heightM === "number" ? row.heightM : Number(row.heightM),
      room.heightM
    );
    const name =
      typeof row.name === "string" && row.name.trim()
        ? row.name.trim()
        : officialDefaultUgrUserObserverName(out.length + 1);
    const next: OfficialUgrUserObserver = { id, name, x, y, heightM };
    if (row.headingDeg != null && row.headingDeg !== undefined) {
      next.headingDeg = normalizeUgrViewHeadingDeg(row.headingDeg, 0);
    }
    seen.add(id);
    out.push(next);
  }
  return out;
}

function withObservers(room: RoomV2, observers: OfficialUgrUserObserver[]): RoomV2 {
  const nextCalc = { ...room.calc };
  if (observers.length) nextCalc.ugrUserObservers = observers;
  else delete nextCalc.ugrUserObservers;
  return { ...room, calc: nextCalc };
}

function patchRoomInScene(
  scene: ProjectSceneV2,
  roomId: string,
  patch: (room: RoomV2) => RoomV2
): ProjectSceneV2 {
  return {
    ...scene,
    rooms: scene.rooms.map((r) => (r.id === roomId ? patch(r) : r)),
  };
}

/**
 * Convert a user observer to solver local coords (room AABB origin) with
 * viewing heading: per-observer override, else room heading mode, else centre.
 */
export function officialUgrUserObserverToComputePosition(
  observer: OfficialUgrUserObserver,
  room: RoomV2
): UgrObserverPosition {
  const b = roomBounds(room);
  const pos: UgrObserverPosition = {
    x: observer.x - b.minX,
    y: observer.y - b.minY,
    z: officialClampUgrUserObserverHeightM(observer.heightM, room.heightM),
    kind: "user",
    id: observer.id,
    name: observer.name,
  };
  if (observer.headingDeg != null && Number.isFinite(observer.headingDeg)) {
    pos.viewHeadingDeg = normalizeUgrViewHeadingDeg(observer.headingDeg, 0);
  } else {
    const roomHeading = officialUgrViewHeadingDeg(room);
    if (roomHeading != null) pos.viewHeadingDeg = roomHeading;
  }
  return pos;
}

/**
 * Default six (tagged) plus every valid user-placed observer for computeUgr.
 * Summary UGR is the max across this full list.
 */
export function ugrAllObserverPositionsInRoom(room: RoomV2): UgrObserverPosition[] {
  const defaults = ugrObserverPositionsInRoom(room).map((p, i) => ({
    ...p,
    kind: "default" as const,
    id: `default-${i}`,
  }));
  const users = officialUgrUserObserversOf(room).map((o) =>
    officialUgrUserObserverToComputePosition(o, room)
  );
  return [...defaults, ...users];
}

export function officialAddUgrUserObserver(
  scene: ProjectSceneV2,
  roomId: string,
  point: Vec2,
  heightM: number = UGR_EYE_HEIGHT_M,
  headingDeg?: number | null,
  id?: string
):
  | {
      ok: true;
      scene: ProjectSceneV2;
      observer: OfficialUgrUserObserver;
      status: string;
    }
  | {
      ok: false;
      scene: ProjectSceneV2;
      reason: OfficialUgrUserObserverRefuseReason;
      status: string;
    } {
  const room = scene.rooms.find((r) => r.id === roomId);
  if (!room) {
    return {
      ok: false,
      scene,
      reason: "no-room",
      status: refuseStatus("no-room"),
    };
  }
  if (!officialUgrUserObserverLiesInRoom(point, room)) {
    return {
      ok: false,
      scene,
      reason: "outside-room",
      status: refuseStatus("outside-room"),
    };
  }
  if (!(room.heightM > 0)) {
    return {
      ok: false,
      scene,
      reason: "invalid-height",
      status: refuseStatus("invalid-height"),
    };
  }
  const clampedH = officialClampUgrUserObserverHeightM(heightM, room.heightM);
  const observer: OfficialUgrUserObserver = {
    id: id && id.trim() ? id.trim() : newId(),
    name: officialNextUgrUserObserverName(room),
    x: point.x,
    y: point.y,
    heightM: clampedH,
  };
  if (headingDeg != null && headingDeg !== undefined && Number.isFinite(Number(headingDeg))) {
    observer.headingDeg = normalizeUgrViewHeadingDeg(headingDeg, 0);
  }
  const nextScene = patchRoomInScene(scene, roomId, (r) =>
    withObservers(r, [...officialUgrUserObserversOf(r), observer])
  );
  return {
    ok: true,
    scene: nextScene,
    observer,
    status: UGR_USER_OBSERVER_ADDED_STATUS,
  };
}

export function officialMoveUgrUserObserver(
  scene: ProjectSceneV2,
  roomId: string,
  observerId: string,
  point: Vec2
):
  | {
      ok: true;
      scene: ProjectSceneV2;
      observer: OfficialUgrUserObserver;
      status: string;
    }
  | {
      ok: false;
      scene: ProjectSceneV2;
      reason: OfficialUgrUserObserverRefuseReason;
      status: string;
    } {
  const room = scene.rooms.find((r) => r.id === roomId);
  if (!room) {
    return { ok: false, scene, reason: "missing", status: refuseStatus("missing") };
  }
  const list = officialUgrUserObserversOf(room);
  const idx = list.findIndex((o) => o.id === observerId);
  if (idx < 0) {
    return { ok: false, scene, reason: "missing", status: refuseStatus("missing") };
  }
  if (!officialUgrUserObserverLiesInRoom(point, room)) {
    return {
      ok: false,
      scene,
      reason: "outside-room",
      status: refuseStatus("outside-room"),
    };
  }
  const nextObs: OfficialUgrUserObserver = { ...list[idx]!, x: point.x, y: point.y };
  const nextList = list.slice();
  nextList[idx] = nextObs;
  return {
    ok: true,
    scene: patchRoomInScene(scene, roomId, (r) => withObservers(r, nextList)),
    observer: nextObs,
    status: UGR_USER_OBSERVER_MOVED_STATUS,
  };
}

export function officialUpdateUgrUserObserver(
  scene: ProjectSceneV2,
  roomId: string,
  observerId: string,
  patch: { name?: string; heightM?: number; headingDeg?: number | null }
):
  | {
      ok: true;
      scene: ProjectSceneV2;
      observer: OfficialUgrUserObserver;
      status: string;
    }
  | {
      ok: false;
      scene: ProjectSceneV2;
      reason: OfficialUgrUserObserverRefuseReason;
      status: string;
    } {
  const room = scene.rooms.find((r) => r.id === roomId);
  if (!room) {
    return { ok: false, scene, reason: "missing", status: refuseStatus("missing") };
  }
  const list = officialUgrUserObserversOf(room);
  const idx = list.findIndex((o) => o.id === observerId);
  if (idx < 0) {
    return { ok: false, scene, reason: "missing", status: refuseStatus("missing") };
  }
  const cur = list[idx]!;
  const next: OfficialUgrUserObserver = { ...cur };
  if (patch.name !== undefined) {
    const name = patch.name.trim();
    if (!name) {
      return {
        ok: false,
        scene,
        reason: "empty-name",
        status: refuseStatus("empty-name"),
      };
    }
    next.name = name;
  }
  if (patch.heightM !== undefined) {
    if (
      !Number.isFinite(patch.heightM) ||
      patch.heightM < UGR_USER_OBSERVER_MIN_HEIGHT_M - 1e-9 ||
      patch.heightM > room.heightM + 1e-9
    ) {
      return {
        ok: false,
        scene,
        reason: "invalid-height",
        status: refuseStatus("invalid-height"),
      };
    }
    next.heightM = officialClampUgrUserObserverHeightM(patch.heightM, room.heightM);
  }
  if (patch.headingDeg === null) {
    delete next.headingDeg;
  } else if (patch.headingDeg !== undefined) {
    next.headingDeg = normalizeUgrViewHeadingDeg(patch.headingDeg, 0);
  }
  const nextList = list.slice();
  nextList[idx] = next;
  return {
    ok: true,
    scene: patchRoomInScene(scene, roomId, (r) => withObservers(r, nextList)),
    observer: next,
    status: UGR_USER_OBSERVER_UPDATED_STATUS,
  };
}

export function officialDeleteUgrUserObserver(
  scene: ProjectSceneV2,
  roomId: string,
  observerId: string
):
  | { ok: true; scene: ProjectSceneV2; status: string }
  | {
      ok: false;
      scene: ProjectSceneV2;
      reason: OfficialUgrUserObserverRefuseReason;
      status: string;
    } {
  const room = scene.rooms.find((r) => r.id === roomId);
  if (!room) {
    return { ok: false, scene, reason: "missing", status: refuseStatus("missing") };
  }
  const list = officialUgrUserObserversOf(room);
  if (!list.some((o) => o.id === observerId)) {
    return { ok: false, scene, reason: "missing", status: refuseStatus("missing") };
  }
  const nextList = list.filter((o) => o.id !== observerId);
  return {
    ok: true,
    scene: patchRoomInScene(scene, roomId, (r) => withObservers(r, nextList)),
    status: UGR_USER_OBSERVER_DELETED_STATUS,
  };
}
