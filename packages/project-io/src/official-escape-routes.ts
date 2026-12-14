/**
 * Official escape routes: centre-line polyline inside a room + route width.
 * Calculation object (not a room). Emergency direct illuminance samples the centre line.
 */
import { pointInOrOnPolygon } from "./geometry";
import type { OfficialEscapeRoute, ProjectSceneV2, RoomV2, Vec2 } from "./types";

export const ESCAPE_ROUTE_MIN_POINTS = 2;
export const ESCAPE_ROUTE_MIN_SEGMENT_M = 0.05;
export const ESCAPE_ROUTE_MIN_WIDTH_M = 0.5;
export const ESCAPE_ROUTE_MAX_WIDTH_M = 10;
export const ESCAPE_ROUTE_DEFAULT_WIDTH_M = 2;
/** Assist centre-line minimum (lx) when route width ≤ this (metres). */
export const ESCAPE_ROUTE_ASSIST_MAX_WIDTH_M = 2;
export const ESCAPE_ROUTE_ASSIST_MIN_LX = 1;

export const ESCAPE_ROUTE_ADDED_STATUS = "Escape route added. / 已加入逃生路線。";
export const ESCAPE_ROUTE_RENAMED_STATUS = "Escape route renamed. / 已重新命名逃生路線。";
export const ESCAPE_ROUTE_DELETED_STATUS = "Escape route deleted. / 已刪除逃生路線。";
export const ESCAPE_ROUTE_WIDTH_SET_STATUS = "Escape route width updated. / 已更新逃生路線寬度。";
export const ESCAPE_ROUTE_DRAW_HINT_STATUS =
  "Click centre-line points on the Top plan inside the room. Enter finishes. Esc cancels. / 在俯視圖房間內點選中心線點。Enter 完成。Esc 取消。";

export const ESCAPE_ROUTE_REFUSE_NO_ROOM_STATUS =
  "Select a room before drawing an escape route. / 請先選取房間再畫逃生路線。";
export const ESCAPE_ROUTE_REFUSE_POINTS_STATUS =
  "Escape route refused: need at least two centre-line points. / 逃生路線被拒絕：中心線至少需要兩點。";
export const ESCAPE_ROUTE_REFUSE_LENGTH_STATUS =
  "Escape route refused: each segment must be at least 0.05 m. / 逃生路線被拒絕：每段須至少 0.05 米。";
export const ESCAPE_ROUTE_REFUSE_WIDTH_STATUS =
  "Escape route refused: route width must be 0.5–10 m. / 逃生路線被拒絕：路線寬度須為 0.5–10 米。";
export const ESCAPE_ROUTE_REFUSE_OUTSIDE_STATUS =
  "Escape route refused: centre line must lie in the room. / 逃生路線被拒絕：中心線須在房間內。";
export const ESCAPE_ROUTE_REFUSE_CROSS_STATUS =
  "Escape route refused: the centre line must not self-cross. / 逃生路線被拒絕：中心線不可自交。";
export const ESCAPE_ROUTE_REFUSE_MISSING_STATUS =
  "Escape route refused: the room or route is missing. / 逃生路線被拒絕：房間或路線不存在。";
export const ESCAPE_ROUTE_REFUSE_EMPTY_NAME_STATUS =
  "Escape route refused: enter a name. / 逃生路線被拒絕：請輸入名稱。";

export type OfficialEscapeRouteRefuseReason =
  | "no-room"
  | "points"
  | "length"
  | "width"
  | "outside"
  | "cross"
  | "missing"
  | "empty-name";

export function officialEscapeRoutesOf(scene: ProjectSceneV2): OfficialEscapeRoute[] {
  return Array.isArray(scene.escapeRoutes) ? scene.escapeRoutes : [];
}

export function officialEscapeRoutesForStorey(
  scene: ProjectSceneV2,
  storeyId: string
): OfficialEscapeRoute[] {
  return officialEscapeRoutesOf(scene).filter((r) => r.storeyId === storeyId);
}

