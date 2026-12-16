/**
 * Official user-drawn outdoor calculation areas on a storey.
 * Simple polygons without holes; not rooms (no walls / ceiling).
 * Direct horizontal illuminance only — no enclosure interreflection.
 */
import { roomAreaM2 } from "./geometry";
import { officialValidateSimplePolygon } from "./official-storey-outline";
import type { OfficialOutdoorArea, ProjectSceneV2, RoomV2, Vec2 } from "./types";

export const OUTDOOR_AREA_MIN_AREA_M2 = 0.01;

/** Ground-level calculation plane (metres). */
export const OUTDOOR_AREA_DEFAULT_HEIGHT_M = 0;

/** Default outdoor grid spacing (metres). */
export const OUTDOOR_AREA_DEFAULT_GRID_SPACING_M = 1;

/** Same documented blank-room overall MF (0.80); not a new standard table. */
export const OUTDOOR_AREA_DEFAULT_MAINTENANCE_FACTOR = 0.8;

export const OUTDOOR_AREA_ADDED_STATUS =
  "Outdoor area added. / 已加入室外區域。";
export const OUTDOOR_AREA_RENAMED_STATUS =
  "Outdoor area renamed. / 已重新命名室外區域。";
export const OUTDOOR_AREA_UPDATED_STATUS =
  "Outdoor area updated. / 已更新室外區域。";
export const OUTDOOR_AREA_DELETED_STATUS =
  "Outdoor area deleted. / 已刪除室外區域。";

export const OUTDOOR_AREA_REFUSE_NO_STOREY_STATUS =
  "Select a storey before drawing an outdoor area. / 請先選取樓層再畫室外區域。";
export const OUTDOOR_AREA_REFUSE_VERTICES_STATUS =
  "Outdoor area refused: need at least 3 unique corners. / 室外區域被拒絕：需要至少 3 個不重複角點。";
export const OUTDOOR_AREA_REFUSE_CROSS_STATUS =
  "Outdoor area refused: the outline would cross itself. / 室外區域被拒絕：輪廓會自交。";
export const OUTDOOR_AREA_REFUSE_AREA_STATUS =
  "Outdoor area refused: the area would be below 0.01 m². / 室外區域被拒絕：面積會低於 0.01 m²。";
export const OUTDOOR_AREA_REFUSE_MISSING_STATUS =
  "Outdoor area refused: the storey or outdoor area is missing. / 室外區域被拒絕：樓層或室外區域不存在。";
export const OUTDOOR_AREA_REFUSE_EMPTY_NAME_STATUS =
  "Outdoor area refused: enter a name. / 室外區域被拒絕：請輸入名稱。";
export const OUTDOOR_AREA_REFUSE_HEIGHT_STATUS =
  "Outdoor area refused: height must be ≥ 0. / 室外區域被拒絕：高度須 ≥ 0。";
export const OUTDOOR_AREA_REFUSE_GRID_STATUS =
  "Outdoor area refused: grid spacing must be > 0. / 室外區域被拒絕：網格間距須 > 0。";
export const OUTDOOR_AREA_REFUSE_MF_STATUS =
  "Outdoor area refused: maintenance factor must be 0.5–1. / 室外區域被拒絕：維護係數須為 0.5–1。";

export type OfficialOutdoorAreaRefuseReason =
  | "no-storey"
  | "degenerate-vertices"
  | "self-crossing"
  | "area"
  | "missing"
  | "empty-name"
  | "height"
  | "grid"
  | "mf";

export function officialOutdoorAreasOf(scene: ProjectSceneV2): OfficialOutdoorArea[] {
  return Array.isArray(scene.outdoorAreas) ? scene.outdoorAreas : [];
}

export function officialOutdoorAreasForStorey(
  scene: ProjectSceneV2,
  storeyId: string
): OfficialOutdoorArea[] {
  return officialOutdoorAreasOf(scene).filter((a) => a.storeyId === storeyId);
}

export function officialDefaultOutdoorAreaName(index1Based: number): string {
  const n = Math.max(1, Math.floor(index1Based));
  return `Outdoor area ${n} / 室外區域 ${n}`;
}

