import {
  officialAntiPanicAreasOf,
  officialCalcSurfacesOf,
  officialDoorPlanEnds,
  officialDoorsOf,
  officialEscapeRoutesOf,
  officialFurnitureOf,
  officialFurniturePlanCorners,
  officialLightingSensorsOf,
  officialObtrusiveObserversOf,
  officialOutdoorAreasOf,
  officialRoadCarriagewayPolygon,
  officialRoadsOf,
  officialSkylightPlanRect,
  officialSkylightsOf,
  officialSportsAreasOf,
  officialTaskAreasOf,
  officialTiltedCalcSurfaceCentroid,
  officialTiltedCalcSurfaceNormal,
  officialTiltedCalcSurfaceZAt,
  officialTiltedCalcSurfacesOf,
  officialUgrUserObserversOf,
  officialVerticalCalcSurfacesOf,
  officialWindowHostPolygon,
  officialWindowPlanEnds,
  officialWindowsOf,
  roomBounds,
  type ProjectSceneV2,
  type Vec2,
} from "@luxsim/project-io";
import { clampPlanZoom, type PlanZoom } from "@/lib/plan-zoom";

/**
 * Zoom to selection / 縮放到所選物件.
 * Pure geometry: resolve the selected editor object to a world box, then fit
 * the Top plan, Front / Side elevation, or 3D orbit to that box.
 * View-only navigation: never changes selection, the active room, or results.
 */

export type OfficialSelectionKind =
  | "fixture"
  | "window"
  | "door"
  | "skylight"
  | "furniture"
  | "taskArea"
  | "outdoorArea"
  | "road"
  | "escapeRoute"
  | "antiPanicArea"
  | "sportsArea"
  | "calcSurface"
  | "verticalCalcSurface"
  | "tiltedCalcSurface"
  | "ugrObserver"
  | "obtrusiveObserver"
  | "lightingSensor"
  | "room";

/** Object kinds in a fixed tie-break order (room last). */
export const OFFICIAL_SELECTION_KINDS: readonly OfficialSelectionKind[] = [
  "fixture",
  "window",
  "door",
  "skylight",
  "furniture",
  "taskArea",
  "outdoorArea",
  "road",
  "escapeRoute",
  "antiPanicArea",
  "sportsArea",
  "calcSurface",
  "verticalCalcSurface",
  "tiltedCalcSurface",
  "ugrObserver",
  "obtrusiveObserver",
  "lightingSensor",
  "room",
];

export type OfficialSelectionIds = Record<OfficialSelectionKind, string | null>;

export type OfficialSelectionRef = { kind: OfficialSelectionKind; id: string };

function changedSince(prev: OfficialSelectionIds | null, kind: OfficialSelectionKind, id: string) {
  return prev != null && prev[kind] !== id;
}

/**
 * Track which selection the user made last. `order` lists refs newest first.
 * A ref that is no longer selected is dropped; a newly selected ref moves to
 * the front. Returns the previous array when nothing changed.
 */
export function updateOfficialSelectionOrder(
  order: readonly OfficialSelectionRef[],
  prev: OfficialSelectionIds | null,
  next: OfficialSelectionIds
): readonly OfficialSelectionRef[] {
  const kept = order.filter((ref) => next[ref.kind] === ref.id);
  const fresh: OfficialSelectionRef[] = [];
  for (const kind of OFFICIAL_SELECTION_KINDS) {
    const id = next[kind];
    if (!id) continue;
    if (prev && prev[kind] === id) continue;
    if (!prev && kept.some((r) => r.kind === kind)) continue;
    fresh.push({ kind, id });
  }
  // Refs that were already selected before but are missing from `order`
  // (for example the active room when the project opens) are appended as older.
  const older: OfficialSelectionRef[] = [];
  for (const kind of OFFICIAL_SELECTION_KINDS) {
    const id = next[kind];
    if (!id) continue;
    if (changedSince(prev, kind, id)) continue;
    if (kept.some((r) => r.kind === kind) || fresh.some((r) => r.kind === kind)) continue;
    older.push({ kind, id });
  }
  const result = [...fresh, ...kept, ...older];
  if (result.length === order.length && result.every((r, i) => r.kind === order[i]!.kind && r.id === order[i]!.id)) {
    return order;
  }
  return result;
}

/** World box of one selected object. z is height above the storey floor (scene z). */
export type OfficialSelectionBounds = {
  kind: OfficialSelectionKind;
  id: string;
  storeyId: string | null;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  /** Point markers (fixtures, sensors, observers) get a minimum view size. */
  point?: boolean;
};

function boxOfPoints(points: readonly Vec2[]): { minX: number; maxX: number; minY: number; maxY: number } | null {
  if (!points.length) return null;
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  for (const p of points) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  if (!Number.isFinite(minX)) return null;
  return { minX, maxX, minY, maxY };
}