export function officialEscapeRoutesForRoom(
  scene: ProjectSceneV2,
  roomId: string
): OfficialEscapeRoute[] {
  return officialEscapeRoutesOf(scene).filter((r) => r.roomId === roomId);
}

export function officialDefaultEscapeRouteName(index1Based: number): string {
  const n = Math.max(1, Math.floor(index1Based));
  return `Escape route ${n} / 逃生路線 ${n}`;
}

export function officialNextEscapeRouteName(scene: ProjectSceneV2, roomId: string): string {
  const existing = officialEscapeRoutesForRoom(scene, roomId);
  let n = existing.length + 1;
  const used = new Set(existing.map((r) => r.name));
  while (used.has(officialDefaultEscapeRouteName(n))) n += 1;
  return officialDefaultEscapeRouteName(n);
}

export function officialClampEscapeRouteWidthM(widthM: number | undefined | null): number {
  if (widthM == null || !Number.isFinite(widthM)) return ESCAPE_ROUTE_DEFAULT_WIDTH_M;
  return Math.min(ESCAPE_ROUTE_MAX_WIDTH_M, Math.max(ESCAPE_ROUTE_MIN_WIDTH_M, widthM));
}

export function officialEscapeRouteLengthM(centreLine: Vec2[]): number {
  let len = 0;
  for (let i = 1; i < centreLine.length; i += 1) {
    const a = centreLine[i - 1]!;
    const b = centreLine[i]!;
    len += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return len;
}

function refuseStatus(reason: OfficialEscapeRouteRefuseReason): string {
  switch (reason) {
    case "no-room":
      return ESCAPE_ROUTE_REFUSE_NO_ROOM_STATUS;
    case "points":
      return ESCAPE_ROUTE_REFUSE_POINTS_STATUS;
    case "length":
      return ESCAPE_ROUTE_REFUSE_LENGTH_STATUS;
    case "width":
      return ESCAPE_ROUTE_REFUSE_WIDTH_STATUS;
    case "outside":
      return ESCAPE_ROUTE_REFUSE_OUTSIDE_STATUS;
    case "cross":
      return ESCAPE_ROUTE_REFUSE_CROSS_STATUS;
    case "empty-name":
      return ESCAPE_ROUTE_REFUSE_EMPTY_NAME_STATUS;
    default:
      return ESCAPE_ROUTE_REFUSE_MISSING_STATUS;
  }
}

export function officialValidateEscapeRoute(
  scene: ProjectSceneV2,
  route: OfficialEscapeRoute
): OfficialEscapeRouteRefuseReason | null {
  if (!route.id || !route.storeyId || !route.roomId) return "missing";
  if (!route.name || !route.name.trim()) return "empty-name";
  const room = scene.rooms.find((r) => r.id === route.roomId);
  if (!room || room.storeyId !== route.storeyId) return "missing";
  if (!scene.storeys.some((s) => s.id === route.storeyId)) return "missing";
  if (!Array.isArray(route.centreLine) || route.centreLine.length < ESCAPE_ROUTE_MIN_POINTS) {
    return "points";
  }
  for (const p of route.centreLine) {
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return "points";
    if (!pointInOrOnPolygon(p, room.polygon)) return "outside";
  }
  for (let i = 1; i < route.centreLine.length; i += 1) {
    const a = route.centreLine[i - 1]!;
    const b = route.centreLine[i]!;
    if (Math.hypot(b.x - a.x, b.y - a.y) < ESCAPE_ROUTE_MIN_SEGMENT_M) return "length";
  }
  if (
    !Number.isFinite(route.widthM) ||
    route.widthM < ESCAPE_ROUTE_MIN_WIDTH_M ||
    route.widthM > ESCAPE_ROUTE_MAX_WIDTH_M
  ) {
    return "width";
  }
  return null;
}

export function officialNormalizeEscapeRoutes(
  raw: OfficialEscapeRoute[] | undefined,
  scene: ProjectSceneV2
): OfficialEscapeRoute[] {
  if (!Array.isArray(raw) || !raw.length) return [];
  const out: OfficialEscapeRoute[] = [];
  const seen = new Set<string>();
  for (const row of raw) {
    if (!row || typeof row !== "object" || !row.id || seen.has(row.id)) continue;
    if (!Array.isArray(row.centreLine) || row.centreLine.length < ESCAPE_ROUTE_MIN_POINTS) continue;
    const centreLine = row.centreLine
      .filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y))
      .map((p) => ({ x: p.x, y: p.y }));
    if (centreLine.length < ESCAPE_ROUTE_MIN_POINTS) continue;
    const route: OfficialEscapeRoute = {
      id: row.id,
      storeyId: row.storeyId,
      roomId: row.roomId,
      name:
        typeof row.name === "string" && row.name.trim()
          ? row.name.trim()
          : officialDefaultEscapeRouteName(out.length + 1),
      centreLine,
      widthM: officialClampEscapeRouteWidthM(row.widthM),
    };
    if (officialValidateEscapeRoute(scene, route) != null) continue;
    seen.add(route.id);
    out.push(route);
  }
  return out;
}

