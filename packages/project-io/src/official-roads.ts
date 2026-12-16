/**
 * Official user-drawn straight roads on a storey.
 * Defined by centre-line start/end and carriageway width (metres).
 * Not a room and not a free outdoor polygon — stored separately for later luminance.
 * This slice: direct horizontal illuminance on the carriageway rectangle only.
 */
import type { OfficialRoad, ProjectSceneV2, Vec2 } from "./types";

export const ROAD_MIN_LENGTH_M = 0.1;
export const ROAD_MIN_WIDTH_M = 0.5;
export const ROAD_MAX_WIDTH_M = 50;
export const ROAD_DEFAULT_WIDTH_M = 7;
export const ROAD_DEFAULT_LANE_COUNT = 2;
export const ROAD_DEFAULT_HEIGHT_M = 0;
export const ROAD_DEFAULT_GRID_SPACING_M = 1;
export const ROAD_DEFAULT_MAINTENANCE_FACTOR = 0.8;
/** Simplified q0 for L≈q0·E (cd·m⁻²·lx⁻¹). Not EN 13201 r-table. */
export const ROAD_DEFAULT_Q0 = 0.07;
export const ROAD_Q0_MIN = 0.01;
export const ROAD_Q0_MAX = 0.2;

export function officialClampRoadQ0(raw: number): number {
  if (!Number.isFinite(raw)) return ROAD_DEFAULT_Q0;
  return Math.min(ROAD_Q0_MAX, Math.max(ROAD_Q0_MIN, raw));
}
export const ROAD_MIN_AREA_M2 = 0.01;

export const ROAD_ADDED_STATUS = "Road added. / 已加入道路。";
export const ROAD_RENAMED_STATUS = "Road renamed. / 已重新命名道路。";
export const ROAD_DELETED_STATUS = "Road deleted. / 已刪除道路。";
export const ROAD_WIDTH_SET_STATUS = "Road width updated. / 已更新道路寬度。";
export const ROAD_UPDATED_STATUS = "Road updated. / 已更新道路。";

export const ROAD_REFUSE_NO_STOREY_STATUS =
  "Select a storey before drawing a road. / 請先選取樓層再畫道路。";
export const ROAD_REFUSE_LENGTH_STATUS =
  "Road refused: centre line must be at least 0.1 m. / 道路被拒絕：中心線須至少 0.1 米。";
export const ROAD_REFUSE_WIDTH_STATUS =
  "Road refused: carriageway width must be 0.5–50 m. / 道路被拒絕：車道寬度須為 0.5–50 米。";
export const ROAD_REFUSE_AREA_STATUS =
  "Road refused: the carriageway would be below 0.01 m². / 道路被拒絕：車道面積會低於 0.01 m²。";
export const ROAD_REFUSE_MISSING_STATUS =
  "Road refused: the storey or road is missing. / 道路被拒絕：樓層或道路不存在。";
export const ROAD_REFUSE_EMPTY_NAME_STATUS =
  "Road refused: enter a name. / 道路被拒絕：請輸入名稱。";
export const ROAD_REFUSE_HEIGHT_STATUS =
  "Road refused: height must be ≥ 0. / 道路被拒絕：高度須 ≥ 0。";
export const ROAD_REFUSE_GRID_STATUS =
  "Road refused: grid spacing must be > 0. / 道路被拒絕：網格間距須 > 0。";
export const ROAD_REFUSE_MF_STATUS =
  "Road refused: maintenance factor must be 0.5–1. / 道路被拒絕：維護係數須為 0.5–1。";
export const ROAD_REFUSE_Q0_STATUS =
  "Road refused: q0 must be 0.01–0.2. / 道路被拒絕：q0 須為 0.01–0.2。";
export const ROAD_REFUSE_LANE_STATUS =
  "Road refused: lane count must be 1–8. / 道路被拒絕：車道數須為 1–8。";
export const ROAD_DRAW_HINT_STATUS =
  "Click the start and end of the road centre line on the Top plan. Esc cancels. / 在俯視圖點選道路中心線起點與終點。Esc 取消。";

export type OfficialRoadRefuseReason =
  | "no-storey"
  | "length"
  | "width"
  | "area"
  | "missing"
  | "empty-name"
  | "height"
  | "grid"
  | "mf"
  | "q0"
  | "lanes";

