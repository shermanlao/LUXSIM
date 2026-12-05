/**
 * Official user-drawn vertical calculation surfaces (open plan polylines).
 *
 * Distinct from automatic wall surfaces (always added) and from horizontal
 * calculation surfaces. One named surface is an open polyline of vertical
 * rectangular panels (one per segment), with typed bottom/top heights in
 * millimetres (stored metres), clamped to [0, room.heightM].
 *
 * Illuminance normals are horizontal and point into the lit room volume.
 */
import { pointInOrOnPolygon } from "./geometry";
import {
  DXF_CLOSED_VERTEX_EPS_M,
  officialDxfPointsCoincide,
} from "./official-dxf-polyline";
import { officialSegmentsIntersect } from "./official-room-vertex";
import type {
  OfficialVerticalCalcSurface,
  ProjectSceneV2,
  RoomV2,
  Vec2,
} from "./types";

export const VERTICAL_CALC_SURFACE_MIN_EDGE_M = 0.02;

export const VERTICAL_CALC_SURFACE_ADDED_STATUS =
  "Vertical calculation surface added. / 已加入垂直計算面。";
export const VERTICAL_CALC_SURFACE_RENAMED_STATUS =
  "Vertical calculation surface renamed. / 已重新命名垂直計算面。";
export const VERTICAL_CALC_SURFACE_HEIGHT_STATUS =
  "Vertical calculation surface height updated. / 已更新垂直計算面高度。";
export const VERTICAL_CALC_SURFACE_DELETED_STATUS =
  "Vertical calculation surface deleted. / 已刪除垂直計算面。";

export const VERTICAL_CALC_SURFACE_REFUSE_NO_ROOM_STATUS =
  "Select a room before drawing a vertical calculation surface. / 請先選取房間再畫垂直計算面。";
export const VERTICAL_CALC_SURFACE_REFUSE_VERTICES_STATUS =
  "Vertical calculation surface refused: need at least two distinct points. / 垂直計算面被拒絕：需要至少兩個不重複點。";
export const VERTICAL_CALC_SURFACE_REFUSE_CROSS_STATUS =
  "Vertical calculation surface refused: the trace would cross itself. / 垂直計算面被拒絕：路徑會自交。";
export const VERTICAL_CALC_SURFACE_REFUSE_LENGTH_STATUS =
  "Vertical calculation surface refused: a segment would be zero length. / 垂直計算面被拒絕：線段長度不可為零。";
export const VERTICAL_CALC_SURFACE_REFUSE_OUTSIDE_STATUS =
  "Vertical calculation surface refused: the trace must lie in the selected room (edge counts as inside). / 垂直計算面被拒絕：路徑須落在所選房間內（邊線視為在內）。";
export const VERTICAL_CALC_SURFACE_REFUSE_MISSING_STATUS =
  "Vertical calculation surface refused: the room or surface is missing. / 垂直計算面被拒絕：房間或計算面不存在。";
export const VERTICAL_CALC_SURFACE_REFUSE_EMPTY_NAME_STATUS =
  "Vertical calculation surface refused: enter a name. / 垂直計算面被拒絕：請輸入名稱。";
export const VERTICAL_CALC_SURFACE_REFUSE_HEIGHT_STATUS =
  "Vertical calculation surface refused: enter bottom and top from 0 mm through the room height (bottom ≤ top). / 垂直計算面被拒絕：請輸入 0 mm 至房間高度之間的底／頂高度（底 ≤ 頂）。";

export type OfficialVerticalCalcSurfaceRefuseReason =
  | "no-room"
  | "degenerate-vertices"
  | "self-crossing"
  | "zero-length"
  | "outside-room"
  | "missing"
  | "empty-name"
  | "invalid-height";

export function officialVerticalCalcSurfacesOf(
  scene: ProjectSceneV2
): OfficialVerticalCalcSurface[] {
  return Array.isArray(scene.verticalCalcSurfaces) ? scene.verticalCalcSurfaces : [];
}

export function officialVerticalCalcSurfacesForRoom(
  scene: ProjectSceneV2,
  roomId: string
): OfficialVerticalCalcSurface[] {
  return officialVerticalCalcSurfacesOf(scene).filter((s) => s.roomId === roomId);
}

export function officialDefaultVerticalCalcSurfaceName(index1Based: number): string {
  const n = Math.max(1, Math.floor(index1Based));
  return `Vertical calculation surface ${n} / 垂直計算面 ${n}`;
}

