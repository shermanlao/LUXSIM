/**
 * Official anti-panic (open-area) emergency calculation polygons inside a room.
 * Floor-level direct illuminance from emergency fixtures. Assist-only 0.5 lx
 * check (EN 1838 open-area style) — not certification.
 */
import { pointInOrOnPolygon, roomAreaM2 } from "./geometry";
import { officialValidateSimplePolygon } from "./official-storey-outline";
import type { OfficialAntiPanicArea, ProjectSceneV2, RoomV2, Vec2 } from "./types";

export const ANTI_PANIC_MIN_AREA_M2 = 0.01;
export const ANTI_PANIC_DEFAULT_GRID_SPACING_M = 1;
/** Assist open-area minimum (lx). Labelled assist only — not certified EN 1838. */
export const ANTI_PANIC_ASSIST_MIN_LX = 0.5;

export const ANTI_PANIC_ADDED_STATUS = "Anti-panic area added. / 已加入防恐慌區域。";
export const ANTI_PANIC_RENAMED_STATUS = "Anti-panic area renamed. / 已重新命名防恐慌區域。";
export const ANTI_PANIC_UPDATED_STATUS = "Anti-panic area updated. / 已更新防恐慌區域。";
export const ANTI_PANIC_DELETED_STATUS = "Anti-panic area deleted. / 已刪除防恐慌區域。";
export const ANTI_PANIC_DRAW_HINT_STATUS =
  "Click corners on the Top plan inside the room to draw an anti-panic area. Close on the start. Esc cancels. / 在俯視圖房間內點選角點畫防恐慌區域。閉合起點。Esc 取消。";

export const ANTI_PANIC_REFUSE_NO_ROOM_STATUS =
  "Select a room before drawing an anti-panic area. / 請先選取房間再畫防恐慌區域。";
export const ANTI_PANIC_REFUSE_VERTICES_STATUS =
  "Anti-panic area refused: need at least 3 unique corners. / 防恐慌區域被拒絕：需要至少 3 個不重複角點。";
export const ANTI_PANIC_REFUSE_CROSS_STATUS =
  "Anti-panic area refused: the outline would cross itself. / 防恐慌區域被拒絕：輪廓會自交。";
export const ANTI_PANIC_REFUSE_AREA_STATUS =
  "Anti-panic area refused: the area would be below 0.01 m². / 防恐慌區域被拒絕：面積會低於 0.01 m²。";
export const ANTI_PANIC_REFUSE_OUTSIDE_STATUS =
  "Anti-panic area refused: the polygon must lie in the room. / 防恐慌區域被拒絕：多邊形須在房間內。";
export const ANTI_PANIC_REFUSE_MISSING_STATUS =
  "Anti-panic area refused: the room or area is missing. / 防恐慌區域被拒絕：房間或區域不存在。";
export const ANTI_PANIC_REFUSE_EMPTY_NAME_STATUS =
  "Anti-panic area refused: enter a name. / 防恐慌區域被拒絕：請輸入名稱。";
export const ANTI_PANIC_REFUSE_GRID_STATUS =
  "Anti-panic area refused: grid spacing must be > 0. / 防恐慌區域被拒絕：網格間距須 > 0。";

export type OfficialAntiPanicRefuseReason =
  | "no-room"
  | "degenerate-vertices"
  | "self-crossing"
  | "area"
  | "outside"
  | "missing"
  | "empty-name"
  | "grid";

function refuseStatus(reason: OfficialAntiPanicRefuseReason): string {
  switch (reason) {
    case "no-room":
      return ANTI_PANIC_REFUSE_NO_ROOM_STATUS;
    case "degenerate-vertices":
      return ANTI_PANIC_REFUSE_VERTICES_STATUS;
    case "self-crossing":
      return ANTI_PANIC_REFUSE_CROSS_STATUS;
    case "area":
      return ANTI_PANIC_REFUSE_AREA_STATUS;
    case "outside":
      return ANTI_PANIC_REFUSE_OUTSIDE_STATUS;
    case "empty-name":
      return ANTI_PANIC_REFUSE_EMPTY_NAME_STATUS;
    case "grid":
      return ANTI_PANIC_REFUSE_GRID_STATUS;
    default:
      return ANTI_PANIC_REFUSE_MISSING_STATUS;
  }
}

