/**
 * Official user-drawn tilted / arbitrary-plane calculation surfaces.
 *
 * Distinct from horizontal calc surfaces (0°), vertical calc surfaces (90°),
 * task areas, and automatic wall/ceiling grids. Each surface is a simple plan
 * polygon plus a reference height at the polygon centroid, a tilt from
 * horizontal (degrees), and a plan heading of the slope (0° = +Y, clockwise —
 * same sense as site northDegCwFromPosY). Heights are typed in millimetres in
 * the editor and stored in metres; tilt/heading are degrees.
 *
 * Illuminance normals are perpendicular to the plane and point into the useful
 * lit volume (upward-biased: nz = cos(tilt) ≥ 0 for tilt in [0, 89°]).
 */
import { pointInOrOnPolygon, roomAreaM2 } from "./geometry";
import { officialValidateSimplePolygon } from "./official-storey-outline";
import type { OfficialTiltedCalcSurface, ProjectSceneV2, RoomV2, Vec2 } from "./types";

export const TILTED_CALC_SURFACE_MIN_AREA_M2 = 0.01;
/** Maximum tilt from horizontal; 90° is the vertical calc-surface tool. */
export const TILTED_CALC_SURFACE_MAX_TILT_DEG = 89;

export const TILTED_CALC_SURFACE_ADDED_STATUS =
  "Tilted calculation surface added. / 已加入傾斜計算面。";
export const TILTED_CALC_SURFACE_RENAMED_STATUS =
  "Tilted calculation surface renamed. / 已重新命名傾斜計算面。";
export const TILTED_CALC_SURFACE_PLANE_STATUS =
  "Tilted calculation surface plane updated. / 已更新傾斜計算面平面。";
export const TILTED_CALC_SURFACE_DELETED_STATUS =
  "Tilted calculation surface deleted. / 已刪除傾斜計算面。";

export const TILTED_CALC_SURFACE_REFUSE_NO_ROOM_STATUS =
  "Select a room before drawing a tilted calculation surface. / 請先選取房間再畫傾斜計算面。";
export const TILTED_CALC_SURFACE_REFUSE_VERTICES_STATUS =
  "Tilted calculation surface refused: need at least 3 unique corners. / 傾斜計算面被拒絕：需要至少 3 個不重複角點。";
export const TILTED_CALC_SURFACE_REFUSE_CROSS_STATUS =
  "Tilted calculation surface refused: the outline would cross itself. / 傾斜計算面被拒絕：輪廓會自交。";
export const TILTED_CALC_SURFACE_REFUSE_AREA_STATUS =
  "Tilted calculation surface refused: the area would be below 0.01 m². / 傾斜計算面被拒絕：面積會低於 0.01 m²。";
export const TILTED_CALC_SURFACE_REFUSE_OUTSIDE_STATUS =
  "Tilted calculation surface refused: the polygon must lie in the selected room (edge counts as inside). / 傾斜計算面被拒絕：多邊形須落在所選房間內（邊線視為在內）。";
export const TILTED_CALC_SURFACE_REFUSE_VOLUME_STATUS =
  "Tilted calculation surface refused: the tilted plane would leave the room volume (heights 0–room height). / 傾斜計算面被拒絕：傾斜平面會超出房間空間（高度須在 0 至房間高度）。";
export const TILTED_CALC_SURFACE_REFUSE_MISSING_STATUS =
  "Tilted calculation surface refused: the room or calculation surface is missing. / 傾斜計算面被拒絕：房間或計算面不存在。";
export const TILTED_CALC_SURFACE_REFUSE_EMPTY_NAME_STATUS =
  "Tilted calculation surface refused: enter a name. / 傾斜計算面被拒絕：請輸入名稱。";
export const TILTED_CALC_SURFACE_REFUSE_HEIGHT_STATUS =
  "Tilted calculation surface refused: enter a reference height from 0 mm through the room height. / 傾斜計算面被拒絕：請輸入 0 mm 至房間高度之間的參考高度。";
export const TILTED_CALC_SURFACE_REFUSE_TILT_STATUS =
  "Tilted calculation surface refused: enter a tilt from 0° through 89° from horizontal. / 傾斜計算面被拒絕：請輸入相對水平 0° 至 89° 的傾角。";
export const TILTED_CALC_SURFACE_REFUSE_HEADING_STATUS =
  "Tilted calculation surface refused: enter a plan heading in degrees (0° = +Y, clockwise). / 傾斜計算面被拒絕：請輸入平面坡向角度（0° = +Y，順時針）。";

