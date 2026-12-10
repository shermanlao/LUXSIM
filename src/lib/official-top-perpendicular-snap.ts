import {
  officialDxfEntitySegments,
  type DxfEntity,
  type Vec2,
} from "@luxsim/project-io";
import {
  DXF_OBJECT_SNAP_CSS_PX,
  DXF_SNAP_TIE_EPS_M,
  dxfObjectSnapRadiusM,
  type DxfSnapKind,
} from "@/lib/official-dxf-object-snap";

/**
 * Official Top-view perpendicular snap for drawing drafts (Draw room, storey
 * contour, task area, calculation surfaces). While a draft has a previous
 * point P, each displayed DXF/DWG underlay segment gives the foot F of the
 * perpendicular from P onto the infinite line through the segment; F is kept
 * only when it lies on the segment itself (endpoints included). When the
 * cursor is within the 8 CSS px object-snap aperture of F, the next point
 * locks to F. No extension beyond segment ends, and a foot that is
 * essentially P (P already on that line) is skipped.
 *
 * Priority for a draft point:
 *   1. closing on the draft start
 *   2. discrete DXF object snap (endpoint, midpoint, intersection)
 *   3. perpendicular snap (enabled, foot in the 8 CSS px aperture)
 *   4. nearest-on-segment object snap
 *   5. Shift 90° ortho
 *   6. polar tracking
 *   7. grid snap
 *   8. raw cursor
 */

/** Same 8 CSS px aperture as DXF object snap. */
export const PERPENDICULAR_SNAP_CSS_PX = DXF_OBJECT_SNAP_CSS_PX;

/**
 * A foot closer than this to the previous draft point (metres) is treated as
 * the previous point itself and skipped, so it cannot lock a zero-length
 * segment.
 */
export const PERPENDICULAR_SNAP_ZERO_LENGTH_EPS_M = 1e-6;

type PerpendicularUi = { perpendicularSnapEnabled?: boolean } | null | undefined;

/** Stored toggle; older projects without the field are off. */
export function officialPerpendicularSnapEnabled(ui: PerpendicularUi): boolean {
  return ui?.perpendicularSnapEnabled === true;
}

export type PerpendicularSnapSegment = { a: Vec2; b: Vec2 };

export type PerpendicularSnapHit = {
  point: Vec2;
  /** Distance from the cursor to the foot, metres. */
  distanceM: number;
  /** Index of the underlay segment (stable tie-break order). */
  segmentIndex: number;
};

type SnapEntity = Pick<DxfEntity, "points" | "closed"> & { type?: DxfEntity["type"] };

/** Displayed underlay segments (curves tessellated), in source order. */
export function collectPerpendicularSnapSegments(
  entities: SnapEntity[]
): PerpendicularSnapSegment[] {
  const segs: PerpendicularSnapSegment[] = [];
  for (const ent of entities) {
    for (const [a, b] of officialDxfEntitySegments(ent)) {
      if (Math.hypot(b.x - a.x, b.y - a.y) > 0) {
        segs.push({ a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y } });
      }
    }
  }
  return segs;
}

/**
 * Foot of the perpendicular from `from` onto the infinite line through the
 * segment, or null when the foot lies beyond a segment end, the segment is
 * degenerate, or the foot is essentially `from`.
 */
export function perpendicularFootOnSegment(
  from: Vec2,
  a: Vec2,
  b: Vec2,
  zeroLengthEpsM: number = PERPENDICULAR_SNAP_ZERO_LENGTH_EPS_M
): Vec2 | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (!(len2 > 0) || !Number.isFinite(len2)) return null;
  const t = ((from.x - a.x) * dx + (from.y - a.y) * dy) / len2;
  // Parameter tolerance equivalent to the zero-length epsilon along the segment.
  const tEps = zeroLengthEpsM / Math.sqrt(len2);
  if (t < -tEps || t > 1 + tEps) return null;
  const tc = Math.max(0, Math.min(1, t));
  const foot = { x: a.x + tc * dx, y: a.y + tc * dy };
  if (Math.hypot(foot.x - from.x, foot.y - from.y) <= zeroLengthEpsM) return null;
  return foot;
}

/**
 * Perpendicular snap for the cursor relative to the previous draft point.
 * Closest foot to the cursor wins; ties (within 1e-9 m) keep the earlier
 * segment in source order.
 */
export function perpendicularSnapLock(
  previousPoint: Vec2,
  cursor: Vec2,
  segments: PerpendicularSnapSegment[],
  radiusM: number
): PerpendicularSnapHit | null {
  if (!(Number.isFinite(radiusM) && radiusM > 0) || segments.length === 0) return null;
  let best: PerpendicularSnapHit | null = null;
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]!;
    const foot = perpendicularFootOnSegment(previousPoint, seg.a, seg.b);
    if (!foot) continue;
    const distanceM = Math.hypot(foot.x - cursor.x, foot.y - cursor.y);
    if (!(distanceM <= radiusM)) continue;
    if (!best || distanceM < best.distanceM - DXF_SNAP_TIE_EPS_M) {
      best = { point: foot, distanceM, segmentIndex: i };
    }
  }
  return best;
}

export function perpendicularSnapRadiusM(metresPerCssPx: number): number {
  return dxfObjectSnapRadiusM(metresPerCssPx);
}

export type DraftSnapOwner =
  | "close"
  | "discrete"
  | "perpendicular"
  | "nearest"
  | "ortho"
  | "polar"
  | "grid"
  | "raw";

export function isDiscreteDxfSnapKind(kind: DxfSnapKind | null | undefined): boolean {
  return kind === "endpoint" || kind === "midpoint" || kind === "intersection";
}

/** Owner of a drawing-draft next point, by the priority list above. */
export function officialDraftSnapOwner(input: {
  prefersClose: boolean;
  /** DXF object-snap hit at the cursor (any kind), or null. */
  objectSnapKind: DxfSnapKind | null | undefined;
  perpendicularLocked: boolean;
  ortho: boolean;
  polarLocked: boolean;
  gridLocked: boolean;
}): DraftSnapOwner {
  if (input.prefersClose) return "close";
  if (isDiscreteDxfSnapKind(input.objectSnapKind)) return "discrete";
  if (input.perpendicularLocked) return "perpendicular";
  if (input.objectSnapKind === "nearest") return "nearest";
  if (input.ortho) return "ortho";
  if (input.polarLocked) return "polar";
  if (input.gridLocked) return "grid";
  return "raw";
}
