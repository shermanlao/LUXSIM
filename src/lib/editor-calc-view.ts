import { pointInOrOnPolygon, pointInPolygon, roomBounds, type RoomV2, type Vec2 } from "@luxsim/project-io";
import type { Camera3dView } from "@luxsim/project-io";

/** Visible plan rectangle in world metres (Top / Bottom). */
export type PlanAabb = {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
};

/** Visible Front/Side elevation range in world metres. */
export type ElevationRange = {
  mode: "front" | "side";
  aMin: number;
  aMax: number;
  zMin: number;
  zMax: number;
};

/** Perspective frustum query in the official editor 3D camera space. */
export type Persp3dFrustumQuery = {
  position: Camera3dView["position"];
  target: Camera3dView["target"];
  /** Vertical field of view in degrees (official Canvas default is 45). */
  fovDeg: number;
  aspect: number;
  near: number;
  far: number;
  /**
   * X pivot of the official mirrored scene root (BuildingScene3D start target X).
   * Room plan X maps to Three world X as `2 * mirrorPivotX - planX`.
   */
  mirrorPivotX: number;
  /**
   * Set when the 3D view uses the orthographic projection. Half of the visible
   * world height at the view (width = half height x aspect). Parallel sides.
   */
  orthoHalfHeight?: number;
};

export type CalcViewQuery =
  | { kind: "plan"; aabb: PlanAabb; storeyId: string }
  | { kind: "elevation"; range: ElevationRange; storeyId: string; elevationM: number }
  | {
      kind: "persp3d";
      frustum: Persp3dFrustumQuery;
      storeyId: string;
      elevationM: number;
      /** When set, only this room is displayed in the 3D view (editor isolation). */
      isolateRoomId: string | null;
    };

export type PlanScreenTransform = { scale: number; ox: number; oy: number };

/**
 * Invert the official Top plan screen transform to the visible world AABB.
 * Matches TopView2D `toWorld` / `toScreen` (Y up in world, Y down on screen).
 */
export function visibleWorldAabbFromPlanScreen(
  world: { minX: number; minY: number; depth: number },
  transform: PlanScreenTransform,
  viewW: number,
  viewH: number
): PlanAabb {
  const { scale, ox, oy } = transform;
  const safeScale = scale !== 0 && Number.isFinite(scale) ? scale : 1;
  const x0 = world.minX + (0 - ox) / safeScale;
  const x1 = world.minX + (viewW - ox) / safeScale;
  const yTop = world.minY + world.depth - (0 - oy) / safeScale;
  const yBot = world.minY + world.depth - (viewH - oy) / safeScale;
  return {
    minX: Math.min(x0, x1),
    maxX: Math.max(x0, x1),
    minY: Math.min(yTop, yBot),
    maxY: Math.max(yTop, yBot),
  };
}

/**
 * Invert the official Front/Side elevation screen transform to the visible range.
 * Matches ElevationView2D `clientToWorld` / `toScreen`.
 */
export function visibleElevationRangeFromScreen(
  mode: "front" | "side",
  opts: {
    minA: number;
    elev: number;
    storeyHeightM: number;
    padM: number;
    transform: PlanScreenTransform;
    viewW: number;
    viewH: number;
  }
): ElevationRange {
  const { scale, ox, oy } = opts.transform;
  const safeScale = scale !== 0 && Number.isFinite(scale) ? scale : 1;
  const a0 = opts.minA - 1 + (0 - ox) / safeScale;
  const a1 = opts.minA - 1 + (opts.viewW - ox) / safeScale;
  const z0 = opts.elev + opts.storeyHeightM - ((0 - oy) / safeScale - opts.padM);
  const z1 = opts.elev + opts.storeyHeightM - ((opts.viewH - oy) / safeScale - opts.padM);
  return {
    mode,
    aMin: Math.min(a0, a1),
    aMax: Math.max(a0, a1),
    zMin: Math.min(z0, z1),
    zMax: Math.max(z0, z1),
  };
}

function rangesOverlap(a0: number, a1: number, b0: number, b1: number): boolean {
  return a0 <= b1 && b0 <= a1;
}

function pointInAabb(p: Vec2, aabb: PlanAabb): boolean {
  return p.x >= aabb.minX && p.x <= aabb.maxX && p.y >= aabb.minY && p.y <= aabb.maxY;
}