export type OfficialAddEscapeRouteResult =
  | { ok: true; scene: ProjectSceneV2; route: OfficialEscapeRoute; status: string }
  | {
      ok: false;
      scene: ProjectSceneV2;
      reason: OfficialEscapeRouteRefuseReason;
      status: string;
    };

export function officialAddEscapeRoute(
  scene: ProjectSceneV2,
  input: {
    id: string;
    roomId: string;
    centreLine: Vec2[];
    widthM?: number;
    name?: string;
  }
): OfficialAddEscapeRouteResult {
  const room = scene.rooms.find((r) => r.id === input.roomId);
  if (!room) {
    return { ok: false, scene, reason: "no-room", status: ESCAPE_ROUTE_REFUSE_NO_ROOM_STATUS };
  }
  if (
    input.widthM != null &&
    Number.isFinite(input.widthM) &&
    (input.widthM < ESCAPE_ROUTE_MIN_WIDTH_M || input.widthM > ESCAPE_ROUTE_MAX_WIDTH_M)
  ) {
    return { ok: false, scene, reason: "width", status: ESCAPE_ROUTE_REFUSE_WIDTH_STATUS };
  }
  const route: OfficialEscapeRoute = {
    id: input.id,
    storeyId: room.storeyId,
    roomId: room.id,
    name: input.name?.trim() || officialNextEscapeRouteName(scene, room.id),
    centreLine: input.centreLine.map((p) => ({ x: p.x, y: p.y })),
    widthM: officialClampEscapeRouteWidthM(input.widthM ?? ESCAPE_ROUTE_DEFAULT_WIDTH_M),
  };
  const reason = officialValidateEscapeRoute(scene, route);
  if (reason) return { ok: false, scene, reason, status: refuseStatus(reason) };
  return {
    ok: true,
    scene: {
      ...scene,
      escapeRoutes: [...officialEscapeRoutesOf(scene), route],
      ui: { ...scene.ui, tool: "select" },
    },
    route,
    status: ESCAPE_ROUTE_ADDED_STATUS,
  };
}

export type OfficialUpdateEscapeRouteResult =
  | { ok: true; scene: ProjectSceneV2; route: OfficialEscapeRoute; status: string }
  | {
      ok: false;
      scene: ProjectSceneV2;
      reason: OfficialEscapeRouteRefuseReason;
      status: string;
    };