function roomStorey(scene: ProjectSceneV2, roomId: string | null | undefined): string | null {
  if (!roomId) return null;
  return scene.rooms.find((r) => r.id === roomId)?.storeyId ?? null;
}

function roomFloorToCeiling(scene: ProjectSceneV2, roomId: string | null | undefined): number {
  const room = roomId ? scene.rooms.find((r) => r.id === roomId) : null;
  return room && Number.isFinite(room.heightM) ? room.heightM : 3;
}

/** Resolve one selected object to its world box, or null if it no longer exists. */
export function officialSelectionBounds(
  scene: ProjectSceneV2,
  ref: OfficialSelectionRef
): OfficialSelectionBounds | null {
  const { kind, id } = ref;
  const make = (
    storeyId: string | null,
    plan: { minX: number; maxX: number; minY: number; maxY: number } | null,
    minZ: number,
    maxZ: number,
    point = false
  ): OfficialSelectionBounds | null =>
    plan ? { kind, id, storeyId, ...plan, minZ: Math.min(minZ, maxZ), maxZ: Math.max(minZ, maxZ), point } : null;
  const pt = (x: number, y: number) => ({ minX: x, maxX: x, minY: y, maxY: y });

  switch (kind) {
    case "fixture": {
      const f = scene.instances.find((i) => i.instanceId === id);
      if (!f) return null;
      return make(f.storeyId, pt(f.position.x, f.position.y), f.position.z, f.position.z, true);
    }
    case "window":
    case "door": {
      const op =
        kind === "window"
          ? officialWindowsOf(scene).find((w) => w.id === id)
          : officialDoorsOf(scene).find((d) => d.id === id);
      if (!op) return null;
      const host = officialWindowHostPolygon(scene, op);
      const ends = host
        ? kind === "window"
          ? officialWindowPlanEnds(host, op)
          : officialDoorPlanEnds(host, op)
        : null;
      if (!ends) return null;
      return make(op.storeyId, boxOfPoints([ends.a, ends.b]), op.sillHeightM, op.sillHeightM + op.heightM);
    }
    case "skylight": {
      const s = officialSkylightsOf(scene).find((k) => k.id === id);
      if (!s) return null;
      const h = roomFloorToCeiling(scene, s.roomId);
      return make(s.storeyId, officialSkylightPlanRect(s), h, h);
    }
    case "furniture": {
      const f = officialFurnitureOf(scene).find((o) => o.id === id);
      if (!f) return null;
      return make(f.storeyId, boxOfPoints(officialFurniturePlanCorners(f)), 0, f.heightM);
    }
    case "taskArea": {
      const a = officialTaskAreasOf(scene).find((o) => o.id === id);
      if (!a) return null;
      const room = scene.rooms.find((r) => r.id === a.roomId);
      const z = room?.workplaneHeightM ?? 0.75;
      return make(a.storeyId, boxOfPoints(a.polygon), z, z);
    }
    case "outdoorArea": {
      const a = officialOutdoorAreasOf(scene).find((o) => o.id === id);
      if (!a) return null;
      const z = a.heightM ?? 0;
      return make(a.storeyId, boxOfPoints(a.polygon), z, z);
    }
    case "road": {
      const r = officialRoadsOf(scene).find((o) => o.id === id);
      if (!r) return null;
      return make(r.storeyId, boxOfPoints(officialRoadCarriagewayPolygon(r)), 0, 0);
    }
    case "escapeRoute": {
      const r = officialEscapeRoutesOf(scene).find((o) => o.id === id);
      if (!r) return null;
      return make(r.storeyId, boxOfPoints(r.centreLine), 0, 0);
    }
    case "antiPanicArea": {
      const a = officialAntiPanicAreasOf(scene).find((o) => o.id === id);
      if (!a) return null;
      return make(a.storeyId, boxOfPoints(a.polygon), 0, 0);
    }
    case "sportsArea": {
      const a = officialSportsAreasOf(scene).find((o) => o.id === id);
      if (!a) return null;
      return make(a.storeyId, boxOfPoints(a.polygon), 0, 0);
    }
    case "calcSurface": {
      const s = officialCalcSurfacesOf(scene).find((o) => o.id === id);
      if (!s) return null;
      return make(s.storeyId, boxOfPoints(s.polygon), s.heightM, s.heightM);
    }
    case "verticalCalcSurface": {
      const s = officialVerticalCalcSurfacesOf(scene).find((o) => o.id === id);
      if (!s) return null;
      return make(s.storeyId, boxOfPoints(s.polyline), s.bottomM, s.topM);
    }
    case "tiltedCalcSurface": {
      const s = officialTiltedCalcSurfacesOf(scene).find((o) => o.id === id);
      if (!s) return null;
      const c = officialTiltedCalcSurfaceCentroid(s.polygon);
      const n = officialTiltedCalcSurfaceNormal(s.tiltDeg, s.headingDeg);
      const zs = s.polygon.map((p) => officialTiltedCalcSurfaceZAt(p.x, p.y, c.x, c.y, s.heightM, n));
      return make(s.storeyId, boxOfPoints(s.polygon), Math.min(...zs), Math.max(...zs));
    }
    case "ugrObserver": {
      for (const room of scene.rooms) {
        const o = officialUgrUserObserversOf(room).find((u) => u.id === id);
        if (o) return make(room.storeyId, pt(o.x, o.y), o.heightM, o.heightM, true);
      }
      return null;
    }
    case "obtrusiveObserver": {
      const o = officialObtrusiveObserversOf(scene).find((u) => u.id === id);
      if (!o) return null;
      return make(o.storeyId, pt(o.position.x, o.position.y), o.heightM, o.heightM, true);
    }
    case "lightingSensor": {
      const s = officialLightingSensorsOf(scene).find((u) => u.id === id);
      if (!s) return null;
      return make(roomStorey(scene, s.roomId), pt(s.position.x, s.position.y), s.heightM, s.heightM, true);
    }
    case "room": {
      const r = scene.rooms.find((o) => o.id === id);
      if (!r) return null;
      const b = roomBounds(r);
      return make(r.storeyId, { minX: b.minX, maxX: b.maxX, minY: b.minY, maxY: b.maxY }, 0, r.heightM);
    }
  }
}

