/**
 * Diffuse radiosity among one room enclosure (floor + ceiling + walls).
 *
 * Centroid form-factor approximation with plan-projection visibility for an
 * extruded polygon. Design-assist only — not a certified radiosity kernel.
 *
 * The electric workplane, automatic wall / user vertical calc surfaces,
 * ceiling and tilted calc surfaces, and daylight IRC (workplane) all use
 * this one enclosure mesh. Room-to-room exchange through official doors is
 * modelled as transmitting aperture sources (see apertures on the solve /
 * gather path), for electric interreflection and for daylight IRC.
 * Design-assist only.
 */
import { totalDirectIlluminance } from "./direct";
import type { LuminaireInstance, RoomSpec } from "./types";
import type { Vec3 } from "./geometry";

export const RADIOSITY_TARGET_PATCH_M = 1;
export const RADIOSITY_MAX_PATCHES = 300;
export const RADIOSITY_WALL_MERGE_DEG = 20;
export const RADIOSITY_WALL_ABSORB_SHORT_M = 0.15;
export const RADIOSITY_WALL_MIN_EDGE_M = 0.02;
export const RADIOSITY_R_MIN_M = 0.05;
export const RADIOSITY_VIS_SAMPLES = 8;
export const RADIOSITY_DIRECT_SAMPLES = 5;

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
        halfU: cellW * 0.35,
        halfV: cellD * 0.35,
        uDir: { ...uDir },
        vDir: { ...vDir },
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
          halfU: du * 0.35,
          halfV: dv * 0.35,
          uDir: { ...uDir },
          vDir: { ...vDir },
        });
      }
    }
  }
  return patches;
}

/**
 * Build floor, ceiling, and wall patches. Coarse ~1 m target, hard-capped at
 * RADIOSITY_MAX_PATCHES by coarsening the target size.
 */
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

/** Differential centroid form factor F_ij ≈ (cos θ_i cos θ_j A_j) / (π r²). */
export function differentialFormFactor(
  from: { centroid: Vec3; normal: Vec3 },
  to: { centroid: Vec3; normal: Vec3; area: number }
): number {
  const dx = to.centroid.x - from.centroid.x;
  const dy = to.centroid.y - from.centroid.y;
  const dz = to.centroid.z - from.centroid.z;
  const r2 = dx * dx + dy * dy + dz * dz;
  if (!(r2 > RADIOSITY_R_MIN_M * RADIOSITY_R_MIN_M)) return 0;
  const r = Math.sqrt(r2);
  const cosI = (from.normal.x * dx + from.normal.y * dy + from.normal.z * dz) / r;
  const cosJ = -(to.normal.x * dx + to.normal.y * dy + to.normal.z * dz) / r;
  if (cosI <= 0 || cosJ <= 0) return 0;
  return (cosI * cosJ * to.area) / (Math.PI * r2);
}

/**
 * Build F_ij with visibility, reciprocity A_i F_ij = A_j F_ji, and row scaling
 * toward sum_j F_ij = 1 for a closed enclosure.
 */
export function buildFormFactorMatrix(
  patches: RadiosityPatch[],
  polygon: PlanPoint[]
): number[][] {
  const n = patches.length;
  const F: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      const pi = patches[i]!;
      const pj = patches[j]!;
      if (
        !segmentVisibleInPolygon(
          { x: pi.centroid.x, y: pi.centroid.y },
          { x: pj.centroid.x, y: pj.centroid.y },
          polygon
        )
      ) {
        continue;
      }
      const fij = differentialFormFactor(pi, pj);
      const fji = differentialFormFactor(pj, pi);
      // Reciprocity blend: A_i F_ij = A_j F_ji
      const Ai = Math.max(pi.area, 1e-12);
      const Aj = Math.max(pj.area, 1e-12);
      const fijSym = 0.5 * (fij + (fji * Aj) / Ai);
      const fjiSym = (fijSym * Ai) / Aj;
      F[i]![j] = fijSym;
      F[j]![i] = fjiSym;
    }
  }
  for (let i = 0; i < n; i += 1) {
    let rowSum = 0;
    for (let j = 0; j < n; j += 1) rowSum += F[i]![j]!;
    if (rowSum > 1e-12) {
      const s = 1 / rowSum;
      for (let j = 0; j < n; j += 1) F[i]![j]! *= s;
    }
  }
  return F;
}

