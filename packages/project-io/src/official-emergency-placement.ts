/**
 * Emergency auto placement (first slice): place new fixtures marked "emergency"
 * along a selected escape-route centre line or on a grid inside a selected
 * anti-panic area. Planning aid only — spacing is user-set, no optimisation,
 * and the result is checked by the existing emergency calculation.
 */
import { pointInOrOnPolygon } from "./geometry";
import type { OfficialAntiPanicArea, OfficialEscapeRoute, Vec2 } from "./types";

export const EMERGENCY_PLACEMENT_DEFAULT_SPACING_M = 4;
export const EMERGENCY_PLACEMENT_MIN_SPACING_M = 0.5;
export const EMERGENCY_PLACEMENT_MAX_SPACING_M = 30;
export const EMERGENCY_PLACEMENT_MAX_COUNT = 200;

export function officialClampEmergencyPlacementSpacingM(raw: number): number {
  if (!Number.isFinite(raw) || raw <= 0) return EMERGENCY_PLACEMENT_DEFAULT_SPACING_M;
  return Math.min(
    EMERGENCY_PLACEMENT_MAX_SPACING_M,
    Math.max(EMERGENCY_PLACEMENT_MIN_SPACING_M, raw)
  );
}

export function officialEmergencyEscapeRouteLengthM(route: Pick<OfficialEscapeRoute, "centreLine">): number {
  let len = 0;
  for (let i = 1; i < route.centreLine.length; i++) {
    const a = route.centreLine[i - 1]!;
    const b = route.centreLine[i]!;
    len += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return len;
}

function pointAlongPolyline(points: Vec2[], distanceM: number): Vec2 {
  let remaining = distanceM;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    if (seg <= 0) continue;
    if (remaining <= seg || i === points.length - 1) {
      const t = Math.min(1, Math.max(0, remaining / seg));
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
    remaining -= seg;
  }
  return { ...points[points.length - 1]! };
}

/**
 * Evenly spaced points on the centre line, each at the middle of its share,
 * so the end gaps are half a spacing. Count = max(1, round(length / spacing)).
 */
export function officialEmergencyPointsAlongEscapeRoute(
  route: Pick<OfficialEscapeRoute, "centreLine">,
  spacingM: number
): Vec2[] {
  if (route.centreLine.length < 2) return [];
  const spacing = officialClampEmergencyPlacementSpacingM(spacingM);
  const length = officialEmergencyEscapeRouteLengthM(route);
  if (!(length > 0)) return [];
  const n = Math.min(
    EMERGENCY_PLACEMENT_MAX_COUNT,
    Math.max(1, Math.round(length / spacing))
  );
  const out: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    out.push(pointAlongPolyline(route.centreLine, ((i + 0.5) * length) / n));
  }
  return out;
}

function polygonCentroid(polygon: Vec2[]): Vec2 {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < polygon.length; i++) {
    const p = polygon[i]!;
    const q = polygon[(i + 1) % polygon.length]!;
    const cross = p.x * q.y - q.x * p.y;
    a += cross;
    cx += (p.x + q.x) * cross;
    cy += (p.y + q.y) * cross;
  }
  if (Math.abs(a) < 1e-12) {
    const n = Math.max(1, polygon.length);
    return {
      x: polygon.reduce((s, p) => s + p.x, 0) / n,
      y: polygon.reduce((s, p) => s + p.y, 0) / n,
    };
  }
  return { x: cx / (3 * a), y: cy / (3 * a) };
}

/**
 * Square grid at the given spacing, centred on the polygon bounding box,
 * keeping points inside the polygon. If no grid point is inside (small area),
 * the centroid is used when it lies inside; otherwise the first polygon vertex.
 */
export function officialEmergencyGridInAntiPanicArea(
  area: Pick<OfficialAntiPanicArea, "polygon">,
  spacingM: number
): Vec2[] {
  const poly = area.polygon;
  if (poly.length < 3) return [];
  const spacing = officialClampEmergencyPlacementSpacingM(spacingM);
  const xs = poly.map((p) => p.x);
  const ys = poly.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const nx = Math.max(1, Math.round((maxX - minX) / spacing));
  const ny = Math.max(1, Math.round((maxY - minY) / spacing));
  const stepX = (maxX - minX) / nx;
  const stepY = (maxY - minY) / ny;
  const out: Vec2[] = [];
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const p = { x: minX + (i + 0.5) * stepX, y: minY + (j + 0.5) * stepY };
      if (pointInOrOnPolygon(p, poly)) out.push(p);
      if (out.length >= EMERGENCY_PLACEMENT_MAX_COUNT) return out;
    }
  }
  if (out.length) return out;
  const c = polygonCentroid(poly);
  if (pointInOrOnPolygon(c, poly)) return [c];
  return [{ ...poly[0]! }];
}
