import {
  officialDxfEntitySegments,
  officialHasParsedCadLinework,
  type DxfEntity,
  type Vec2,
} from "@luxsim/project-io";

/**
 * Official DXF object-snap aperture, in CSS pixels at the current official
 * plan zoom. Converted to world metres with the same client→world scale used
 * for Draw room and array picks (`worldMetresPerCssPixel`).
 */
export const DXF_OBJECT_SNAP_CSS_PX = 8;

/**
 * Distances within this many metres are a tie, so an endpoint or midpoint
 * at the same location wins over intersection, and intersection wins over
 * nearest-on-segment.
 */
export const DXF_SNAP_TIE_EPS_M = 1e-9;

/** Closest-first, then this stable order when distances tie. */
export const DXF_SNAP_KIND_PRIORITY = [
  "endpoint",
  "midpoint",
  "intersection",
  "nearest",
] as const;

export type DxfSnapKind = (typeof DXF_SNAP_KIND_PRIORITY)[number];

export type DxfSnapCandidate = {
  kind: DxfSnapKind;
  point: Vec2;
};

export type DxfSnapHit = DxfSnapCandidate & {
  distanceM: number;
};

const KIND_RANK: Record<DxfSnapKind, number> = {
  endpoint: 0,
  midpoint: 1,
  intersection: 2,
  nearest: 3,
};

type Seg = { a: Vec2; b: Vec2; minX: number; minY: number; maxX: number; maxY: number };

/** World-metre snap radius for 8 CSS pixels at the current plan zoom. */
export function dxfObjectSnapRadiusM(metresPerCssPx: number): number {
  if (!(Number.isFinite(metresPerCssPx) && metresPerCssPx > 0)) return 0;
  return metresPerCssPx * DXF_OBJECT_SNAP_CSS_PX;
}

/**
 * Only a parsed DXF underlay, or a DWG underlay converted to DXF linework, with LINE, LWPOLYLINE (including bulges), CIRCLE, ARC, or old POLYLINE entities (curves tessellated to segments) is snappable.
 * Rasters, unparsed DWG, empty entity lists, and missing underlays yield [].
 */
export function officialDxfSnapEntities(
  underlay: { kind?: string; dxfEntities?: DxfEntity[] } | null | undefined,
  entities?: DxfEntity[] | null
): DxfEntity[] {
  if (!officialHasParsedCadLinework(underlay)) return [];
  const list = entities ?? underlay.dxfEntities ?? [];
  return list.length > 0 ? list : [];
}

export function nearestPointOnSegment(p: Vec2, a: Vec2, b: Vec2): Vec2 {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (!(len2 > 0)) return { x: a.x, y: a.y };
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return { x: a.x + t * dx, y: a.y + t * dy };
}

function makeSeg(a: Vec2, b: Vec2): Seg | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (!(dx * dx + dy * dy > 0)) return null;
  return {
    a: { x: a.x, y: a.y },
    b: { x: b.x, y: b.y },
    minX: Math.min(a.x, b.x),
    minY: Math.min(a.y, b.y),
    maxX: Math.max(a.x, b.x),
    maxY: Math.max(a.y, b.y),
  };
}

function segTouchesAperture(seg: Seg, minX: number, minY: number, maxX: number, maxY: number): boolean {
  return !(seg.maxX < minX || seg.minX > maxX || seg.maxY < minY || seg.minY > maxY);
}

/**
 * Proper crossing of two finite segments (strictly inside both, not at a
 * shared endpoint). Parallel / collinear pairs and T-joints that only meet
 * at an endpoint return null — no invented point. Endpoint snap already
 * covers joints.
 */
export function segmentIntersectionPoint(a: Vec2, b: Vec2, c: Vec2, d: Vec2): Vec2 | null {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const cdx = d.x - c.x;
  const cdy = d.y - c.y;
  const lenAB = Math.hypot(abx, aby);
  const lenCD = Math.hypot(cdx, cdy);
  if (!(lenAB > 0) || !(lenCD > 0)) return null;
  const den = abx * cdy - aby * cdx;
  // Parallel or nearly collinear: do not invent a single intersection.
  if (Math.abs(den) <= 1e-12 * Math.max(1, lenAB, lenCD)) return null;
  const acx = c.x - a.x;
  const acy = c.y - a.y;
  const t = (acx * cdy - acy * cdx) / den;
  const u = (acx * aby - acy * abx) / den;
  // Exclude endpoint meetings so adjacent polyline/curve segments do not
  // emit a sticky intersection that would beat nearest-on-segment.
  const et = Math.max(1e-9, 1e-9 / lenAB);
  const eu = Math.max(1e-9, 1e-9 / lenCD);
  if (t <= et || t >= 1 - et || u <= eu || u >= 1 - eu) return null;
  return { x: a.x + t * abx, y: a.y + t * aby };
}

function collectDisplayedSegments(
  entities: Array<Pick<DxfEntity, "points" | "closed"> & { type?: DxfEntity["type"] }>
): Seg[] {
  const segs: Seg[] = [];
  for (const ent of entities) {
    for (const [a, b] of officialDxfEntitySegments(ent)) {
      const seg = makeSeg(a, b);
      if (seg) segs.push(seg);
    }
  }
  return segs;
}