function segmentsIntersect(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const cdx = d.x - c.x;
  const cdy = d.y - c.y;
  const den = abx * cdy - aby * cdx;
  if (Math.abs(den) < 1e-12) {
    // Colinear / parallel: treat as non-crossing for this edge pair.
    return false;
  }
  const acx = c.x - a.x;
  const acy = c.y - a.y;
  const t = (acx * cdy - acy * cdx) / den;
  const u = (acx * aby - acy * abx) / den;
  return t >= -1e-9 && t <= 1 + 1e-9 && u >= -1e-9 && u <= 1 + 1e-9;
}

/** True when the room plan polygon intersects the visible plan AABB (partial counts). */
export function roomIntersectsPlanAabb(room: RoomV2, aabb: PlanAabb): boolean {
  const poly = room.polygon;
  if (poly.length < 3) return false;
  const b = roomBounds(room);
  if (!rangesOverlap(b.minX, b.maxX, aabb.minX, aabb.maxX)) return false;
  if (!rangesOverlap(b.minY, b.maxY, aabb.minY, aabb.maxY)) return false;

  for (const p of poly) {
    if (pointInAabb(p, aabb)) return true;
  }

  const corners: Vec2[] = [
    { x: aabb.minX, y: aabb.minY },
    { x: aabb.maxX, y: aabb.minY },
    { x: aabb.maxX, y: aabb.maxY },
    { x: aabb.minX, y: aabb.maxY },
  ];
  for (const c of corners) {
    if (pointInPolygon(c, poly)) return true;
  }

  const boxEdges: [Vec2, Vec2][] = [
    [corners[0]!, corners[1]!],
    [corners[1]!, corners[2]!],
    [corners[2]!, corners[3]!],
    [corners[3]!, corners[0]!],
  ];
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i]!;
    const bPt = poly[(i + 1) % poly.length]!;
    for (const [c, d] of boxEdges) {
      if (segmentsIntersect(a, bPt, c, d)) return true;
    }
  }
  return false;
}

/** True when the room's elevation rectangle intersects the visible Front/Side range. */
export function roomIntersectsElevationRange(
  room: RoomV2,
  elevationM: number,
  range: ElevationRange
): boolean {
  const b = roomBounds(room);
  const a0 = range.mode === "front" ? b.minX : b.minY;
  const a1 = range.mode === "front" ? b.maxX : b.maxY;
  const z0 = elevationM;
  const z1 = elevationM + room.heightM;
  return rangesOverlap(a0, a1, range.aMin, range.aMax) && rangesOverlap(z0, z1, range.zMin, range.zMax);
}

export type Vec3 = { x: number; y: number; z: number };
export type Plane = { nx: number; ny: number; nz: number; d: number };

