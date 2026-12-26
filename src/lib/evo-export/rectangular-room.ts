// Reconstructed 2026-12-26 from transcript fragments of the lost local exporter
// (last known state 683022c). Sections marked "reconstructed" were rewritten
// from recorded behaviour because their source text was not recovered.
import type { ProjectSceneV2, Vec2 } from "@luxsim/project-io";

const EPS = 1e-6;

export type EvoAdminTrialRejectReason =
  | "no_storey"
  | "multi_storey"
  | "no_room"
  | "multi_room"
  | "not_rectangle"
  | "not_axis_aligned"
  | "too_small";

export type EvoAdminTrialFixture = {
  x: number;
  y: number;
  z: number;
  rotationDeg: number;
  luminaireId: string;
};

export type EvoAdminTrialRoomOk = {
  storeyId: string;
  roomId: string;
  name: string;
  lengthM: number;
  widthM: number;
  heightM: number;
  storeyHeightM: number;
  workplaneHeightM: number;
  originX: number;
  originY: number;
  /** Degrees CCW from world +X to the room local +X (length) axis. */
  roomRotationDeg: number;
  /** rectangle = AA/rotated rect shell; polygon = general simple contour. */
  shape: "rectangle" | "polygon";
  /** World contour when shape is polygon; omitted for rectangles. */
  polygon?: Vec2[];
  fixtureCount: number;
  mountHeightM: number;
  gridNx: number;
  gridNy: number;
  fixtures: EvoAdminTrialFixture[];
  reflectance: { floor: number; ceiling: number; walls: number };
  maintenanceFactor: number;
};

export type EvoAdminTrialStoreyEntry = {
  storeyId: string;
  name: string;
  elevationM: number;
  heightM: number;
  rooms: EvoAdminTrialMultiRoomEntry[];
};

export type EvoAdminTrialMultiRoomEntry = {
  roomId: string;
  name: string;
  lengthM: number;
  widthM: number;
  heightM: number;
  workplaneHeightM: number;
  polygon: Vec2[];
  fixtures: EvoAdminTrialFixture[];
  reflectance: { floor: number; ceiling: number; walls: number };
  maintenanceFactor: number;
};

export type EvoAdminTrialRoom =
  | ({
      ok: true;
      /** Present when exporting more than one room on the storey. */
      multiRoom?: boolean;
      rooms?: EvoAdminTrialMultiRoomEntry[];
      /** Present when exporting more than one storey. */
      multiStorey?: boolean;
      storeys?: EvoAdminTrialStoreyEntry[];
    } & EvoAdminTrialRoomOk)
  | { ok: false; reason: EvoAdminTrialRejectReason };

const LIMIT_MSG: Record<EvoAdminTrialRejectReason, string> = {
  no_storey:
    "This admin trial needs one storey. / 此管理員試用需要一個樓層。",
  multi_storey:
    "This admin trial supports at most two storeys. / 此管理員試用最多支援兩個樓層。",
  no_room:
    "This admin trial needs one room. / 此管理員試用需要一個房間。",
  multi_room:
    "This admin trial supports one storey with at most sixty-four rooms. / 此管理員試用只支援單層、最多六十四個房間。",
  not_rectangle:
    "This admin trial supports only one simple polygon room. / 此管理員試用只支援單一簡單多邊形房間。",
  not_axis_aligned:
    "This admin trial supports only one rectangular room (axis-aligned or rotated). / 此管理員試用只支援單一矩形房間（軸對齊或旋轉）。",
  too_small:
    "The room is too small for this admin trial. / 此房間太小，管理員試用無法匯出。",
};

function nearly(a: number, b: number): boolean {
  return Math.abs(a - b) <= EPS;
}

function uniqueCorners(polygon: Vec2[]): Vec2[] {
  const out: Vec2[] = [];
  for (const p of polygon) {
    const last = out[out.length - 1];
    if (last && nearly(last.x, p.x) && nearly(last.y, p.y)) continue;
    out.push({ x: p.x, y: p.y });
  }
  if (out.length >= 2) {
    const first = out[0]!;
    const last = out[out.length - 1]!;
    if (nearly(first.x, last.x) && nearly(first.y, last.y)) out.pop();
  }
  return out;
}

