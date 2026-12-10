import { DXF_CURVE_SEGMENTS_PER_TURN } from "./dxf";
import { officialShortSweepRad } from "./official-room-fillet";
import { officialRoomRingVertices } from "./official-room-vertex";
import type { Vec2 } from "./types";

/**
 * Geometric detection of official circular-arc tessellation runs for display
 * and hit-testing only. Rooms remain plain polygons with no stored bulge;
 * old projects are unchanged. Interiors of a detected run are not shown as
 * draggable corner handles (and mid-edge inserts on those chords are hidden).
 *
 * Same angular budget as DXF / Fillet: ~2π/48 per step.
 */

/** Radians; official tessellation steps may differ slightly from 2π/48. */
const ARC_TESSELLATION_STEP_EPS_RAD = 0.04;

export type OfficialCircularArcRun = {
  /** Inclusive start index on the ring. */
  start: number;
  /** Inclusive end index on the ring (along increasing index; may wrap). */
  end: number;
  center: Vec2;
  radius: number;
  stepRad: number;
};

function circumcenterOf(a: Vec2, b: Vec2, c: Vec2): Vec2 | null {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (!(Math.abs(d) > 1e-18)) return null;
  const a2 = a.x * a.x + a.y * a.y;
  const b2 = b.x * b.x + b.y * b.y;
  const c2 = c.x * c.x + c.y * c.y;
  return {
    x: (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d,
    y: (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d,
  };
}

function isOfficialTessellationChordPair(a: Vec2, b: Vec2, c: Vec2): boolean {
  const center = circumcenterOf(a, b, c);
  if (!center) return false;
  const r = Math.hypot(a.x - center.x, a.y - center.y);
  if (!(r > 0)) return false;
  if (Math.abs(Math.hypot(b.x - center.x, b.y - center.y) - r) > 1e-7) return false;
  if (Math.abs(Math.hypot(c.x - center.x, c.y - center.y) - r) > 1e-7) return false;
  const angA = Math.atan2(a.y - center.y, a.x - center.x);
  const angB = Math.atan2(b.y - center.y, b.x - center.x);
  const angC = Math.atan2(c.y - center.y, c.x - center.x);
  const s1 = officialShortSweepRad(angA, angB);
  const s2 = officialShortSweepRad(angB, angC);
  if (!(Math.abs(s1) > 0) || !(Math.abs(s2) > 0)) return false;
  if (Math.sign(s1) !== Math.sign(s2)) return false;
  if (Math.abs(s1 - s2) > ARC_TESSELLATION_STEP_EPS_RAD) return false;
  const step = (Math.PI * 2) / DXF_CURVE_SEGMENTS_PER_TURN;
  const maxStep = step * 1.5 + ARC_TESSELLATION_STEP_EPS_RAD;
  const abs = Math.abs(s1);
  return abs >= step * 0.25 && abs <= maxStep;
}

function circularRunFromChordPair(ring: Vec2[], i: number): OfficialCircularArcRun | null {
  const n = ring.length;
  const a = ring[i]!;
  const b = ring[(i + 1) % n]!;
  const c = ring[(i + 2) % n]!;
  if (!isOfficialTessellationChordPair(a, b, c)) return null;
  const center = circumcenterOf(a, b, c)!;
  const radius = Math.hypot(a.x - center.x, a.y - center.y);
  const angA = Math.atan2(a.y - center.y, a.x - center.x);
  const angB = Math.atan2(b.y - center.y, b.x - center.x);
  const stepRad = officialShortSweepRad(angA, angB);

  let start = i;
  let end = (i + 2) % n;

  for (;;) {
    const prev = (start - 1 + n) % n;
    const p0 = ring[prev]!;
    const p1 = ring[start]!;
    if (Math.abs(Math.hypot(p0.x - center.x, p0.y - center.y) - radius) > 1e-7) break;
    const ang0 = Math.atan2(p0.y - center.y, p0.x - center.x);
    const ang1 = Math.atan2(p1.y - center.y, p1.x - center.x);
    const s = officialShortSweepRad(ang0, ang1);
    if (Math.abs(s - stepRad) > ARC_TESSELLATION_STEP_EPS_RAD) break;
    start = prev;
    if (start === end) break;
  }
  for (;;) {
    const next = (end + 1) % n;
    const p0 = ring[end]!;
    const p1 = ring[next]!;
    if (Math.abs(Math.hypot(p1.x - center.x, p1.y - center.y) - radius) > 1e-7) break;
    const ang0 = Math.atan2(p0.y - center.y, p0.x - center.x);
    const ang1 = Math.atan2(p1.y - center.y, p1.x - center.x);
    const s = officialShortSweepRad(ang0, ang1);
    if (Math.abs(s - stepRad) > ARC_TESSELLATION_STEP_EPS_RAD) break;
    end = next;
    if (end === start) break;
  }
  return { start, end, center, radius, stepRad };
}

/** Maximal circular runs on the ring (may wrap). */
export function findOfficialCircularArcRuns(polygon: Vec2[]): OfficialCircularArcRun[] {
  const ring = officialRoomRingVertices(polygon);
  const n = ring.length;
  const runs: OfficialCircularArcRun[] = [];
  if (n < 3) return runs;
  const seen = new Set<string>();
  for (let i = 0; i < n; i++) {
    const run = circularRunFromChordPair(ring, i);
    if (!run) continue;
    const key = `${run.start}|${run.end}|${run.center.x.toFixed(9)}|${run.center.y.toFixed(9)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    runs.push(run);
  }
  return runs;
}

function runIndices(run: OfficialCircularArcRun, n: number): number[] {
  const out: number[] = [];
  let i = run.start;
  for (;;) {
    out.push(i);
    if (i === run.end) break;
    i = (i + 1) % n;
    if (out.length > n) break;
  }
  return out;
}

/**
 * Ring vertex indices that lie strictly inside a detected circular arc run
 * (not the two ends). These should not show orange corner handles.
 */
export function officialArcInteriorVertexIndices(polygon: Vec2[]): Set<number> {
  const ring = officialRoomRingVertices(polygon);
  const n = ring.length;
  const interiors = new Set<number>();
  for (const run of findOfficialCircularArcRuns(polygon)) {
    const idxs = runIndices(run, n);
    if (idxs.length < 3) continue;
    for (let k = 1; k < idxs.length - 1; k++) interiors.add(idxs[k]!);
  }
  return interiors;
}

/** True when edge i → (i+1)%n is a chord inside a detected circular arc run. */
export function isOfficialCircularArcChordEdge(polygon: Vec2[], edgeIndex: number): boolean {
  const ring = officialRoomRingVertices(polygon);
  const n = ring.length;
  if (n < 3 || !Number.isInteger(edgeIndex) || edgeIndex < 0 || edgeIndex >= n) return false;
  const a = edgeIndex;
  const b = (edgeIndex + 1) % n;
  for (const run of findOfficialCircularArcRuns(polygon)) {
    const idxs = runIndices(run, n);
    for (let k = 0; k < idxs.length - 1; k++) {
      if (idxs[k] === a && idxs[k + 1] === b) return true;
    }
  }
  return false;
}
