import { tessellateCircularArcIntermediates } from "./dxf";
import type { Vec2 } from "./types";

/**
 * Draw-room / Draw-storey-contour curved wall by entered radius.
 *
 * Official rooms stay plain polygons (no stored bulge). The arc is tessellated
 * with the same 48-segments-per-turn rule as DXF curves / Fillet corner.
 *
 * Side choice: the editor passes an explicit `side` from the Bulge left /
 * Bulge right choice (+1 = left of the directed chord start→end, CCW; -1 = right).
 * The pointer is not used: while drawing it normally lies on the chord, so it
 * cannot choose a side. `sideHint` is only a legacy fallback when no explicit
 * side is given (cross >= 0 → left). For a minor arc, the circle centre sits on
 * the opposite side of the chord from the bulge.
 */

export const DRAW_CURVE_WALL_RADIUS_TOO_SMALL_STATUS =
  "Curve wall refused: radius must be at least half the chord length.";

export type DrawArcSegmentMeta = {
  /** Metres; must be > 0. */
  radiusM: number;
  /** +1 = left of start→end (CCW), -1 = right. */
  side: 1 | -1;
};

export type DrawArcSegmentOk = {
  ok: true;
  center: Vec2;
  radiusM: number;
  startRad: number;
  sweepRad: number;
  /** Interior tessellation samples (endpoints omitted). */
  intermediates: Vec2[];
  side: 1 | -1;
};

export type DrawArcSegmentRefuse = {
  ok: false;
  reason: "radius" | "chord" | "too-small" | "degenerate";
  status: string;
};

export type DrawArcSegmentResult = DrawArcSegmentOk | DrawArcSegmentRefuse;

function chordSideSign(start: Vec2, end: Vec2, hint: Vec2): 1 | -1 {
  const cross = (end.x - start.x) * (hint.y - start.y) - (end.y - start.y) * (hint.x - start.x);
  return cross >= 0 ? 1 : -1;
}

/**
 * Build a circular arc from start→end with the given radius.
 * Prefer the minor arc on the chosen side of the chord.
 * When `side` is provided (the explicit Bulge left / Bulge right choice), that sign
 * is used; otherwise falls back to the side of `sideHint`.
 */
export function buildChordRadiusArcSegment(
  start: Vec2,
  end: Vec2,
  radiusM: number,
  sideHint: Vec2,
  sideOverride?: 1 | -1
): DrawArcSegmentResult {
  if (!(Number.isFinite(radiusM) && radiusM > 0)) {
    return {
      ok: false,
      reason: "radius",
      status: DRAW_CURVE_WALL_RADIUS_TOO_SMALL_STATUS,
    };
  }
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const chord = Math.hypot(dx, dy);
  if (!(chord > 0) || !Number.isFinite(chord)) {
    return {
      ok: false,
      reason: "chord",
      status: DRAW_CURVE_WALL_RADIUS_TOO_SMALL_STATUS,
    };
  }
  const half = chord / 2;
  // Allow a tiny float slack so R == half chord (180°) still works.
  if (radiusM + 1e-12 < half) {
    return {
      ok: false,
      reason: "too-small",
      status: DRAW_CURVE_WALL_RADIUS_TOO_SMALL_STATUS,
    };
  }
  const side = sideOverride ?? chordSideSign(start, end, sideHint);
  const mx = (start.x + end.x) / 2;
  const my = (start.y + end.y) / 2;
  const ux = dx / chord;
  const uy = dy / chord;
  // Left unit normal of directed chord (CCW): (-uy, ux). Minor-arc centre is
  // on the opposite side of the desired bulge.
  const nx = -uy * -side;
  const ny = ux * -side;
  const d2 = radiusM * radiusM - half * half;
  const d = d2 <= 0 ? 0 : Math.sqrt(d2);
  const center = { x: mx + nx * d, y: my + ny * d };
  const startRad = Math.atan2(start.y - center.y, start.x - center.x);
  const endRad = Math.atan2(end.y - center.y, end.x - center.x);
  // Take the minor signed sweep (within (-π, π]). When d==0 (semicircle),
  // pick the sweep whose mid-angle bulges toward `side`.
  let sweepRad = endRad - startRad;
  while (sweepRad <= -Math.PI) sweepRad += Math.PI * 2;
  while (sweepRad > Math.PI) sweepRad -= Math.PI * 2;
  if (Math.abs(sweepRad) < 1e-15) {
    return {
      ok: false,
      reason: "degenerate",
      status: DRAW_CURVE_WALL_RADIUS_TOO_SMALL_STATUS,
    };
  }
  const midAng = startRad + sweepRad / 2;
  const mid = {
    x: center.x + radiusM * Math.cos(midAng),
    y: center.y + radiusM * Math.sin(midAng),
  };
  const midCross = dx * (mid.y - start.y) - dy * (mid.x - start.x);
  if (Math.sign(midCross) !== 0 && Math.sign(midCross) !== side) {
    // Flip to the complementary (major) sweep — only needed near semicircle
    // float edge cases; prefer minor when mid already matches.
    if (sweepRad > 0) sweepRad -= Math.PI * 2;
    else sweepRad += Math.PI * 2;
  }
  if (Math.abs(sweepRad) > Math.PI * 2 - 1e-9) {
    sweepRad = Math.sign(sweepRad) * (Math.PI * 2 - 1e-9);
  }
  const intermediates = tessellateCircularArcIntermediates(
    center.x,
    center.y,
    radiusM,
    startRad,
    sweepRad
  );
  return {
    ok: true,
    center,
    radiusM,
    startRad,
    sweepRad,
    intermediates,
    side,
  };
}