function edgeLen(a: Vec2, b: Vec2): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function normalizeDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/** True when the polygon is a 4-corner axis-aligned rectangle. */
export function isAxisAlignedRectangle(polygon: Vec2[]): {
  ok: boolean;
  lengthM: number;
  widthM: number;
  originX: number;
  originY: number;
  reason?: "not_rectangle" | "not_axis_aligned" | "too_small";
} {
  const corners = uniqueCorners(polygon);
  if (corners.length !== 4) {
    return { ok: false, lengthM: 0, widthM: 0, originX: 0, originY: 0, reason: "not_rectangle" };
  }
  for (let i = 0; i < 4; i += 1) {
    const a = corners[i]!;
    const b = corners[(i + 1) % 4]!;
    const dx = Math.abs(a.x - b.x);
    const dy = Math.abs(a.y - b.y);
    const axis = (dx <= EPS && dy > EPS) || (dy <= EPS && dx > EPS);
    if (!axis) {
      return { ok: false, lengthM: 0, widthM: 0, originX: 0, originY: 0, reason: "not_axis_aligned" };
    }
  }
  const xs = corners.map((p) => p.x);
  const ys = corners.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const lengthM = maxX - minX;
  const widthM = maxY - minY;
  if (lengthM < 0.5 || widthM < 0.5) {
    return { ok: false, lengthM, widthM, originX: minX, originY: minY, reason: "too_small" };
  }
  return { ok: true, lengthM, widthM, originX: minX, originY: minY };
}

/** Prefer a grid whose aspect is close to the room aspect. */
export function chooseFixtureGrid(
  fixtureCount: number,
  lengthM: number,
  widthM: number
): { nx: number; ny: number } {
  const n = Math.max(1, Math.floor(fixtureCount));
  if (n === 1) return { nx: 1, ny: 1 };
  const target = lengthM / Math.max(widthM, EPS);
  let best = { nx: n, ny: 1, score: Number.POSITIVE_INFINITY };
  for (let nx = 1; nx <= n; nx += 1) {
    if (n % nx !== 0) continue;
    const ny = n / nx;
    const aspect = nx / ny;
    const score = Math.abs(Math.log(aspect / target));
    if (score < best.score) best = { nx, ny, score };
  }
  return { nx: best.nx, ny: best.ny };
}

export type OrientedRectangle = {
  ok: true;
  lengthM: number;
  widthM: number;
  originX: number;
  originY: number;
  rotationDeg: number;
};

// reconstructed: rotated-rectangle detection (source text not recovered)
export function isOrientedRectangle(
  polygon: Vec2[]
): OrientedRectangle | { ok: false } {
  const c = uniqueCorners(polygon);
  if (c.length !== 4) return { ok: false };
  for (let i = 0; i < 4; i += 1) {
    const a = c[i]!;
    const b = c[(i + 1) % 4]!;
    const d = c[(i + 2) % 4]!;
    const v1 = { x: b.x - a.x, y: b.y - a.y };
    const v2 = { x: d.x - b.x, y: d.y - b.y };
    const l1 = Math.hypot(v1.x, v1.y);
    const l2 = Math.hypot(v2.x, v2.y);
    if (l1 < EPS || l2 < EPS) return { ok: false };
    if (Math.abs((v1.x * v2.x + v1.y * v2.y) / (l1 * l2)) > 1e-6) return { ok: false };
  }
  const e0 = edgeLen(c[0]!, c[1]!);
  const e1 = edgeLen(c[1]!, c[2]!);
  const e2 = edgeLen(c[2]!, c[3]!);
  const e3 = edgeLen(c[3]!, c[0]!);
  if (Math.abs(e0 - e2) > 1e-4 || Math.abs(e1 - e3) > 1e-4) return { ok: false };
  const lengthM = Math.max(e0, e1);
  const widthM = Math.min(e0, e1);
  if (lengthM < 0.5 || widthM < 0.5) return { ok: false };
  const from = e0 >= e1 ? c[0]! : c[1]!;
  const to = e0 >= e1 ? c[1]! : c[2]!;
  const rotationDeg = normalizeDeg((Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI);
  return { ok: true, lengthM, widthM, originX: from.x, originY: from.y, rotationDeg };
}

function polygonArea(pts: Vec2[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const p = pts[i]!;
    const q = pts[(i + 1) % pts.length]!;
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
}

function segmentsCross(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const o = (p: Vec2, q: Vec2, r: Vec2) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const d1 = o(c, d, a);
  const d2 = o(c, d, b);
  const d3 = o(a, b, c);
  const d4 = o(a, b, d);
  return ((d1 > EPS && d2 < -EPS) || (d1 < -EPS && d2 > EPS)) && ((d3 > EPS && d4 < -EPS) || (d3 < -EPS && d4 > EPS));
}

// reconstructed: simple-polygon acceptance (source text not recovered)
export function isSimpleExportPolygon(polygon: Vec2[]):
  | { ok: true; lengthM: number; widthM: number; originX: number; originY: number; polygon: Vec2[] }
  | { ok: false; reason: "not_rectangle" | "too_small" } {
  const pts = uniqueCorners(polygon);
  if (pts.length < 3) return { ok: false, reason: "not_rectangle" };
  const n = pts.length;
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      if (segmentsCross(pts[i]!, pts[(i + 1) % n]!, pts[j]!, pts[(j + 1) % n]!)) {
        return { ok: false, reason: "not_rectangle" };
      }
    }
  }
  if (Math.abs(polygonArea(pts)) < 0.01) return { ok: false, reason: "too_small" };
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  return {
    ok: true,
    lengthM: Math.max(...xs) - Math.min(...xs),
    widthM: Math.max(...ys) - Math.min(...ys),
    originX: Math.min(...xs),
    originY: Math.min(...ys),
    polygon: pts.map((p) => ({ x: p.x, y: p.y })),
  };
}