function sub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}
function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}
function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}
function normalize(v: Vec3): Vec3 {
  const len = Math.hypot(v.x, v.y, v.z);
  if (!(len > 1e-12)) return { x: 0, y: 1, z: 0 };
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}
function scale(v: Vec3, s: number): Vec3 {
  return { x: v.x * s, y: v.y * s, z: v.z * s };
}
function add(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

function planeFromPointNormal(p: Vec3, n: Vec3): Plane {
  const nn = normalize(n);
  return { nx: nn.x, ny: nn.y, nz: nn.z, d: -dot(nn, p) };
}

/** Near/far corner order used by official frustum helpers. */
export type FrustumCorners = {
  ntl: Vec3;
  ntr: Vec3;
  nbl: Vec3;
  nbr: Vec3;
  ftl: Vec3;
  ftr: Vec3;
  fbl: Vec3;
  fbr: Vec3;
};

export type FrustumGeometry = {
  planes: Plane[];
  corners: FrustumCorners;
  eye: Vec3;
};

/** Build frustum planes + corners from an orbit camera look-at pose. */
export function frustumGeometryFromOrbitCamera(frustum: Persp3dFrustumQuery): FrustumGeometry {
  const eye: Vec3 = { x: frustum.position[0], y: frustum.position[1], z: frustum.position[2] };
  const target: Vec3 = { x: frustum.target[0], y: frustum.target[1], z: frustum.target[2] };
  const worldUp: Vec3 = { x: 0, y: 1, z: 0 };
  const forward = normalize(sub(target, eye));
  let right = cross(forward, worldUp);
  if (Math.hypot(right.x, right.y, right.z) < 1e-9) {
    right = { x: 1, y: 0, z: 0 };
  } else {
    right = normalize(right);
  }
  const up = normalize(cross(right, forward));
  const fov = (Math.max(1, Math.min(179, frustum.fovDeg)) * Math.PI) / 180;
  const aspect = frustum.aspect > 1e-6 && Number.isFinite(frustum.aspect) ? frustum.aspect : 1.5;
  const near = Math.max(1e-4, frustum.near);
  const far = Math.max(near + 1e-3, frustum.far);
  const ortho =
    typeof frustum.orthoHalfHeight === "number" &&
    Number.isFinite(frustum.orthoHalfHeight) &&
    frustum.orthoHalfHeight > 0;
  const nearH = ortho ? (frustum.orthoHalfHeight as number) : Math.tan(fov / 2) * near;
  const nearW = nearH * aspect;
  const farH = ortho ? nearH : Math.tan(fov / 2) * far;
  const farW = farH * aspect;

  const nearC = add(eye, scale(forward, near));
  const farC = add(eye, scale(forward, far));

  const ntl = add(add(nearC, scale(up, nearH)), scale(right, -nearW));
  const ntr = add(add(nearC, scale(up, nearH)), scale(right, nearW));
  const nbl = add(add(nearC, scale(up, -nearH)), scale(right, -nearW));
  const nbr = add(add(nearC, scale(up, -nearH)), scale(right, nearW));
  const ftl = add(add(farC, scale(up, farH)), scale(right, -farW));
  const ftr = add(add(farC, scale(up, farH)), scale(right, farW));
  const fbl = add(add(farC, scale(up, -farH)), scale(right, -farW));
  const fbr = add(add(farC, scale(up, -farH)), scale(right, farW));

  const planes = [
    planeFromPointNormal(nearC, forward), // near
    planeFromPointNormal(farC, scale(forward, -1)), // far
    planeFromPointNormal(ntl, cross(sub(nbl, ntl), sub(ftl, ntl))), // left
    planeFromPointNormal(ntr, cross(sub(ftr, ntr), sub(nbr, ntr))), // right
    planeFromPointNormal(ntl, cross(sub(ftr, ntl), sub(ntr, ntl))), // top
    planeFromPointNormal(nbl, cross(sub(nbr, nbl), sub(fbl, nbl))), // bottom
  ];
  return {
    planes,
    corners: { ntl, ntr, nbl, nbr, ftl, ftr, fbl, fbr },
    eye,
  };
}

/** Build six frustum planes (inward normals) from an orbit camera look-at pose. */
export function frustumPlanesFromOrbitCamera(frustum: Persp3dFrustumQuery): Plane[] {
  return frustumGeometryFromOrbitCamera(frustum).planes;
}

function aabbOutsidePlane(
  min: Vec3,
  max: Vec3,
  plane: Plane
): boolean {
  // Pick the AABB corner most aligned with the plane normal (p-vertex).
  const x = plane.nx >= 0 ? max.x : min.x;
  const y = plane.ny >= 0 ? max.y : min.y;
  const z = plane.nz >= 0 ? max.z : min.z;
  return plane.nx * x + plane.ny * y + plane.nz * z + plane.d < 0;
}

/**
 * Map a plan-space point into the official BuildingScene3D world after the
 * mirrored root (scale X = -1 about mirrorPivotX).
 */
export function planPointToMirroredThree(
  planX: number,
  planY: number,
  planZ: number,
  mirrorPivotX: number
): Vec3 {
  // planToThree → (x, z, y), then mirror X about pivot.
  return {
    x: 2 * mirrorPivotX - planX,
    y: planZ,
    z: planY,
  };
}

function planeDistance(p: Vec3, plane: Plane): number {
  return plane.nx * p.x + plane.ny * p.y + plane.nz * p.z + plane.d;
}

function pointInsideFrustum(p: Vec3, planes: Plane[]): boolean {
  for (const plane of planes) {
    if (planeDistance(p, plane) < -1e-7) return false;
  }
  return true;
}

/** Clip a segment against inward half-spaces; true when any portion remains. */
export function segmentIntersectsFrustum(a: Vec3, b: Vec3, planes: Plane[]): boolean {
  let tEnter = 0;
  let tLeave = 1;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  for (const plane of planes) {
    const distA = planeDistance(a, plane);
    const den = plane.nx * dx + plane.ny * dy + plane.nz * dz;
    if (Math.abs(den) < 1e-12) {
      if (distA < -1e-7) return false;
      continue;
    }
    const t = -distA / den;
    if (den > 0) {
      if (t > tEnter) tEnter = t;
    } else if (t < tLeave) {
      tLeave = t;
    }
    if (tEnter > tLeave + 1e-9) return false;
  }
  return tEnter <= tLeave + 1e-9;
}

/** Map mirrored Three world back to plan (x,y) and height z. */
export function mirroredThreeToPlan(
  p: Vec3,
  mirrorPivotX: number
): { x: number; y: number; z: number } {
  return {
    x: 2 * mirrorPivotX - p.x,
    y: p.z,
    z: p.y,
  };
}

function pointInsideRoomPrism(
  p: Vec3,
  room: RoomV2,
  elevationM: number,
  mirrorPivotX: number
): boolean {
  const plan = mirroredThreeToPlan(p, mirrorPivotX);
  const z0 = elevationM;
  const z1 = elevationM + Math.max(0, room.heightM);
  if (plan.z < z0 - 1e-7 || plan.z > z1 + 1e-7) return false;
  if (room.polygon.length < 3) return false;
  return pointInOrOnPolygon({ x: plan.x, y: plan.y }, room.polygon);
}

/** True when a Three-space segment intersects the extruded room prism. */
export function segmentIntersectsRoomPrism(
  a: Vec3,
  b: Vec3,
  room: RoomV2,
  elevationM: number,
  mirrorPivotX: number
): boolean {
  if (room.polygon.length < 3) return false;
  const z0 = elevationM;
  const z1 = elevationM + Math.max(0, room.heightM);
  // Clip to the height slab (Three Y = plan Z).
  let tEnter = 0;
  let tLeave = 1;
  const dy = b.y - a.y;
  for (const [bound, sign] of [
    [z0, 1],
    [z1, -1],
  ] as const) {
    // sign>0 → inside when y >= z0; sign<0 → inside when y <= z1
    const distA = sign > 0 ? a.y - bound : bound - a.y;
    const den = sign > 0 ? dy : -dy;
    if (Math.abs(den) < 1e-12) {
      if (distA < -1e-7) return false;
      continue;
    }
    const t = -distA / den;
    if (den > 0) {
      if (t > tEnter) tEnter = t;
    } else if (t < tLeave) {
      tLeave = t;
    }
    if (tEnter > tLeave + 1e-9) return false;
  }
  const lerp = (t: number): Vec3 => ({
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
  });
  const aClipped = lerp(tEnter);
  const bClipped = lerp(tLeave);
  if (pointInsideRoomPrism(aClipped, room, elevationM, mirrorPivotX)) return true;
  if (pointInsideRoomPrism(bClipped, room, elevationM, mirrorPivotX)) return true;
  const pa = mirroredThreeToPlan(aClipped, mirrorPivotX);
  const pb = mirroredThreeToPlan(bClipped, mirrorPivotX);
  const poly = room.polygon;
  for (let i = 0; i < poly.length; i += 1) {
    const e0 = poly[i]!;
    const e1 = poly[(i + 1) % poly.length]!;
    if (segmentsIntersect({ x: pa.x, y: pa.y }, { x: pb.x, y: pb.y }, e0, e1)) return true;
  }
  return false;
}

function roomPrismVerticesMirrored(
  room: RoomV2,
  elevationM: number,
  mirrorPivotX: number
): Vec3[] {
  const z0 = elevationM;
  const z1 = elevationM + Math.max(0, room.heightM);
  const out: Vec3[] = [];
  for (const p of room.polygon) {
    out.push(planPointToMirroredThree(p.x, p.y, z0, mirrorPivotX));
    out.push(planPointToMirroredThree(p.x, p.y, z1, mirrorPivotX));
  }
  return out;
}

function roomPrismEdgesMirrored(
  room: RoomV2,
  elevationM: number,
  mirrorPivotX: number
): [Vec3, Vec3][] {
  const z0 = elevationM;
  const z1 = elevationM + Math.max(0, room.heightM);
  const poly = room.polygon;
  const edges: [Vec3, Vec3][] = [];
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    const a0 = planPointToMirroredThree(a.x, a.y, z0, mirrorPivotX);
    const a1 = planPointToMirroredThree(a.x, a.y, z1, mirrorPivotX);
    const b0 = planPointToMirroredThree(b.x, b.y, z0, mirrorPivotX);
    const b1 = planPointToMirroredThree(b.x, b.y, z1, mirrorPivotX);
    edges.push([a0, b0], [a1, b1], [a0, a1]);
  }
  return edges;
}