export function officialRoadsOf(scene: ProjectSceneV2): OfficialRoad[] {
  return Array.isArray(scene.roads) ? scene.roads : [];
}

export function officialRoadsForStorey(scene: ProjectSceneV2, storeyId: string): OfficialRoad[] {
  return officialRoadsOf(scene).filter((r) => r.storeyId === storeyId);
}

export function officialDefaultRoadName(index1Based: number): string {
  const n = Math.max(1, Math.floor(index1Based));
  return `Road ${n} / 道路 ${n}`;
}

export function officialNextRoadName(scene: ProjectSceneV2, storeyId: string): string {
  const existing = officialRoadsForStorey(scene, storeyId);
  let n = existing.length + 1;
  const used = new Set(existing.map((r) => r.name));
  while (used.has(officialDefaultRoadName(n))) n += 1;
  return officialDefaultRoadName(n);
}

export function officialRoadCentreLengthM(road: Pick<OfficialRoad, "centreStart" | "centreEnd">): number {
  const dx = road.centreEnd.x - road.centreStart.x;
  const dy = road.centreEnd.y - road.centreStart.y;
  return Math.hypot(dx, dy);
}

/**
 * Carriageway rectangle from centre line + width (metres), as a simple polygon.
 * Corners ordered around the boundary for Top display and calc clipping.
 */
export function officialRoadCarriagewayPolygon(road: Pick<OfficialRoad, "centreStart" | "centreEnd" | "widthM">): Vec2[] {
  const dx = road.centreEnd.x - road.centreStart.x;
  const dy = road.centreEnd.y - road.centreStart.y;
  const len = Math.hypot(dx, dy);
  if (!(len > 1e-9) || !(road.widthM > 0)) return [];
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const half = road.widthM / 2;
  const a = road.centreStart;
  const b = road.centreEnd;
  return [
    { x: a.x + nx * half, y: a.y + ny * half },
    { x: b.x + nx * half, y: b.y + ny * half },
    { x: b.x - nx * half, y: b.y - ny * half },
    { x: a.x - nx * half, y: a.y - ny * half },
  ];
}

function refuseStatus(reason: OfficialRoadRefuseReason): string {
  if (reason === "no-storey") return ROAD_REFUSE_NO_STOREY_STATUS;
  if (reason === "length") return ROAD_REFUSE_LENGTH_STATUS;
  if (reason === "width") return ROAD_REFUSE_WIDTH_STATUS;
  if (reason === "area") return ROAD_REFUSE_AREA_STATUS;
  if (reason === "empty-name") return ROAD_REFUSE_EMPTY_NAME_STATUS;
  if (reason === "height") return ROAD_REFUSE_HEIGHT_STATUS;
  if (reason === "grid") return ROAD_REFUSE_GRID_STATUS;
  if (reason === "mf") return ROAD_REFUSE_MF_STATUS;
  if (reason === "q0") return ROAD_REFUSE_Q0_STATUS;
  if (reason === "lanes") return ROAD_REFUSE_LANE_STATUS;
  return ROAD_REFUSE_MISSING_STATUS;
}


/**
 * Lane divider polylines parallel to the centre line (N lanes → N−1 lines).
 * Even split across carriageway width. Plan geometry only — not EN 13201.
 */
export function officialRoadLaneDividerSegments(
  road: Pick<OfficialRoad, "centreStart" | "centreEnd" | "widthM" | "laneCount">
): Array<{ start: Vec2; end: Vec2 }> {
  const lanes = officialClampRoadLaneCount(road.laneCount ?? ROAD_DEFAULT_LANE_COUNT);
  if (lanes < 2) return [];
  const dx = road.centreEnd.x - road.centreStart.x;
  const dy = road.centreEnd.y - road.centreStart.y;
  const len = Math.hypot(dx, dy);
  if (!(len > 1e-9) || !(road.widthM > 0)) return [];
  const nx = -dy / len;
  const ny = dx / len;
  const half = road.widthM / 2;
  const laneW = road.widthM / lanes;
  const a = road.centreStart;
  const b = road.centreEnd;
  const out: Array<{ start: Vec2; end: Vec2 }> = [];
  for (let i = 1; i < lanes; i += 1) {
    const off = -half + i * laneW;
    out.push({
      start: { x: a.x + nx * off, y: a.y + ny * off },
      end: { x: b.x + nx * off, y: b.y + ny * off },
    });
  }
  return out;
}

