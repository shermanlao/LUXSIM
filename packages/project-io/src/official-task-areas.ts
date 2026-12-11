/**
 * Official user-drawn task areas on a room workplane.
 * Simple polygons without holes; height is always the host room workplane.
 */
import { pointInOrOnPolygon, roomAreaM2 } from "./geometry";
import { officialValidateSimplePolygon } from "./official-storey-outline";
import type { OfficialTaskArea, ProjectSceneV2, RoomV2, Vec2 } from "./types";

export const TASK_AREA_MIN_AREA_M2 = 0.01;

export const TASK_AREA_ADDED_STATUS =
  "Task area added. / 已加入作業區。";
export const TASK_AREA_RENAMED_STATUS =
  "Task area renamed. / 已重新命名作業區。";
export const TASK_AREA_DELETED_STATUS =
  "Task area deleted. / 已刪除作業區。";

export const TASK_AREA_REFUSE_NO_ROOM_STATUS =
  "Select a room before drawing a task area. / 請先選取房間再畫作業區。";
export const TASK_AREA_REFUSE_VERTICES_STATUS =
  "Task area refused: need at least 3 unique corners. / 作業區被拒絕：需要至少 3 個不重複角點。";
export const TASK_AREA_REFUSE_CROSS_STATUS =
  "Task area refused: the outline would cross itself. / 作業區被拒絕：輪廓會自交。";
export const TASK_AREA_REFUSE_AREA_STATUS =
  "Task area refused: the area would be below 0.01 m². / 作業區被拒絕：面積會低於 0.01 m²。";
export const TASK_AREA_REFUSE_OUTSIDE_STATUS =
  "Task area refused: the polygon must lie in the selected room (edge counts as inside). / 作業區被拒絕：多邊形須落在所選房間內（邊線視為在內）。";
export const TASK_AREA_REFUSE_MISSING_STATUS =
  "Task area refused: the room or task area is missing. / 作業區被拒絕：房間或作業區不存在。";
export const TASK_AREA_REFUSE_EMPTY_NAME_STATUS =
  "Task area refused: enter a name. / 作業區被拒絕：請輸入名稱。";

export type OfficialTaskAreaRefuseReason =
  | "no-room"
  | "degenerate-vertices"
  | "self-crossing"
  | "area"
  | "outside-room"
  | "missing"
  | "empty-name";

export function officialTaskAreasOf(scene: ProjectSceneV2): OfficialTaskArea[] {
  return Array.isArray(scene.taskAreas) ? scene.taskAreas : [];
}

export function officialTaskAreasForRoom(
  scene: ProjectSceneV2,
  roomId: string
): OfficialTaskArea[] {
  return officialTaskAreasOf(scene).filter((t) => t.roomId === roomId);
}

export function officialDefaultTaskAreaName(index1Based: number): string {
  const n = Math.max(1, Math.floor(index1Based));
  return `Task area ${n} / 作業區 ${n}`;
}

export function officialNextTaskAreaName(scene: ProjectSceneV2, roomId: string): string {
  const existing = officialTaskAreasForRoom(scene, roomId);
  let n = existing.length + 1;
  const used = new Set(existing.map((t) => t.name));
  while (used.has(officialDefaultTaskAreaName(n))) n += 1;
  return officialDefaultTaskAreaName(n);
}

function refuseStatus(reason: OfficialTaskAreaRefuseReason): string {
  switch (reason) {
    case "no-room":
      return TASK_AREA_REFUSE_NO_ROOM_STATUS;
    case "degenerate-vertices":
      return TASK_AREA_REFUSE_VERTICES_STATUS;
    case "self-crossing":
      return TASK_AREA_REFUSE_CROSS_STATUS;
    case "area":
      return TASK_AREA_REFUSE_AREA_STATUS;
    case "outside-room":
      return TASK_AREA_REFUSE_OUTSIDE_STATUS;
    case "empty-name":
      return TASK_AREA_REFUSE_EMPTY_NAME_STATUS;
    default:
      return TASK_AREA_REFUSE_MISSING_STATUS;
  }
}

/** Every vertex of the task polygon must lie in the room (edge counts as inside). */
export function officialTaskAreaLiesInRoom(
  polygon: Vec2[],
  room: Pick<RoomV2, "polygon">
): boolean {
  if (polygon.length < 3 || room.polygon.length < 3) return false;
  return polygon.every((p) => pointInOrOnPolygon(p, room.polygon));
}

export function officialValidateTaskArea(
  scene: ProjectSceneV2,
  taskArea: OfficialTaskArea
): OfficialTaskAreaRefuseReason | null {
  if (!taskArea.id || !taskArea.storeyId || !taskArea.roomId) return "missing";
  if (!taskArea.name || !taskArea.name.trim()) return "empty-name";
  const room = scene.rooms.find((r) => r.id === taskArea.roomId);
  if (!room || room.storeyId !== taskArea.storeyId) return "missing";
  if (!scene.storeys.some((s) => s.id === taskArea.storeyId)) return "missing";
  const valid = officialValidateSimplePolygon(taskArea.polygon);
  if (!valid.ok) {
    if (valid.reason === "self-crossing") return "self-crossing";
    if (valid.reason === "area") return "area";
    return "degenerate-vertices";
  }
  if (roomAreaM2({ polygon: valid.ring } as RoomV2) < TASK_AREA_MIN_AREA_M2) {
    return "area";
  }
  if (!officialTaskAreaLiesInRoom(valid.ring, room)) return "outside-room";
  return null;
}