/**
 * Intersections of displayed underlay segments whose crossing lies inside the
 * snap aperture. Only segments whose bbox touches the aperture box are paired,
 * so large drawings do not test every segment pair.
 */
export function collectDxfIntersectionCandidates(
  entities: Array<Pick<DxfEntity, "points" | "closed"> & { type?: DxfEntity["type"] }>,
  pointer: Vec2,
  radiusM: number
): DxfSnapCandidate[] {
  if (!(Number.isFinite(radiusM) && radiusM > 0) || entities.length === 0) return [];
  const minX = pointer.x - radiusM;
  const minY = pointer.y - radiusM;
  const maxX = pointer.x + radiusM;
  const maxY = pointer.y + radiusM;
  const nearby = collectDisplayedSegments(entities).filter((seg) =>
    segTouchesAperture(seg, minX, minY, maxX, maxY)
  );
  if (nearby.length < 2) return [];

  const candidates: DxfSnapCandidate[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < nearby.length; i++) {
    const A = nearby[i]!;
    for (let j = i + 1; j < nearby.length; j++) {
      const B = nearby[j]!;
      // Pair bbox filter: skip pairs that cannot meet inside the aperture box.
      if (
        A.maxX < B.minX ||
        B.maxX < A.minX ||
        A.maxY < B.minY ||
        B.maxY < A.minY
      ) {
        continue;
      }
      const hit = segmentIntersectionPoint(A.a, A.b, B.a, B.b);
      if (!hit) continue;
      if (
        hit.x < minX ||
        hit.x > maxX ||
        hit.y < minY ||
        hit.y > maxY
      ) {
        continue;
      }
      const key = `${hit.x.toFixed(9)},${hit.y.toFixed(9)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      candidates.push({ kind: "intersection", point: hit });
    }
  }
  return candidates;
}

/**
 * Endpoint and midpoint of every displayed segment, plus the nearest point
 * on that segment to the pointer. When `radiusM` is a positive finite metre
 * aperture, also includes intersections of displayed segments that cross
 * inside that aperture (bbox-filtered). Closed polylines include the official
 * closing segment. Open LINE / ARC / polyline paths stay open — no invented
 * closing edge.
 */
export function collectDxfSnapCandidates(
  entities: Array<Pick<DxfEntity, "points" | "closed"> & { type?: DxfEntity["type"] }>,
  pointer: Vec2,
  radiusM?: number
): DxfSnapCandidate[] {
  const candidates: DxfSnapCandidate[] = [];
  for (const ent of entities) {
    for (const [a, b] of officialDxfEntitySegments(ent)) {
      candidates.push({ kind: "endpoint", point: { x: a.x, y: a.y } });
      candidates.push({ kind: "endpoint", point: { x: b.x, y: b.y } });
      candidates.push({
        kind: "midpoint",
        point: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      });
      candidates.push({
        kind: "nearest",
        point: nearestPointOnSegment(pointer, a, b),
      });
    }
  }
  if (Number.isFinite(radiusM) && (radiusM as number) > 0) {
    candidates.push(...collectDxfIntersectionCandidates(entities, pointer, radiusM as number));
  }
  return candidates;
}

export function pickDxfSnapCandidate(
  pointer: Vec2,
  candidates: DxfSnapCandidate[],
  radiusM: number
): DxfSnapHit | null {
  if (!(Number.isFinite(radiusM) && radiusM > 0) || candidates.length === 0) return null;
  let best: DxfSnapHit | null = null;
  for (const c of candidates) {
    const distanceM = Math.hypot(c.point.x - pointer.x, c.point.y - pointer.y);
    if (!(distanceM <= radiusM)) continue;
    const hit: DxfSnapHit = { kind: c.kind, point: c.point, distanceM };
    if (!best) {
      best = hit;
      continue;
    }
    // Intersection beats nearest whenever both are in range (not only on a
    // distance tie). Endpoint / midpoint still use closest-first, then the
    // existing tie distance against intersection.
    if (hit.kind === "intersection" && best.kind === "nearest") {
      best = hit;
      continue;
    }
    if (hit.kind === "nearest" && best.kind === "intersection") {
      continue;
    }
    const delta = hit.distanceM - best.distanceM;
    if (delta < -DXF_SNAP_TIE_EPS_M) {
      best = hit;
    } else if (Math.abs(delta) <= DXF_SNAP_TIE_EPS_M && KIND_RANK[hit.kind] < KIND_RANK[best.kind]) {
      best = hit;
    }
  }
  return best;
}

export function pickDxfObjectSnap(
  pointer: Vec2,
  entities: Array<Pick<DxfEntity, "points" | "closed"> & { type?: DxfEntity["type"] }>,
  radiusM: number
): DxfSnapHit | null {
  if (!entities.length) return null;
  return pickDxfSnapCandidate(
    pointer,
    collectDxfSnapCandidates(entities, pointer, radiusM),
    radiusM
  );
}