export function officialNextOutdoorAreaName(scene: ProjectSceneV2, storeyId: string): string {
  const existing = officialOutdoorAreasForStorey(scene, storeyId);
  let n = existing.length + 1;
  const used = new Set(existing.map((a) => a.name));
  while (used.has(officialDefaultOutdoorAreaName(n))) n += 1;
  return officialDefaultOutdoorAreaName(n);
}

function refuseStatus(reason: OfficialOutdoorAreaRefuseReason): string {
  if (reason === "no-storey") return OUTDOOR_AREA_REFUSE_NO_STOREY_STATUS;
  if (reason === "degenerate-vertices") return OUTDOOR_AREA_REFUSE_VERTICES_STATUS;
  if (reason === "self-crossing") return OUTDOOR_AREA_REFUSE_CROSS_STATUS;
  if (reason === "area") return OUTDOOR_AREA_REFUSE_AREA_STATUS;
  if (reason === "empty-name") return OUTDOOR_AREA_REFUSE_EMPTY_NAME_STATUS;
  if (reason === "height") return OUTDOOR_AREA_REFUSE_HEIGHT_STATUS;
  if (reason === "grid") return OUTDOOR_AREA_REFUSE_GRID_STATUS;
  if (reason === "mf") return OUTDOOR_AREA_REFUSE_MF_STATUS;
  return OUTDOOR_AREA_REFUSE_MISSING_STATUS;
}

export function officialValidateOutdoorArea(
  scene: ProjectSceneV2,
  outdoorArea: OfficialOutdoorArea
): OfficialOutdoorAreaRefuseReason | null {
  if (!outdoorArea.id || !outdoorArea.storeyId) return "missing";
  if (!outdoorArea.name || !outdoorArea.name.trim()) return "empty-name";
  if (!scene.storeys.some((s) => s.id === outdoorArea.storeyId)) return "missing";
  const valid = officialValidateSimplePolygon(outdoorArea.polygon);
  if (!valid.ok) {
    if (valid.reason === "self-crossing") return "self-crossing";
    if (valid.reason === "area") return "area";
    return "degenerate-vertices";
  }
  if (roomAreaM2({ polygon: valid.ring } as RoomV2) < OUTDOOR_AREA_MIN_AREA_M2) {
    return "area";
  }
  return null;
}

export function officialNormalizeOutdoorAreas(
  raw: OfficialOutdoorArea[] | undefined,
  scene: ProjectSceneV2
): OfficialOutdoorArea[] {
  if (!Array.isArray(raw) || !raw.length) return [];
  const out: OfficialOutdoorArea[] = [];
  const seen = new Set<string>();
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    if (!row.id || seen.has(row.id)) continue;
    const polygon = Array.isArray(row.polygon)
      ? row.polygon
          .filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y))
          .map((p) => ({ x: p.x, y: p.y }))
      : [];
    const heightM =
      typeof row.heightM === "number" && Number.isFinite(row.heightM) && row.heightM >= 0
        ? row.heightM
        : OUTDOOR_AREA_DEFAULT_HEIGHT_M;
    const gridSpacingM =
      typeof row.gridSpacingM === "number" && Number.isFinite(row.gridSpacingM) && row.gridSpacingM > 0
        ? row.gridSpacingM
        : OUTDOOR_AREA_DEFAULT_GRID_SPACING_M;
    const maintenanceFactor =
      typeof row.maintenanceFactor === "number" && Number.isFinite(row.maintenanceFactor)
        ? Math.min(1, Math.max(0.5, row.maintenanceFactor))
        : OUTDOOR_AREA_DEFAULT_MAINTENANCE_FACTOR;
    const outdoorArea: OfficialOutdoorArea = {
      id: row.id,
      storeyId: row.storeyId,
      name:
        typeof row.name === "string" && row.name.trim()
          ? row.name.trim()
          : officialDefaultOutdoorAreaName(out.length + 1),
      polygon,
      heightM,
      gridSpacingM,
      maintenanceFactor,
    };
    const valid = officialValidateSimplePolygon(outdoorArea.polygon);
    if (!valid.ok) continue;
    const normalized = { ...outdoorArea, polygon: valid.ring };
    if (officialValidateOutdoorArea(scene, normalized) != null) continue;
    seen.add(normalized.id);
    out.push(normalized);
  }
  return out;
}

