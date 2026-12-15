/**
 * Diffuse radiosity among one room enclosure (floor + ceiling + walls).
 *
 * Form factors: exact differential-area → polygon contour formula with the
 * receiving rectangle clipped to the source horizon, averaged over source
 * sub-samples that adapt to the pair distance (replaces the earlier centroid
 * approximation, which overestimated nearby and shared-edge pairs). Plan-
 * projection visibility for an extruded polygon. Design-assist only — not a
 * certified radiosity kernel.
 *
 * The electric workplane, automatic wall / user vertical calc surfaces,
 * ceiling and tilted calc surfaces, and daylight IRC (workplane) all use
 * this one enclosure mesh. Room-to-room exchange through official doors is
 * modelled as transmitting aperture sources (see apertures on the solve /
 * gather path), for electric interreflection and for daylight IRC.
 * Design-assist only.
 */
import { isDirectOccluded, totalDirectIlluminance } from "./direct";
import type { DirectOccluder, LuminaireInstance, RoomSpec } from "./types";
import type { Vec3 } from "./geometry";

/** Finer target patch size (was 1 m before the finer-mesh slice). */
export const RADIOSITY_TARGET_PATCH_M = 0.5;
/** Hard patch cap (was 300). Over the cap, the target size grows by 1.35. */
export const RADIOSITY_MAX_PATCHES = 900;
export const RADIOSITY_WALL_MERGE_DEG = 20;
export const RADIOSITY_WALL_ABSORB_SHORT_M = 0.15;
export const RADIOSITY_WALL_MIN_EDGE_M = 0.02;
export const RADIOSITY_R_MIN_M = 0.05;
export const RADIOSITY_VIS_SAMPLES = 8;
export const RADIOSITY_DIRECT_SAMPLES = 5;
/**
 * Adaptive source subdivision for patch → patch form factors: a source patch is
 * split (quadtree, longest side first) while its longest side exceeds
 * RADIOSITY_FF_SUBDIV_RATIO × the distance between the sub-patch centroid and
 * the receiving patch centroid, up to RADIOSITY_FF_MAX_SUBDIV_DEPTH splits.
 */
export const RADIOSITY_FF_SUBDIV_RATIO = 0.5;
export const RADIOSITY_FF_MAX_SUBDIV_DEPTH = 4;
/** Multi-sample direct offsets reach 0.35 of the cell size. */
const DIRECT_SAMPLE_FRACTION = 0.35;

export type RadiosityKind = "floor" | "ceiling" | "wall";

export interface PlanPoint {
  x: number;
  y: number;
}

export interface RadiosityPatch {
  kind: RadiosityKind;
  centroid: Vec3;
  normal: Vec3;
  area: number;
  rho: number;
  /** Half-extents in local u/v for multi-sample direct (metres). */
  halfU: number;
  halfV: number;
  /** In-plane tangent for multi-sample offsets. */
  uDir: Vec3;
  vDir: Vec3;
  /**
   * Geometric half-extents of the patch rectangle along uDir / vDir (metres).
   * Used for form factors. Floor / ceiling edge cells that are kept by their
   * centroid but only partly inside the polygon are treated as full rectangles.
   */
  rectHalfU: number;
  rectHalfV: number;
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

function clampBounces(bounces: number): number {
  return Math.max(1, Math.min(5, Math.round(bounces)));
}

export function signedPolygonArea(polygon: PlanPoint[]): number {
  let sum = 0;
  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i]!;
    const b = polygon[(i + 1) % polygon.length]!;
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

export function polygonAreaAbs(polygon: PlanPoint[]): number {
  return Math.abs(signedPolygonArea(polygon));
}

/** Ray-crossing point-in-polygon (same convention as project-io). */
export function pointInPolygon(point: PlanPoint, polygon: PlanPoint[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const pi = polygon[i]!;
    const pj = polygon[j]!;
    const intersect =
      pi.y > point.y !== pj.y > point.y &&
      point.x < ((pj.x - pi.x) * (point.y - pi.y)) / (pj.y - pi.y + 1e-12) + pi.x;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function pointInOrOnPolygon(
  point: PlanPoint,
  polygon: PlanPoint[],
  epsM = 1e-4
): boolean {
  if (polygon.length < 3) return false;
  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i]!;
    const b = polygon[(i + 1) % polygon.length]!;
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const apx = point.x - a.x;
    const apy = point.y - a.y;
    const len2 = abx * abx + aby * aby;
    if (len2 <= epsM * epsM) {
      if (Math.hypot(apx, apy) <= epsM) return true;
      continue;
    }
    const t = (apx * abx + apy * aby) / len2;
    if (t >= -1e-9 && t <= 1 + 1e-9) {
      const dx = point.x - (a.x + t * abx);
      const dy = point.y - (a.y + t * aby);
      if (Math.hypot(dx, dy) <= epsM) return true;
    }
  }
  return pointInPolygon(point, polygon);
}

/**
 * Room floor polygon in the same AABB-local frame as luminaires.
 * When omitted, use the axis-aligned rectangle [0, width] × [0, depth].
 */
export function resolveRoomPolygon(
  room: RoomSpec,
  polygon?: PlanPoint[] | null
): PlanPoint[] {
  if (polygon && polygon.length >= 3) {
    return polygon.map((p) => ({ x: p.x, y: p.y }));
  }
  return [
    { x: 0, y: 0 },
    { x: room.width, y: 0 },
    { x: room.width, y: room.depth },
    { x: 0, y: room.depth },
  ];
}

function turnDeg(a: PlanPoint, b: PlanPoint, c: PlanPoint): number {
  const lx = b.x - a.x;
  const ly = b.y - a.y;
  const mx = c.x - b.x;
  const my = c.y - b.y;
  return (Math.atan2(lx * my - ly * mx, lx * mx + ly * my) * 180) / Math.PI;
}

/**
 * Merge nearly colinear wall edges (≤ 20°, absorb short fillets) into straight
 * chords for patching, while visibility still uses the full outline polygon.
 * Same thresholds as project-io wall-surfaces WALL_MERGE_DEG.
 */
export function mergeWallEdges(
  polygon: PlanPoint[],
  opts?: { mergeDeg?: number; absorbShortM?: number; minEdgeM?: number }
): Array<{ a: PlanPoint; b: PlanPoint; lengthM: number }> {
  const n = polygon.length;
  if (n < 2) return [];
  const mergeDeg = opts?.mergeDeg ?? RADIOSITY_WALL_MERGE_DEG;
  const absorbShortM = opts?.absorbShortM ?? RADIOSITY_WALL_ABSORB_SHORT_M;
  const minEdgeM = opts?.minEdgeM ?? RADIOSITY_WALL_MIN_EDGE_M;

  const raw: { a: PlanPoint; b: PlanPoint; lengthM: number }[] = [];
  for (let i = 0; i < n; i += 1) {
    const a = polygon[i]!;
    const b = polygon[(i + 1) % n]!;
    const lengthM = Math.hypot(b.x - a.x, b.y - a.y);
    if (lengthM < minEdgeM) continue;
    raw.push({ a: { ...a }, b: { ...b }, lengthM });
  }
  if (!raw.length) return [];

  const merged: { a: PlanPoint; b: PlanPoint; lengthM: number }[] = [];
  let start = raw[0]!.a;
  let end = raw[0]!.b;
  let prev = raw[0]!;

  for (let i = 1; i < raw.length; i += 1) {
    const cur = raw[i]!;
    const turn = Math.abs(turnDeg(prev.a, prev.b, cur.b));
    const absorb = cur.lengthM < absorbShortM || prev.lengthM < absorbShortM;
    if (turn < mergeDeg || absorb) {
      end = cur.b;
      prev = { a: start, b: end, lengthM: Math.hypot(end.x - start.x, end.y - start.y) };
    } else {
      const lengthM = Math.hypot(end.x - start.x, end.y - start.y);
      if (lengthM >= minEdgeM) merged.push({ a: { ...start }, b: { ...end }, lengthM });
      start = cur.a;
      end = cur.b;
      prev = cur;
    }
  }

  // Close the loop: maybe merge last with first.
  if (merged.length) {
    const first = merged[0]!;
    const closeTurn = Math.abs(turnDeg({ x: start.x, y: start.y }, end, first.b));
    const closeLen = Math.hypot(end.x - start.x, end.y - start.y);
    const closeAbsorb =
      first.lengthM < absorbShortM || closeLen < absorbShortM;
    if (closeTurn < mergeDeg || closeAbsorb) {
      merged.shift();
      const a = start;
      const b = first.b;
      const lengthM = Math.hypot(b.x - a.x, b.y - a.y);
      if (lengthM >= minEdgeM) merged.push({ a: { ...a }, b: { ...b }, lengthM });
    } else {
      const lengthM = Math.hypot(end.x - start.x, end.y - start.y);
      if (lengthM >= minEdgeM) merged.push({ a: { ...start }, b: { ...end }, lengthM });
    }
  } else {
    const lengthM = Math.hypot(end.x - start.x, end.y - start.y);
    if (lengthM >= minEdgeM) merged.push({ a: { ...start }, b: { ...end }, lengthM });
  }

  return merged;
}

function inwardNormal2d(a: PlanPoint, b: PlanPoint, ccw: boolean): PlanPoint {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const left = { x: -dy / len, y: dx / len };
  return ccw ? left : { x: -left.x, y: -left.y };
}

function polygonBounds(polygon: PlanPoint[]): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of polygon) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return { minX, minY, maxX, maxY };
}