function frustumEdgeList(corners: FrustumCorners): [Vec3, Vec3][] {
  const { ntl, ntr, nbl, nbr, ftl, ftr, fbl, fbr } = corners;
  return [
    [ntl, ntr],
    [ntr, nbr],
    [nbr, nbl],
    [nbl, ntl],
    [ftl, ftr],
    [ftr, fbr],
    [fbr, fbl],
    [fbl, ftl],
    [ntl, ftl],
    [ntr, ftr],
    [nbr, fbr],
    [nbl, fbl],
  ];
}

/**
 * Legacy quick test: extruded axis-aligned room bounds vs frustum.
 * Kept for comparison — official membership uses the polygonal prism.
 */
export function roomExtrudedAabbIntersectsFrustum(
  room: RoomV2,
  elevationM: number,
  frustum: Persp3dFrustumQuery
): boolean {
  const b = roomBounds(room);
  const z0 = elevationM;
  const z1 = elevationM + room.heightM;
  const corners = [
    planPointToMirroredThree(b.minX, b.minY, z0, frustum.mirrorPivotX),
    planPointToMirroredThree(b.maxX, b.minY, z0, frustum.mirrorPivotX),
    planPointToMirroredThree(b.minX, b.maxY, z0, frustum.mirrorPivotX),
    planPointToMirroredThree(b.maxX, b.maxY, z0, frustum.mirrorPivotX),
    planPointToMirroredThree(b.minX, b.minY, z1, frustum.mirrorPivotX),
    planPointToMirroredThree(b.maxX, b.minY, z1, frustum.mirrorPivotX),
    planPointToMirroredThree(b.minX, b.maxY, z1, frustum.mirrorPivotX),
    planPointToMirroredThree(b.maxX, b.maxY, z1, frustum.mirrorPivotX),
  ];
  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity,
    maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;
  for (const c of corners) {
    minX = Math.min(minX, c.x);
    minY = Math.min(minY, c.y);
    minZ = Math.min(minZ, c.z);
    maxX = Math.max(maxX, c.x);
    maxY = Math.max(maxY, c.y);
    maxZ = Math.max(maxZ, c.z);
  }
  const min = { x: minX, y: minY, z: minZ };
  const max = { x: maxX, y: maxY, z: maxZ };
  const planes = frustumPlanesFromOrbitCamera(frustum);
  for (const plane of planes) {
    if (aabbOutsidePlane(min, max, plane)) return false;
  }
  return true;
}