export type OfficialTiltedCalcSurfaceRefuseReason =
  | "no-room"
  | "degenerate-vertices"
  | "self-crossing"
  | "area"
  | "outside-room"
  | "outside-volume"
  | "missing"
  | "empty-name"
  | "invalid-height"
  | "invalid-tilt"
  | "invalid-heading";

export function officialTiltedCalcSurfacesOf(
  scene: ProjectSceneV2
): OfficialTiltedCalcSurface[] {
  return Array.isArray(scene.tiltedCalcSurfaces) ? scene.tiltedCalcSurfaces : [];
}

export function officialTiltedCalcSurfacesForRoom(
  scene: ProjectSceneV2,
  roomId: string
): OfficialTiltedCalcSurface[] {
  return officialTiltedCalcSurfacesOf(scene).filter((s) => s.roomId === roomId);
}

export function officialDefaultTiltedCalcSurfaceName(index1Based: number): string {
  const n = Math.max(1, Math.floor(index1Based));
  return `Tilted calculation surface ${n} / 傾斜計算面 ${n}`;
}

export function officialNextTiltedCalcSurfaceName(
  scene: ProjectSceneV2,
  roomId: string
): string {
  const existing = officialTiltedCalcSurfacesForRoom(scene, roomId);
  let n = existing.length + 1;
  const used = new Set(existing.map((s) => s.name));
  while (used.has(officialDefaultTiltedCalcSurfaceName(n))) n += 1;
  return officialDefaultTiltedCalcSurfaceName(n);
}

/** Clamp a reference height to [0, room.heightM]. Non-finite → 0. */
export function officialClampTiltedCalcSurfaceHeightM(
  heightM: number,
  roomHeightM: number
): number {
  const hi = Number.isFinite(roomHeightM) && roomHeightM > 0 ? roomHeightM : 0;
  if (!Number.isFinite(heightM)) return 0;
  return Math.max(0, Math.min(hi, heightM));
}

/** Clamp tilt to [0, 89]. Non-finite → 0. */
export function officialClampTiltedCalcSurfaceTiltDeg(tiltDeg: number): number {
  if (!Number.isFinite(tiltDeg)) return 0;
  return Math.max(0, Math.min(TILTED_CALC_SURFACE_MAX_TILT_DEG, tiltDeg));
}

/** Normalise heading to [0, 360). Non-finite → 0. */
export function officialNormalizeTiltedCalcSurfaceHeadingDeg(headingDeg: number): number {
  if (!Number.isFinite(headingDeg)) return 0;
  let h = headingDeg % 360;
  if (h < 0) h += 360;
  return h;
}

function refuseStatus(reason: OfficialTiltedCalcSurfaceRefuseReason): string {
  switch (reason) {
    case "no-room":
      return TILTED_CALC_SURFACE_REFUSE_NO_ROOM_STATUS;
    case "degenerate-vertices":
      return TILTED_CALC_SURFACE_REFUSE_VERTICES_STATUS;
    case "self-crossing":
      return TILTED_CALC_SURFACE_REFUSE_CROSS_STATUS;
    case "area":
      return TILTED_CALC_SURFACE_REFUSE_AREA_STATUS;
    case "outside-room":
      return TILTED_CALC_SURFACE_REFUSE_OUTSIDE_STATUS;
    case "outside-volume":
      return TILTED_CALC_SURFACE_REFUSE_VOLUME_STATUS;
    case "empty-name":
      return TILTED_CALC_SURFACE_REFUSE_EMPTY_NAME_STATUS;
    case "invalid-height":
      return TILTED_CALC_SURFACE_REFUSE_HEIGHT_STATUS;
    case "invalid-tilt":
      return TILTED_CALC_SURFACE_REFUSE_TILT_STATUS;
    case "invalid-heading":
      return TILTED_CALC_SURFACE_REFUSE_HEADING_STATUS;
    default:
      return TILTED_CALC_SURFACE_REFUSE_MISSING_STATUS;
  }
}

export function officialTiltedCalcSurfaceCentroid(polygon: Vec2[]): Vec2 {
  let sx = 0;
  let sy = 0;
  const n = polygon.length || 1;
  for (const p of polygon) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / n, y: sy / n };
}

/**
 * Unit normal for the tilted plane: tilt θ from horizontal, heading φ
 * (0° = +Y, clockwise). n = (sinθ·sinφ, sinθ·cosφ, cosθ) so nz ≥ 0 for θ in
 * [0, 89°] — into the useful lit volume on the upward side of the plane.
 */