export function officialNormalizeTaskAreas(
  raw: OfficialTaskArea[] | undefined,
  scene: ProjectSceneV2
): OfficialTaskArea[] {
  if (!Array.isArray(raw) || !raw.length) return [];
  const out: OfficialTaskArea[] = [];
  const seen = new Set<string>();
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    if (!row.id || seen.has(row.id)) continue;
    const polygon = Array.isArray(row.polygon)
      ? row.polygon
          .filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y))
          .map((p) => ({ x: p.x, y: p.y }))
      : [];
    const taskArea: OfficialTaskArea = {
      id: row.id,
      storeyId: row.storeyId,
      roomId: row.roomId,
      name: typeof row.name === "string" && row.name.trim() ? row.name.trim() : officialDefaultTaskAreaName(out.length + 1),
      polygon,
    };
    const valid = officialValidateSimplePolygon(taskArea.polygon);
    if (!valid.ok) continue;
    const normalized = { ...taskArea, polygon: valid.ring };
    if (officialValidateTaskArea(scene, normalized) != null) continue;
    seen.add(normalized.id);
    out.push(normalized);
  }
  return out;
}

export type OfficialAddTaskAreaResult =
  | { ok: true; scene: ProjectSceneV2; taskArea: OfficialTaskArea; status: string }
  | { ok: false; scene: ProjectSceneV2; reason: OfficialTaskAreaRefuseReason; status: string };

export function officialAddTaskArea(
  scene: ProjectSceneV2,
  input: {
    id: string;
    roomId: string;
    polygon: Vec2[];
    name?: string;
  }
): OfficialAddTaskAreaResult {
  const room = scene.rooms.find((r) => r.id === input.roomId);
  if (!room) {
    return {
      ok: false,
      scene,
      reason: "no-room",
      status: TASK_AREA_REFUSE_NO_ROOM_STATUS,
    };
  }
  const valid = officialValidateSimplePolygon(input.polygon);
  if (!valid.ok) {
    const reason: OfficialTaskAreaRefuseReason =
      valid.reason === "self-crossing"
        ? "self-crossing"
        : valid.reason === "area"
          ? "area"
          : "degenerate-vertices";
    return { ok: false, scene, reason, status: refuseStatus(reason) };
  }
  const taskArea: OfficialTaskArea = {
    id: input.id,
    storeyId: room.storeyId,
    roomId: room.id,
    name: (input.name?.trim() || officialNextTaskAreaName(scene, room.id)),
    polygon: valid.ring,
  };
  const reason = officialValidateTaskArea(scene, taskArea);
  if (reason) {
    return { ok: false, scene, reason, status: refuseStatus(reason) };
  }
  return {
    ok: true,
    scene: {
      ...scene,
      taskAreas: [...officialTaskAreasOf(scene), taskArea],
      ui: { ...scene.ui, tool: "select", activeRoomId: room.id },
    },
    taskArea,
    status: TASK_AREA_ADDED_STATUS,
  };
}

export type OfficialUpdateTaskAreaResult =
  | { ok: true; scene: ProjectSceneV2; taskArea: OfficialTaskArea; status: string }
  | { ok: false; scene: ProjectSceneV2; reason: OfficialTaskAreaRefuseReason; status: string };

export function officialRenameTaskArea(
  scene: ProjectSceneV2,
  taskAreaId: string,
  name: string
): OfficialUpdateTaskAreaResult {
  const existing = officialTaskAreasOf(scene);
  const idx = existing.findIndex((t) => t.id === taskAreaId);
  if (idx < 0) {
    return {
      ok: false,
      scene,
      reason: "missing",
      status: TASK_AREA_REFUSE_MISSING_STATUS,
    };
  }
  const trimmed = name.trim();
  if (!trimmed) {
    return {
      ok: false,
      scene,
      reason: "empty-name",
      status: TASK_AREA_REFUSE_EMPTY_NAME_STATUS,
    };
  }
  const next = { ...existing[idx]!, name: trimmed };
  const reason = officialValidateTaskArea(scene, next);
  if (reason) {
    return { ok: false, scene, reason, status: refuseStatus(reason) };
  }
  const taskAreas = existing.slice();
  taskAreas[idx] = next;
  return {
    ok: true,
    scene: { ...scene, taskAreas },
    taskArea: next,
    status: TASK_AREA_RENAMED_STATUS,
  };
}

export function officialDeleteTaskArea(
  scene: ProjectSceneV2,
  taskAreaId: string
): OfficialUpdateTaskAreaResult {
  const existing = officialTaskAreasOf(scene);
  const idx = existing.findIndex((t) => t.id === taskAreaId);
  if (idx < 0) {
    return {
      ok: false,
      scene,
      reason: "missing",
      status: TASK_AREA_REFUSE_MISSING_STATUS,
    };
  }
  const removed = existing[idx]!;
  const taskAreas = existing.filter((t) => t.id !== taskAreaId);
  return {
    ok: true,
    scene: {
      ...scene,
      taskAreas: taskAreas.length ? taskAreas : undefined,
    },
    taskArea: removed,
    status: TASK_AREA_DELETED_STATUS,
  };
}