/** Legacy chord side from a hint (+1 left / CCW of start→end). Not used by the editor. */
export function drawArcSegmentSideFromHint(start: Vec2, end: Vec2, hint: Vec2): 1 | -1 {
  return chordSideSign(start, end, hint);
}

/**
 * Expand draft corners + per-open-segment arc meta into a plain polygon ring
 * (open path; caller closes). `closing` is the optional last→first arc when
 * finishing a closed room / contour.
 */
export function expandDraftCornersWithArcs(
  corners: Vec2[],
  openSegments: Array<DrawArcSegmentMeta | null>,
  closing: DrawArcSegmentMeta | null = null
): Vec2[] {
  if (corners.length === 0) return [];
  const out: Vec2[] = [{ x: corners[0]!.x, y: corners[0]!.y }];
  for (let i = 0; i < corners.length - 1; i++) {
    const a = corners[i]!;
    const b = corners[i + 1]!;
    const meta = openSegments[i] ?? null;
    if (meta && meta.radiusM > 0) {
      const midHint = {
        x: (a.x + b.x) / 2 + (-(b.y - a.y) / Math.max(Math.hypot(b.x - a.x, b.y - a.y), 1e-12)) * meta.side,
        y: (a.y + b.y) / 2 + ((b.x - a.x) / Math.max(Math.hypot(b.x - a.x, b.y - a.y), 1e-12)) * meta.side,
      };
      const built = buildChordRadiusArcSegment(a, b, meta.radiusM, midHint, meta.side);
      if (built.ok) {
        for (const p of built.intermediates) out.push({ x: p.x, y: p.y });
      }
    }
    out.push({ x: b.x, y: b.y });
  }
  if (closing && closing.radiusM > 0 && corners.length >= 2) {
    const a = corners[corners.length - 1]!;
    const b = corners[0]!;
    const chord = Math.hypot(b.x - a.x, b.y - a.y);
    if (chord > 0) {
      const midHint = {
        x: (a.x + b.x) / 2 + (-(b.y - a.y) / chord) * closing.side,
        y: (a.y + b.y) / 2 + ((b.x - a.x) / chord) * closing.side,
      };
      const built = buildChordRadiusArcSegment(a, b, closing.radiusM, midHint, closing.side);
      if (built.ok) {
        // Closing arc interiors go between last and first; do not re-push first.
        for (const p of built.intermediates) out.push({ x: p.x, y: p.y });
      }
    }
  }
  return out;
}

/**
 * Preview points from last corner to the cursor end, including arc interiors
 * when a curve radius is active. Empty when radius is unused (caller draws a
 * straight segment).
 */
export function previewArcIntermediates(
  start: Vec2,
  end: Vec2,
  radiusM: number | null | undefined,
  sideHint: Vec2,
  sideOverride?: 1 | -1
): Vec2[] {
  if (!(typeof radiusM === "number" && radiusM > 0)) return [];
  const built = buildChordRadiusArcSegment(start, end, radiusM, sideHint, sideOverride);
  return built.ok ? built.intermediates : [];
}

/**
 * Status for the live rubber-band (or closing) preview when a curve radius is
 * set but the chord is too long for that radius. Null when the radius is unused
 * or the arc can be built. Callers show this in the status bar during preview;
 * commit still refuses separately via buildChordRadiusArcSegment.
 */
export function previewCurveWallRefusalStatus(
  start: Vec2,
  end: Vec2,
  radiusM: number | null | undefined,
  sideHint: Vec2,
  sideOverride?: 1 | -1
): string | null {
  if (!(typeof radiusM === "number" && radiusM > 0)) return null;
  const built = buildChordRadiusArcSegment(start, end, radiusM, sideHint, sideOverride);
  if (built.ok) return null;
  // Only the too-small radius case is a live-preview refusal. A zero-length
  // chord (preview still on the previous point) is not.
  return built.reason === "too-small" ? built.status : null;
}