export function officialNextVerticalCalcSurfaceName(
  scene: ProjectSceneV2,
  roomId: string
): string {
  const existing = officialVerticalCalcSurfacesForRoom(scene, roomId);
  let n = existing.length + 1;
  const used = new Set(existing.map((s) => s.name));
  while (used.has(officialDefaultVerticalCalcSurfaceName(n))) n += 1;
  return officialDefaultVerticalCalcSurfaceName(n);
}

/** Clamp a height to [0, room.heightM]. Non-finite values become 0. */
export function officialClampVerticalCalcSurfaceHeightM(
  heightM: number,
  roomHeightM: number
): number {
  const hi = Number.isFinite(roomHeightM) && roomHeightM > 0 ? roomHeightM : 0;
  if (!Number.isFinite(heightM)) return 0;
  return Math.max(0, Math.min(hi, heightM));
}

/**
 * Clamp bottom/top to [0, room.heightM] and ensure bottom ≤ top.
 * If bottom exceeds top after clamp, bottom is lowered to top.
 */
export function officialClampVerticalCalcSurfaceBand(
  bottomM: number,
  topM: number,
  roomHeightM: number
): { bottomM: number; topM: number } {
  let bottom = officialClampVerticalCalcSurfaceHeightM(bottomM, roomHeightM);
  let top = officialClampVerticalCalcSurfaceHeightM(topM, roomHeightM);
  if (bottom > top) bottom = top;
  return { bottomM: bottom, topM: top };
}

function refuseStatus(reason: OfficialVerticalCalcSurfaceRefuseReason): string {
  switch (reason) {
    case "no-room":
      return VERTICAL_CALC_SURFACE_REFUSE_NO_ROOM_STATUS;
    case "degenerate-vertices":
      return VERTICAL_CALC_SURFACE_REFUSE_VERTICES_STATUS;
    case "self-crossing":
      return VERTICAL_CALC_SURFACE_REFUSE_CROSS_STATUS;
    case "zero-length":
      return VERTICAL_CALC_SURFACE_REFUSE_LENGTH_STATUS;
    case "outside-room":
      return VERTICAL_CALC_SURFACE_REFUSE_OUTSIDE_STATUS;
    case "empty-name":
      return VERTICAL_CALC_SURFACE_REFUSE_EMPTY_NAME_STATUS;
    case "invalid-height":
      return VERTICAL_CALC_SURFACE_REFUSE_HEIGHT_STATUS;
    default:
      return VERTICAL_CALC_SURFACE_REFUSE_MISSING_STATUS;
  }
}

/** Drop consecutive coincident vertices; keep at least the distinct path. */
export function officialNormalizeOpenPolyline(polyline: Vec2[]): Vec2[] {
  const out: Vec2[] = [];
  for (const p of polyline) {
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    const pt = { x: p.x, y: p.y };
    if (out.length && officialDxfPointsCoincide(out[out.length - 1]!, pt)) continue;
    out.push(pt);
  }
  return out;
}

