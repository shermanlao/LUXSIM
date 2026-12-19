/**
 * Display-only imported 3D models (OBJ) placed in rooms.
 *
 * These models are drawn in Top, 3D, Front, and Side so the user can see them,
 * and they are saved in the project. They are NOT used by the lighting
 * calculation: they do not block light and do not reflect light. Furniture
 * boxes remain the only placed objects that affect calculation.
 *
 * The OBJ mesh is stored in its source file coordinates. Up axis and file unit
 * are stored per model, so changing them re-orients / resizes the same mesh.
 * Scene lengths are metres; the editor types millimetres.
 */
import { pointInPolygon } from "./geometry";
import type { ProjectSceneV2, RoomV2, Vec2 } from "./types";

export type OfficialDisplayModelUpAxis = "y" | "z";
export type OfficialDisplayModelUnit = "mm" | "cm" | "m";

export interface OfficialDisplayModelMesh {
  /** Flat source coordinates [x0, y0, z0, x1, y1, z1, ...] in file units. */
  positions: number[];
  /** Triangle vertex indices into positions (3 per triangle). */
  indices: number[];
}

export interface OfficialDisplayModel {
  id: string;
  storeyId: string;
  roomId: string;
  name: string;
  fileName: string;
  /** Plan centre of the model footprint, metres. */
  center: Vec2;
  /** Height of the model's lowest point above the finished floor, millimetres stored as metres. */
  baseHeightM: number;
  /** Plan rotation in degrees, clockwise (same sense as furniture rotationDeg). Normalised to [0, 360). */
  rotationDeg: number;
  /** Uniform scale factor applied after the file unit. Default 1. */
  scale: number;
  /** Which source axis points up. Default "y" (common for OBJ). */
  upAxis: OfficialDisplayModelUpAxis;
  /** Unit of the source file coordinates. */
  unit: OfficialDisplayModelUnit;
  mesh: OfficialDisplayModelMesh;
}

export const OFFICIAL_DISPLAY_MODEL_MAX_TRIANGLES = 30000;
export const OFFICIAL_DISPLAY_MODEL_MAX_FILE_CHARS = 12_000_000;
export const OFFICIAL_DISPLAY_MODEL_MIN_SCALE = 0.001;
export const OFFICIAL_DISPLAY_MODEL_MAX_SCALE = 1000;
export const OFFICIAL_DISPLAY_MODEL_MAX_BASE_M = 50;

export const DISPLAY_MODEL_ONLY_NOTE =
  "Display only: imported 3D models are shown in the views and saved in the project, but they do not affect the lighting calculation. / 僅供顯示：匯入的 3D 模型會在各視圖顯示並隨專案儲存，但不影響照明計算。";
export const PLACE_DISPLAY_MODEL_HINT_STATUS =
  "Click inside a room on Top to place the imported 3D model (display only, not used in calculation). Esc cancels. / 在俯視圖房間內點一下以放置匯入的 3D 模型（僅供顯示，不用於計算）。Esc 取消。";
export const DISPLAY_MODEL_PLACED_STATUS =
  "3D model placed (display only, not used in calculation). / 已放置 3D 模型（僅供顯示，不用於計算）。";
export const DISPLAY_MODEL_DELETED_STATUS = "3D model deleted. / 已刪除 3D 模型。";
export const DISPLAY_MODEL_REFUSE_ROOM_STATUS =
  "The 3D model centre must sit inside a room. / 3D 模型的中心必須在房間內。";
export const DISPLAY_MODEL_REFUSE_MISSING_STATUS =
  "3D model refused: the model is missing. / 3D 模型被拒絕：模型不存在。";
export const DISPLAY_MODEL_REFUSE_VALUE_STATUS =
  "3D model refused: the value is not valid. / 3D 模型被拒絕：數值無效。";

export const OFFICIAL_DISPLAY_MODEL_UNIT_TO_M: Record<OfficialDisplayModelUnit, number> = {
  mm: 0.001,
  cm: 0.01,
  m: 1,
};

export type OfficialObjParseResult =
  | { ok: true; mesh: OfficialDisplayModelMesh; triangleCount: number; vertexCount: number }
  | { ok: false; reason: "empty" | "no-faces" | "too-large" | "invalid" ; status: string };