function buildHorizontalPatches(
  polygon: PlanPoint[],
  kind: "floor" | "ceiling",
  z: number,
  normalZ: number,
  rho: number,
  patchM: number
): RadiosityPatch[] {
  const areaTarget = polygonAreaAbs(polygon);
  if (!(areaTarget > 1e-9)) return [];
  const b = polygonBounds(polygon);
  const width = Math.max(b.maxX - b.minX, 1e-6);
  const depth = Math.max(b.maxY - b.minY, 1e-6);
  const nx = Math.max(1, Math.round(width / patchM));
  const ny = Math.max(1, Math.round(depth / patchM));
  const cellW = width / nx;
  const cellD = depth / ny;
  const normal: Vec3 = { x: 0, y: 0, z: normalZ };
  const uDir: Vec3 = { x: 1, y: 0, z: 0 };
  const vDir: Vec3 = { x: 0, y: 1, z: 0 };
  const raw: RadiosityPatch[] = [];
  let rawArea = 0;
  for (let j = 0; j < ny; j += 1) {
    for (let i = 0; i < nx; i += 1) {
      const cx = b.minX + (i + 0.5) * cellW;
      const cy = b.minY + (j + 0.5) * cellD;
      if (!pointInPolygon({ x: cx, y: cy }, polygon)) continue;
      const area = cellW * cellD;
      rawArea += area;
      raw.push({
        kind,
        centroid: { x: cx, y: cy, z },
        normal: { ...normal },
        area,
        rho,
        halfU: cellW * DIRECT_SAMPLE_FRACTION,
        halfV: cellD * DIRECT_SAMPLE_FRACTION,
        uDir: { ...uDir },
        vDir: { ...vDir },
        rectHalfU: cellW / 2,
        rectHalfV: cellD / 2,
      });
    }
  }
  if (!raw.length) {
    // Degenerate fallback: one patch at polygon centroid.
    let cx = 0;
    let cy = 0;
    for (const p of polygon) {
      cx += p.x;
      cy += p.y;
    }
    cx /= polygon.length;
    cy /= polygon.length;
    const h = Math.sqrt(areaTarget) / 2;
    return [
      {
        kind,
        centroid: { x: cx, y: cy, z },
        normal: { ...normal },
        area: areaTarget,
        rho,
        halfU: Math.sqrt(areaTarget) * 0.25,
        halfV: Math.sqrt(areaTarget) * 0.25,
        uDir: { ...uDir },
        vDir: { ...vDir },
        rectHalfU: h,
        rectHalfV: h,
      },
    ];
  }
  const scale = areaTarget / Math.max(rawArea, 1e-12);
  for (const p of raw) p.area *= scale;
  return raw;
}