export function officialAntiPanicAreasOf(scene: ProjectSceneV2): OfficialAntiPanicArea[] {
  return Array.isArray(scene.antiPanicAreas) ? scene.antiPanicAreas : [];
}

export function officialAntiPanicAreasForStorey(
  scene: ProjectSceneV2,
  storeyId: string
): OfficialAntiPanicArea[] {
  return officialAntiPanicAreasOf(scene).filter((a) => a.storeyId === storeyId);
}

export function officialAntiPanicAreasForRoom(
  scene: ProjectSceneV2,
  roomId: string
): OfficialAntiPanicArea[] {
  return officialAntiPanicAreasOf(scene).filter((a) => a.roomId === roomId);
}

export function officialDefaultAntiPanicAreaName(index1Based: number): string {
  const n = Math.max(1, Math.floor(index1Based));
  return `Anti-panic area ${n} / 防恐慌區域 ${n}`;
}

export function officialNextAntiPanicAreaName(scene: ProjectSceneV2, roomId: string): string {
  const existing = officialAntiPanicAreasForRoom(scene, roomId);
  let n = existing.length + 1;
  const used = new Set(existing.map((a) => a.name));
  while (used.has(officialDefaultAntiPanicAreaName(n))) n += 1;
  return officialDefaultAntiPanicAreaName(n);
}

export function officialValidateAntiPanicArea(
  scene: ProjectSceneV2,
  area: OfficialAntiPanicArea
): OfficialAntiPanicRefuseReason | null {
  if (!area.id || !area.storeyId || !area.roomId) return "missing";
  if (!area.name || !area.name.trim()) return "empty-name";
  const room = scene.rooms.find((r) => r.id === area.roomId);
  if (!room || room.storeyId !== area.storeyId) return "no-room";
  if (!scene.storeys.some((s) => s.id === area.storeyId)) return "missing";
  const valid = officialValidateSimplePolygon(area.polygon);
  if (!valid.ok) {
    if (valid.reason === "self-crossing") return "self-crossing";
    if (valid.reason === "area") return "area";
    return "degenerate-vertices";
  }
  if (roomAreaM2({ polygon: valid.ring } as RoomV2) < ANTI_PANIC_MIN_AREA_M2) return "area";
  if (!valid.ring.every((p) => pointInOrOnPolygon(p, room.polygon))) return "outside";
  return null;
}

export function officialNormalizeAntiPanicAreas(
  raw: OfficialAntiPanicArea[] | undefined,
  scene: ProjectSceneV2
): OfficialAntiPanicArea[] {
  if (!Array.isArray(raw) || !raw.length) return [];
  const out: OfficialAntiPanicArea[] = [];
  const seen = new Set<string>();
  for (const row of raw) {
    if (!row || typeof row !== "object" || !row.id || seen.has(row.id)) continue;
    const polygon = Array.isArray(row.polygon)
      ? row.polygon
          .filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y))
          .map((p) => ({ x: p.x, y: p.y }))
      : [];
    const area: OfficialAntiPanicArea = {
      id: row.id,
      storeyId: row.storeyId,
      roomId: row.roomId,
      name:
        typeof row.name === "string" && row.name.trim()
          ? row.name.trim()
          : officialDefaultAntiPanicAreaName(out.length + 1),
      polygon,
      gridSpacingM:
        typeof row.gridSpacingM === "number" && Number.isFinite(row.gridSpacingM) && row.gridSpacingM > 0
          ? row.gridSpacingM
          : ANTI_PANIC_DEFAULT_GRID_SPACING_M,
    };
    const valid = officialValidateSimplePolygon(area.polygon);
    if (!valid.ok) continue;
    const normalized = { ...area, polygon: valid.ring };
    if (officialValidateAntiPanicArea(scene, normalized) != null) continue;
    seen.add(normalized.id);
    out.push(normalized);
  }
  return out;
}

export type OfficialAddAntiPanicResult =
  | { ok: true; scene: ProjectSceneV2; area: OfficialAntiPanicArea; status: string }
  | { ok: false; scene: ProjectSceneV2; reason: OfficialAntiPanicRefuseReason; status: string };

