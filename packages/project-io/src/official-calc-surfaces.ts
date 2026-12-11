/**
 * Official user-drawn horizontal calculation surfaces at a chosen height.
 *
 * Distinct from task areas (which stay on the room workplane) and from the
 * automatic full-room ceiling grid. Each surface is a simple polygon without
 * holes inside the host room. Height is typed in millimetres in the editor,
 * stored in metres, and clamped to [0, room.heightM].
 *
 * Illuminance normals face into the useful lit volume as for a floor-like /
 * workplane-like plane: upward (+Z) toward the ceiling. When the typed height
 * equals the room ceiling, this still calculates only the user-drawn polygon
 * at that height — it does not invent a second automatic ceiling grid.
 */
import { pointInOrOnPolygon, roomAreaM2 } from "./geometry";
import { officialValidateSimplePolygon } from "./official-storey-outline";
import type { OfficialCalcSurface, ProjectSceneV2, RoomV2, Vec2 } from "./types";

export const CALC_SURFACE_MIN_AREA_M2 = 0.01;

export const CALC_SURFACE_ADDED_STATUS =
  "Calculation surface added. / 已加入計算面。";
export const CALC_SURFACE_RENAMED_STATUS =
  "Calculation surface renamed. / 已重新命名計算面。";
export const CALC_SURFACE_HEIGHT_STATUS =
  "Calculation surface height updated. / 已更新計算面高度。";
export const CALC_SURFACE_DELETED_STATUS =
  "Calculation surface deleted. / 已刪除計算面。";

export const CALC_SURFACE_REFUSE_NO_ROOM_STATUS =
  "Select a room before drawing a calculation surface. / 請先選取房間再畫計算面。";
export const CALC_SURFACE_REFUSE_VERTICES_STATUS =
  "Calculation surface refused: need at least 3 unique corners. / 計算面被拒絕：需要至少 3 個不重複角點。";
export const CALC_SURFACE_REFUSE_CROSS_STATUS =
  "Calculation surface refused: the outline would cross itself. / 計算面被拒絕：輪廓會自交。";
export const CALC_SURFACE_REFUSE_AREA_STATUS =
  "Calculation surface refused: the area would be below 0.01 m². / 計算面被拒絕：面積會低於 0.01 m²。";
export const CALC_SURFACE_REFUSE_OUTSIDE_STATUS =
  "Calculation surface refused: the polygon must lie in the selected room (edge counts as inside). / 計算面被拒絕：多邊形須落在所選房間內（邊線視為在內）。";
export const CALC_SURFACE_REFUSE_MISSING_STATUS =
  "Calculation surface refused: the room or calculation surface is missing. / 計算面被拒絕：房間或計算面不存在。";
export const CALC_SURFACE_REFUSE_EMPTY_NAME_STATUS =
  "Calculation surface refused: enter a name. / 計算面被拒絕：請輸入名稱。";
export const CALC_SURFACE_REFUSE_HEIGHT_STATUS =
  "Calculation surface refused: enter a height from 0 mm through the room height. / 計算面被拒絕：請輸入 0 mm 至房間高度之間的高度。";

export type OfficialCalcSurfaceRefuseReason =
  | "no-room"
  | "degenerate-vertices"
  | "self-crossing"
  | "area"
  | "outside-room"
  | "missing"
  | "empty-name"
  | "invalid-height";

export function officialCalcSurfacesOf(scene: ProjectSceneV2): OfficialCalcSurface[] {
  return Array.isArray(scene.calcSurfaces) ? scene.calcSurfaces : [];
}

export function officialCalcSurfacesForRoom(
  scene: ProjectSceneV2,
  roomId: string
): OfficialCalcSurface[] {
  return officialCalcSurfacesOf(scene).filter((s) => s.roomId === roomId);
}

export function officialDefaultCalcSurfaceName(index1Based: number): string {
  const n = Math.max(1, Math.floor(index1Based));
  return `Calculation surface ${n} / 計算面 ${n}`;
}

export function officialNextCalcSurfaceName(scene: ProjectSceneV2, roomId: string): string {
  const existing = officialCalcSurfacesForRoom(scene, roomId);
  let n = existing.length + 1;
  const used = new Set(existing.map((s) => s.name));
  while (used.has(officialDefaultCalcSurfaceName(n))) n += 1;
  return officialDefaultCalcSurfaceName(n);
}

/** Clamp a surface height to [0, room.heightM]. Non-finite values become 0. */
export function officialClampCalcSurfaceHeightM(
  heightM: number,
  roomHeightM: number
): number {
  const hi = Number.isFinite(roomHeightM) && roomHeightM > 0 ? roomHeightM : 0;
  if (!Number.isFinite(heightM)) return 0;
  return Math.max(0, Math.min(hi, heightM));
}