function parseFaceIndex(token: string, vertexCount: number): number | null {
  const head = token.split("/")[0];
  if (!head) return null;
  const n = Number(head);
  if (!Number.isInteger(n) || n === 0) return null;
  const idx = n > 0 ? n - 1 : vertexCount + n;
  if (idx < 0 || idx >= vertexCount) return null;
  return idx;
}

/** Parse Wavefront OBJ text into triangles (polygon faces are fan-triangulated). */
export function parseOfficialObjMesh(text: string): OfficialObjParseResult {
  if (typeof text !== "string" || !text.trim()) {
    return { ok: false, reason: "empty", status: "The OBJ file is empty. / OBJ 檔案是空的。" };
  }
  if (text.length > OFFICIAL_DISPLAY_MODEL_MAX_FILE_CHARS) {
    return {
      ok: false,
      reason: "too-large",
      status: "The OBJ file is too large to import. / OBJ 檔案太大，無法匯入。",
    };
  }
  const positions: number[] = [];
  const indices: number[] = [];
  const lines = text.split(/\r\n|\r|\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const parts = line.split(/\s+/);
    const tag = parts[0];
    if (tag === "v") {
      const x = Number(parts[1]);
      const y = Number(parts[2]);
      const z = Number(parts[3]);
      if (![x, y, z].every(Number.isFinite)) {
        return { ok: false, reason: "invalid", status: "The OBJ file has an invalid vertex. / OBJ 檔案有無效的頂點。" };
      }
      positions.push(x, y, z);
    } else if (tag === "f") {
      const vertexCount = positions.length / 3;
      const face: number[] = [];
      for (let i = 1; i < parts.length; i++) {
        const idx = parseFaceIndex(parts[i]!, vertexCount);
        if (idx == null) {
          return { ok: false, reason: "invalid", status: "The OBJ file has an invalid face. / OBJ 檔案有無效的面。" };
        }
        face.push(idx);
      }
      if (face.length < 3) continue;
      for (let i = 1; i + 1 < face.length; i++) {
        indices.push(face[0]!, face[i]!, face[i + 1]!);
        if (indices.length / 3 > OFFICIAL_DISPLAY_MODEL_MAX_TRIANGLES) {
          return {
            ok: false,
            reason: "too-large",
            status: `The OBJ model has more than ${OFFICIAL_DISPLAY_MODEL_MAX_TRIANGLES} triangles. Simplify it before importing. / OBJ 模型超過 ${OFFICIAL_DISPLAY_MODEL_MAX_TRIANGLES} 個三角形，請先簡化再匯入。`,
          };
        }
      }
    }
  }
  if (!positions.length || !indices.length) {
    return {
      ok: false,
      reason: "no-faces",
      status: "No mesh faces were found in the OBJ file. / OBJ 檔案中找不到網格面。",
    };
  }
  return {
    ok: true,
    mesh: { positions, indices },
    triangleCount: indices.length / 3,
    vertexCount: positions.length / 3,
  };
}

/** Guess the file unit from the largest mesh extent: big numbers are usually millimetres or centimetres. */
export function guessOfficialDisplayModelUnit(mesh: OfficialDisplayModelMesh): OfficialDisplayModelUnit {
  let maxSpan = 0;
  for (let axis = 0; axis < 3; axis++) {
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = axis; i < mesh.positions.length; i += 3) {
      const v = mesh.positions[i]!;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    if (Number.isFinite(lo) && Number.isFinite(hi)) maxSpan = Math.max(maxSpan, hi - lo);
  }
  if (maxSpan > 500) return "mm";
  if (maxSpan > 50) return "cm";
  return "m";
}

export function officialDisplayModelsOf(scene: ProjectSceneV2): OfficialDisplayModel[] {
  return Array.isArray(scene.displayModels) ? scene.displayModels : [];
}

export function officialDisplayModelsOnStorey(scene: ProjectSceneV2, storeyId: string): OfficialDisplayModel[] {
  return officialDisplayModelsOf(scene).filter((m) => m.storeyId === storeyId);
}

export function officialNormalizeDisplayModelRotationDeg(raw: unknown): number {
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n)) return 0;
  const r = ((n % 360) + 360) % 360;
  return r === 360 ? 0 : r;
}

export function officialDisplayModelUnitOf(raw: unknown): OfficialDisplayModelUnit {
  return raw === "mm" || raw === "cm" || raw === "m" ? raw : "m";
}

export function officialDisplayModelUpAxisOf(raw: unknown): OfficialDisplayModelUpAxis {
  return raw === "z" ? "z" : "y";
}

