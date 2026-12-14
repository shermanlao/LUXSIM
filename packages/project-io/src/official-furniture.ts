/**
 * Official furniture / objects in a room (simple boxes).
 * Simple box objects. Direct light is blocked by the box; when interreflection is
 * on, the top face also participates with its material reflectance ρ.
 * Lengths are metres in the scene; the editor types millimetres.
 */
import { pointInPolygon } from "./geometry";
import type { DirectOccluder } from "../../solver/src/types";
import type { OfficialFurniture, OfficialFurnitureKind, ProjectSceneV2, RoomV2, Vec2 } from "./types";

export const OFFICIAL_FURNITURE_KINDS = ["box", "table", "chair", "cabinet"] as const;

export const OFFICIAL_DEFAULT_FURNITURE_REFLECTANCE = 0.5;
export const OFFICIAL_MIN_FURNITURE_SIZE_M = 0.05;
export const OFFICIAL_MAX_FURNITURE_SIZE_M = 20;
export const OFFICIAL_MIN_FURNITURE_REFLECTANCE = 0;
export const OFFICIAL_MAX_FURNITURE_REFLECTANCE = 1;

/** Sensible box defaults (metres) for the built-in kinds. */
export const OFFICIAL_FURNITURE_KIND_DEFAULTS: Record<
  OfficialFurnitureKind,
  { widthM: number; depthM: number; heightM: number; reflectance: number }
> = {
  box: { widthM: 1.0, depthM: 1.0, heightM: 1.0, reflectance: 0.5 },
  table: { widthM: 1.4, depthM: 0.8, heightM: 0.75, reflectance: 0.5 },
  chair: { widthM: 0.45, depthM: 0.45, heightM: 0.9, reflectance: 0.4 },
  cabinet: { widthM: 0.9, depthM: 0.4, heightM: 1.8, reflectance: 0.45 },
};

export const ADD_FURNITURE_HINT_STATUS =
  "Click inside a room to place furniture. / 請在房間內點一下以放置家具。";
export const FURNITURE_ADDED_STATUS = "Furniture added. / 已加入家具。";
export const FURNITURE_DELETED_STATUS = "Furniture deleted. / 已刪除家具。";
export const FURNITURE_RENAMED_STATUS = "Furniture renamed. / 已重新命名家具。";
export const FURNITURE_REFUSE_ROOM_STATUS =
  "Furniture must sit inside a room. / 家具必須放在房間內。";
export const FURNITURE_REFUSE_SIZE_STATUS = "Furniture size is not valid. / 家具尺寸無效。";
export const FURNITURE_REFUSE_FIT_STATUS =
  "This furniture does not fit inside the room. / 此家具無法放進房間內。";
export const FURNITURE_REFUSE_EMPTY_NAME_STATUS =
  "Furniture refused: enter a name. / 家具被拒絕：請輸入名稱。";
export const FURNITURE_REFUSE_MISSING_STATUS =
  "Furniture refused: the storey, room, or object is missing. / 家具被拒絕：樓層、房間或物件不存在。";

export type OfficialFurnitureRefuseReason =
  | "room"
  | "size"
  | "fit"
  | "empty-name"
  | "missing";

export type OfficialAddFurnitureInput = {
  id: string;
  storeyId: string;
  point: Vec2;
  preferRoomId?: string | null;
  kind?: OfficialFurnitureKind;
  name?: string;
  widthM?: number;
  depthM?: number;
  heightM?: number;
  rotationDeg?: number;
  reflectance?: number;
};

export type OfficialAddFurnitureResult =
  | { ok: true; scene: ProjectSceneV2; furniture: OfficialFurniture; status: string }
  | {
      ok: false;
      scene: ProjectSceneV2;
      status: string;
      reason: OfficialFurnitureRefuseReason;
    };