function refuseStatus(reason: OfficialCalcSurfaceRefuseReason): string {
  switch (reason) {
    case "no-room":
      return CALC_SURFACE_REFUSE_NO_ROOM_STATUS;
    case "degenerate-vertices":
      return CALC_SURFACE_REFUSE_VERTICES_STATUS;
    case "self-crossing":
      return CALC_SURFACE_REFUSE_CROSS_STATUS;
    case "area":
      return CALC_SURFACE_REFUSE_AREA_STATUS;
    case "outside-room":
      return CALC_SURFACE_REFUSE_OUTSIDE_STATUS;
    case "empty-name":
      return CALC_SURFACE_REFUSE_EMPTY_NAME_STATUS;
    case "invalid-height":
      return CALC_SURFACE_REFUSE_HEIGHT_STATUS;
    default:
      return CALC_SURFACE_REFUSE_MISSING_STATUS;
  }
}

/** Every vertex of the surface polygon must lie in the room (edge counts as inside). */
export function officialCalcSurfaceLiesInRoom(
  polygon: Vec2[],
  room: Pick<RoomV2, "polygon">
): boolean {
  if (polygon.length < 3 || room.polygon.length < 3) return false;
  return polygon.every((p) => pointInOrOnPolygon(p, room.polygon));
}

export function officialValidateCalcSurface(
  scene: ProjectSceneV2,
  surface: OfficialCalcSurface
): OfficialCalcSurfaceRefuseReason | null {
  if (!surface.id || !surface.storeyId || !surface.roomId) return "missing";
  if (!surface.name || !surface.name.trim()) return "empty-name";
  const room = scene.rooms.find((r) => r.id === surface.roomId);
  if (!room || room.storeyId !== surface.storeyId) return "missing";
  if (!scene.storeys.some((s) => s.id === surface.storeyId)) return "missing";
  if (!Number.isFinite(surface.heightM)) return "invalid-height";
  if (surface.heightM < 0 || surface.heightM > room.heightM + 1e-9) return "invalid-height";
  const valid = officialValidateSimplePolygon(surface.polygon);
  if (!valid.ok) {
    if (valid.reason === "self-crossing") return "self-crossing";
    if (valid.reason === "area") return "area";
    return "degenerate-vertices";
  }
  if (roomAreaM2({ polygon: valid.ring } as RoomV2) < CALC_SURFACE_MIN_AREA_M2) {
    return "area";
  }
  if (!officialCalcSurfaceLiesInRoom(valid.ring, room)) return "outside-room";
  return null;
}

export function officialNormalizeCalcSurfaces(
  raw: OfficialCalcSurface[] | undefined,
  scene: ProjectSceneV2
): OfficialCalcSurface[] {
  if (!Array.isArray(raw) || !raw.length) return [];
  const out: OfficialCalcSurface[] = [];
  const seen = new Set<string>();
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    if (!row.id || seen.has(row.id)) continue;
    const room = scene.rooms.find((r) => r.id === row.roomId);
    if (!room) continue;
    const polygon = Array.isArray(row.polygon)
      ? row.polygon
          .filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y))
          .map((p) => ({ x: p.x, y: p.y }))
      : [];
    const surface: OfficialCalcSurface = {
      id: row.id,
      storeyId: row.storeyId,
      roomId: row.roomId,
      name:
        typeof row.name === "string" && row.name.trim()
          ? row.name.trim()
          : officialDefaultCalcSurfaceName(out.length + 1),
      polygon,
      heightM: officialClampCalcSurfaceHeightM(
        typeof row.heightM === "number" ? row.heightM : room.workplaneHeightM,
        room.heightM
      ),
    };
    const valid = officialValidateSimplePolygon(surface.polygon);
    if (!valid.ok) continue;
    const normalized = { ...surface, polygon: valid.ring };
    if (officialValidateCalcSurface(scene, normalized) != null) continue;
    seen.add(normalized.id);
    out.push(normalized);
  }
  return out;
}

export type OfficialAddCalcSurfaceResult =
  | { ok: true; scene: ProjectSceneV2; surface: OfficialCalcSurface; status: string }
  | {
      ok: false;
      scene: ProjectSceneV2;
      reason: OfficialCalcSurfaceRefuseReason;
      status: string;
    };