export type OfficialAddOutdoorAreaResult =
  | { ok: true; scene: ProjectSceneV2; outdoorArea: OfficialOutdoorArea; status: string }
  | { ok: false; scene: ProjectSceneV2; reason: OfficialOutdoorAreaRefuseReason; status: string };

export function officialAddOutdoorArea(
  scene: ProjectSceneV2,
  input: {
    id: string;
    storeyId: string;
    polygon: Vec2[];
    name?: string;
    heightM?: number;
    gridSpacingM?: number;
    maintenanceFactor?: number;
  }
): OfficialAddOutdoorAreaResult {
  if (!scene.storeys.some((s) => s.id === input.storeyId)) {
    return {
      ok: false,
      scene,
      reason: "no-storey",
      status: OUTDOOR_AREA_REFUSE_NO_STOREY_STATUS,
    };
  }
  const valid = officialValidateSimplePolygon(input.polygon);
  if (!valid.ok) {
    const reason: OfficialOutdoorAreaRefuseReason =
      valid.reason === "self-crossing"
        ? "self-crossing"
        : valid.reason === "area"
          ? "area"
          : "degenerate-vertices";
    return { ok: false, scene, reason, status: refuseStatus(reason) };
  }
  const outdoorArea: OfficialOutdoorArea = {
    id: input.id,
    storeyId: input.storeyId,
    name: input.name?.trim() || officialNextOutdoorAreaName(scene, input.storeyId),
    polygon: valid.ring,
    heightM:
      typeof input.heightM === "number" && Number.isFinite(input.heightM) && input.heightM >= 0
        ? input.heightM
        : OUTDOOR_AREA_DEFAULT_HEIGHT_M,
    gridSpacingM:
      typeof input.gridSpacingM === "number" &&
      Number.isFinite(input.gridSpacingM) &&
      input.gridSpacingM > 0
        ? input.gridSpacingM
        : OUTDOOR_AREA_DEFAULT_GRID_SPACING_M,
    maintenanceFactor:
      typeof input.maintenanceFactor === "number" && Number.isFinite(input.maintenanceFactor)
        ? Math.min(1, Math.max(0.5, input.maintenanceFactor))
        : OUTDOOR_AREA_DEFAULT_MAINTENANCE_FACTOR,
  };
  const reason = officialValidateOutdoorArea(scene, outdoorArea);
  if (reason) {
    return { ok: false, scene, reason, status: refuseStatus(reason) };
  }
  return {
    ok: true,
    scene: {
      ...scene,
      outdoorAreas: [...officialOutdoorAreasOf(scene), outdoorArea],
      ui: { ...scene.ui, tool: "select" },
    },
    outdoorArea,
    status: OUTDOOR_AREA_ADDED_STATUS,
  };
}

export type OfficialUpdateOutdoorAreaResult =
  | { ok: true; scene: ProjectSceneV2; outdoorArea: OfficialOutdoorArea; status: string }
  | { ok: false; scene: ProjectSceneV2; reason: OfficialOutdoorAreaRefuseReason; status: string };

export function officialRenameOutdoorArea(
  scene: ProjectSceneV2,
  outdoorAreaId: string,
  name: string
): OfficialUpdateOutdoorAreaResult {
  const existing = officialOutdoorAreasOf(scene);
  const idx = existing.findIndex((a) => a.id === outdoorAreaId);
  if (idx < 0) {
    return {
      ok: false,
      scene,
      reason: "missing",
      status: OUTDOOR_AREA_REFUSE_MISSING_STATUS,
    };
  }
  // Keep spaces while typing. Reject only a blank name.
  if (!name.trim()) {
    return {
      ok: false,
      scene,
      reason: "empty-name",
      status: OUTDOOR_AREA_REFUSE_EMPTY_NAME_STATUS,
    };
  }
  const next = { ...existing[idx]!, name };
  const reason = officialValidateOutdoorArea(scene, next);
  if (reason) {
    return { ok: false, scene, reason, status: refuseStatus(reason) };
  }
  const outdoorAreas = existing.slice();
  outdoorAreas[idx] = next;
  return {
    ok: true,
    scene: { ...scene, outdoorAreas },
    outdoorArea: next,
    status: OUTDOOR_AREA_RENAMED_STATUS,
  };
}