export function officialClampRoadWidthM(widthM: number | undefined | null): number {
  if (widthM == null || !Number.isFinite(widthM)) return ROAD_DEFAULT_WIDTH_M;
  return Math.min(ROAD_MAX_WIDTH_M, Math.max(ROAD_MIN_WIDTH_M, widthM));
}

export function officialClampRoadLaneCount(n: number | undefined | null): number {
  if (n == null || !Number.isFinite(n)) return ROAD_DEFAULT_LANE_COUNT;
  return Math.min(8, Math.max(1, Math.round(n)));
}

export function officialValidateRoad(
  scene: ProjectSceneV2,
  road: OfficialRoad
): OfficialRoadRefuseReason | null {
  if (!road.id || !road.storeyId) return "missing";
  if (!road.name || !road.name.trim()) return "empty-name";
  if (!scene.storeys.some((s) => s.id === road.storeyId)) return "missing";
  if (
    !road.centreStart ||
    !road.centreEnd ||
    !Number.isFinite(road.centreStart.x) ||
    !Number.isFinite(road.centreStart.y) ||
    !Number.isFinite(road.centreEnd.x) ||
    !Number.isFinite(road.centreEnd.y)
  ) {
    return "missing";
  }
  const length = officialRoadCentreLengthM(road);
  if (length < ROAD_MIN_LENGTH_M) return "length";
  if (
    !Number.isFinite(road.widthM) ||
    road.widthM < ROAD_MIN_WIDTH_M ||
    road.widthM > ROAD_MAX_WIDTH_M
  ) {
    return "width";
  }
  const area = length * road.widthM;
  if (area < ROAD_MIN_AREA_M2) return "area";
  return null;
}

export function officialNormalizeRoads(
  raw: OfficialRoad[] | undefined,
  scene: ProjectSceneV2
): OfficialRoad[] {
  if (!Array.isArray(raw) || !raw.length) return [];
  const out: OfficialRoad[] = [];
  const seen = new Set<string>();
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    if (!row.id || seen.has(row.id)) continue;
    const centreStart =
      row.centreStart && Number.isFinite(row.centreStart.x) && Number.isFinite(row.centreStart.y)
        ? { x: row.centreStart.x, y: row.centreStart.y }
        : null;
    const centreEnd =
      row.centreEnd && Number.isFinite(row.centreEnd.x) && Number.isFinite(row.centreEnd.y)
        ? { x: row.centreEnd.x, y: row.centreEnd.y }
        : null;
    if (!centreStart || !centreEnd) continue;
    const road: OfficialRoad = {
      id: row.id,
      storeyId: row.storeyId,
      name:
        typeof row.name === "string" && row.name.trim()
          ? row.name.trim()
          : officialDefaultRoadName(out.length + 1),
      centreStart,
      centreEnd,
      widthM: officialClampRoadWidthM(row.widthM),
      laneCount: officialClampRoadLaneCount(row.laneCount),
      heightM:
        typeof row.heightM === "number" && Number.isFinite(row.heightM) && row.heightM >= 0
          ? row.heightM
          : ROAD_DEFAULT_HEIGHT_M,
      gridSpacingM:
        typeof row.gridSpacingM === "number" &&
        Number.isFinite(row.gridSpacingM) &&
        row.gridSpacingM > 0
          ? row.gridSpacingM
          : ROAD_DEFAULT_GRID_SPACING_M,
      maintenanceFactor:
        typeof row.maintenanceFactor === "number" && Number.isFinite(row.maintenanceFactor)
          ? Math.min(1, Math.max(0.5, row.maintenanceFactor))
          : ROAD_DEFAULT_MAINTENANCE_FACTOR,
      q0ReducedLuminance:
        typeof row.q0ReducedLuminance === "number" && Number.isFinite(row.q0ReducedLuminance)
          ? officialClampRoadQ0(row.q0ReducedLuminance)
          : ROAD_DEFAULT_Q0,
    };
    if (officialValidateRoad(scene, road) != null) continue;
    seen.add(road.id);
    out.push(road);
  }
  return out;
}