export function officialAddAntiPanicArea(
  scene: ProjectSceneV2,
  input: { id: string; roomId: string; polygon: Vec2[]; name?: string; gridSpacingM?: number }
): OfficialAddAntiPanicResult {
  const room = scene.rooms.find((r) => r.id === input.roomId);
  if (!room) {
    return { ok: false, scene, reason: "no-room", status: ANTI_PANIC_REFUSE_NO_ROOM_STATUS };
  }
  const valid = officialValidateSimplePolygon(input.polygon);
  if (!valid.ok) {
    const reason: OfficialAntiPanicRefuseReason =
      valid.reason === "self-crossing"
        ? "self-crossing"
        : valid.reason === "area"
          ? "area"
          : "degenerate-vertices";
    return { ok: false, scene, reason, status: refuseStatus(reason) };
  }
  const area: OfficialAntiPanicArea = {
    id: input.id,
    storeyId: room.storeyId,
    roomId: room.id,
    name: input.name?.trim() || officialNextAntiPanicAreaName(scene, room.id),
    polygon: valid.ring,
    gridSpacingM:
      typeof input.gridSpacingM === "number" && Number.isFinite(input.gridSpacingM) && input.gridSpacingM > 0
        ? input.gridSpacingM
        : ANTI_PANIC_DEFAULT_GRID_SPACING_M,
  };
  const reason = officialValidateAntiPanicArea(scene, area);
  if (reason) return { ok: false, scene, reason, status: refuseStatus(reason) };
  return {
    ok: true,
    scene: { ...scene, antiPanicAreas: [...officialAntiPanicAreasOf(scene), area] },
    area,
    status: ANTI_PANIC_ADDED_STATUS,
  };
}

export function officialRenameAntiPanicArea(
  scene: ProjectSceneV2,
  areaId: string,
  name: string
): OfficialAddAntiPanicResult {
  const trimmed = name.trim();
  if (!trimmed) {
    return { ok: false, scene, reason: "empty-name", status: ANTI_PANIC_REFUSE_EMPTY_NAME_STATUS };
  }
  const existing = officialAntiPanicAreasOf(scene);
  const idx = existing.findIndex((a) => a.id === areaId);
  if (idx < 0) {
    return { ok: false, scene, reason: "missing", status: ANTI_PANIC_REFUSE_MISSING_STATUS };
  }
  const next = existing.slice();
  next[idx] = { ...next[idx]!, name: trimmed };
  return {
    ok: true,
    scene: { ...scene, antiPanicAreas: next },
    area: next[idx]!,
    status: ANTI_PANIC_RENAMED_STATUS,
  };
}


export function officialUpdateAntiPanicArea(
  scene: ProjectSceneV2,
  areaId: string,
  patch: { gridSpacingM?: number }
): OfficialAddAntiPanicResult {
  const existing = officialAntiPanicAreasOf(scene);
  const idx = existing.findIndex((a) => a.id === areaId);
  if (idx < 0) {
    return { ok: false, scene, reason: "missing", status: ANTI_PANIC_REFUSE_MISSING_STATUS };
  }
  const cur = existing[idx]!;
  let gridSpacingM = cur.gridSpacingM;
  if (typeof patch.gridSpacingM === "number" && Number.isFinite(patch.gridSpacingM)) {
    if (patch.gridSpacingM <= 0) {
      return { ok: false, scene, reason: "grid", status: ANTI_PANIC_REFUSE_GRID_STATUS };
    }
    gridSpacingM = patch.gridSpacingM;
  }
  const nextArea: OfficialAntiPanicArea = { ...cur, gridSpacingM };
  const reason = officialValidateAntiPanicArea(scene, nextArea);
  if (reason) {
    return { ok: false, scene, reason, status: refuseStatus(reason) };
  }
  const next = existing.slice();
  next[idx] = nextArea;
  return {
    ok: true,
    scene: { ...scene, antiPanicAreas: next },
    area: nextArea,
    status: ANTI_PANIC_UPDATED_STATUS,
  };
}

export function officialDeleteAntiPanicArea(
  scene: ProjectSceneV2,
  areaId: string
): { scene: ProjectSceneV2; status: string; deleted: boolean } {
  const existing = officialAntiPanicAreasOf(scene);
  const next = existing.filter((a) => a.id !== areaId);
  if (next.length === existing.length) {
    return { scene, status: ANTI_PANIC_DELETED_STATUS, deleted: false };
  }
  return { scene: { ...scene, antiPanicAreas: next }, status: ANTI_PANIC_DELETED_STATUS, deleted: true };
}