function clampScale(raw: unknown, fallback: number): number {
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(OFFICIAL_DISPLAY_MODEL_MAX_SCALE, Math.max(OFFICIAL_DISPLAY_MODEL_MIN_SCALE, n));
}

export type LocalPoint3 = { x: number; y: number; z: number };

/**
 * Mesh vertices in model-local metres: plan x / y relative to the footprint
 * centre, z = height above the model's lowest point.
 */
export function officialDisplayModelLocalVertices(model: OfficialDisplayModel): LocalPoint3[] {
  const k = OFFICIAL_DISPLAY_MODEL_UNIT_TO_M[model.unit] * model.scale;
  const p = model.mesh.positions;
  const raw: LocalPoint3[] = [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  for (let i = 0; i + 2 < p.length; i += 3) {
    const sx = p[i]!;
    const sy = p[i + 1]!;
    const sz = p[i + 2]!;
    // Y-up source: plan y = -z so the model is not mirrored when stood up.
    const v =
      model.upAxis === "z"
        ? { x: sx * k, y: sy * k, z: sz * k }
        : { x: sx * k, y: -sz * k, z: sy * k };
    raw.push(v);
    if (v.x < minX) minX = v.x;
    if (v.x > maxX) maxX = v.x;
    if (v.y < minY) minY = v.y;
    if (v.y > maxY) maxY = v.y;
    if (v.z < minZ) minZ = v.z;
  }
  if (!raw.length) return [];
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  return raw.map((v) => ({ x: v.x - cx, y: v.y - cy, z: v.z - minZ }));
}

export type OfficialDisplayModelWorld = {
  /** Plan vertices, metres. */
  plan: Vec2[];
  /** Vertex heights above the finished floor, metres. */
  z: number[];
  indices: number[];
};

export function officialDisplayModelWorld(model: OfficialDisplayModel): OfficialDisplayModelWorld {
  const local = officialDisplayModelLocalVertices(model);
  const rad = (officialNormalizeDisplayModelRotationDeg(model.rotationDeg) * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const plan: Vec2[] = [];
  const z: number[] = [];
  for (const v of local) {
    plan.push({
      x: model.center.x + v.x * c + v.y * s,
      y: model.center.y - v.x * s + v.y * c,
    });
    z.push(model.baseHeightM + v.z);
  }
  return { plan, z, indices: model.mesh.indices };
}

export function officialDisplayModelSizeM(model: OfficialDisplayModel): { widthM: number; depthM: number; heightM: number } {
  const local = officialDisplayModelLocalVertices(model);
  if (!local.length) return { widthM: 0, depthM: 0, heightM: 0 };
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const v of local) {
    minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x);
    minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y);
    maxZ = Math.max(maxZ, v.z);
  }
  return { widthM: maxX - minX, depthM: maxY - minY, heightM: maxZ };
}

/** Unique triangle edges as index pairs. */
export function officialMeshEdges(indices: number[]): [number, number][] {
  const seen = new Set<string>();
  const out: [number, number][] = [];
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const tri = [indices[i]!, indices[i + 1]!, indices[i + 2]!];
    for (let e = 0; e < 3; e++) {
      const a = tri[e]!;
      const b = tri[(e + 1) % 3]!;
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push([a, b]);
    }
  }
  return out;
}

/** 2D convex hull (monotone chain), used for the Top plan outline. */
export function officialPlanConvexHull(points: Vec2[]): Vec2[] {
  const pts = points
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
    .slice()
    .sort((a, b) => a.x - b.x || a.y - b.y);
  if (pts.length <= 2) return pts;
  const cross = (o: Vec2, a: Vec2, b: Vec2) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: Vec2[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Vec2[] = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i]!;
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 0) upper.pop();
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

/**
 * Maximum number of unique projected plan edges drawn as plan detail for one
 * imported 3D model in the CAD DXF / DWG export and the Full PDF Lighting
 * Plan. A model with more unique projected edges than this is drawn as its
 * plan outline (convex hull) only, to keep the exported file size reasonable.
 */
export const OFFICIAL_DISPLAY_MODEL_PLAN_DETAIL_MAX_EDGES = 20000;

/** Plan positions closer than this (metres, 0.1 mm) are treated as the same point. */
const PLAN_DETAIL_TOLERANCE_M = 1e-4;

export type OfficialDisplayModelPlanEdge = { a: Vec2; b: Vec2 };