/**
 * Bounds of the selection to zoom to. Walks the newest-first order and returns
 * the first object that still exists on the active storey.
 */
export function officialZoomSelectionTarget(
  scene: ProjectSceneV2,
  order: readonly OfficialSelectionRef[],
  activeStoreyId: string | null | undefined
): OfficialSelectionBounds | null {
  for (const ref of order) {
    const b = officialSelectionBounds(scene, ref);
    if (!b) continue;
    if (activeStoreyId && b.storeyId && b.storeyId !== activeStoreyId) continue;
    return b;
  }
  return null;
}

/** Fraction of the view the selection should fill. */
export const ZOOM_SELECTION_FILL = 0.8;
/** Point markers and very small objects are shown at least this wide (metres). */
export const ZOOM_SELECTION_MIN_EXTENT_M = 2;

function expandAxis(min: number, max: number, minExtent: number): [number, number] {
  const size = max - min;
  if (size >= minExtent) return [min, max];
  const c = (min + max) / 2;
  return [c - minExtent / 2, c + minExtent / 2];
}

/**
 * Fit a screen-space box (given in view units at zoom 1 / pan 0) into the view.
 * See planViewTransform: live = centre + (base - centre) * zoom + pan.
 */
export function planZoomToFitBaseScreenBox(
  base: { minX: number; maxX: number; minY: number; maxY: number },
  viewW: number,
  viewH: number,
  fill = ZOOM_SELECTION_FILL
): PlanZoom | null {
  const w = base.maxX - base.minX;
  const h = base.maxY - base.minY;
  if (!(viewW > 0) || !(viewH > 0) || !Number.isFinite(w) || !Number.isFinite(h)) return null;
  const zw = w > 1e-9 ? (viewW * fill) / w : Infinity;
  const zh = h > 1e-9 ? (viewH * fill) / h : Infinity;
  let zoom = Math.min(zw, zh);
  if (!Number.isFinite(zoom)) zoom = clampPlanZoom(Infinity);
  zoom = clampPlanZoom(zoom);
  const cx = (base.minX + base.maxX) / 2;
  const cy = (base.minY + base.maxY) / 2;
  return {
    zoom,
    panX: -(cx - viewW / 2) * zoom,
    panY: -(cy - viewH / 2) * zoom,
  };
}

/** Top plan: user zoom/pan that fits the selection box. */
export function topPlanZoomForSelection(
  bounds: OfficialSelectionBounds,
  ctx: {
    world: { minX: number; minY: number; depth: number };
    fitOx: number;
    fitOy: number;
    fitScale: number;
    viewW: number;
    viewH: number;
  }
): PlanZoom | null {
  if (!(ctx.fitScale > 0)) return null;
  const minExtent = bounds.point ? ZOOM_SELECTION_MIN_EXTENT_M : 0.5;
  const [minX, maxX] = expandAxis(bounds.minX, bounds.maxX, minExtent);
  const [minY, maxY] = expandAxis(bounds.minY, bounds.maxY, minExtent);
  const sx = (x: number) => ctx.fitOx + (x - ctx.world.minX) * ctx.fitScale;
  // Plan +Y is screen-up.
  const sy = (y: number) => ctx.fitOy + (ctx.world.minY + ctx.world.depth - y) * ctx.fitScale;
  return planZoomToFitBaseScreenBox(
    { minX: sx(minX), maxX: sx(maxX), minY: sy(maxY), maxY: sy(minY) },
    ctx.viewW,
    ctx.viewH
  );
}

