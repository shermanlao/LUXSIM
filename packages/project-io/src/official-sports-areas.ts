/**
 * Sports playing-area planning assist (direct illuminance on a plan polygon).
 * Not a certified sports-standard result (EN 12193 / FIFA / etc.).
 */
import { roomAreaM2 } from "./geometry";
import { officialValidateSimplePolygon } from "./official-storey-outline";
import type { OfficialSportsArea, ProjectSceneV2, RoomV2, Vec2 } from "./types";
import { roomToCalcOptions } from "./room-adapter";
import type { CalcResults } from "@luxsim/solver";
import type { PhotometricData } from "@luxsim/photometry";
import { officialSceneDimByInstanceId } from "./official-lighting-scenes";
import { clipResultsToPolygon } from "./room-adapter";

export const SPORTS_AREA_MIN_AREA_M2 = 0.01;
export const SPORTS_AREA_DEFAULT_TARGET_EM = 200;
export const SPORTS_AREA_DEFAULT_GRID_SPACING_M = 1;
export const SPORTS_AREA_ADDED_STATUS = "Sports area added. / 已加入運動場區。";
export const SPORTS_AREA_DELETED_STATUS = "Sports area deleted. / 已刪除運動場區。";
export const SPORTS_AREA_DRAW_HINT_STATUS =
  "Click corners on Top to draw a sports area; close on the start. / 於俯視圖點選角點畫運動場區；點回起點閉合。";
export const SPORTS_AREA_REFUSE_STATUS =
  "Sports area refused: need a simple polygon ≥ 0.01 m². / 運動場區被拒絕：須為面積≥0.01 m²的簡單多邊形。";
export const SPORTS_AREA_REFUSE_NO_STOREY_STATUS =
  "Select a storey before drawing a sports area. / 請先選取樓層再畫運動場區。";

export function officialSportsAreasOf(scene: ProjectSceneV2): OfficialSportsArea[] {
  return Array.isArray(scene.sportsAreas) ? scene.sportsAreas : [];
}

export function officialSportsAreasForStorey(
  scene: ProjectSceneV2,
  storeyId: string
): OfficialSportsArea[] {
  return officialSportsAreasOf(scene).filter((a) => a.storeyId === storeyId);
}

export function officialDefaultSportsAreaName(n: number): string {
  return `Sports area ${n} / 運動場區 ${n}`;
}

export function officialNextSportsAreaName(scene: ProjectSceneV2, storeyId: string): string {
  const existing = officialSportsAreasForStorey(scene, storeyId);
  let n = existing.length + 1;
  const used = new Set(existing.map((s) => s.name));
  while (used.has(officialDefaultSportsAreaName(n))) n += 1;
  return officialDefaultSportsAreaName(n);
}

export function officialNormalizeSportsAreas(
  raw: OfficialSportsArea[] | undefined,
  scene: ProjectSceneV2
): OfficialSportsArea[] {
  if (!Array.isArray(raw) || !raw.length) return [];
  const out: OfficialSportsArea[] = [];
  const seen = new Set<string>();
  for (const row of raw) {
    if (!row || !row.id || seen.has(row.id) || !row.storeyId) continue;
    if (!scene.storeys.some((s) => s.id === row.storeyId)) continue;
    if (!Array.isArray(row.polygon) || row.polygon.length < 3) continue;
    const valid = officialValidateSimplePolygon(row.polygon);
    if (!valid.ok) continue;
    if (roomAreaM2({ polygon: valid.ring } as RoomV2) < SPORTS_AREA_MIN_AREA_M2) continue;
    seen.add(row.id);
    const target =
      typeof row.targetEmLx === "number" && Number.isFinite(row.targetEmLx)
        ? Math.min(5000, Math.max(1, row.targetEmLx))
        : undefined;
    out.push({
      id: row.id,
      storeyId: row.storeyId,
      name:
        typeof row.name === "string" && row.name.trim()
          ? row.name.trim()
          : officialDefaultSportsAreaName(out.length + 1),
      polygon: valid.ring.map((p) => ({ x: p.x, y: p.y })),
      targetEmLx: target,
    });
  }
  return out;
}