export function officialOpenPolylineLengthM(polyline: Vec2[]): number {
  let L = 0;
  for (let i = 0; i < polyline.length - 1; i += 1) {
    const a = polyline[i]!;
    const b = polyline[i + 1]!;
    L += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return L;
}

/** True when non-adjacent segments of an open polyline cross or overlap. */
export function officialOpenPolylineSelfIntersects(polyline: Vec2[]): boolean {
  const pts = officialNormalizeOpenPolyline(polyline);
  const n = pts.length;
  if (n < 4) return false;
  for (let i = 0; i < n - 1; i += 1) {
    for (let j = i + 2; j < n - 1; j += 1) {
      if (officialSegmentsIntersect(pts[i]!, pts[i + 1]!, pts[j]!, pts[j + 1]!)) {
        return true;
      }
    }
  }
  return false;
}

export function officialVerticalCalcSurfaceLiesInRoom(
  polyline: Vec2[],
  room: Pick<RoomV2, "polygon">
): boolean {
  if (polyline.length < 2 || room.polygon.length < 3) return false;
  return polyline.every((p) => pointInOrOnPolygon(p, room.polygon));
}

export function officialValidateVerticalCalcSurface(
  scene: ProjectSceneV2,
  surface: OfficialVerticalCalcSurface
): OfficialVerticalCalcSurfaceRefuseReason | null {
  if (!surface.id || !surface.storeyId || !surface.roomId) return "missing";
  if (!surface.name || !surface.name.trim()) return "empty-name";
  const room = scene.rooms.find((r) => r.id === surface.roomId);
  if (!room || room.storeyId !== surface.storeyId) return "missing";
  if (!scene.storeys.some((s) => s.id === surface.storeyId)) return "missing";
  if (!Number.isFinite(surface.bottomM) || !Number.isFinite(surface.topM)) {
    return "invalid-height";
  }
  if (surface.bottomM < 0 || surface.topM < 0) return "invalid-height";
  if (surface.bottomM > room.heightM + 1e-9 || surface.topM > room.heightM + 1e-9) {
    return "invalid-height";
  }
  if (surface.bottomM > surface.topM + 1e-9) return "invalid-height";
  const poly = officialNormalizeOpenPolyline(surface.polyline);
  if (poly.length < 2) return "degenerate-vertices";
  if (officialOpenPolylineLengthM(poly) < VERTICAL_CALC_SURFACE_MIN_EDGE_M) {
    return "zero-length";
  }
  for (let i = 0; i < poly.length - 1; i += 1) {
    const seg = Math.hypot(poly[i + 1]!.x - poly[i]!.x, poly[i + 1]!.y - poly[i]!.y);
    if (seg < DXF_CLOSED_VERTEX_EPS_M) return "zero-length";
  }
  if (officialOpenPolylineSelfIntersects(poly)) return "self-crossing";
  if (!officialVerticalCalcSurfaceLiesInRoom(poly, room)) return "outside-room";
  return null;
}

export function officialNormalizeVerticalCalcSurfaces(
  raw: OfficialVerticalCalcSurface[] | undefined,
  scene: ProjectSceneV2
): OfficialVerticalCalcSurface[] {
  if (!Array.isArray(raw) || !raw.length) return [];
  const out: OfficialVerticalCalcSurface[] = [];
  const seen = new Set<string>();
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    if (!row.id || seen.has(row.id)) continue;
    const room = scene.rooms.find((r) => r.id === row.roomId);
    if (!room) continue;
    const polyline = officialNormalizeOpenPolyline(
      Array.isArray(row.polyline) ? row.polyline : []
    );
    const band = officialClampVerticalCalcSurfaceBand(
      typeof row.bottomM === "number" ? row.bottomM : 0,
      typeof row.topM === "number" ? row.topM : room.heightM,
      room.heightM
    );
    const surface: OfficialVerticalCalcSurface = {
      id: row.id,
      storeyId: row.storeyId,
      roomId: row.roomId,
      name:
        typeof row.name === "string" && row.name.trim()
          ? row.name.trim()
          : officialDefaultVerticalCalcSurfaceName(out.length + 1),
      polyline,
      bottomM: band.bottomM,
      topM: band.topM,
    };
    if (officialValidateVerticalCalcSurface(scene, surface) != null) continue;
    seen.add(surface.id);
    out.push(surface);
  }
  return out;
}

export type OfficialAddVerticalCalcSurfaceResult =
  | {
      ok: true;
      scene: ProjectSceneV2;
      surface: OfficialVerticalCalcSurface;
      status: string;
    }
  | {
      ok: false;
      scene: ProjectSceneV2;
      reason: OfficialVerticalCalcSurfaceRefuseReason;
      status: string;
    };

export function officialAddVerticalCalcSurface(
  scene: ProjectSceneV2,
  input: {
    id: string;
    roomId: string;
    polyline: Vec2[];
    name?: string;
    /** Bottom height in metres; defaults to 0. */
    bottomM?: number;
    /** Top height in metres; defaults to room height. */
    topM?: number;
  }
): OfficialAddVerticalCalcSurfaceResult {
  const room = scene.rooms.find((r) => r.id === input.roomId);
  if (!room) {
    return {
      ok: false,
      scene,
      reason: "no-room",
      status: VERTICAL_CALC_SURFACE_REFUSE_NO_ROOM_STATUS,
    };
  }
  const polyline = officialNormalizeOpenPolyline(input.polyline);
  if (polyline.length < 2) {
    return {
      ok: false,
      scene,
      reason: "degenerate-vertices",
      status: VERTICAL_CALC_SURFACE_REFUSE_VERTICES_STATUS,
    };
  }
  const band = officialClampVerticalCalcSurfaceBand(
    input.bottomM != null ? input.bottomM : 0,
    input.topM != null ? input.topM : room.heightM,
    room.heightM
  );
  const surface: OfficialVerticalCalcSurface = {
    id: input.id,
    storeyId: room.storeyId,
    roomId: room.id,
    name: input.name?.trim() || officialNextVerticalCalcSurfaceName(scene, room.id),
    polyline,
    bottomM: band.bottomM,
    topM: band.topM,
  };
  const reason = officialValidateVerticalCalcSurface(scene, surface);
  if (reason) {
    return { ok: false, scene, reason, status: refuseStatus(reason) };
  }
  return {
    ok: true,
    scene: {
      ...scene,
      verticalCalcSurfaces: [...officialVerticalCalcSurfacesOf(scene), surface],
      ui: { ...scene.ui, tool: "select", activeRoomId: room.id },
    },
    surface,
    status: VERTICAL_CALC_SURFACE_ADDED_STATUS,
  };
}