function buildWallPatches(
  polygon: PlanPoint[],
  height: number,
  rho: number,
  patchM: number
): RadiosityPatch[] {
  const ccw = signedPolygonArea(polygon) > 0;
  const edges = mergeWallEdges(polygon);
  const patches: RadiosityPatch[] = [];
  for (const edge of edges) {
    const n2 = inwardNormal2d(edge.a, edge.b, ccw);
    const normal: Vec3 = { x: n2.x, y: n2.y, z: 0 };
    const tx = (edge.b.x - edge.a.x) / edge.lengthM;
    const ty = (edge.b.y - edge.a.y) / edge.lengthM;
    const uDir: Vec3 = { x: tx, y: ty, z: 0 };
    const vDir: Vec3 = { x: 0, y: 0, z: 1 };
    const nU = Math.max(1, Math.round(edge.lengthM / patchM));
    const nV = Math.max(1, Math.round(height / patchM));
    const du = edge.lengthM / nU;
    const dv = height / nV;
    for (let iu = 0; iu < nU; iu += 1) {
      for (let iv = 0; iv < nV; iv += 1) {
        const t = (iu + 0.5) / nU;
        const z = (iv + 0.5) * dv;
        // Slight inset along inward normal so centroid sits inside for visibility.
        const inset = 0.01;
        patches.push({
          kind: "wall",
          centroid: {
            x: edge.a.x + t * (edge.b.x - edge.a.x) + n2.x * inset,
            y: edge.a.y + t * (edge.b.y - edge.a.y) + n2.y * inset,
            z,
          },
          normal: { ...normal },
          area: du * dv,
          rho,
          halfU: du * DIRECT_SAMPLE_FRACTION,
          halfV: dv * DIRECT_SAMPLE_FRACTION,
          uDir: { ...uDir },
          vDir: { ...vDir },
          rectHalfU: du / 2,
          rectHalfV: dv / 2,
        });
      }
    }
  }
  return patches;
}

/**
 * Build floor, ceiling, and wall patches. ~0.5 m target, hard-capped at
 * RADIOSITY_MAX_PATCHES by coarsening the target size.
 */

/**
 * Extra enclosure patches for furniture top faces (diffuse ρ). Design-assist:
 * one horizontal patch per object at its top height; does not cut a hole in the
 * floor mesh under the footprint.
 */
export function furnitureTopPatchesFromSpecs(
  specs: Array<{
    centroid: { x: number; y: number; z: number };
    area: number;
    rho: number;
    halfU: number;
    halfV: number;
  }> | null | undefined
): RadiosityPatch[] {
  if (!specs?.length) return [];
  const out: RadiosityPatch[] = [];
  for (const s of specs) {
    if (!(s.area > 0) || !(s.rho > 0)) continue;
    const hu = Math.max(s.halfU, 1e-3);
    const hv = Math.max(s.halfV, 1e-3);
    out.push({
      kind: "floor",
      centroid: { ...s.centroid },
      normal: { x: 0, y: 0, z: 1 },
      area: s.area,
      rho: Math.min(1, Math.max(0, s.rho)),
      halfU: hu * DIRECT_SAMPLE_FRACTION,
      halfV: hv * DIRECT_SAMPLE_FRACTION,
      uDir: { x: 1, y: 0, z: 0 },
      vDir: { x: 0, y: 1, z: 0 },
      rectHalfU: hu,
      rectHalfV: hv,
    });
  }
  return out;
}

export function buildEnclosurePatches(
  room: RoomSpec,
  polygon: PlanPoint[]
): RadiosityPatch[] {
  const rhoF = clamp01(room.reflectance.floor);
  const rhoC = clamp01(room.reflectance.ceiling);
  const rhoW = clamp01(room.reflectance.walls);
  let patchM = RADIOSITY_TARGET_PATCH_M;
  let patches: RadiosityPatch[] = [];
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const floor = buildHorizontalPatches(polygon, "floor", 0, 1, rhoF, patchM);
    const ceiling = buildHorizontalPatches(
      polygon,
      "ceiling",
      room.height,
      -1,
      rhoC,
      patchM
    );
    const walls = buildWallPatches(polygon, room.height, rhoW, patchM);
    patches = floor.concat(ceiling, walls);
    if (patches.length <= RADIOSITY_MAX_PATCHES) break;
    patchM *= 1.35;
  }
  if (patches.length > RADIOSITY_MAX_PATCHES) {
    // Last resort: keep largest-area patches first (still a closed-ish set).
    patches.sort((a, b) => b.area - a.area);
    patches = patches.slice(0, RADIOSITY_MAX_PATCHES);
  }
  return patches;
}

/**
 * Plan-projection visibility for an extruded polygon: the XY segment between
 * the two centroids must stay inside the room outline (sampled).
 * Handles concave L-shaped rooms (wing-to-wing blocked when the connector leaves).
 */
export function segmentVisibleInPolygon(
  a: PlanPoint,
  b: PlanPoint,
  polygon: PlanPoint[],
  samples = RADIOSITY_VIS_SAMPLES
): boolean {
  for (let i = 0; i <= samples; i += 1) {
    const t = i / samples;
    const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    if (!pointInOrOnPolygon(p, polygon)) return false;
  }
  return true;
}

/**
 * True when every vertex turns the same way (collinear vertices allowed).
 * In a convex extruded room every plan segment between interior points stays
 * inside, so the sampled visibility test can be skipped.
 */
export function isConvexPlanPolygon(polygon: PlanPoint[]): boolean {
  const n = polygon.length;
  if (n < 4) return true;
  let sign = 0;
  for (let i = 0; i < n; i += 1) {
    const a = polygon[i]!;
    const b = polygon[(i + 1) % n]!;
    const c = polygon[(i + 2) % n]!;
    const cr = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cr) <= 1e-12) continue;
    const s = cr > 0 ? 1 : -1;
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return true;
}

type VisibilityTest = (a: PlanPoint, b: PlanPoint) => boolean;

const ALWAYS_VISIBLE: VisibilityTest = () => true;

function visibilityFor(polygon: PlanPoint[]): VisibilityTest {
  if (isConvexPlanPolygon(polygon)) return ALWAYS_VISIBLE;
  return (a, b) => segmentVisibleInPolygon(a, b, polygon);
}

// ---------------------------------------------------------------------------
// Form factors: differential area → polygon (contour) formula
// ---------------------------------------------------------------------------


/**
 * Rectangle corners / horizon-clipped polygons are kept as flat coordinate
 * buffers (x0, y0, z0, x1, ...) so the hot form-factor loops allocate nothing.
 */
type FlatPoly = Float64Array;

const CLIP_BUF_A = new Float64Array(3 * 8);
const CLIP_BUF_B = new Float64Array(3 * 8);