export type OfficialDisplayModelPlanDetail = {
  /** Unique projected triangle edges that are not degenerate and not on the outline. */
  edges: OfficialDisplayModelPlanEdge[];
  /** Unique non-degenerate projected triangle edges before the threshold check. */
  edgeCount: number;
  /** True when edgeCount exceeds the threshold, so only the outline is drawn (edges is empty). */
  outlineOnly: boolean;
};

/**
 * Plan detail of a display-only imported 3D model: the stored mesh triangles
 * projected onto the plan, using the same world transform as the plan outline
 * (file unit, scale, up axis, plan rotation, and placement centre).
 *
 * Shared triangle edges are drawn once, and edges that project onto the same
 * plan segment (for example a vertical edge seen from above, or the top and
 * bottom of a wall) are merged. Edges that run along the convex-hull outline
 * are left out because the outline is drawn already. When there are more than
 * OFFICIAL_DISPLAY_MODEL_PLAN_DETAIL_MAX_EDGES unique edges, outlineOnly is
 * true and no detail edges are returned. Display only: not used by calculation.
 */
export function officialDisplayModelPlanDetailEdges(
  model: OfficialDisplayModel,
  world: OfficialDisplayModelWorld = officialDisplayModelWorld(model),
  hull: Vec2[] = officialPlanConvexHull(world.plan)
): OfficialDisplayModelPlanDetail {
  const tol = PLAN_DETAIL_TOLERANCE_M;
  const plan = world.plan;
  const indices = world.indices;
  const keyOf = (p: Vec2) => `${Math.round(p.x / tol)},${Math.round(p.y / tol)}`;
  const seenIndex = new Set<string>();
  const seenGeom = new Set<string>();
  const edges: OfficialDisplayModelPlanEdge[] = [];
  let overLimit = false;

  const onOutline = (a: Vec2, b: Vec2): boolean => {
    if (hull.length < 2) return false;
    for (let i = 0; i < hull.length; i++) {
      const h0 = hull[i]!;
      const h1 = hull[(i + 1) % hull.length]!;
      const dx = h1.x - h0.x;
      const dy = h1.y - h0.y;
      const len = Math.hypot(dx, dy);
      if (len < tol) continue;
      const dist = (p: Vec2) => Math.abs(dx * (p.y - h0.y) - dy * (p.x - h0.x)) / len;
      if (dist(a) > tol || dist(b) > tol) continue;
      const ta = ((a.x - h0.x) * dx + (a.y - h0.y) * dy) / (len * len);
      const tb = ((b.x - h0.x) * dx + (b.y - h0.y) * dy) / (len * len);
      const lo = Math.min(ta, tb);
      const hi = Math.max(ta, tb);
      if (lo >= -tol / len && hi <= 1 + tol / len) return true;
    }
    return false;
  };

  for (let i = 0; i + 2 < indices.length; i += 3) {
    const tri = [indices[i]!, indices[i + 1]!, indices[i + 2]!];
    for (let e = 0; e < 3; e++) {
      const ia = tri[e]!;
      const ib = tri[(e + 1) % 3]!;
      const ikey = ia < ib ? `${ia}_${ib}` : `${ib}_${ia}`;
      if (seenIndex.has(ikey)) continue;
      seenIndex.add(ikey);
      const a = plan[ia];
      const b = plan[ib];
      if (!a || !b) continue;
      if (!Number.isFinite(a.x) || !Number.isFinite(a.y) || !Number.isFinite(b.x) || !Number.isFinite(b.y)) continue;
      if (Math.hypot(b.x - a.x, b.y - a.y) < tol) continue; // projects to a point (vertical edge)
      const ka = keyOf(a);
      const kb = keyOf(b);
      const gkey = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      if (seenGeom.has(gkey)) continue;
      seenGeom.add(gkey);
      if (onOutline(a, b)) continue;
      edges.push({ a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y } });
      if (edges.length > OFFICIAL_DISPLAY_MODEL_PLAN_DETAIL_MAX_EDGES) {
        overLimit = true;
        break;
      }
    }
    if (overLimit) break;
  }
  if (overLimit) return { edges: [], edgeCount: edges.length, outlineOnly: true };
  return { edges, edgeCount: edges.length, outlineOnly: false };
}