export function officialAddSportsArea(
  scene: ProjectSceneV2,
  input: { id: string; storeyId: string; polygon: Vec2[]; name?: string; targetEmLx?: number }
):
  | { ok: true; scene: ProjectSceneV2; area: OfficialSportsArea; status: string }
  | { ok: false; status: string } {
  if (!scene.storeys.some((s) => s.id === input.storeyId)) {
    return { ok: false, status: SPORTS_AREA_REFUSE_NO_STOREY_STATUS };
  }
  const valid = officialValidateSimplePolygon(input.polygon);
  if (!valid.ok || roomAreaM2({ polygon: valid.ring } as RoomV2) < SPORTS_AREA_MIN_AREA_M2) {
    return { ok: false, status: SPORTS_AREA_REFUSE_STATUS };
  }
  const area: OfficialSportsArea = {
    id: input.id,
    storeyId: input.storeyId,
    name: input.name?.trim() || officialNextSportsAreaName(scene, input.storeyId),
    polygon: valid.ring.map((p) => ({ x: p.x, y: p.y })),
    targetEmLx: input.targetEmLx ?? SPORTS_AREA_DEFAULT_TARGET_EM,
  };
  return {
    ok: true,
    scene: { ...scene, sportsAreas: [...officialSportsAreasOf(scene), area] },
    area,
    status: SPORTS_AREA_ADDED_STATUS,
  };
}

export function officialRenameSportsArea(
  scene: ProjectSceneV2,
  id: string,
  name: string
): { ok: boolean; scene: ProjectSceneV2; status: string } {
  const trimmed = name.trim();
  if (!trimmed) {
    return { ok: false, scene, status: "Enter a sports area name. / 請輸入運動場區名稱。" };
  }
  const list = officialSportsAreasOf(scene);
  const idx = list.findIndex((a) => a.id === id);
  if (idx < 0) return { ok: false, scene, status: "Sports area not found. / 找不到運動場區。" };
  const next = list.slice();
  next[idx] = { ...next[idx]!, name: trimmed };
  return {
    ok: true,
    scene: { ...scene, sportsAreas: next },
    status: "Sports area renamed. / 已重新命名運動場區。",
  };
}

export function officialDeleteSportsArea(
  scene: ProjectSceneV2,
  id: string
): { scene: ProjectSceneV2; status: string; deleted: boolean } {
  const existing = officialSportsAreasOf(scene);
  const next = existing.filter((a) => a.id !== id);
  if (next.length === existing.length) {
    return { scene, status: SPORTS_AREA_DELETED_STATUS, deleted: false };
  }
  return {
    scene: { ...scene, sportsAreas: next.length ? next : undefined },
    status: SPORTS_AREA_DELETED_STATUS,
    deleted: true,
  };
}

export function officialSetSportsAreaTargetEm(
  scene: ProjectSceneV2,
  id: string,
  targetEmLx: number
): { ok: boolean; scene: ProjectSceneV2; status: string } {
  const list = officialSportsAreasOf(scene);
  const idx = list.findIndex((a) => a.id === id);
  if (idx < 0) return { ok: false, scene, status: "Sports area not found. / 找不到運動場區。" };
  const t = Math.min(5000, Math.max(1, targetEmLx));
  const next = list.slice();
  next[idx] = { ...next[idx]!, targetEmLx: t };
  return {
    ok: true,
    scene: { ...scene, sportsAreas: next },
    status: "Sports area target Ēm updated. / 已更新運動場區目標平均照度。",
  };
}

export function sportsAreaAsCalcRoom(area: OfficialSportsArea, heightM = 8): RoomV2 {
  return {
    id: area.id,
    storeyId: area.storeyId,
    name: area.name,
    polygon: area.polygon,
    heightM,
    workplaneHeightM: 0,
    reflectance: { floor: 0.2, ceiling: 0.5, walls: 0.3 },
    calc: {
      gridSpacing: SPORTS_AREA_DEFAULT_GRID_SPACING_M,
      interreflection: false,
      bounces: 0,
      computeUgr: false,
      maintenanceFactor: 0.8,
    },
  };
}

