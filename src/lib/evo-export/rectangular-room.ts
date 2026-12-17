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

export type EvoAdminTrialRoom =
  | {
      ok: true;
      storeyId: string;
      roomId: string;
      name: string;
      lengthM: number;
      widthM: number;
      heightM: number;
      originX: number;
      originY: number;
      fixtureCount: number;
      mountHeightM: number;
      gridNx: number;
      gridNy: number;
    }
  | { ok: false; reason: EvoAdminTrialRejectReason };

const LIMIT_MSG: Record<EvoAdminTrialRejectReason, string> = {
  no_storey:
    "This admin trial needs one storey. / 此管理員試用需要一個樓層。",
  multi_storey:
    "This admin trial supports only one storey and one rectangular room. / 此管理員試用只支援單層、單一矩形房間。",
  no_room:
    "This admin trial needs one rectangular room. / 此管理員試用需要一個矩形房間。",
  multi_room:
    "This admin trial supports only one storey and one rectangular room. / 此管理員試用只支援單層、單一矩形房間。",
  not_rectangle:
    "This admin trial supports only one storey and one rectangular room. / 此管理員試用只支援單層、單一矩形房間。",
  not_axis_aligned:
    "This admin trial supports only one axis-aligned rectangular room. / 此管理員試用只支援軸對齊的單一矩形房間。",
  too_small:
    "The rectangular room is too small for this admin trial. / 此矩形房間太小，管理員試用無法匯出。",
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

export function evoAdminTrialLimitMessage(reason: EvoAdminTrialRejectReason): string {
  return LIMIT_MSG[reason];
}

export function evaluateEvoAdminTrialScene(scene: ProjectSceneV2): EvoAdminTrialRoom {
  const storeys = scene.storeys ?? [];
  if (storeys.length === 0) return { ok: false, reason: "no_storey" };
  if (storeys.length > 1) return { ok: false, reason: "multi_storey" };

  const storey = storeys[0]!;
  const rooms = (scene.rooms ?? []).filter((r) => r.storeyId === storey.id);
  if (rooms.length === 0) return { ok: false, reason: "no_room" };
  if (rooms.length > 1) return { ok: false, reason: "multi_room" };

  const room = rooms[0]!;
  const rect = isAxisAlignedRectangle(room.polygon);
  if (!rect.ok) {
    return { ok: false, reason: rect.reason ?? "not_rectangle" };
  }

  const fixtures = (scene.instances ?? []).filter(
    (f) => f.storeyId === storey.id && (f.roomId == null || f.roomId === room.id)
  );
  const fixtureCount = fixtures.length;
  const mountHeightM =
    fixtureCount > 0
      ? fixtures.reduce((sum, f) => sum + f.position.z, 0) / fixtureCount
      : Math.max(0.5, Math.min(room.heightM - 0.1, room.heightM * 0.85));
  const grid = chooseFixtureGrid(Math.max(1, fixtureCount), rect.lengthM, rect.widthM);

  return {
    ok: true,
    storeyId: storey.id,
    roomId: room.id,
    name: room.name,
    lengthM: rect.lengthM,
    widthM: rect.widthM,
    heightM: room.heightM > 0.5 ? room.heightM : storey.heightM || 3,
    originX: rect.originX,
    originY: rect.originY,
    fixtureCount,
    mountHeightM,
    gridNx: grid.nx,
    gridNy: grid.ny,
  };
}