/**
 * True when the official extruded polygonal prism (room polygon × height)
 * intersects the camera frustum in mirrored Three space (partial counts).
 */
export function roomIntersectsFrustum(
  room: RoomV2,
  elevationM: number,
  frustum: Persp3dFrustumQuery
): boolean {
  if (room.polygon.length < 3) return false;
  // Fast reject with the extruded AABB — if that misses, the prism misses too.
  if (!roomExtrudedAabbIntersectsFrustum(room, elevationM, frustum)) return false;

  const geom = frustumGeometryFromOrbitCamera(frustum);
  const { planes, corners, eye } = geom;
  const pivot = frustum.mirrorPivotX;
  const prismVerts = roomPrismVerticesMirrored(room, elevationM, pivot);

  // Separating frustum plane against prism vertices.
  for (const plane of planes) {
    let anyInside = false;
    for (const v of prismVerts) {
      if (planeDistance(v, plane) >= -1e-7) {
        anyInside = true;
        break;
      }
    }
    if (!anyInside) return false;
  }

  for (const v of prismVerts) {
    if (pointInsideFrustum(v, planes)) return true;
  }
  if (pointInsideRoomPrism(eye, room, elevationM, pivot)) return true;
  for (const c of Object.values(corners)) {
    if (pointInsideRoomPrism(c, room, elevationM, pivot)) return true;
  }

  for (const [a, b] of roomPrismEdgesMirrored(room, elevationM, pivot)) {
    if (segmentIntersectsFrustum(a, b, planes)) return true;
  }
  for (const [a, b] of frustumEdgeList(corners)) {
    if (segmentIntersectsRoomPrism(a, b, room, elevationM, pivot)) return true;
  }
  return false;
}

/** Rooms the current editor view actually displays (before geometry clipping). */
export function displayedRoomsForViewQuery(
  rooms: RoomV2[],
  query: CalcViewQuery
): RoomV2[] {
  const onStorey = rooms.filter((r) => r.storeyId === query.storeyId);
  if (query.kind === "persp3d" && query.isolateRoomId) {
    return onStorey.filter((r) => r.id === query.isolateRoomId);
  }
  return onStorey;
}

/** Geometry test for one displayed room against the current-view query. */
export function roomIntersectsViewQuery(room: RoomV2, query: CalcViewQuery): boolean {
  if (query.kind === "plan") return roomIntersectsPlanAabb(room, query.aabb);
  if (query.kind === "elevation") {
    return roomIntersectsElevationRange(room, query.elevationM, query.range);
  }
  return roomIntersectsFrustum(room, query.elevationM, query.frustum);
}