function rectCornersFlat(
  c: Vec3,
  u: Vec3,
  v: Vec3,
  hu: number,
  hv: number
): FlatPoly {
  const out = new Float64Array(12);
  const signs: Array<[number, number]> = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  for (let i = 0; i < 4; i += 1) {
    const su = signs[i]![0] * hu;
    const sv = signs[i]![1] * hv;
    out[3 * i] = c.x + su * u.x + sv * v.x;
    out[3 * i + 1] = c.y + su * u.y + sv * v.y;
    out[3 * i + 2] = c.z + su * u.z + sv * v.z;
  }
  return out;
}

/**
 * Corner buffers per patch array, computed once. Patch geometry is fixed once
 * built, and gather is called for every receiver point, so recomputing the
 * corners per call dominated the large-room cost.
 */
const PATCH_CORNERS_CACHE = new WeakMap<RadiosityPatch[], FlatPoly[]>();

function patchCornersCached(patches: RadiosityPatch[]): FlatPoly[] {
  let corners = PATCH_CORNERS_CACHE.get(patches);
  if (!corners) {
    corners = patches.map((p) => patchCorners(p));
    PATCH_CORNERS_CACHE.set(patches, corners);
  }
  return corners;
}

function patchCorners(p: RadiosityPatch): FlatPoly {
  return rectCornersFlat(p.centroid, p.uDir, p.vDir, p.rectHalfU, p.rectHalfV);
}

/**
 * Clip a polygon to the half-space (q − p) · n ≥ 0 (the horizon of a receiver
 * or source sample at p with normal n). A polygon crossing the horizon, such as
 * a door opening seen from a horizontal workplane point below the door centre,
 * otherwise picks up cancelling contributions from the part behind the plane.
 * Returns the number of output vertices written to `out`.
 */
function clipToHorizonFlat(
  px: number,
  py: number,
  pz: number,
  nx: number,
  ny: number,
  nz: number,
  poly: FlatPoly,
  out: Float64Array
): number {
  const m = poly.length / 3;
  let count = 0;
  let ax = poly[3 * (m - 1)]!;
  let ay = poly[3 * (m - 1) + 1]!;
  let az = poly[3 * (m - 1) + 2]!;
  let fa = (ax - px) * nx + (ay - py) * ny + (az - pz) * nz;
  for (let i = 0; i < m; i += 1) {
    const bx = poly[3 * i]!;
    const by = poly[3 * i + 1]!;
    const bz = poly[3 * i + 2]!;
    const fb = (bx - px) * nx + (by - py) * ny + (bz - pz) * nz;
    if (fa >= 0) {
      out[3 * count] = ax;
      out[3 * count + 1] = ay;
      out[3 * count + 2] = az;
      count += 1;
    }
    if (fa >= 0 !== fb >= 0) {
      const t = fa / (fa - fb);
      out[3 * count] = ax + t * (bx - ax);
      out[3 * count + 1] = ay + t * (by - ay);
      out[3 * count + 2] = az + t * (bz - az);
      count += 1;
    }
    ax = bx;
    ay = by;
    az = bz;
    fa = fb;
  }
  return count;
}

/**
 * Exact form factor from a differential area at `p` with normal `np` to a
 * planar polygon (contour formula):
 *   F = (1 / 2π) · Σ_edges γ_k · (N_k · n_p)
 * where γ_k is the angle subtended by edge k at p and N_k the unit normal of
 * the plane through p and edge k. The polygon (first `count` vertices of
 * `poly`) must already be clipped to the horizon of p.
 */
function diffAreaToPolygonFFFlat(
  px: number,
  py: number,
  pz: number,
  npx: number,
  npy: number,
  npz: number,
  poly: Float64Array,
  count: number
): number {
  let sum = 0;
  let ax = poly[3 * (count - 1)]! - px;
  let ay = poly[3 * (count - 1) + 1]! - py;
  let az = poly[3 * (count - 1) + 2]! - pz;
  let la = Math.sqrt(ax * ax + ay * ay + az * az);
  for (let i = 0; i < count; i += 1) {
    const bx = poly[3 * i]! - px;
    const by = poly[3 * i + 1]! - py;
    const bz = poly[3 * i + 2]! - pz;
    const lb = Math.sqrt(bx * bx + by * by + bz * bz);
    if (!(la > 1e-12) || !(lb > 1e-12)) return 0;
    const cx = ay * bz - az * by;
    const cy = az * bx - ax * bz;
    const cz = ax * by - ay * bx;
    const cl = Math.sqrt(cx * cx + cy * cy + cz * cz);
    if (cl > 1e-14) {
      let cosang = (ax * bx + ay * by + az * bz) / (la * lb);
      if (cosang > 1) cosang = 1;
      else if (cosang < -1) cosang = -1;
      const gamma = Math.acos(cosang);
      sum += (gamma * (cx * npx + cy * npy + cz * npz)) / cl;
    }
    ax = bx;
    ay = by;
    az = bz;
    la = lb;
  }
  const F = Math.abs(sum) / (2 * Math.PI);
  return Number.isFinite(F) ? Math.min(1, Math.max(0, F)) : 0;
}

/**
 * Form factor from a differential area at `p` (normal `np`) to a planar
 * rectangle `corners` lying in a plane with normal `planeN` through `planeC`.
 * 0 when p is behind the rectangle's plane.
 */
export function formFactorDiffAreaToRect(
  p: Vec3,
  np: Vec3,
  corners: FlatPoly,
  planeC: Vec3,
  planeN: Vec3
): number {
  const front =
    (p.x - planeC.x) * planeN.x +
    (p.y - planeC.y) * planeN.y +
    (p.z - planeC.z) * planeN.z;
  if (!(front > 1e-9)) return 0;
  const count = clipToHorizonFlat(
    p.x, p.y, p.z, np.x, np.y, np.z, corners, CLIP_BUF_A
  );
  if (count < 3) return 0;
  return diffAreaToPolygonFFFlat(p.x, p.y, p.z, np.x, np.y, np.z, CLIP_BUF_A, count);
}

interface FFRect {
  c: Vec3;
  n: Vec3;
  u: Vec3;
  v: Vec3;
  hu: number;
  hv: number;
}

function patchRect(p: RadiosityPatch): FFRect {
  return {
    c: p.centroid,
    n: p.normal,
    u: p.uDir,
    v: p.vDir,
    hu: p.rectHalfU,
    hv: p.rectHalfV,
  };
}