function asFiniteNumber(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string" && raw.trim()) {
    const n = Number(raw);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

export function officialNormalizeFurnitureRotationDeg(raw: unknown): number {
  const n = asFiniteNumber(raw);
  if (n == null) return 0;
  let d = n % 360;
  if (d < 0) d += 360;
  return d;
}

export function clampFurnitureReflectance(raw: unknown): number {
  const n = asFiniteNumber(raw);
  if (n == null) return OFFICIAL_DEFAULT_FURNITURE_REFLECTANCE;
  return Math.min(
    OFFICIAL_MAX_FURNITURE_REFLECTANCE,
    Math.max(OFFICIAL_MIN_FURNITURE_REFLECTANCE, n)
  );
}

export function clampFurnitureSizeM(raw: unknown, fallback: number): number {
  const n = asFiniteNumber(raw);
  if (n == null || n < OFFICIAL_MIN_FURNITURE_SIZE_M) return fallback;
  return Math.min(OFFICIAL_MAX_FURNITURE_SIZE_M, n);
}

export function officialFurnitureKindOf(raw: unknown): OfficialFurnitureKind {
  if (raw === "table" || raw === "chair" || raw === "cabinet" || raw === "box") return raw;
  return "box";
}

export function officialFurnitureKindLabel(kind: OfficialFurnitureKind): string {
  switch (kind) {
    case "table":
      return "Table / 桌子";
    case "chair":
      return "Chair / 椅子";
    case "cabinet":
      return "Cabinet / 櫃";
    default:
      return "Box / 方塊";
  }
}

export function officialDefaultFurnitureName(
  kind: OfficialFurnitureKind,
  index1Based: number
): string {
  const n = Math.max(1, Math.floor(index1Based));
  switch (kind) {
    case "table":
      return `Table ${n} / 桌子 ${n}`;
    case "chair":
      return `Chair ${n} / 椅子 ${n}`;
    case "cabinet":
      return `Cabinet ${n} / 櫃 ${n}`;
    default:
      return `Box ${n} / 方塊 ${n}`;
  }
}

export function officialFurnitureOf(scene: ProjectSceneV2): OfficialFurniture[] {
  return Array.isArray(scene.furniture) ? scene.furniture : [];
}

export function officialFurnitureOnStorey(
  scene: ProjectSceneV2,
  storeyId: string
): OfficialFurniture[] {
  return officialFurnitureOf(scene).filter((f) => f.storeyId === storeyId);
}

export function officialFurnitureForRoom(
  scene: ProjectSceneV2,
  roomId: string
): OfficialFurniture[] {
  return officialFurnitureOf(scene).filter((f) => f.roomId === roomId);
}

export function officialNextFurnitureName(
  scene: ProjectSceneV2,
  storeyId: string,
  kind: OfficialFurnitureKind
): string {
  const existing = officialFurnitureOnStorey(scene, storeyId);
  let n = existing.filter((f) => f.kind === kind).length + 1;
  const used = new Set(existing.map((f) => f.name));
  while (used.has(officialDefaultFurnitureName(kind, n))) n += 1;
  return officialDefaultFurnitureName(kind, n);
}

export function officialFurnitureRefuseStatus(reason: OfficialFurnitureRefuseReason): string {
  switch (reason) {
    case "room":
      return FURNITURE_REFUSE_ROOM_STATUS;
    case "size":
      return FURNITURE_REFUSE_SIZE_STATUS;
    case "fit":
      return FURNITURE_REFUSE_FIT_STATUS;
    case "empty-name":
      return FURNITURE_REFUSE_EMPTY_NAME_STATUS;
    default:
      return FURNITURE_REFUSE_MISSING_STATUS;
  }
}

/**
 * Plan corners of the furniture footprint after rotation.
 * rotationDeg: 0° = local +Y toward plan +Y, clockwise (same sense as fixtures).
 * At 0°, width is along plan X and depth along plan Y.
 */
export function officialFurniturePlanCorners(furniture: OfficialFurniture): Vec2[] {
  const hw = furniture.widthM / 2;
  const hd = furniture.depthM / 2;
  const local: Vec2[] = [
    { x: -hw, y: -hd },
    { x: hw, y: -hd },
    { x: hw, y: hd },
    { x: -hw, y: hd },
  ];
  const rad = (officialNormalizeFurnitureRotationDeg(furniture.rotationDeg) * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  // Clockwise: x' = x cosθ + y sinθ, y' = -x sinθ + y cosθ
  return local.map((p) => ({
    x: furniture.center.x + p.x * c + p.y * s,
    y: furniture.center.y - p.x * s + p.y * c,
  }));
}

export function officialFurniturePlanRect(furniture: OfficialFurniture): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  const corners = officialFurniturePlanCorners(furniture);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of corners) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return { minX, minY, maxX, maxY };
}