export function officialRenameEscapeRoute(
  scene: ProjectSceneV2,
  routeId: string,
  name: string
): OfficialUpdateEscapeRouteResult {
  const existing = officialEscapeRoutesOf(scene);
  const idx = existing.findIndex((r) => r.id === routeId);
  if (idx < 0) {
    return { ok: false, scene, reason: "missing", status: ESCAPE_ROUTE_REFUSE_MISSING_STATUS };
  }
  // Keep spaces while typing. Reject only a blank name.
  if (!name.trim()) {
    return { ok: false, scene, reason: "empty-name", status: ESCAPE_ROUTE_REFUSE_EMPTY_NAME_STATUS };
  }
  const next = { ...existing[idx]!, name };
  const reason = officialValidateEscapeRoute(scene, next);
  if (reason) return { ok: false, scene, reason, status: refuseStatus(reason) };
  const escapeRoutes = existing.slice();
  escapeRoutes[idx] = next;
  return { ok: true, scene: { ...scene, escapeRoutes }, route: next, status: ESCAPE_ROUTE_RENAMED_STATUS };
}

export function officialSetEscapeRouteWidth(
  scene: ProjectSceneV2,
  routeId: string,
  widthM: number
): OfficialUpdateEscapeRouteResult {
  const existing = officialEscapeRoutesOf(scene);
  const idx = existing.findIndex((r) => r.id === routeId);
  if (idx < 0) {
    return { ok: false, scene, reason: "missing", status: ESCAPE_ROUTE_REFUSE_MISSING_STATUS };
  }
  if (
    !Number.isFinite(widthM) ||
    widthM < ESCAPE_ROUTE_MIN_WIDTH_M ||
    widthM > ESCAPE_ROUTE_MAX_WIDTH_M
  ) {
    return { ok: false, scene, reason: "width", status: ESCAPE_ROUTE_REFUSE_WIDTH_STATUS };
  }
  const next = { ...existing[idx]!, widthM: officialClampEscapeRouteWidthM(widthM) };
  const reason = officialValidateEscapeRoute(scene, next);
  if (reason) return { ok: false, scene, reason, status: refuseStatus(reason) };
  const escapeRoutes = existing.slice();
  escapeRoutes[idx] = next;
  return {
    ok: true,
    scene: { ...scene, escapeRoutes },
    route: next,
    status: ESCAPE_ROUTE_WIDTH_SET_STATUS,
  };
}

export function officialDeleteEscapeRoute(
  scene: ProjectSceneV2,
  routeId: string
): OfficialUpdateEscapeRouteResult {
  const existing = officialEscapeRoutesOf(scene);
  const idx = existing.findIndex((r) => r.id === routeId);
  if (idx < 0) {
    return { ok: false, scene, reason: "missing", status: ESCAPE_ROUTE_REFUSE_MISSING_STATUS };
  }
  const removed = existing[idx]!;
  const escapeRoutes = existing.filter((r) => r.id !== routeId);
  return {
    ok: true,
    scene: { ...scene, escapeRoutes: escapeRoutes.length ? escapeRoutes : undefined },
    route: removed,
    status: ESCAPE_ROUTE_DELETED_STATUS,
  };
}

/** Corridor rectangle strips along each segment (for Top display outline). */
export function officialEscapeRouteOutlinePolygon(route: OfficialEscapeRoute): Vec2[] {
  const line = route.centreLine;
  if (line.length < 2 || !(route.widthM > 0)) return [];
  const half = route.widthM / 2;
  const left: Vec2[] = [];
  const right: Vec2[] = [];
  for (let i = 0; i < line.length; i += 1) {
    const prev = line[Math.max(0, i - 1)]!;
    const curr = line[i]!;
    const next = line[Math.min(line.length - 1, i + 1)]!;
    let tx = next.x - prev.x;
    let ty = next.y - prev.y;
    const len = Math.hypot(tx, ty);
    if (len < 1e-9) {
      tx = 1;
      ty = 0;
    } else {
      tx /= len;
      ty /= len;
    }
    const nx = -ty;
    const ny = tx;
    left.push({ x: curr.x + nx * half, y: curr.y + ny * half });
    right.push({ x: curr.x - nx * half, y: curr.y - ny * half });
  }
  return [...left, ...right.reverse()];
}