function sampleDirectOnPatch(
  patch: RadiosityPatch,
  luminaires: LuminaireInstance[]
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
    sum += totalDirectIlluminance(p, patch.normal, luminaires);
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
 */
export interface RadiosityApertureSource {
  centroid: Vec3;
  normal: Vec3;
  area: number;
  exitance: number;
}

/** Illuminance at a receiver from fixed-exitance aperture sources. */
export function illuminanceFromApertures(
  point: Vec3,
  receiverNormal: Vec3,
  apertures: RadiosityApertureSource[],
  polygon: PlanPoint[]
): number {
  if (!apertures.length) return 0;
  let e = 0;
  for (const ap of apertures) {
    if (!(ap.exitance > 0) || !(ap.area > 0)) continue;
    if (
      !segmentVisibleInPolygon(
        { x: point.x, y: point.y },
        { x: ap.centroid.x, y: ap.centroid.y },
        polygon
      )
    ) {
      continue;
    }
    const F = differentialFormFactor(
      { centroid: point, normal: receiverNormal },
      { centroid: ap.centroid, normal: ap.normal, area: ap.area }
    );
    e += F * ap.exitance;
  }
  return Number.isFinite(e) && e > 0 ? e : 0;
}

function addApertureIrradianceToPatches(
  patches: RadiosityPatch[],
  eDirect: number[],
  apertures: RadiosityApertureSource[] | null | undefined,
  polygon: PlanPoint[]
): void {
  if (!apertures?.length) return;
  for (let i = 0; i < patches.length; i += 1) {
    const p = patches[i]!;
    eDirect[i] =
      (eDirect[i] ?? 0) +
      illuminanceFromApertures(p.centroid, p.normal, apertures, polygon);
  }
}


/**
 * Gather indirect illuminance at a receiver point with an arbitrary receiver
 * normal (upward workplane when omitted). E_indirect = Σ F(receiver → patch) · B_patch,
 * skipping patches whose plan segment to the receiver leaves the room polygon.
 */
export function gatherIndirectAtPoint(
  point: Vec3,
  patches: RadiosityPatch[],
  B: number[],
  polygon: PlanPoint[],
  receiverNormal: Vec3 = UPWARD_NORMAL,
  apertures?: RadiosityApertureSource[] | null
): number {
  const normal: Vec3 = receiverNormal;
  let e = 0;
  for (let j = 0; j < patches.length; j += 1) {
    const patch = patches[j]!;
    if (!(B[j]! > 0)) continue;
    if (
      !segmentVisibleInPolygon(
        { x: point.x, y: point.y },
        { x: patch.centroid.x, y: patch.centroid.y },
        polygon
      )
    ) {
      continue;
    }
    const F = differentialFormFactor(
      { centroid: point, normal },
      { centroid: patch.centroid, normal: patch.normal, area: patch.area }
    );
    e += F * B[j]!;
  }
  if (apertures?.length) {
    e += illuminanceFromApertures(point, normal, apertures, polygon);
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
}): EnclosureRadiosity | null {
  const { room, luminaires, bounces } = input;
  const allRhoZero =
    clamp01(room.reflectance.floor) <= 0 &&
    clamp01(room.reflectance.ceiling) <= 0 &&
    clamp01(room.reflectance.walls) <= 0;
  // Apertures can still light a zero-ρ room (direct through the door only).
  if (allRhoZero && !(input.apertures && input.apertures.length)) return null;

  const polygon = resolveRoomPolygon(room, input.polygon);
  const patches = buildEnclosurePatches(room, polygon);
  if (!patches.length) return null;

  const eDirect = patches.map((p) => sampleDirectOnPatch(p, luminaires));
  addApertureIrradianceToPatches(patches, eDirect, input.apertures, polygon);
  const solved = solveEnclosureFromPatchDirect(polygon, patches, eDirect, bounces);
  if (input.apertures?.length) {
    solved.apertures = input.apertures.map((a) => ({ ...a, centroid: { ...a.centroid }, normal: { ...a.normal } }));
  }
  return solved;
}

function solveEnclosureFromPatchDirect(
  polygon: PlanPoint[],
  patches: RadiosityPatch[],
  eDirect: number[],
  bounces: number
): EnclosureRadiosity {
  const F = buildFormFactorMatrix(patches, polygon);
  const B = solvePatchRadiosity(patches, F, eDirect, bounces);
  return { polygon, patches, B };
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
    return solveEnclosureFromPatchDirect(polygon, patches, eDirect, bounces);
  }
  addApertureIrradianceToPatches(patches, eDirect, input.apertures, polygon);
  const solved = solveEnclosureFromPatchDirect(polygon, patches, eDirect, bounces);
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
      solved.apertures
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
      solved.apertures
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