function pickRoomAtPoint(
  scene: ProjectSceneV2,
  storeyId: string,
  point: Vec2,
  preferRoomId?: string | null
): RoomV2 | null {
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

function footprintInsideRoom(room: RoomV2, furniture: OfficialFurniture): boolean {
  if (!pointInPolygon(furniture.center, room.polygon)) return false;
  return officialFurniturePlanCorners(furniture).every((c) => pointInPolygon(c, room.polygon));
}

export function officialValidateFurniture(
  scene: ProjectSceneV2,
  furniture: OfficialFurniture
): OfficialFurnitureRefuseReason | null {
  if (!furniture.id || !furniture.storeyId || !furniture.roomId) return "missing";
  if (!furniture.name || !furniture.name.trim()) return "empty-name";
  if (
    !furniture.center ||
    !Number.isFinite(furniture.center.x) ||
    !Number.isFinite(furniture.center.y)
  ) {
    return "room";
  }
  const room = scene.rooms.find((r) => r.id === furniture.roomId);
  if (!room || room.storeyId !== furniture.storeyId) return "room";
  if (!scene.storeys.some((s) => s.id === furniture.storeyId)) return "missing";

  const widthOk =
    Number.isFinite(furniture.widthM) &&
    furniture.widthM >= OFFICIAL_MIN_FURNITURE_SIZE_M &&
    furniture.widthM <= OFFICIAL_MAX_FURNITURE_SIZE_M;
  const depthOk =
    Number.isFinite(furniture.depthM) &&
    furniture.depthM >= OFFICIAL_MIN_FURNITURE_SIZE_M &&
    furniture.depthM <= OFFICIAL_MAX_FURNITURE_SIZE_M;
  const heightOk =
    Number.isFinite(furniture.heightM) &&
    furniture.heightM >= OFFICIAL_MIN_FURNITURE_SIZE_M &&
    furniture.heightM <= OFFICIAL_MAX_FURNITURE_SIZE_M;
  if (!widthOk || !depthOk || !heightOk) return "size";
  if (!footprintInsideRoom(room, furniture)) return "fit";
  return null;
}

export function officialNormalizeFurniture(
  raw: unknown,
  scene: ProjectSceneV2
): OfficialFurniture[] {
  if (!Array.isArray(raw)) return [];
  const out: OfficialFurniture[] = [];
  const used = new Set<string>();
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const rec = row as Partial<OfficialFurniture> & { center?: Partial<Vec2> };
    const id = typeof rec.id === "string" ? rec.id.trim() : "";
    if (!id || used.has(id)) continue;
    const storeyId = typeof rec.storeyId === "string" ? rec.storeyId : "";
    const roomId = typeof rec.roomId === "string" ? rec.roomId : "";
    const cx = asFiniteNumber(rec.center?.x);
    const cy = asFiniteNumber(rec.center?.y);
    if (cx == null || cy == null) continue;
    const kind = officialFurnitureKindOf(rec.kind);
    const defaults = OFFICIAL_FURNITURE_KIND_DEFAULTS[kind];
    const name =
      typeof rec.name === "string" && rec.name.trim()
        ? rec.name.trim()
        : officialDefaultFurnitureName(kind, out.length + 1);
    const furniture: OfficialFurniture = {
      id,
      storeyId,
      roomId,
      name,
      kind,
      center: { x: cx, y: cy },
      widthM: clampFurnitureSizeM(rec.widthM, defaults.widthM),
      depthM: clampFurnitureSizeM(rec.depthM, defaults.depthM),
      heightM: clampFurnitureSizeM(rec.heightM, defaults.heightM),
      rotationDeg: officialNormalizeFurnitureRotationDeg(rec.rotationDeg),
      reflectance: clampFurnitureReflectance(rec.reflectance ?? defaults.reflectance),
    };
    if (officialValidateFurniture(scene, furniture) != null) continue;
    used.add(id);
    out.push(furniture);
  }
  return out;
}