function pickRoomAtPoint(scene: ProjectSceneV2, storeyId: string, point: Vec2, preferRoomId?: string | null): RoomV2 | null {
  const rooms = scene.rooms.filter((r) => r.storeyId === storeyId);
  if (preferRoomId) {
    const preferred = rooms.find((r) => r.id === preferRoomId);
    if (preferred && pointInPolygon(point, preferred.polygon)) return preferred;
  }
  for (const room of rooms) {
    if (pointInPolygon(point, room.polygon)) return room;
  }
  return null;
}

function nextDisplayModelName(scene: ProjectSceneV2, fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, "").trim();
  if (base) return base;
  return `3D model ${officialDisplayModelsOf(scene).length + 1} / 3D 模型 ${officialDisplayModelsOf(scene).length + 1}`;
}

export type OfficialDisplayModelResult =
  | { ok: true; scene: ProjectSceneV2; model: OfficialDisplayModel; status: string }
  | { ok: false; scene: ProjectSceneV2; status: string };

export function officialPlaceDisplayModelAt(
  scene: ProjectSceneV2,
  input: {
    id: string;
    storeyId: string;
    point: Vec2;
    preferRoomId?: string | null;
    fileName: string;
    mesh: OfficialDisplayModelMesh;
    upAxis?: OfficialDisplayModelUpAxis;
    unit?: OfficialDisplayModelUnit;
  }
): OfficialDisplayModelResult {
  const room = pickRoomAtPoint(scene, input.storeyId, input.point, input.preferRoomId);
  if (!room) return { ok: false, scene, status: DISPLAY_MODEL_REFUSE_ROOM_STATUS };
  const model: OfficialDisplayModel = {
    id: input.id,
    storeyId: input.storeyId,
    roomId: room.id,
    name: nextDisplayModelName(scene, input.fileName),
    fileName: input.fileName,
    center: { x: input.point.x, y: input.point.y },
    baseHeightM: 0,
    rotationDeg: 0,
    scale: 1,
    upAxis: officialDisplayModelUpAxisOf(input.upAxis ?? "y"),
    unit: input.unit ? officialDisplayModelUnitOf(input.unit) : guessOfficialDisplayModelUnit(input.mesh),
    mesh: input.mesh,
  };
  return {
    ok: true,
    scene: {
      ...scene,
      displayModels: [...officialDisplayModelsOf(scene), model],
      ui: { ...scene.ui, activeRoomId: room.id },
    },
    model,
    status: DISPLAY_MODEL_PLACED_STATUS,
  };
}

export type OfficialDisplayModelPatch = Partial<
  Pick<OfficialDisplayModel, "name" | "center" | "baseHeightM" | "rotationDeg" | "scale" | "upAxis" | "unit">
>;

export function officialUpdateDisplayModel(
  scene: ProjectSceneV2,
  modelId: string,
  patch: OfficialDisplayModelPatch
): OfficialDisplayModelResult {
  const list = officialDisplayModelsOf(scene);
  const idx = list.findIndex((m) => m.id === modelId);
  if (idx < 0) return { ok: false, scene, status: DISPLAY_MODEL_REFUSE_MISSING_STATUS };
  const prev = list[idx]!;
  const center = patch.center ? { x: patch.center.x, y: patch.center.y } : { ...prev.center };
  if (!Number.isFinite(center.x) || !Number.isFinite(center.y)) {
    return { ok: false, scene, status: DISPLAY_MODEL_REFUSE_VALUE_STATUS };
  }
  let roomId = prev.roomId;
  if (patch.center) {
    const room = pickRoomAtPoint(scene, prev.storeyId, center, prev.roomId);
    if (!room) return { ok: false, scene, status: DISPLAY_MODEL_REFUSE_ROOM_STATUS };
    roomId = room.id;
  }
  let baseHeightM = prev.baseHeightM;
  if (patch.baseHeightM !== undefined) {
    if (!Number.isFinite(patch.baseHeightM) || patch.baseHeightM < 0 || patch.baseHeightM > OFFICIAL_DISPLAY_MODEL_MAX_BASE_M) {
      return { ok: false, scene, status: DISPLAY_MODEL_REFUSE_VALUE_STATUS };
    }
    baseHeightM = patch.baseHeightM;
  }
  let scale = prev.scale;
  if (patch.scale !== undefined) {
    if (!Number.isFinite(patch.scale) || patch.scale < OFFICIAL_DISPLAY_MODEL_MIN_SCALE || patch.scale > OFFICIAL_DISPLAY_MODEL_MAX_SCALE) {
      return { ok: false, scene, status: DISPLAY_MODEL_REFUSE_VALUE_STATUS };
    }
    scale = patch.scale;
  }
  const next: OfficialDisplayModel = {
    ...prev,
    roomId,
    center,
    baseHeightM,
    scale,
    name: patch.name !== undefined ? String(patch.name).trim() || prev.name : prev.name,
    rotationDeg:
      patch.rotationDeg !== undefined
        ? officialNormalizeDisplayModelRotationDeg(patch.rotationDeg)
        : prev.rotationDeg,
    upAxis: patch.upAxis !== undefined ? officialDisplayModelUpAxisOf(patch.upAxis) : prev.upAxis,
    unit: patch.unit !== undefined ? officialDisplayModelUnitOf(patch.unit) : prev.unit,
  };
  const models = list.slice();
  models[idx] = next;
  return { ok: true, scene: { ...scene, displayModels: models }, model: next, status: "" };
}