export function officialAddCalcSurface(
  scene: ProjectSceneV2,
  input: {
    id: string;
    roomId: string;
    polygon: Vec2[];
    name?: string;
    /** Height in metres; clamped to [0, room.heightM]. Defaults to room workplane. */
    heightM?: number;
  }
): OfficialAddCalcSurfaceResult {
  const room = scene.rooms.find((r) => r.id === input.roomId);
  if (!room) {
    return {
      ok: false,
      scene,
      reason: "no-room",
      status: CALC_SURFACE_REFUSE_NO_ROOM_STATUS,
    };
  }
  const valid = officialValidateSimplePolygon(input.polygon);
  if (!valid.ok) {
    const reason: OfficialCalcSurfaceRefuseReason =
      valid.reason === "self-crossing"
        ? "self-crossing"
        : valid.reason === "area"
          ? "area"
          : "degenerate-vertices";
    return { ok: false, scene, reason, status: refuseStatus(reason) };
  }
  const heightM = officialClampCalcSurfaceHeightM(
    input.heightM != null ? input.heightM : room.workplaneHeightM,
    room.heightM
  );
  const surface: OfficialCalcSurface = {
    id: input.id,
    storeyId: room.storeyId,
    roomId: room.id,
    name: input.name?.trim() || officialNextCalcSurfaceName(scene, room.id),
    polygon: valid.ring,
    heightM,
  };
  const reason = officialValidateCalcSurface(scene, surface);
  if (reason) {
    return { ok: false, scene, reason, status: refuseStatus(reason) };
  }
  return {
    ok: true,
    scene: {
      ...scene,
      calcSurfaces: [...officialCalcSurfacesOf(scene), surface],
      ui: { ...scene.ui, tool: "select", activeRoomId: room.id },
    },
    surface,
    status: CALC_SURFACE_ADDED_STATUS,
  };
}

export type OfficialUpdateCalcSurfaceResult =
  | { ok: true; scene: ProjectSceneV2; surface: OfficialCalcSurface; status: string }
  | {
      ok: false;
      scene: ProjectSceneV2;
      reason: OfficialCalcSurfaceRefuseReason;
      status: string;
    };

export function officialRenameCalcSurface(
  scene: ProjectSceneV2,
  surfaceId: string,
  name: string
): OfficialUpdateCalcSurfaceResult {
  const existing = officialCalcSurfacesOf(scene);
  const idx = existing.findIndex((s) => s.id === surfaceId);
  if (idx < 0) {
    return {
      ok: false,
      scene,
      reason: "missing",
      status: CALC_SURFACE_REFUSE_MISSING_STATUS,
    };
  }
  const trimmed = name.trim();
  if (!trimmed) {
    return {
      ok: false,
      scene,
      reason: "empty-name",
      status: CALC_SURFACE_REFUSE_EMPTY_NAME_STATUS,
    };
  }
  const next = { ...existing[idx]!, name: trimmed };
  const reason = officialValidateCalcSurface(scene, next);
  if (reason) {
    return { ok: false, scene, reason, status: refuseStatus(reason) };
  }
  const calcSurfaces = existing.slice();
  calcSurfaces[idx] = next;
  return {
    ok: true,
    scene: { ...scene, calcSurfaces },
    surface: next,
    status: CALC_SURFACE_RENAMED_STATUS,
  };
}

export function officialSetCalcSurfaceHeight(
  scene: ProjectSceneV2,
  surfaceId: string,
  heightM: number
): OfficialUpdateCalcSurfaceResult {
  const existing = officialCalcSurfacesOf(scene);
  const idx = existing.findIndex((s) => s.id === surfaceId);
  if (idx < 0) {
    return {
      ok: false,
      scene,
      reason: "missing",
      status: CALC_SURFACE_REFUSE_MISSING_STATUS,
    };
  }
  if (!Number.isFinite(heightM)) {
    return {
      ok: false,
      scene,
      reason: "invalid-height",
      status: CALC_SURFACE_REFUSE_HEIGHT_STATUS,
    };
  }
  const room = scene.rooms.find((r) => r.id === existing[idx]!.roomId);
  if (!room) {
    return {
      ok: false,
      scene,
      reason: "missing",
      status: CALC_SURFACE_REFUSE_MISSING_STATUS,
    };
  }
  const next = {
    ...existing[idx]!,
    heightM: officialClampCalcSurfaceHeightM(heightM, room.heightM),
  };
  const reason = officialValidateCalcSurface(scene, next);
  if (reason) {
    return { ok: false, scene, reason, status: refuseStatus(reason) };
  }
  const calcSurfaces = existing.slice();
  calcSurfaces[idx] = next;
  return {
    ok: true,
    scene: { ...scene, calcSurfaces },
    surface: next,
    status: CALC_SURFACE_HEIGHT_STATUS,
  };
}

export function officialDeleteCalcSurface(
  scene: ProjectSceneV2,
  surfaceId: string
): OfficialUpdateCalcSurfaceResult {
  const existing = officialCalcSurfacesOf(scene);
  const idx = existing.findIndex((s) => s.id === surfaceId);
  if (idx < 0) {
    return {
      ok: false,
      scene,
      reason: "missing",
      status: CALC_SURFACE_REFUSE_MISSING_STATUS,
    };
  }
  const removed = existing[idx]!;
  const calcSurfaces = existing.filter((s) => s.id !== surfaceId);
  return {
    ok: true,
    scene: {
      ...scene,
      calcSurfaces: calcSurfaces.length ? calcSurfaces : undefined,
    },
    surface: removed,
    status: CALC_SURFACE_DELETED_STATUS,
  };
}