export function officialTiltedCalcSurfaceNormal(
  tiltDeg: number,
  headingDeg: number
): { x: number; y: number; z: number } {
  const θ = (officialClampTiltedCalcSurfaceTiltDeg(tiltDeg) * Math.PI) / 180;
  const φ =
    (officialNormalizeTiltedCalcSurfaceHeadingDeg(headingDeg) * Math.PI) / 180;
  const sinθ = Math.sin(θ);
  const cosθ = Math.cos(θ);
  return {
    x: sinθ * Math.sin(φ),
    y: sinθ * Math.cos(φ),
    z: cosθ,
  };
}

/** Height on the plane at (x,y) given centroid reference height and normal. */
export function officialTiltedCalcSurfaceZAt(
  x: number,
  y: number,
  cx: number,
  cy: number,
  heightM: number,
  normal: { x: number; y: number; z: number }
): number {
  const nz = Math.abs(normal.z) < 1e-9 ? 1e-9 : normal.z;
  return heightM - (normal.x * (x - cx) + normal.y * (y - cy)) / nz;
}

export function officialTiltedCalcSurfaceLiesInRoom(
  polygon: Vec2[],
  room: Pick<RoomV2, "polygon">
): boolean {
  if (polygon.length < 3 || room.polygon.length < 3) return false;
  return polygon.every((p) => pointInOrOnPolygon(p, room.polygon));
}

/** True when every polygon vertex height on the plane stays in [0, roomHeightM]. */
export function officialTiltedCalcSurfaceInRoomVolume(
  polygon: Vec2[],
  heightM: number,
  tiltDeg: number,
  headingDeg: number,
  roomHeightM: number
): boolean {
  if (!polygon.length) return false;
  const n = officialTiltedCalcSurfaceNormal(tiltDeg, headingDeg);
  const c = officialTiltedCalcSurfaceCentroid(polygon);
  const lo = -1e-9;
  const hi = roomHeightM + 1e-9;
  for (const p of polygon) {
    const z = officialTiltedCalcSurfaceZAt(p.x, p.y, c.x, c.y, heightM, n);
    if (!Number.isFinite(z) || z < lo || z > hi) return false;
  }
  return true;
}

export function officialValidateTiltedCalcSurface(
  scene: ProjectSceneV2,
  surface: OfficialTiltedCalcSurface
): OfficialTiltedCalcSurfaceRefuseReason | null {
  if (!surface.id || !surface.storeyId || !surface.roomId) return "missing";
  if (!surface.name || !surface.name.trim()) return "empty-name";
  const room = scene.rooms.find((r) => r.id === surface.roomId);
  if (!room || room.storeyId !== surface.storeyId) return "missing";
  if (!scene.storeys.some((s) => s.id === surface.storeyId)) return "missing";
  if (!Number.isFinite(surface.heightM)) return "invalid-height";
  if (surface.heightM < -1e-9 || surface.heightM > room.heightM + 1e-9) {
    return "invalid-height";
  }
  if (!Number.isFinite(surface.tiltDeg)) return "invalid-tilt";
  if (surface.tiltDeg < -1e-9 || surface.tiltDeg > TILTED_CALC_SURFACE_MAX_TILT_DEG + 1e-9) {
    return "invalid-tilt";
  }
  if (!Number.isFinite(surface.headingDeg)) return "invalid-heading";
  const valid = officialValidateSimplePolygon(surface.polygon);
  if (!valid.ok) {
    if (valid.reason === "self-crossing") return "self-crossing";
    if (valid.reason === "area") return "area";
    return "degenerate-vertices";
  }
  if (roomAreaM2({ polygon: valid.ring } as RoomV2) < TILTED_CALC_SURFACE_MIN_AREA_M2) {
    return "area";
  }
  if (!officialTiltedCalcSurfaceLiesInRoom(valid.ring, room)) return "outside-room";
  if (
    !officialTiltedCalcSurfaceInRoomVolume(
      valid.ring,
      surface.heightM,
      surface.tiltDeg,
      surface.headingDeg,
      room.heightM
    )
  ) {
    return "outside-volume";
  }
  return null;
}