/** Stored sports-area result (direct horizontal illuminance, design assist). */
export type SportsAreaResult = {
  id: string;
  storeyId: string;
  sportsAreaId: string;
  name: string;
  polygon: Vec2[];
  grid: {
    originX: number;
    originY: number;
    spacing: number;
    nx: number;
    ny: number;
    z: number;
    lux: number[];
  };
  summary: { eave: number; emin: number; emax: number; uo: number };
  targetEmLx: number;
  assistPass: boolean;
  /** Honest label: design assist, not a certified sports standard. */
  label: string;
};

export const SPORTS_AREA_ASSIST_LABEL =
  "Sports lighting design assist (direct E only) — not a certified sports-standard result. / 運動照明設計輔助（僅直接照度）— 非認證運動場標準結果。";

export async function calculateStoreySportsAreas(input: {
  storeyId: string;
  sportsAreas: OfficialSportsArea[];
  instances: ProjectSceneV2["instances"];
  photometry: Record<string, PhotometricData>;
  wattsById?: Record<string, number | null | undefined>;
  dimByInstanceId?: Record<string, number> | null;
  runSolver: (opts: ReturnType<typeof roomToCalcOptions>) => CalcResults | Promise<CalcResults>;
}): Promise<SportsAreaResult[]> {
  const { storeyId, sportsAreas, instances, photometry, wattsById, dimByInstanceId, runSolver } =
    input;
  const out: SportsAreaResult[] = [];
  const areas = sportsAreas.filter((a) => a.storeyId === storeyId);
  const storeyInst = instances.filter((i) => i.storeyId === storeyId);
  for (const area of areas) {
    const room = sportsAreaAsCalcRoom(area);
    const mapped = storeyInst.map((i) => ({ ...i, roomId: area.id }));
    const opts = roomToCalcOptions(
      room,
      mapped,
      photometry,
      wattsById ?? {},
      undefined,
      null,
      dimByInstanceId
    );
    opts.interreflection = false;
    opts.bounces = 0;
    opts.computeUgr = false;
    let calc = await runSolver(opts);
    calc = clipResultsToPolygon(room, calc, opts.luminaires);
    const target = area.targetEmLx ?? SPORTS_AREA_DEFAULT_TARGET_EM;
    const eave = calc.summary?.eave ?? 0;
    const emin = calc.summary?.emin ?? 0;
    const emax = calc.summary?.emax ?? 0;
    const uo = calc.summary?.uo ?? (eave > 0 ? emin / eave : 0);
    out.push({
      id: `sports-${area.id}`,
      storeyId: area.storeyId,
      sportsAreaId: area.id,
      name: area.name,
      polygon: area.polygon.map((p) => ({ x: p.x, y: p.y })),
      grid: {
        originX: calc.grid.originX,
        originY: calc.grid.originY,
        spacing: calc.grid.spacing,
        nx: calc.grid.nx,
        ny: calc.grid.ny,
        z: calc.grid.z,
        lux: calc.grid.lux.slice(),
      },
      summary: { eave, emin, emax, uo },
      targetEmLx: target,
      assistPass: eave >= target,
      label: SPORTS_AREA_ASSIST_LABEL,
    });
  }
  return out;
}

export async function calculateSceneStoreySportsAreas(
  scene: ProjectSceneV2,
  storeyId: string,
  photometry: Record<string, PhotometricData>,
  wattsById: Record<string, number | null | undefined>,
  runSolver: (opts: ReturnType<typeof roomToCalcOptions>) => CalcResults | Promise<CalcResults>
): Promise<SportsAreaResult[]> {
  return calculateStoreySportsAreas({
    storeyId,
    sportsAreas: officialSportsAreasOf(scene),
    instances: scene.instances,
    photometry,
    wattsById,
    dimByInstanceId: officialSceneDimByInstanceId(scene),
    runSolver,
  });
}