export type OfficialAddRoadResult =
  | { ok: true; scene: ProjectSceneV2; road: OfficialRoad; status: string }
  | { ok: false; scene: ProjectSceneV2; reason: OfficialRoadRefuseReason; status: string };

export function officialAddRoad(
  scene: ProjectSceneV2,
  input: {
    id: string;
    storeyId: string;
    centreStart: Vec2;
    centreEnd: Vec2;
    widthM?: number;
    laneCount?: number;
    name?: string;
  }
): OfficialAddRoadResult {
  if (!scene.storeys.some((s) => s.id === input.storeyId)) {
    return { ok: false, scene, reason: "no-storey", status: ROAD_REFUSE_NO_STOREY_STATUS };
  }
  const road: OfficialRoad = {
    id: input.id,
    storeyId: input.storeyId,
    name: input.name?.trim() || officialNextRoadName(scene, input.storeyId),
    centreStart: { x: input.centreStart.x, y: input.centreStart.y },
    centreEnd: { x: input.centreEnd.x, y: input.centreEnd.y },
    widthM: officialClampRoadWidthM(input.widthM ?? ROAD_DEFAULT_WIDTH_M),
    laneCount: officialClampRoadLaneCount(input.laneCount ?? ROAD_DEFAULT_LANE_COUNT),
    heightM: ROAD_DEFAULT_HEIGHT_M,
    gridSpacingM: ROAD_DEFAULT_GRID_SPACING_M,
    maintenanceFactor: ROAD_DEFAULT_MAINTENANCE_FACTOR,
    q0ReducedLuminance: ROAD_DEFAULT_Q0,
  };
  // If caller passed an out-of-range width before clamp check validation on raw
  if (
    input.widthM != null &&
    Number.isFinite(input.widthM) &&
    (input.widthM < ROAD_MIN_WIDTH_M || input.widthM > ROAD_MAX_WIDTH_M)
  ) {
    return { ok: false, scene, reason: "width", status: ROAD_REFUSE_WIDTH_STATUS };
  }
  const reason = officialValidateRoad(scene, road);
  if (reason) return { ok: false, scene, reason, status: refuseStatus(reason) };
  return {
    ok: true,
    scene: {
      ...scene,
      roads: [...officialRoadsOf(scene), road],
      ui: { ...scene.ui, tool: "select" },
    },
    road,
    status: ROAD_ADDED_STATUS,
  };
}

export type OfficialUpdateRoadResult =
  | { ok: true; scene: ProjectSceneV2; road: OfficialRoad; status: string }
  | { ok: false; scene: ProjectSceneV2; reason: OfficialRoadRefuseReason; status: string };

export function officialRenameRoad(
  scene: ProjectSceneV2,
  roadId: string,
  name: string
): OfficialUpdateRoadResult {
  const existing = officialRoadsOf(scene);
  const idx = existing.findIndex((r) => r.id === roadId);
  if (idx < 0) {
    return { ok: false, scene, reason: "missing", status: ROAD_REFUSE_MISSING_STATUS };
  }
  // Keep spaces while typing. Reject only a blank name.
  if (!name.trim()) {
    return { ok: false, scene, reason: "empty-name", status: ROAD_REFUSE_EMPTY_NAME_STATUS };
  }
  const next = { ...existing[idx]!, name };
  const reason = officialValidateRoad(scene, next);
  if (reason) return { ok: false, scene, reason, status: refuseStatus(reason) };
  const roads = existing.slice();
  roads[idx] = next;
  return { ok: true, scene: { ...scene, roads }, road: next, status: ROAD_RENAMED_STATUS };
}

export function officialSetRoadWidth(
  scene: ProjectSceneV2,
  roadId: string,
  widthM: number
): OfficialUpdateRoadResult {
  const existing = officialRoadsOf(scene);
  const idx = existing.findIndex((r) => r.id === roadId);
  if (idx < 0) {
    return { ok: false, scene, reason: "missing", status: ROAD_REFUSE_MISSING_STATUS };
  }
  if (!Number.isFinite(widthM) || widthM < ROAD_MIN_WIDTH_M || widthM > ROAD_MAX_WIDTH_M) {
    return { ok: false, scene, reason: "width", status: ROAD_REFUSE_WIDTH_STATUS };
  }
  const next = { ...existing[idx]!, widthM: officialClampRoadWidthM(widthM) };
  const reason = officialValidateRoad(scene, next);
  if (reason) return { ok: false, scene, reason, status: refuseStatus(reason) };
  const roads = existing.slice();
  roads[idx] = next;
  return { ok: true, scene: { ...scene, roads }, road: next, status: ROAD_WIDTH_SET_STATUS };
}