/**
 * Form factor from source rectangle `src` to receiver rectangle `dst`:
 * average of the exact differential-area → rectangle form factor over source
 * sub-samples. The source is subdivided adaptively (quadtree) where it is
 * large compared with the distance to the receiver, which is where the old
 * centroid approximation was poor (nearby and shared-edge pairs).
 * `visible(a, b)` is the plan-projection visibility test.
 */
/** Small lift along a surface normal so a segment does not start inside its own furniture face. */
const FURNITURE_VIS_EPS_M = 1e-3;

function liftedAlongNormal(p: Vec3, n: Vec3): Vec3 {
  return {
    x: p.x + n.x * FURNITURE_VIS_EPS_M,
    y: p.y + n.y * FURNITURE_VIS_EPS_M,
    z: p.z + n.z * FURNITURE_VIS_EPS_M,
  };
}

/**
 * True when a furniture box lies between two surface samples (3D segment test).
 * Samples are lifted along their normals first. No occluders: never blocked.
 */
function furnitureBlocksSegment(
  a: Vec3,
  aNormal: Vec3,
  b: Vec3,
  bNormal: Vec3,
  occluders: DirectOccluder[] | null | undefined
): boolean {
  if (!occluders?.length) return false;
  return isDirectOccluded(liftedAlongNormal(a, aNormal), liftedAlongNormal(b, bNormal), occluders);
}

function rectToRectFormFactor(
  src: FFRect,
  dst: FFRect,
  dstCorners: FlatPoly,
  visible: (a: PlanPoint, b: PlanPoint) => boolean,
  occluders?: DirectOccluder[] | null
): number {
  let acc = 0;
  const stack: Array<{ r: FFRect; w: number; depth: number }> = [
    { r: src, w: 1, depth: 0 },
  ];
  while (stack.length) {
    const { r, w, depth } = stack.pop()!;
    const dx = dst.c.x - r.c.x;
    const dy = dst.c.y - r.c.y;
    const dz = dst.c.z - r.c.z;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const srcSize = 2 * Math.max(r.hu, r.hv);
    if (
      depth < RADIOSITY_FF_MAX_SUBDIV_DEPTH &&
      srcSize > RADIOSITY_FF_SUBDIV_RATIO * d &&
      srcSize > 1e-9
    ) {
      const splitU = r.hu >= r.hv;
      const hw = splitU ? r.hu / 2 : r.hu;
      const hv = splitU ? r.hv : r.hv / 2;
      for (const s1 of [-1, 1]) {
        const ou = splitU ? s1 * hw : 0;
        const ov = splitU ? 0 : s1 * hv;
        stack.push({
          r: {
            c: {
              x: r.c.x + ou * r.u.x + ov * r.v.x,
              y: r.c.y + ou * r.u.y + ov * r.v.y,
              z: r.c.z + ou * r.u.z + ov * r.v.z,
            },
            n: r.n,
            u: r.u,
            v: r.v,
            hu: hw,
            hv,
          },
          w: w / 2,
          depth: depth + 1,
        });
      }
      continue;
    }
    if (!visible({ x: r.c.x, y: r.c.y }, { x: dst.c.x, y: dst.c.y })) continue;
    if (furnitureBlocksSegment(r.c, r.n, dst.c, dst.n, occluders)) continue;
    acc += w * formFactorDiffAreaToRect(r.c, r.n, dstCorners, dst.c, dst.n);
  }
  return acc;
}

/**
 * Build F_ij with plan visibility, reciprocity A_i F_ij = A_j F_ji, and row
 * scaling toward sum_j F_ij = 1 for a closed enclosure.
 *
 * Each direction uses the exact differential-area → polygon form factor with
 * adaptive source subdivision; the two directions are combined by averaging
 * the exchanged quantity ½ (A_i F_ij + A_j F_ji), so reciprocity holds exactly
 * before row scaling.
 */
/**
 * One-way form factor from patch `from` to patch `to` (exact differential-area →
 * polygon with adaptive source subdivision and plan visibility). Used by tests
 * to check reciprocity quality before the matrix averages the two directions.
 */
export function oneWayPatchFormFactor(
  from: RadiosityPatch,
  to: RadiosityPatch,
  polygon: PlanPoint[]
): number {
  return rectToRectFormFactor(
    patchRect(from),
    patchRect(to),
    patchCorners(to),
    visibilityFor(polygon)
  );
}

export function buildFormFactorMatrix(
  patches: RadiosityPatch[],
  polygon: PlanPoint[],
  occluders?: DirectOccluder[] | null
): number[][] {
  const n = patches.length;
  const F: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  const corners = patches.map((p) => patchCorners(p));
  const rects = patches.map((p) => patchRect(p));
  const visible = visibilityFor(polygon);
  const furniture = occluders?.length ? occluders : null;
  // With furniture, keep the row normalisation of the same enclosure without
  // furniture, so light a furniture box blocks is not redistributed to the
  // surfaces the patch can still see. Without furniture this is the plain solve.
  const unblockedRowSum = furniture ? new Array<number>(n).fill(0) : null;
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      const pi = patches[i]!;
      const pj = patches[j]!;
      // Coplanar / back-facing pairs exchange nothing.
      if (unblockedRowSum) {
        const uij = rectToRectFormFactor(rects[i]!, rects[j]!, corners[j]!, visible);
        const uji = rectToRectFormFactor(rects[j]!, rects[i]!, corners[i]!, visible);
        if (uij > 0 || uji > 0) {
          const ex = 0.5 * (Math.max(pi.area, 1e-12) * uij + Math.max(pj.area, 1e-12) * uji);
          unblockedRowSum[i]! += ex / Math.max(pi.area, 1e-12);
          unblockedRowSum[j]! += ex / Math.max(pj.area, 1e-12);
        }
      }
      const fij = rectToRectFormFactor(rects[i]!, rects[j]!, corners[j]!, visible, furniture);
      const fji = rectToRectFormFactor(rects[j]!, rects[i]!, corners[i]!, visible, furniture);
      if (!(fij > 0) && !(fji > 0)) continue;
      const Ai = Math.max(pi.area, 1e-12);
      const Aj = Math.max(pj.area, 1e-12);
      const exchange = 0.5 * (Ai * fij + Aj * fji);
      F[i]![j] = exchange / Ai;
      F[j]![i] = exchange / Aj;
    }
  }
  for (let i = 0; i < n; i += 1) {
    let rowSum = 0;
    for (let j = 0; j < n; j += 1) rowSum += F[i]![j]!;
    const normSum = unblockedRowSum ? unblockedRowSum[i]! : rowSum;
    if (rowSum > 1e-12 && normSum > 1e-12) {
      const s = 1 / normSum;
      for (let j = 0; j < n; j += 1) F[i]![j]! *= s;
    }
  }
  return F;
}