export function evoAdminTrialLimitMessage(reason: EvoAdminTrialRejectReason): string {
  return LIMIT_MSG[reason];
}

/**
 * Resolve a single room: axis-aligned rectangle, rotated rectangle, or any
 * simple polygon. Rectangle fixtures are returned in the room local frame
 * (origin at the room corner, +X along length). Polygon fixtures stay in world
 * coordinates with the world contour on `polygon`.
 */
const MULTI_ROOM_MAX = 64;

function evaluateOneRoomGeometry(room: {
  id: string;
  name: string;
  polygon: Vec2[];
  heightM: number;
  workplaneHeightM?: number;
  reflectance?: { floor?: number; ceiling?: number; walls?: number };
  calc?: { maintenanceFactor?: number };
}):
  | {
      ok: true;
      lengthM: number;
      widthM: number;
      originX: number;
      originY: number;
      roomRotationDeg: number;
      shape: "rectangle" | "polygon";
      polygon?: Vec2[];
    }
  | { ok: false; reason: EvoAdminTrialRejectReason } {
  const aa = isAxisAlignedRectangle(room.polygon);
  if (aa.ok) {
    return {
      ok: true,
      lengthM: aa.lengthM,
      widthM: aa.widthM,
      originX: aa.originX,
      originY: aa.originY,
      roomRotationDeg: 0,
      shape: "rectangle",
    };
  }
  const oriented = isOrientedRectangle(room.polygon);
  if (oriented.ok) {
    return {
      ok: true,
      lengthM: oriented.lengthM,
      widthM: oriented.widthM,
      originX: oriented.originX,
      originY: oriented.originY,
      roomRotationDeg: oriented.rotationDeg,
      shape: "rectangle",
    };
  }
  const poly = isSimpleExportPolygon(room.polygon);
  if (!poly.ok) {
    return { ok: false, reason: poly.reason === "too_small" ? "too_small" : "not_rectangle" };
  }
  return {
    ok: true,
    lengthM: poly.lengthM,
    widthM: poly.widthM,
    originX: poly.originX,
    originY: poly.originY,
    roomRotationDeg: 0,
    shape: "polygon",
    polygon: poly.polygon,
  };
}

type StoreyLike = NonNullable<ProjectSceneV2["storeys"]>[number];

function roomFixtures(scene: ProjectSceneV2, storeyId: string, roomId: string): EvoAdminTrialFixture[] {
  return (scene.instances ?? [])
    .filter((f) => f.storeyId === storeyId && (f.roomId == null || f.roomId === roomId))
    .map((f) => ({
      x: f.position.x,
      y: f.position.y,
      z: f.position.z,
      rotationDeg: normalizeDeg(f.rotationDeg),
      luminaireId: f.luminaireId,
    }));
}