export function officialUpdateOutdoorArea(
  scene: ProjectSceneV2,
  outdoorAreaId: string,
  patch: { name?: string; heightM?: number; gridSpacingM?: number; maintenanceFactor?: number }
): OfficialUpdateOutdoorAreaResult {
  const existing = officialOutdoorAreasOf(scene);
  const idx = existing.findIndex((a) => a.id === outdoorAreaId);
  if (idx < 0) {
    return {
      ok: false,
      scene,
      reason: "missing",
      status: OUTDOOR_AREA_REFUSE_MISSING_STATUS,
    };
  }
  const cur = existing[idx]!;
  let name = cur.name;
  if (typeof patch.name === "string") {
    if (!patch.name.trim()) {
      return {
        ok: false,
        scene,
        reason: "empty-name",
        status: OUTDOOR_AREA_REFUSE_EMPTY_NAME_STATUS,
      };
    }
    name = patch.name;
  }
  let heightM = cur.heightM;
  if (typeof patch.heightM === "number" && Number.isFinite(patch.heightM)) {
    if (patch.heightM < 0) {
      return {
        ok: false,
        scene,
        reason: "height",
        status: OUTDOOR_AREA_REFUSE_HEIGHT_STATUS,
      };
    }
    heightM = patch.heightM;
  }
  let gridSpacingM = cur.gridSpacingM;
  if (typeof patch.gridSpacingM === "number" && Number.isFinite(patch.gridSpacingM)) {
    if (patch.gridSpacingM <= 0) {
      return {
        ok: false,
        scene,
        reason: "grid",
        status: OUTDOOR_AREA_REFUSE_GRID_STATUS,
      };
    }
    gridSpacingM = patch.gridSpacingM;
  }
  let maintenanceFactor = cur.maintenanceFactor;
  if (typeof patch.maintenanceFactor === "number" && Number.isFinite(patch.maintenanceFactor)) {
    if (patch.maintenanceFactor < 0.5 || patch.maintenanceFactor > 1) {
      return {
        ok: false,
        scene,
        reason: "mf",
        status: OUTDOOR_AREA_REFUSE_MF_STATUS,
      };
    }
    maintenanceFactor = patch.maintenanceFactor;
  }
  const next: OfficialOutdoorArea = {
    ...cur,
    name,
    heightM,
    gridSpacingM,
    maintenanceFactor,
  };
  const reason = officialValidateOutdoorArea(scene, next);
  if (reason) {
    return { ok: false, scene, reason, status: refuseStatus(reason) };
  }
  const outdoorAreas = existing.slice();
  outdoorAreas[idx] = next;
  return {
    ok: true,
    scene: { ...scene, outdoorAreas },
    outdoorArea: next,
    status: OUTDOOR_AREA_UPDATED_STATUS,
  };
}

export function officialDeleteOutdoorArea(
  scene: ProjectSceneV2,
  outdoorAreaId: string
): OfficialUpdateOutdoorAreaResult {
  const existing = officialOutdoorAreasOf(scene);
  const idx = existing.findIndex((a) => a.id === outdoorAreaId);
  if (idx < 0) {
    return {
      ok: false,
      scene,
      reason: "missing",
      status: OUTDOOR_AREA_REFUSE_MISSING_STATUS,
    };
  }
  const removed = existing[idx]!;
  const outdoorAreas = existing.filter((a) => a.id !== outdoorAreaId);
  return {
    ok: true,
    scene: {
      ...scene,
      outdoorAreas: outdoorAreas.length ? outdoorAreas : undefined,
    },
    outdoorArea: removed,
    status: OUTDOOR_AREA_DELETED_STATUS,
  };
}