function sampleDirectOnPatch(
  patch: RadiosityPatch,
  luminaires: LuminaireInstance[],
  occluders?: DirectOccluder[] | null
): number {
  const offsets: Array<[number, number]> = [
    [0, 0],
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  let sum = 0;
  let count = 0;
  for (let k = 0; k < Math.min(RADIOSITY_DIRECT_SAMPLES, offsets.length); k += 1) {
    const [su, sv] = offsets[k]!;
    const p: Vec3 = {
      x: patch.centroid.x + su * patch.halfU * patch.uDir.x + sv * patch.halfV * patch.vDir.x,
      y: patch.centroid.y + su * patch.halfU * patch.uDir.y + sv * patch.halfV * patch.vDir.y,
      z: patch.centroid.z + su * patch.halfU * patch.uDir.z + sv * patch.halfV * patch.vDir.z,
    };
    sum += totalDirectIlluminance(p, patch.normal, luminaires, occluders);
    count += 1;
  }
  return count > 0 ? sum / count : 0;
}

/**
 * B_i = ρ_i · (E_direct_i + Σ F_ij B_j), iterated `bounces` times (clamped 1..5).
 * Returns non-negative finite radiosities.
 */
export function solvePatchRadiosity(
  patches: RadiosityPatch[],
  formFactors: number[][],
  eDirect: number[],
  bounces: number
): number[] {
  const n = patches.length;
  const B = new Array(n).fill(0);
  const nBounce = clampBounces(bounces);
  for (let bounce = 0; bounce < nBounce; bounce += 1) {
    const next = new Array(n).fill(0);
    for (let i = 0; i < n; i += 1) {
      let incoming = eDirect[i] ?? 0;
      const row = formFactors[i]!;
      for (let j = 0; j < n; j += 1) {
        incoming += row[j]! * B[j]!;
      }
      const bi = patches[i]!.rho * incoming;
      next[i] = Number.isFinite(bi) && bi > 0 ? bi : 0;
    }
    for (let i = 0; i < n; i += 1) B[i] = next[i]!;
  }
  return B;
}

const UPWARD_NORMAL: Vec3 = { x: 0, y: 0, z: 1 };

/**
 * Transmitting aperture (official door opening) seen from inside one room.
 * Exitance is the design-assist Lambertian transfer from the neighbouring
 * room; area is the opening width × height. Centroid / normal are in the
 * same local frame as the enclosure patches (normal points into this room).
 * `widthM` / `heightM` describe the opening rectangle (width horizontal along
 * the wall, height vertical). When omitted, the opening is treated as a
 * square of the same area.
 */
export interface RadiosityApertureSource {
  centroid: Vec3;
  normal: Vec3;
  area: number;
  exitance: number;
  widthM?: number;
  heightM?: number;
}

function apertureRect(ap: RadiosityApertureSource): { rect: FFRect; corners: FlatPoly } {
  const nl = Math.hypot(ap.normal.x, ap.normal.y) || 1;
  const nx = ap.normal.x / nl;
  const ny = ap.normal.y / nl;
  const u: Vec3 = { x: -ny, y: nx, z: 0 };
  const v: Vec3 = { x: 0, y: 0, z: 1 };
  const sq = Math.sqrt(Math.max(ap.area, 0));
  const w = ap.widthM && ap.widthM > 0 ? ap.widthM : sq;
  const h = ap.heightM && ap.heightM > 0 ? ap.heightM : sq;
  const rect: FFRect = {
    c: ap.centroid,
    n: { x: nx, y: ny, z: 0 },
    u,
    v,
    hu: w / 2,
    hv: h / 2,
  };
  return { rect, corners: rectCornersFlat(rect.c, u, v, rect.hu, rect.hv) };
}

/**
 * Configuration factor from a receiver point to a door aperture: exact
 * differential-area → rectangle form factor, with the opening clipped to the
 * receiver horizon. Bounded by 1, so the aperture contribution never exceeds
 * the aperture exitance (the earlier centroid approximation could exceed it
 * for points close to the opening).
 */
function pointToApertureFactor(
  point: Vec3,
  receiverNormal: Vec3,
  ap: RadiosityApertureSource
): number {
  const { rect, corners } = apertureRect(ap);
  return formFactorDiffAreaToRect(point, receiverNormal, corners, rect.c, rect.n);
}

/** Illuminance at a receiver from fixed-exitance aperture sources. */
export function illuminanceFromApertures(
  point: Vec3,
  receiverNormal: Vec3,
  apertures: RadiosityApertureSource[],
  polygon: PlanPoint[],
  occluders?: DirectOccluder[] | null
): number {
  if (!apertures.length) return 0;
  const visible = visibilityFor(polygon);
  let e = 0;
  for (const ap of apertures) {
    if (!(ap.exitance > 0) || !(ap.area > 0)) continue;
    if (
      !visible(
        { x: point.x, y: point.y },
        { x: ap.centroid.x, y: ap.centroid.y }
      )
    ) {
      continue;
    }
    if (furnitureBlocksSegment(point, receiverNormal, ap.centroid, ap.normal, occluders)) continue;
    e += pointToApertureFactor(point, receiverNormal, ap) * ap.exitance;
  }
  return Number.isFinite(e) && e > 0 ? e : 0;
}

function addApertureIrradianceToPatches(
  patches: RadiosityPatch[],
  eDirect: number[],
  apertures: RadiosityApertureSource[] | null | undefined,
  polygon: PlanPoint[],
  occluders?: DirectOccluder[] | null
): void {
  if (!apertures?.length) return;
  const visible = visibilityFor(polygon);
  for (let i = 0; i < patches.length; i += 1) {
    const p = patches[i]!;
    let add = 0;
    for (const ap of apertures) {
      if (!(ap.exitance > 0) || !(ap.area > 0)) continue;
      const { corners } = apertureRect(ap);
      // Patch-average incidence: adaptive subdivision of the receiving patch.
      const F = rectToRectFormFactor(patchRect(p), apertureRect(ap).rect, corners, visible, occluders);
      add += F * ap.exitance;
    }
    eDirect[i] = (eDirect[i] ?? 0) + add;
  }
}


/**
 * Gather indirect illuminance at a receiver point with an arbitrary receiver
 * normal (upward workplane when omitted). E_indirect = Σ F(receiver → patch) · B_patch,
 * where F is the exact differential-area → rectangle form factor (receiver
 * horizon clipped), skipping patches whose plan segment to the receiver leaves
 * the room polygon.
 */
export function gatherIndirectAtPoint(
  point: Vec3,
  patches: RadiosityPatch[],
  B: number[],
  polygon: PlanPoint[],
  receiverNormal: Vec3 = UPWARD_NORMAL,
  apertures?: RadiosityApertureSource[] | null,
  occluders?: DirectOccluder[] | null
): number {
  const normal: Vec3 = receiverNormal;
  const visible = visibilityFor(polygon);
  const corners = patchCornersCached(patches);
  let e = 0;
  for (let j = 0; j < patches.length; j += 1) {
    const patch = patches[j]!;
    if (!(B[j]! > 0)) continue;
    if (
      !visible(
        { x: point.x, y: point.y },
        { x: patch.centroid.x, y: patch.centroid.y }
      )
    ) {
      continue;
    }
    if (furnitureBlocksSegment(point, normal, patch.centroid, patch.normal, occluders)) {
      continue;
    }
    const F = formFactorDiffAreaToRect(
      point,
      normal,
      corners[j]!,
      patch.centroid,
      patch.normal
    );
    e += F * B[j]!;
  }
  if (apertures?.length) {
    e += illuminanceFromApertures(point, normal, apertures, polygon, occluders);
  }
  return Number.isFinite(e) && e > 0 ? e : 0;
}

export interface EnclosureRadiosity {
  polygon: PlanPoint[];
  patches: RadiosityPatch[];
  /** Patch radiosities B (reflected exitance, design-assist). */
  B: number[];
  /**
   * Optional transmitting aperture sources (official doors) in this local
   * frame. Included when gathering; electric room-to-room only.
   */
  apertures?: RadiosityApertureSource[];
  /** Furniture box occluders used for this solve (indirect paths do not pass through them). */
  occluders?: DirectOccluder[];
}

/**
 * Solve the one enclosure radiosity mesh for a room (floor + ceiling + walls).
 * Shared by the electric workplane and the wall / ceiling calc surfaces so
 * they all gather from the same patches, form factors, and bounce count.
 * Returns null when every reflectance is 0 or no patches can be built.
 */
export function solveEnclosureRadiosity(input: {
  room: RoomSpec;
  luminaires: LuminaireInstance[];
  bounces: number;
  polygon?: PlanPoint[] | null;
  /** Optional door apertures transferring light into this enclosure. */
  apertures?: RadiosityApertureSource[] | null;
  /** Optional furniture box occluders (same local frame). */
  occluders?: DirectOccluder[] | null;
  /** Optional furniture top patches (same local frame). */
  furnitureRadiosityPatches?: Array<{
    centroid: { x: number; y: number; z: number };
    area: number;
    rho: number;
    halfU: number;
    halfV: number;
  }> | null;
}): EnclosureRadiosity | null {
  const { room, luminaires, bounces } = input;
  const furniturePatches = furnitureTopPatchesFromSpecs(input.furnitureRadiosityPatches);
  const allRhoZero =
    clamp01(room.reflectance.floor) <= 0 &&
    clamp01(room.reflectance.ceiling) <= 0 &&
    clamp01(room.reflectance.walls) <= 0 &&
    furniturePatches.every((p) => p.rho <= 0);
  // Apertures can still light a zero-ρ room (direct through the door only).
  if (allRhoZero && !(input.apertures && input.apertures.length)) return null;

  const polygon = resolveRoomPolygon(room, input.polygon);
  let patches = buildEnclosurePatches(room, polygon).concat(furniturePatches);
  if (patches.length > RADIOSITY_MAX_PATCHES) {
    patches = patches.slice(0, RADIOSITY_MAX_PATCHES);
  }
  if (!patches.length) return null;

  const eDirect = patches.map((p) => sampleDirectOnPatch(p, luminaires, input.occluders));
  addApertureIrradianceToPatches(patches, eDirect, input.apertures, polygon, input.occluders);
  const solved = solveEnclosureFromPatchDirect(polygon, patches, eDirect, bounces, input.occluders);
  if (input.apertures?.length) {
    solved.apertures = input.apertures.map((a) => ({ ...a, centroid: { ...a.centroid }, normal: { ...a.normal } }));
  }
  return solved;
}

function solveEnclosureFromPatchDirect(
  polygon: PlanPoint[],
  patches: RadiosityPatch[],
  eDirect: number[],
  bounces: number,
  occluders?: DirectOccluder[] | null
): EnclosureRadiosity {
  const F = buildFormFactorMatrix(patches, polygon, occluders);
  const B = solvePatchRadiosity(patches, F, eDirect, bounces);
  return { polygon, patches, B, occluders: occluders?.length ? occluders : undefined };
}

/** Same multi-sample offsets as the electric patch direct (centroid + 4 in-plane). */
function patchSamplePoints(patch: RadiosityPatch): Vec3[] {
  const offsets: Array<[number, number]> = [
    [0, 0],
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  return offsets.slice(0, RADIOSITY_DIRECT_SAMPLES).map(([su, sv]) => ({
    x: patch.centroid.x + su * patch.halfU * patch.uDir.x + sv * patch.halfV * patch.vDir.x,
    y: patch.centroid.y + su * patch.halfU * patch.uDir.y + sv * patch.halfV * patch.vDir.y,
    z: patch.centroid.z + su * patch.halfU * patch.uDir.z + sv * patch.halfV * patch.vDir.z,
  }));
}

/**
 * Solve the same enclosure radiosity mesh driven by an external direct source
 * (daylight IRC) instead of luminaires.
 *
 * `patchDirect(point, patchNormal)` returns the direct illuminance (lux) of
 * that source at `point` on a surface with the given inward normal. Each patch
 * averages it over the same sample offsets as the electric patch direct.
 * Patches, form factors, and the bounce solve are identical to the electric
 * enclosure. Returns null when every reflectance is 0 or no patches exist.
 */
export function solveEnclosureRadiosityFromDirect(input: {
  room: RoomSpec;
  bounces: number;
  polygon?: PlanPoint[] | null;
  patchDirect: (point: Vec3, normal: Vec3) => number;
  /**
   * Optional door apertures transferring daylight from a neighbouring room
   * into this enclosure (daylight IRC door exchange). Omitted / empty keeps
   * the single-room solve exactly.
   */
  apertures?: RadiosityApertureSource[] | null;
  /**
   * Furniture box occluders (AABB-local, same frame as the polygon). When
   * present, furniture blocks indirect daylight between patches, from a patch
   * or door aperture to a receiver, and from a door aperture to a patch — the
   * same segment test as electric interreflection. Furniture tops are not added
   * as daylight patches. Omitted / empty keeps the solve exactly as before.
   */
  occluders?: DirectOccluder[] | null;
}): EnclosureRadiosity | null {
  const { room, bounces } = input;
  const allRhoZero =
    clamp01(room.reflectance.floor) <= 0 &&
    clamp01(room.reflectance.ceiling) <= 0 &&
    clamp01(room.reflectance.walls) <= 0;
  // Apertures can still light a zero-ρ room (through the door only).
  if (allRhoZero && !(input.apertures && input.apertures.length)) return null;

  const polygon = resolveRoomPolygon(room, input.polygon);
  const patches = buildEnclosurePatches(room, polygon);
  if (!patches.length) return null;

  const eDirect = patches.map((p) => {
    const pts = patchSamplePoints(p);
    let sum = 0;
    for (const q of pts) {
      const e = input.patchDirect(q, p.normal);
      if (Number.isFinite(e) && e > 0) sum += e;
    }
    return pts.length ? sum / pts.length : 0;
  });
  if (!input.apertures?.length) {
    return solveEnclosureFromPatchDirect(polygon, patches, eDirect, bounces, input.occluders);
  }
  addApertureIrradianceToPatches(patches, eDirect, input.apertures, polygon, input.occluders);
  const solved = solveEnclosureFromPatchDirect(polygon, patches, eDirect, bounces, input.occluders);
  solved.apertures = input.apertures.map((a) => ({
    ...a,
    centroid: { ...a.centroid },
    normal: { ...a.normal },
  }));
  return solved;
}

export interface CalcSurfaceReceiver {
  point: Vec3;
  /** Receiver normal (inward wall normal, or downward on the ceiling). */
  normal: Vec3;
}

/**
 * Per-receiver indirect illuminance on wall / ceiling calculation surfaces
 * from the same enclosure radiosity mesh as the electric workplane.
 */
export function interreflectedSurfaceField(input: {
  room: RoomSpec;
  luminaires: LuminaireInstance[];
  receivers: CalcSurfaceReceiver[];
  bounces: number;
  polygon?: PlanPoint[] | null;
  apertures?: RadiosityApertureSource[] | null;
  occluders?: DirectOccluder[] | null;
  furnitureRadiosityPatches?: Array<{
    centroid: { x: number; y: number; z: number };
    area: number;
    rho: number;
    halfU: number;
    halfV: number;
  }> | null;
}): number[] {
  const out = new Array(input.receivers.length).fill(0);
  if (!input.receivers.length) return out;
  const solved = solveEnclosureRadiosity(input);
  if (!solved) {
    if (input.apertures?.length) {
      const polygon = resolveRoomPolygon(input.room, input.polygon);
      for (let i = 0; i < input.receivers.length; i += 1) {
        const r = input.receivers[i]!;
        out[i] = illuminanceFromApertures(
          r.point,
          r.normal,
          input.apertures,
          polygon
        );
      }
    }
    return out;
  }
  for (let i = 0; i < input.receivers.length; i += 1) {
    const r = input.receivers[i]!;
    out[i] = gatherIndirectAtPoint(
      r.point,
      solved.patches,
      solved.B,
      solved.polygon,
      r.normal,
      solved.apertures,
      solved.occluders
    );
  }
  return out;
}

export interface WorkplaneRadiosityInput {
  room: RoomSpec;
  luminaires: LuminaireInstance[];
  /** Workplane sample points (same frame as luminaires / polygon). */
  points: Vec3[];
  bounces: number;
  /** Optional AABB-local floor polygon. */
  polygon?: PlanPoint[] | null;
  /** Optional door apertures transferring light into this enclosure. */
  apertures?: RadiosityApertureSource[] | null;
  occluders?: DirectOccluder[] | null;
  furnitureRadiosityPatches?: Array<{
    centroid: { x: number; y: number; z: number };
    area: number;
    rho: number;
    halfU: number;
    halfV: number;
  }> | null;
}

/**
 * Per-point electric workplane indirect illuminance via enclosure radiosity.
 * Replaces the old uniform box-room boost for the electric workplane only.
 */
export function interreflectedWorkplaneField(
  input: WorkplaneRadiosityInput
): number[] {
  const { points } = input;
  const out = new Array(points.length).fill(0);
  if (!points.length) return out;

  const solved = solveEnclosureRadiosity(input);
  if (!solved) {
    // Zero-ρ room with apertures only: gather aperture light with no bounce mesh.
    if (input.apertures?.length) {
      const polygon = resolveRoomPolygon(input.room, input.polygon);
      for (let i = 0; i < points.length; i += 1) {
        out[i] = illuminanceFromApertures(
          points[i]!,
          UPWARD_NORMAL,
          input.apertures,
          polygon
        );
      }
    }
    return out;
  }

  for (let i = 0; i < points.length; i += 1) {
    out[i] = gatherIndirectAtPoint(
      points[i]!,
      solved.patches,
      solved.B,
      solved.polygon,
      UPWARD_NORMAL,
      solved.apertures,
      solved.occluders
    );
  }
  return out;
}

/** Test helper: floor + ceiling area sums for a polygon enclosure. */
export function floorCeilingAreaSums(
  room: RoomSpec,
  polygon: PlanPoint[]
): { floor: number; ceiling: number; patchCount: number } {
  const patches = buildEnclosurePatches(room, polygon);
  let floor = 0;
  let ceiling = 0;
  for (const p of patches) {
    if (p.kind === "floor") floor += p.area;
    else if (p.kind === "ceiling") ceiling += p.area;
  }
  return { floor, ceiling, patchCount: patches.length };
}