function evaluateRoomsOnStorey(
  scene: ProjectSceneV2,
  storey: StoreyLike
): { ok: true; rooms: EvoAdminTrialMultiRoomEntry[]; heightM: number } | { ok: false; reason: EvoAdminTrialRejectReason } {
  const rooms = (scene.rooms ?? []).filter((r) => r.storeyId === storey.id);
  if (rooms.length === 0) return { ok: false, reason: "no_room" };
  if (rooms.length > MULTI_ROOM_MAX) return { ok: false, reason: "multi_room" };
  const storeyHeightM = storey.heightM > 0.5 ? storey.heightM : rooms[0]!.heightM || 3;
  const multi: EvoAdminTrialMultiRoomEntry[] = [];
  for (const room of rooms) {
    const geo = evaluateOneRoomGeometry(room);
    if (!geo.ok) return { ok: false, reason: geo.reason };
    const polygon =
      geo.polygon ?? uniqueCorners(room.polygon).map((p) => ({ x: p.x, y: p.y }));
    if (polygon.length < 3) return { ok: false, reason: "not_rectangle" };
    const heightM = room.heightM > 0.5 ? room.heightM : storeyHeightM;
    multi.push({
      roomId: room.id,
      name: room.name,
      lengthM: geo.lengthM,
      widthM: geo.widthM,
      heightM,
      workplaneHeightM:
        typeof room.workplaneHeightM === "number" && Number.isFinite(room.workplaneHeightM)
          ? room.workplaneHeightM
          : 0.75,
      polygon,
      fixtures: roomFixtures(scene, storey.id, room.id),
      reflectance: {
        floor: room.reflectance?.floor ?? 0.2,
        ceiling: room.reflectance?.ceiling ?? 0.7,
        walls: room.reflectance?.walls ?? 0.5,
      },
      maintenanceFactor: room.calc?.maintenanceFactor ?? 0.8,
    });
  }
  return { ok: true, rooms: multi, heightM: storeyHeightM };
}