export function officialAddFurnitureAt(
  scene: ProjectSceneV2,
  input: OfficialAddFurnitureInput
): OfficialAddFurnitureResult {
  const kind = officialFurnitureKindOf(input.kind ?? "box");
  const defaults = OFFICIAL_FURNITURE_KIND_DEFAULTS[kind];
  const room = pickRoomAtPoint(scene, input.storeyId, input.point, input.preferRoomId);
  if (!room) {
    return {
      ok: false,
      scene,
      status: officialFurnitureRefuseStatus("room"),
      reason: "room",
    };
  }
  const furniture: OfficialFurniture = {
    id: input.id,
    storeyId: input.storeyId,
    roomId: room.id,
    name: (input.name && input.name.trim()) || officialNextFurnitureName(scene, input.storeyId, kind),
    kind,
    center: { x: input.point.x, y: input.point.y },
    widthM: clampFurnitureSizeM(input.widthM, defaults.widthM),
    depthM: clampFurnitureSizeM(input.depthM, defaults.depthM),
    heightM: clampFurnitureSizeM(input.heightM, defaults.heightM),
    rotationDeg: officialNormalizeFurnitureRotationDeg(input.rotationDeg ?? 0),
    reflectance: clampFurnitureReflectance(input.reflectance ?? defaults.reflectance),
  };
  const reason = officialValidateFurniture(scene, furniture);
  if (reason) {
    return { ok: false, scene, status: officialFurnitureRefuseStatus(reason), reason };
  }
  const next: ProjectSceneV2 = {
    ...scene,
    furniture: [...officialFurnitureOf(scene), furniture],
    ui: { ...scene.ui, activeRoomId: room.id },
  };
  return { ok: true, scene: next, furniture, status: FURNITURE_ADDED_STATUS };
}

export function officialUpdateFurniture(
  scene: ProjectSceneV2,
  furnitureId: string,
  patch: Partial<
    Pick<
      OfficialFurniture,
      | "name"
      | "kind"
      | "center"
      | "widthM"
      | "depthM"
      | "heightM"
      | "rotationDeg"
      | "reflectance"
    >
  >
): OfficialAddFurnitureResult {
  const existing = officialFurnitureOf(scene);
  const idx = existing.findIndex((f) => f.id === furnitureId);
  if (idx < 0) {
    return {
      ok: false,
      scene,
      status: officialFurnitureRefuseStatus("missing"),
      reason: "missing",
    };
  }
  const prev = existing[idx]!;
  const kind = officialFurnitureKindOf(patch.kind ?? prev.kind);
  const nextFurniture: OfficialFurniture = {
    ...prev,
    kind,
    name:
      patch.name !== undefined
        ? String(patch.name).trim() || prev.name
        : prev.name,
    center: patch.center
      ? { x: patch.center.x, y: patch.center.y }
      : { ...prev.center },
    widthM:
      patch.widthM !== undefined
        ? clampFurnitureSizeM(patch.widthM, prev.widthM)
        : prev.widthM,
    depthM:
      patch.depthM !== undefined
        ? clampFurnitureSizeM(patch.depthM, prev.depthM)
        : prev.depthM,
    heightM:
      patch.heightM !== undefined
        ? clampFurnitureSizeM(patch.heightM, prev.heightM)
        : prev.heightM,
    rotationDeg: officialNormalizeFurnitureRotationDeg(
      patch.rotationDeg !== undefined ? patch.rotationDeg : prev.rotationDeg
    ),
    reflectance: clampFurnitureReflectance(
      patch.reflectance !== undefined ? patch.reflectance : prev.reflectance
    ),
  };
  const reason = officialValidateFurniture(scene, nextFurniture);
  if (reason) {
    return { ok: false, scene, status: officialFurnitureRefuseStatus(reason), reason };
  }
  const furniture = existing.slice();
  furniture[idx] = nextFurniture;
  return {
    ok: true,
    scene: { ...scene, furniture },
    furniture: nextFurniture,
    status: FURNITURE_ADDED_STATUS,
  };
}