export function officialDeleteDisplayModel(
  scene: ProjectSceneV2,
  modelId: string
): { scene: ProjectSceneV2; status: string; deleted: boolean } {
  const list = officialDisplayModelsOf(scene);
  const next = list.filter((m) => m.id !== modelId);
  if (next.length === list.length) return { scene, status: DISPLAY_MODEL_DELETED_STATUS, deleted: false };
  return { scene: { ...scene, displayModels: next }, status: DISPLAY_MODEL_DELETED_STATUS, deleted: true };
}

export function officialValidDisplayModelMesh(raw: unknown): OfficialDisplayModelMesh | null {
  if (!raw || typeof raw !== "object") return null;
  const m = raw as Partial<OfficialDisplayModelMesh>;
  if (!Array.isArray(m.positions) || !Array.isArray(m.indices)) return null;
  if (m.positions.length < 9 || m.positions.length % 3 !== 0) return null;
  if (m.indices.length < 3 || m.indices.length % 3 !== 0) return null;
  if (m.indices.length / 3 > OFFICIAL_DISPLAY_MODEL_MAX_TRIANGLES) return null;
  const positions: number[] = [];
  for (const v of m.positions) {
    if (typeof v !== "number" || !Number.isFinite(v)) return null;
    positions.push(v);
  }
  const vertexCount = positions.length / 3;
  const indices: number[] = [];
  for (const v of m.indices) {
    if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v >= vertexCount) return null;
    indices.push(v);
  }
  return { positions, indices };
}

/** Load-time normalisation: drop models whose room / storey is gone or whose mesh is invalid. */
export function officialNormalizeDisplayModels(raw: unknown, scene: ProjectSceneV2): OfficialDisplayModel[] {
  if (!Array.isArray(raw)) return [];
  const out: OfficialDisplayModel[] = [];
  const used = new Set<string>();
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const rec = row as Partial<OfficialDisplayModel> & { center?: Partial<Vec2> };
    const id = typeof rec.id === "string" ? rec.id.trim() : "";
    if (!id || used.has(id)) continue;
    const mesh = officialValidDisplayModelMesh(rec.mesh);
    if (!mesh) continue;
    const cx = Number(rec.center?.x);
    const cy = Number(rec.center?.y);
    if (!Number.isFinite(cx) || !Number.isFinite(cy)) continue;
    const storeyId = typeof rec.storeyId === "string" ? rec.storeyId : "";
    const room = pickRoomAtPoint(scene, storeyId, { x: cx, y: cy }, typeof rec.roomId === "string" ? rec.roomId : null);
    if (!room || !scene.storeys.some((s) => s.id === storeyId)) continue;
    const base = Number(rec.baseHeightM);
    used.add(id);
    out.push({
      id,
      storeyId,
      roomId: room.id,
      name: typeof rec.name === "string" && rec.name.trim() ? rec.name.trim() : `3D model ${out.length + 1}`,
      fileName: typeof rec.fileName === "string" ? rec.fileName : "",
      center: { x: cx, y: cy },
      baseHeightM: Number.isFinite(base) && base >= 0 && base <= OFFICIAL_DISPLAY_MODEL_MAX_BASE_M ? base : 0,
      rotationDeg: officialNormalizeDisplayModelRotationDeg(rec.rotationDeg),
      scale: clampScale(rec.scale, 1),
      upAxis: officialDisplayModelUpAxisOf(rec.upAxis),
      unit: officialDisplayModelUnitOf(rec.unit),
      mesh,
    });
  }
  return out;
}