/** Front / Side elevation: user zoom/pan that fits the projected selection box. */
export function elevationPlanZoomForSelection(
  bounds: OfficialSelectionBounds,
  ctx: {
    mode: "front" | "side";
    minA: number;
    elev: number;
    storeyHeightM: number;
    padM: number;
    fitOx: number;
    fitOy: number;
    fitScale: number;
    viewW: number;
    viewH: number;
  }
): PlanZoom | null {
  if (!(ctx.fitScale > 0)) return null;
  const minExtent = bounds.point ? ZOOM_SELECTION_MIN_EXTENT_M : 0.5;
  const a0 = ctx.mode === "front" ? bounds.minX : bounds.minY;
  const a1 = ctx.mode === "front" ? bounds.maxX : bounds.maxY;
  const [minA, maxA] = expandAxis(a0, a1, minExtent);
  const [minZ, maxZ] = expandAxis(bounds.minZ, bounds.maxZ, bounds.point ? ZOOM_SELECTION_MIN_EXTENT_M : 0.5);
  const sx = (a: number) => ctx.fitOx + (a - ctx.minA + 1) * ctx.fitScale;
  const sy = (z: number) =>
    ctx.fitOy + (ctx.padM + ctx.elev + ctx.storeyHeightM - (ctx.elev + z)) * ctx.fitScale;
  return planZoomToFitBaseScreenBox(
    { minX: sx(minA), maxX: sx(maxA), minY: sy(maxZ), maxY: sy(minZ) },
    ctx.viewW,
    ctx.viewH
  );
}

export type OrbitPose = {
  position: [number, number, number];
  target: [number, number, number];
};

/**
 * 3D orbit that keeps the current viewing direction and moves / dollies so the
 * selection box is centred and fills the view. The editor mirrors the model in
 * X about `mirrorPivotX`, so world X is mapped to 2 * pivot - x.
 * z is height above the storey floor; `elev` is the storey elevation.
 */
export function orbitPoseForSelection(
  bounds: OfficialSelectionBounds,
  current: OrbitPose,
  ctx: { mirrorPivotX: number; elev: number; fovDeg: number; aspect: number }
): OrbitPose | null {
  const minExtent = bounds.point ? ZOOM_SELECTION_MIN_EXTENT_M : 0.5;
  const [minX, maxX] = expandAxis(bounds.minX, bounds.maxX, minExtent);
  const [minY, maxY] = expandAxis(bounds.minY, bounds.maxY, minExtent);
  const [minZ, maxZ] = expandAxis(bounds.minZ, bounds.maxZ, bounds.point ? 1 : 0.5);
  const wx = (minX + maxX) / 2;
  const wy = (minY + maxY) / 2;
  const wz = ctx.elev + (minZ + maxZ) / 2;
  const pivot = Number.isFinite(ctx.mirrorPivotX) ? ctx.mirrorPivotX : 0;
  const target: [number, number, number] = [2 * pivot - wx, wz, wy];
  const radius = Math.max(0.25, Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) / 2);
  const fov = ((ctx.fovDeg > 0 ? ctx.fovDeg : 45) * Math.PI) / 180;
  const aspect = ctx.aspect > 1e-6 && Number.isFinite(ctx.aspect) ? ctx.aspect : 1.5;
  const halfV = fov / 2;
  const halfH = Math.atan(Math.tan(halfV) * aspect);
  const dist = (radius / Math.sin(Math.min(halfV, halfH))) / ZOOM_SELECTION_FILL;
  let dx = current.position[0] - current.target[0];
  let dy = current.position[1] - current.target[1];
  let dz = current.position[2] - current.target[2];
  let len = Math.hypot(dx, dy, dz);
  if (!(len > 1e-9) || !Number.isFinite(len)) {
    // Default editor oblique: from the south, slightly east, above.
    dx = 0.12;
    dy = 0.92;
    dz = -0.42;
    len = Math.hypot(dx, dy, dz);
  }
  const d = Math.max(0.05, dist);
  return {
    position: [target[0] + (dx / len) * d, target[1] + (dy / len) * d, target[2] + (dz / len) * d],
    target,
  };
}

/**
 * Status-bar selection count: how many selected objects still exist.
 * Uses the same newest-first selection list as Zoom to selection, so a
 * selected room plus a selected fixture counts as 2.
 */
export function officialSelectionCount(
  scene: ProjectSceneV2,
  order: readonly OfficialSelectionRef[]
): number {
  let n = 0;
  for (const ref of order) {
    if (officialSelectionBounds(scene, ref)) n += 1;
  }
  return n;
}