export function officialRenameFurniture(
  scene: ProjectSceneV2,
  furnitureId: string,
  name: string
): OfficialAddFurnitureResult {
  const trimmed = name.trim();
  if (!trimmed) {
    return {
      ok: false,
      scene,
      status: officialFurnitureRefuseStatus("empty-name"),
      reason: "empty-name",
    };
  }
  const result = officialUpdateFurniture(scene, furnitureId, { name: trimmed });
  if (result.ok) {
    return { ...result, status: FURNITURE_RENAMED_STATUS };
  }
  return result;
}

export function officialDeleteFurniture(
  scene: ProjectSceneV2,
  furnitureId: string
): { scene: ProjectSceneV2; status: string; deleted: boolean } {
  const existing = officialFurnitureOf(scene);
  const next = existing.filter((f) => f.id !== furnitureId);
  if (next.length === existing.length) {
    return { scene, status: FURNITURE_DELETED_STATUS, deleted: false };
  }
  return {
    scene: { ...scene, furniture: next },
    status: FURNITURE_DELETED_STATUS,
    deleted: true,
  };
}

export function officialPruneFurniture(scene: ProjectSceneV2): ProjectSceneV2 {
  const kept = officialNormalizeFurniture(officialFurnitureOf(scene), scene);
  const prev = officialFurnitureOf(scene);
  if (kept.length === prev.length && kept.every((f, i) => f.id === prev[i]!.id)) {
    return scene;
  }
  return { ...scene, furniture: kept };
}


export type OfficialFurnitureRadiosityPatchSpec = {
  centroid: { x: number; y: number; z: number };
  area: number;
  rho: number;
  halfU: number;
  halfV: number;
};

/**
 * Convert room furniture into solver occluders / top-face patches in the room
 * AABB-local frame (world minus roomBounds min). Empty when the room has none.
 */
export function officialFurnitureSolverContribution(
  furniture: OfficialFurniture[],
  roomId: string,
  originX: number,
  originY: number
): { occluders: DirectOccluder[]; furnitureRadiosityPatches: OfficialFurnitureRadiosityPatchSpec[] } {
  const occluders: DirectOccluder[] = [];
  const furnitureRadiosityPatches: OfficialFurnitureRadiosityPatchSpec[] = [];
  for (const item of furniture) {
    if (item.roomId !== roomId) continue;
    if (!(item.widthM > 0) || !(item.depthM > 0) || !(item.heightM > 0)) continue;
    const localX = item.center.x - originX;
    const localY = item.center.y - originY;
    occluders.push({
      centerX: localX,
      centerY: localY,
      widthM: item.widthM,
      depthM: item.depthM,
      heightM: item.heightM,
      rotationDeg: officialNormalizeFurnitureRotationDeg(item.rotationDeg),
    });
    const area = item.widthM * item.depthM;
    const rho = clampFurnitureReflectance(item.reflectance);
    if (area > 0 && rho > 0) {
      furnitureRadiosityPatches.push({
        centroid: { x: localX, y: localY, z: item.heightM },
        area,
        rho,
        halfU: item.widthM / 2,
        halfV: item.depthM / 2,
      });
    }
  }
  return { occluders, furnitureRadiosityPatches };
}