export type OfficialUpdateVerticalCalcSurfaceResult =
  | {
      ok: true;
      scene: ProjectSceneV2;
      surface: OfficialVerticalCalcSurface;
      status: string;
    }
  | {
      ok: false;
      scene: ProjectSceneV2;
      reason: OfficialVerticalCalcSurfaceRefuseReason;
      status: string;
    };

export function officialRenameVerticalCalcSurface(
  scene: ProjectSceneV2,
  surfaceId: string,
  name: string
): OfficialUpdateVerticalCalcSurfaceResult {
  const existing = officialVerticalCalcSurfacesOf(scene);
  const idx = existing.findIndex((s) => s.id === surfaceId);
  if (idx < 0) {
    return {
      ok: false,
      scene,
      reason: "missing",
      status: VERTICAL_CALC_SURFACE_REFUSE_MISSING_STATUS,
    };
  }
  const trimmed = name.trim();
  if (!trimmed) {
    return {
      ok: false,
      scene,
      reason: "empty-name",
      status: VERTICAL_CALC_SURFACE_REFUSE_EMPTY_NAME_STATUS,
    };
  }
  const next = { ...existing[idx]!, name: trimmed };
  const verticalCalcSurfaces = existing.slice();
  verticalCalcSurfaces[idx] = next;
  return {
    ok: true,
    scene: { ...scene, verticalCalcSurfaces },
    surface: next,
    status: VERTICAL_CALC_SURFACE_RENAMED_STATUS,
  };
}

export function officialSetVerticalCalcSurfaceHeights(
  scene: ProjectSceneV2,
  surfaceId: string,
  bottomM: number,
  topM: number
): OfficialUpdateVerticalCalcSurfaceResult {
  const existing = officialVerticalCalcSurfacesOf(scene);
  const idx = existing.findIndex((s) => s.id === surfaceId);
  if (idx < 0) {
    return {
      ok: false,
      scene,
      reason: "missing",
      status: VERTICAL_CALC_SURFACE_REFUSE_MISSING_STATUS,
    };
  }
  if (!Number.isFinite(bottomM) || !Number.isFinite(topM)) {
    return {
      ok: false,
      scene,
      reason: "invalid-height",
      status: VERTICAL_CALC_SURFACE_REFUSE_HEIGHT_STATUS,
    };
  }
  const room = scene.rooms.find((r) => r.id === existing[idx]!.roomId);
  if (!room) {
    return {
      ok: false,
      scene,
      reason: "missing",
      status: VERTICAL_CALC_SURFACE_REFUSE_MISSING_STATUS,
    };
  }
  const band = officialClampVerticalCalcSurfaceBand(bottomM, topM, room.heightM);
  const next = {
    ...existing[idx]!,
    bottomM: band.bottomM,
    topM: band.topM,
  };
  const reason = officialValidateVerticalCalcSurface(scene, next);
  if (reason) {
    return { ok: false, scene, reason, status: refuseStatus(reason) };
  }
  const verticalCalcSurfaces = existing.slice();
  verticalCalcSurfaces[idx] = next;
  return {
    ok: true,
    scene: { ...scene, verticalCalcSurfaces },
    surface: next,
    status: VERTICAL_CALC_SURFACE_HEIGHT_STATUS,
  };
}

export function officialDeleteVerticalCalcSurface(
  scene: ProjectSceneV2,
  surfaceId: string
): OfficialUpdateVerticalCalcSurfaceResult {
  const existing = officialVerticalCalcSurfacesOf(scene);
  const idx = existing.findIndex((s) => s.id === surfaceId);
  if (idx < 0) {
    return {
      ok: false,
      scene,
      reason: "missing",
      status: VERTICAL_CALC_SURFACE_REFUSE_MISSING_STATUS,
    };
  }
  const removed = existing[idx]!;
  const verticalCalcSurfaces = existing.filter((s) => s.id !== surfaceId);
  return {
    ok: true,
    scene: {
      ...scene,
      verticalCalcSurfaces: verticalCalcSurfaces.length ? verticalCalcSurfaces : undefined,
    },
    surface: removed,
    status: VERTICAL_CALC_SURFACE_DELETED_STATUS,
  };
}