export function officialNormalizeTiltedCalcSurfaces(
  raw: OfficialTiltedCalcSurface[] | undefined,
  scene: ProjectSceneV2
): OfficialTiltedCalcSurface[] {
  if (!Array.isArray(raw) || !raw.length) return [];
  const out: OfficialTiltedCalcSurface[] = [];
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
    const surface: OfficialTiltedCalcSurface = {
      id: row.id,
      storeyId: row.storeyId || room.storeyId,
      roomId: row.roomId,
      name:
        typeof row.name === "string" && row.name.trim()
          ? row.name.trim()
          : officialDefaultTiltedCalcSurfaceName(out.length + 1),
      polygon,
      heightM: officialClampTiltedCalcSurfaceHeightM(
        typeof row.heightM === "number" ? row.heightM : room.workplaneHeightM,
        room.heightM
      ),
      tiltDeg: officialClampTiltedCalcSurfaceTiltDeg(
        typeof row.tiltDeg === "number" ? row.tiltDeg : 30
      ),
      headingDeg: officialNormalizeTiltedCalcSurfaceHeadingDeg(
        typeof row.headingDeg === "number" ? row.headingDeg : 0
      ),
    };
    const valid = officialValidateSimplePolygon(surface.polygon);
    if (!valid.ok) continue;
    const normalized = { ...surface, polygon: valid.ring };
    if (officialValidateTiltedCalcSurface(scene, normalized) != null) continue;
    seen.add(normalized.id);
    out.push(normalized);
  }
  return out;
}

export type OfficialAddTiltedCalcSurfaceResult =
  | {
      ok: true;
      scene: ProjectSceneV2;
      surface: OfficialTiltedCalcSurface;
      status: string;
    }
  | {
      ok: false;
      scene: ProjectSceneV2;
      reason: OfficialTiltedCalcSurfaceRefuseReason;
      status: string;
    };

export type OfficialUpdateTiltedCalcSurfaceResult =
  | {
      ok: true;
      scene: ProjectSceneV2;
      surface: OfficialTiltedCalcSurface;
      status: string;
    }
  | {
      ok: false;
      scene: ProjectSceneV2;
      reason: OfficialTiltedCalcSurfaceRefuseReason;
      status: string;
    };

export function officialAddTiltedCalcSurface(
  scene: ProjectSceneV2,
  input: {
    id: string;
    roomId: string;
    polygon: Vec2[];
    name?: string;
    heightM?: number;
    tiltDeg?: number;
    headingDeg?: number;
  }
): OfficialAddTiltedCalcSurfaceResult {
  const room = scene.rooms.find((r) => r.id === input.roomId);
  if (!room) {
    return {
      ok: false,
      scene,
      reason: "no-room",
      status: TILTED_CALC_SURFACE_REFUSE_NO_ROOM_STATUS,
    };
  }
  const valid = officialValidateSimplePolygon(input.polygon);
  if (!valid.ok) {
    const reason: OfficialTiltedCalcSurfaceRefuseReason =
      valid.reason === "self-crossing"
        ? "self-crossing"
        : valid.reason === "area"
          ? "area"
          : "degenerate-vertices";
    return { ok: false, scene, reason, status: refuseStatus(reason) };
  }
  const heightM = officialClampTiltedCalcSurfaceHeightM(
    input.heightM != null ? input.heightM : room.workplaneHeightM,
    room.heightM
  );
  const tiltDeg = officialClampTiltedCalcSurfaceTiltDeg(
    input.tiltDeg != null ? input.tiltDeg : 30
  );
  const headingDeg = officialNormalizeTiltedCalcSurfaceHeadingDeg(
    input.headingDeg != null ? input.headingDeg : 0
  );
  const surface: OfficialTiltedCalcSurface = {
    id: input.id,
    storeyId: room.storeyId,
    roomId: room.id,
    name: input.name?.trim() || officialNextTiltedCalcSurfaceName(scene, room.id),
    polygon: valid.ring,
    heightM,
    tiltDeg,
    headingDeg,
  };
  const reason = officialValidateTiltedCalcSurface(scene, surface);
  if (reason) {
    return { ok: false, scene, reason, status: refuseStatus(reason) };
  }
  return {
    ok: true,
    scene: {
      ...scene,
      tiltedCalcSurfaces: [...officialTiltedCalcSurfacesOf(scene), surface],
      ui: { ...scene.ui, tool: "select", activeRoomId: room.id },
    },
    surface,
    status: TILTED_CALC_SURFACE_ADDED_STATUS,
  };
}