export function officialUpdateRoad(
  scene: ProjectSceneV2,
  roadId: string,
  patch: {
    heightM?: number;
    gridSpacingM?: number;
    maintenanceFactor?: number;
    q0ReducedLuminance?: number;
    laneCount?: number;
  }
): OfficialUpdateRoadResult {
  const existing = officialRoadsOf(scene);
  const idx = existing.findIndex((r) => r.id === roadId);
  if (idx < 0) {
    return { ok: false, scene, reason: "missing", status: ROAD_REFUSE_MISSING_STATUS };
  }
  const cur = existing[idx]!;
  let heightM = cur.heightM;
  if (typeof patch.heightM === "number" && Number.isFinite(patch.heightM)) {
    if (patch.heightM < 0) {
      return { ok: false, scene, reason: "height", status: ROAD_REFUSE_HEIGHT_STATUS };
    }
    heightM = patch.heightM;
  }
  let gridSpacingM = cur.gridSpacingM;
  if (typeof patch.gridSpacingM === "number" && Number.isFinite(patch.gridSpacingM)) {
    if (patch.gridSpacingM <= 0) {
      return { ok: false, scene, reason: "grid", status: ROAD_REFUSE_GRID_STATUS };
    }
    gridSpacingM = patch.gridSpacingM;
  }
  let maintenanceFactor = cur.maintenanceFactor;
  if (typeof patch.maintenanceFactor === "number" && Number.isFinite(patch.maintenanceFactor)) {
    if (patch.maintenanceFactor < 0.5 || patch.maintenanceFactor > 1) {
      return { ok: false, scene, reason: "mf", status: ROAD_REFUSE_MF_STATUS };
    }
    maintenanceFactor = patch.maintenanceFactor;
  }
  let q0ReducedLuminance = cur.q0ReducedLuminance;
  if (typeof patch.q0ReducedLuminance === "number" && Number.isFinite(patch.q0ReducedLuminance)) {
    if (patch.q0ReducedLuminance < ROAD_Q0_MIN || patch.q0ReducedLuminance > ROAD_Q0_MAX) {
      return { ok: false, scene, reason: "q0", status: ROAD_REFUSE_Q0_STATUS };
    }
    q0ReducedLuminance = officialClampRoadQ0(patch.q0ReducedLuminance);
  }
  let laneCount = cur.laneCount;
  if (typeof patch.laneCount === "number" && Number.isFinite(patch.laneCount)) {
    const rounded = Math.round(patch.laneCount);
    if (rounded < 1 || rounded > 8) {
      return { ok: false, scene, reason: "lanes", status: ROAD_REFUSE_LANE_STATUS };
    }
    laneCount = rounded;
  }
  const next: OfficialRoad = {
    ...cur,
    heightM,
    gridSpacingM,
    maintenanceFactor,
    q0ReducedLuminance,
    laneCount,
  };
  const reason = officialValidateRoad(scene, next);
  if (reason) return { ok: false, scene, reason, status: refuseStatus(reason) };
  const roads = existing.slice();
  roads[idx] = next;
  return { ok: true, scene: { ...scene, roads }, road: next, status: ROAD_UPDATED_STATUS };
}

export function officialDeleteRoad(
  scene: ProjectSceneV2,
  roadId: string
): OfficialUpdateRoadResult {
  const existing = officialRoadsOf(scene);
  const idx = existing.findIndex((r) => r.id === roadId);
  if (idx < 0) {
    return { ok: false, scene, reason: "missing", status: ROAD_REFUSE_MISSING_STATUS };
  }
  const removed = existing[idx]!;
  const roads = existing.filter((r) => r.id !== roadId);
  return {
    ok: true,
    scene: { ...scene, roads: roads.length ? roads : undefined },
    road: removed,
    status: ROAD_DELETED_STATUS,
  };
}