export function evaluateEvoAdminTrialScene(scene: ProjectSceneV2): EvoAdminTrialRoom {
  const storeys = scene.storeys ?? [];
  if (storeys.length === 0) return { ok: false, reason: "no_storey" };
  // Three or more storeys are exported by the multi-storey helper (cloned storeys in order).

  if (storeys.length > 1) {
    const storeyEntries: EvoAdminTrialStoreyEntry[] = [];
    let stackedElev = 0;
    for (const storey of storeys) {
      const evaluated = evaluateRoomsOnStorey(scene, storey);
      if (!evaluated.ok) return evaluated;
      const heightM = storey.heightM > 0.5 ? storey.heightM : evaluated.heightM;
      // Prefer the stored LUXSIM elevation (supports gaps / custom levels).
      // Fall back to stacked heights when elevation is missing or non-finite.
      const stored =
        typeof storey.elevationM === "number" && Number.isFinite(storey.elevationM)
          ? storey.elevationM
          : stackedElev;
      storeyEntries.push({
        storeyId: storey.id,
        name: storey.name || `Storey ${storeyEntries.length + 1}`,
        elevationM: stored,
        heightM,
        rooms: evaluated.rooms,
      });
      stackedElev = stored + heightM;
    }
    const first = storeyEntries[0]!.rooms[0]!;
    if (!first) return { ok: false, reason: "no_room" };
    const allFixtures = storeyEntries.flatMap((s) => s.rooms.flatMap((r) => r.fixtures));
    const mountHeightM =
      allFixtures.length > 0
        ? allFixtures.reduce((sum, f) => sum + f.z, 0) / allFixtures.length
        : Math.max(0.5, Math.min(first.heightM - 0.1, first.heightM * 0.85));
    const grid = chooseFixtureGrid(Math.max(1, allFixtures.length), first.lengthM, first.widthM);
    return {
      ok: true,
      multiStorey: true,
      storeys: storeyEntries,
      storeyId: storeyEntries[0]!.storeyId,
      roomId: first.roomId,
      name: first.name,
      lengthM: first.lengthM,
      widthM: first.widthM,
      heightM: first.heightM,
      storeyHeightM: storeyEntries[0]!.heightM,
      workplaneHeightM: first.workplaneHeightM,
      originX: first.polygon[0]?.x ?? 0,
      originY: first.polygon[0]?.y ?? 0,
      roomRotationDeg: 0,
      shape: "polygon",
      polygon: first.polygon,
      fixtureCount: allFixtures.length,
      mountHeightM,
      gridNx: grid.nx,
      gridNy: grid.ny,
      fixtures: allFixtures,
      reflectance: first.reflectance,
      maintenanceFactor: first.maintenanceFactor,
    };
  }

  const storey = storeys[0]!;
  const rooms = (scene.rooms ?? []).filter((r) => r.storeyId === storey.id);
  if (rooms.length === 0) return { ok: false, reason: "no_room" };
  if (rooms.length > MULTI_ROOM_MAX) return { ok: false, reason: "multi_room" };

  if (rooms.length > 1) {
    const evaluated = evaluateRoomsOnStorey(scene, storey);
    if (!evaluated.ok) return evaluated;
    const multi = evaluated.rooms;
    const allFixtures = multi.flatMap((r) => r.fixtures);
    const mountHeightM =
      allFixtures.length > 0
        ? allFixtures.reduce((sum, f) => sum + f.z, 0) / allFixtures.length
        : Math.max(0.5, Math.min(multi[0]!.heightM - 0.1, multi[0]!.heightM * 0.85));
    const grid = chooseFixtureGrid(Math.max(1, allFixtures.length), multi[0]!.lengthM, multi[0]!.widthM);
    const first = multi[0]!;
    return {
      ok: true,
      multiRoom: true,
      rooms: multi,
      storeyId: storey.id,
      roomId: first.roomId,
      name: first.name,
      lengthM: first.lengthM,
      widthM: first.widthM,
      heightM: first.heightM,
      storeyHeightM: evaluated.heightM,
      workplaneHeightM: first.workplaneHeightM,
      originX: first.polygon[0]?.x ?? 0,
      originY: first.polygon[0]?.y ?? 0,
      roomRotationDeg: 0,
      shape: "polygon",
      polygon: first.polygon,
      fixtureCount: allFixtures.length,
      mountHeightM,
      gridNx: grid.nx,
      gridNy: grid.ny,
      fixtures: allFixtures,
      reflectance: first.reflectance,
      maintenanceFactor: first.maintenanceFactor,
    };
  }

  // reconstructed: single-room result (tail of the recovered listing was cut off)
  const room = rooms[0]!;
  const geo = evaluateOneRoomGeometry(room);
  if (!geo.ok) return geo;
  const storeyHeightM = storey.heightM > 0.5 ? storey.heightM : room.heightM || 3;
  const fixtures = roomFixtures(scene, storey.id, room.id);
  const mountHeightM =
    fixtures.length > 0
      ? fixtures.reduce((sum, f) => sum + f.z, 0) / fixtures.length
      : Math.max(0.5, Math.min(room.heightM - 0.1, room.heightM * 0.85));
  const grid = chooseFixtureGrid(Math.max(1, fixtures.length), geo.lengthM, geo.widthM);
  const polygon = geo.polygon ?? uniqueCorners(room.polygon).map((p) => ({ x: p.x, y: p.y }));
  return {
    ok: true,
    storeyId: storey.id,
    roomId: room.id,
    name: room.name,
    lengthM: geo.lengthM,
    widthM: geo.widthM,
    heightM: room.heightM > 0.5 ? room.heightM : storeyHeightM,
    storeyHeightM,
    workplaneHeightM:
      typeof room.workplaneHeightM === "number" && Number.isFinite(room.workplaneHeightM)
        ? room.workplaneHeightM
        : 0.75,
    originX: geo.originX,
    originY: geo.originY,
    roomRotationDeg: geo.roomRotationDeg,
    shape: geo.shape,
    polygon,
    fixtureCount: fixtures.length,
    mountHeightM,
    gridNx: grid.nx,
    gridNy: grid.ny,
    fixtures,
    reflectance: {
      floor: room.reflectance?.floor ?? 0.2,
      ceiling: room.reflectance?.ceiling ?? 0.7,
      walls: room.reflectance?.walls ?? 0.5,
    },
    maintenanceFactor: room.calc?.maintenanceFactor ?? 0.8,
  };
}