export function officialRenameTiltedCalcSurface(
  scene: ProjectSceneV2,
  surfaceId: string,
  name: string
): OfficialUpdateTiltedCalcSurfaceResult {
  const existing = officialTiltedCalcSurfacesOf(scene);
  const idx = existing.findIndex((s) => s.id === surfaceId);
  if (idx < 0) {
    return {
      ok: false,
      scene,
      reason: "missing",
      status: TILTED_CALC_SURFACE_REFUSE_MISSING_STATUS,
    };
  }
  const trimmed = name.trim();
  if (!trimmed) {
    return {
      ok: false,
      scene,
      reason: "empty-name",
      status: TILTED_CALC_SURFACE_REFUSE_EMPTY_NAME_STATUS,
    };
  }
  const next = { ...existing[idx]!, name: trimmed };
  const reason = officialValidateTiltedCalcSurface(scene, next);
  if (reason) {
    return { ok: false, scene, reason, status: refuseStatus(reason) };
  }
  const tiltedCalcSurfaces = existing.slice();
  tiltedCalcSurfaces[idx] = next;
  return {
    ok: true,
    scene: { ...scene, tiltedCalcSurfaces },
    surface: next,
    status: TILTED_CALC_SURFACE_RENAMED_STATUS,
  };
}

export function officialSetTiltedCalcSurfacePlane(
  scene: ProjectSceneV2,
  surfaceId: string,
  patch: { heightM?: number; tiltDeg?: number; headingDeg?: number }
): OfficialUpdateTiltedCalcSurfaceResult {
  const existing = officialTiltedCalcSurfacesOf(scene);
  const idx = existing.findIndex((s) => s.id === surfaceId);
  if (idx < 0) {
    return {
      ok: false,
      scene,
      reason: "missing",
      status: TILTED_CALC_SURFACE_REFUSE_MISSING_STATUS,
    };
  }
  const cur = existing[idx]!;
  const room = scene.rooms.find((r) => r.id === cur.roomId);
  if (!room) {
    return {
      ok: false,
      scene,
      reason: "missing",
      status: TILTED_CALC_SURFACE_REFUSE_MISSING_STATUS,
    };
  }
  if (patch.heightM != null && !Number.isFinite(patch.heightM)) {
    return {
      ok: false,
      scene,
      reason: "invalid-height",
      status: TILTED_CALC_SURFACE_REFUSE_HEIGHT_STATUS,
    };
  }
  if (patch.tiltDeg != null && !Number.isFinite(patch.tiltDeg)) {
    return {
      ok: false,
      scene,
      reason: "invalid-tilt",
      status: TILTED_CALC_SURFACE_REFUSE_TILT_STATUS,
    };
  }
  if (patch.headingDeg != null && !Number.isFinite(patch.headingDeg)) {
    return {
      ok: false,
      scene,
      reason: "invalid-heading",
      status: TILTED_CALC_SURFACE_REFUSE_HEADING_STATUS,
    };
  }
  const next: OfficialTiltedCalcSurface = {
    ...cur,
    heightM: officialClampTiltedCalcSurfaceHeightM(
      patch.heightM != null ? patch.heightM : cur.heightM,
      room.heightM
    ),
    tiltDeg: officialClampTiltedCalcSurfaceTiltDeg(
      patch.tiltDeg != null ? patch.tiltDeg : cur.tiltDeg
    ),
    headingDeg: officialNormalizeTiltedCalcSurfaceHeadingDeg(
      patch.headingDeg != null ? patch.headingDeg : cur.headingDeg
    ),
  };
  const reason = officialValidateTiltedCalcSurface(scene, next);
  if (reason) {
    return { ok: false, scene, reason, status: refuseStatus(reason) };
  }
  const tiltedCalcSurfaces = existing.slice();
  tiltedCalcSurfaces[idx] = next;
  return {
    ok: true,
    scene: { ...scene, tiltedCalcSurfaces },
    surface: next,
    status: TILTED_CALC_SURFACE_PLANE_STATUS,
  };
}

export function officialDeleteTiltedCalcSurface(
  scene: ProjectSceneV2,
  surfaceId: string
): OfficialUpdateTiltedCalcSurfaceResult {
  const existing = officialTiltedCalcSurfacesOf(scene);
  const idx = existing.findIndex((s) => s.id === surfaceId);
  if (idx < 0) {
    return {
      ok: false,
      scene,
      reason: "missing",
      status: TILTED_CALC_SURFACE_REFUSE_MISSING_STATUS,
    };
  }
  const removed = existing[idx]!;
  const tiltedCalcSurfaces = existing.filter((s) => s.id !== surfaceId);
  return {
    ok: true,
    scene: {
      ...scene,
      tiltedCalcSurfaces: tiltedCalcSurfaces.length ? tiltedCalcSurfaces : undefined,
    },
    surface: removed,
    status: TILTED_CALC_SURFACE_DELETED_STATUS,
  };
}
