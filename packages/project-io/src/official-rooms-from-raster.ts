import type { DxfEntity, Underlay, Vec2 } from "./types";
import {
  officialBuildRoomAnalysisSummary,
  officialConvexHullRing,
  officialFilterFromPlanRoomRings,
  officialShouldAnalyseLeftoverSpace,
  officialValidateFromPlanRoomRing,
  type OfficialRoomAnalysisSummary,
} from "./official-layout-plan";
import { officialRasterStoreyContourBlockedReason, officialSimplifyClosedRing, officialStoreyContourFromInkMask, officialTraceOuterInkRing, officialUnderlayPixelToWorldM, type OfficialRasterStoreyContourFailure } from "./official-storey-contour-from-raster";
import { officialInkMaskFromLuma } from "./official-storey-contour-from-raster";
import { roomAreaM2 } from "./geometry";

type RasterUnderlayMapping = Pick<
  Underlay,
  | "kind"
  | "offsetX"
  | "offsetY"
  | "sourceWidthPx"
  | "sourceHeightPx"
  | "metersPerUnit"
  | "flipX"
  | "flipY"
  | "scaleCalibrated"
>;

/** Door-gap close in metres; keeps a 600 mm corridor open while sealing a typical door. */
const RASTER_ROOM_GAP_CLOSE_M = 0.8;
const EMPTY_PLATE_AREA_RATIO = 0.85;
const CANDIDATE_RING_CAP = 80;
const LINEWORK_SEGMENT_CAP = 2500;

export type OfficialRasterRoomsFromPlanResult =
  | {
      ok: true;
      outline: Vec2[];
      rooms: Vec2[][];
      layoutFound: boolean;
      analysis: OfficialRoomAnalysisSummary;
      shouldAnalyseLeftover: boolean;
    }
  | {
      ok: false;
      reason: OfficialRasterStoreyContourFailure;
      status: string;
      outline: null;
      rooms: [];
      layoutFound: false;
      analysis: OfficialRoomAnalysisSummary;
      shouldAnalyseLeftover: false;
    };

export function officialWorldToUnderlayPixel(
  underlay: RasterUnderlayMapping,
  x: number,
  y: number,
  maskWidth?: number,
  maskHeight?: number
): Vec2 | null {
  const w = underlay.sourceWidthPx;
  const h = underlay.sourceHeightPx;
  if (!(w && h && w > 0 && h > 0)) return null;
  const mpu = underlay.metersPerUnit > 0 ? underlay.metersPerUnit : 1;
  let ix = (x - underlay.offsetX) / mpu;
  let iy = h - (y - underlay.offsetY) / mpu;
  if (underlay.flipX) ix = w - ix;
  if (underlay.flipY) iy = h - iy;
  const mw = maskWidth && maskWidth > 0 ? maskWidth : w;
  const mh = maskHeight && maskHeight > 0 ? maskHeight : h;
  return { x: ix * (mw / w), y: iy * (mh / h) };
}

function emptyAnalysis(contour: Vec2[] | null): OfficialRoomAnalysisSummary {
  return officialBuildRoomAnalysisSummary([], contour, [], {
    sourceUsed: "full",
    cropToContour: false,
  });
}

function closeInkForRooms(
  ink: Uint8Array,
  width: number,
  height: number,
  radius: number
): Uint8Array {
  const out = ink.slice();
  const steps = Math.max(0, Math.min(16, Math.round(radius)));
  for (let i = 0; i < steps; i++) dilate1(out, width, height);
  for (let i = 0; i < steps; i++) erode1(out, width, height);
  return out;
}

function dilate1(ink: Uint8Array, width: number, height: number) {
  const src = ink.slice();
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (src[i]) continue;
      if (
        (x > 0 && src[i - 1]) ||
        (x + 1 < width && src[i + 1]) ||
        (y > 0 && src[i - width]) ||
        (y + 1 < height && src[i + width])
      ) {
        ink[i] = 1;
      }
    }
  }
}

function erode1(ink: Uint8Array, width: number, height: number) {
  const src = ink.slice();
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (!src[i]) continue;
      if (
        x === 0 ||
        y === 0 ||
        x + 1 === width ||
        y + 1 === height ||
        !src[i - 1] ||
        !src[i + 1] ||
        !src[i - width] ||
        !src[i + width]
      ) {
        ink[i] = 0;
      }
    }
  }
}

function fillRingMask(ring: Vec2[], width: number, height: number): Uint8Array {
  const mask = new Uint8Array(width * height);
  if (ring.length < 3) return mask;
  const xs = ring.map((p) => p.x);
  const ys = ring.map((p) => p.y);
  const minY = Math.max(0, Math.floor(Math.min(...ys)));
  const maxY = Math.min(height - 1, Math.ceil(Math.max(...ys)));
  for (let y = minY; y <= maxY; y++) {
    const ysScan = y + 0.5;
    const hits: number[] = [];
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i]!;
      const b = ring[(i + 1) % ring.length]!;
      if ((a.y > ysScan) === (b.y > ysScan)) continue;
      const dy = b.y - a.y;
      if (Math.abs(dy) < 1e-9) continue;
      const t = (ysScan - a.y) / dy;
      hits.push(a.x + t * (b.x - a.x));
    }
    hits.sort((p, q) => p - q);
    for (let k = 0; k + 1 < hits.length; k += 2) {
      const x0 = Math.max(0, Math.floor(hits[k]!));
      const x1 = Math.min(width - 1, Math.floor(hits[k + 1]!));
      for (let x = x0; x <= x1; x++) mask[y * width + x] = 1;
    }
  }
  return mask;
}

function floodExterior(
  walkable: Uint8Array,
  width: number,
  height: number,
  plate: Uint8Array
): Uint8Array {
  const seen = new Uint8Array(width * height);
  const stack: number[] = [];
  const push = (i: number) => {
    if (i < 0 || i >= walkable.length || seen[i] || !walkable[i]) return;
    seen[i] = 1;
    stack.push(i);
  };
  for (let x = 0; x < width; x++) {
    if (!plate[x]) push(x);
    const b = (height - 1) * width + x;
    if (!plate[b]) push(b);
  }
  for (let y = 0; y < height; y++) {
    const i = y * width;
    if (!plate[i]) push(i);
    const r = i + width - 1;
    if (!plate[r]) push(r);
  }
  // Also seed any walkable pixel just outside the plate.
  for (let i = 0; i < plate.length; i++) {
    if (plate[i] || !walkable[i] || seen[i]) continue;
    push(i);
  }
  while (stack.length) {
    const p = stack.pop()!;
    const x = p % width;
    if (x > 0) push(p - 1);
    if (x + 1 < width) push(p + 1);
    if (p >= width) push(p - width);
    if (p + width < walkable.length) push(p + width);
  }
  return seen;
}

function labelledPaperComponents(
  paper: Uint8Array,
  width: number,
  height: number
): { labels: Int32Array; components: { id: number; area: number }[] } {
  const labels = new Int32Array(paper.length);
  const components: { id: number; area: number }[] = [];
  let nextId = 1;
  const stack: number[] = [];
  for (let i = 0; i < paper.length; i++) {
    if (!paper[i] || labels[i]) continue;
    const id = nextId++;
    let area = 0;
    stack.push(i);
    labels[i] = id;
    while (stack.length) {
      const p = stack.pop()!;
      area++;
      const x = p % width;
      const nbs = [p - 1, p + 1, p - width, p + width];
      for (const n of nbs) {
        if (n < 0 || n >= paper.length) continue;
        const nx = n % width;
        if (Math.abs(nx - x) > 1) continue;
        if (!paper[n] || labels[n]) continue;
        labels[n] = id;
        stack.push(n);
      }
    }
    components.push({ id, area });
  }
  components.sort((a, b) => b.area - a.area);
  return { labels, components };
}


function trimRingAtFirstReturn(points: Vec2[]): Vec2[] {
  if (points.length < 4) return points;
  const start = points[0]!;
  for (let i = 3; i < points.length; i++) {
    if (Math.hypot(points[i]!.x - start.x, points[i]!.y - start.y) < 1) {
      return points.slice(0, i);
    }
  }
  return points;
}

function officialRoomRingFromPixelTrace(raw: Vec2[], epsilon: number): Vec2[] {
  const trimmed = trimRingAtFirstReturn(raw);
  return officialSimplifyClosedRing(trimmed, Math.max(epsilon, 2));
}

function pixelAreaToM2(
  underlay: RasterUnderlayMapping,
  maskWidth: number,
  maskHeight: number,
  pixelArea: number
): number {
  const w = underlay.sourceWidthPx ?? maskWidth;
  const h = underlay.sourceHeightPx ?? maskHeight;
  const mpu = underlay.metersPerUnit > 0 ? underlay.metersPerUnit : 1;
  const sx = w / maskWidth;
  const sy = h / maskHeight;
  return pixelArea * sx * sy * mpu * mpu;
}

function ringToWorld(
  underlay: RasterUnderlayMapping,
  ringPx: Vec2[],
  maskWidth: number,
  maskHeight: number
): Vec2[] | null {
  const srcW = underlay.sourceWidthPx;
  const srcH = underlay.sourceHeightPx;
  if (!(srcW && srcH && srcW > 0 && srcH > 0)) return null;
  const sx = srcW / maskWidth;
  const sy = srcH / maskHeight;
  const world: Vec2[] = [];
  for (const p of ringPx) {
    const mapped = officialUnderlayPixelToWorldM(underlay, p.x * sx, p.y * sy);
    if (!mapped) return null;
    world.push(mapped);
  }
  return world;
}

function contourToMaskPixels(
  underlay: RasterUnderlayMapping,
  contour: Vec2[],
  maskWidth: number,
  maskHeight: number
): Vec2[] {
  const pts: Vec2[] = [];
  for (const p of contour) {
    const pix = officialWorldToUnderlayPixel(underlay, p.x, p.y, maskWidth, maskHeight);
    if (pix) pts.push(pix);
  }
  return pts;
}

function lineworkEntitiesFromInk(
  underlay: RasterUnderlayMapping,
  ink: Uint8Array,
  width: number,
  height: number
): DxfEntity[] {
  const srcW = underlay.sourceWidthPx ?? width;
  const srcH = underlay.sourceHeightPx ?? height;
  const sx = srcW / width;
  const sy = srcH / height;
  const entities: DxfEntity[] = [];
  const step = Math.max(1, Math.ceil(Math.sqrt((width * height) / (LINEWORK_SEGMENT_CAP * 8))));
  const world = (px: number, py: number) => officialUnderlayPixelToWorldM(underlay, px * sx, py * sy);
  for (let y = 0; y < height; y += step) {
    let run: number | null = null;
    for (let x = 0; x <= width; x++) {
      const on = x < width && ink[y * width + x];
      if (on && run == null) run = x;
      if ((!on || x === width) && run != null) {
        const a = world(run, y + 0.5);
        const b = world(Math.max(run, x - 1) + 1, y + 0.5);
        if (a && b) entities.push({ type: "line", points: [a, b], layer: "PLAN" });
        run = null;
        if (entities.length >= LINEWORK_SEGMENT_CAP) return entities;
      }
    }
  }
  for (let x = 0; x < width; x += step) {
    let run: number | null = null;
    for (let y = 0; y <= height; y++) {
      const on = y < height && ink[y * width + x];
      if (on && run == null) run = y;
      if ((!on || y === height) && run != null) {
        const a = world(x + 0.5, run);
        const b = world(x + 0.5, Math.max(run, y - 1) + 1);
        if (a && b) entities.push({ type: "line", points: [a, b], layer: "PLAN" });
        run = null;
        if (entities.length >= LINEWORK_SEGMENT_CAP) return entities;
      }
    }
  }
  return entities;
}

/**
 * Local official rooms from a calibrated raster ink mask and storey contour.
 * Does not invent a scale, does not create rooms when the contour is missing,
 * and does not treat an empty floor plate as a single room.
 */
export function officialRoomsFromInkMask(
  underlay: RasterUnderlayMapping,
  ink: Uint8Array,
  maskWidth: number,
  maskHeight: number,
  contour: Vec2[] | null
): { rooms: Vec2[][]; layoutFound: boolean; candidateRings: Vec2[][] } {
  const blocked = officialRasterStoreyContourBlockedReason(underlay);
  if (blocked || !contour || contour.length < 3) {
    return { rooms: [], layoutFound: false, candidateRings: [] };
  }

  const srcScale = Math.max(
    (underlay.sourceWidthPx ?? maskWidth) / maskWidth,
    (underlay.sourceHeightPx ?? maskHeight) / maskHeight
  );
  const mpu = underlay.metersPerUnit > 0 ? underlay.metersPerUnit : 1;
  const closePx = RASTER_ROOM_GAP_CLOSE_M / (mpu * srcScale);
  const walls = closeInkForRooms(ink, maskWidth, maskHeight, closePx);

  const contourPx = contourToMaskPixels(underlay, contour, maskWidth, maskHeight);
  const plate = fillRingMask(contourPx, maskWidth, maskHeight);
  const walkable = new Uint8Array(walls.length);
  for (let i = 0; i < walls.length; i++) walkable[i] = walls[i] ? 0 : 1;
  const exterior = floodExterior(walkable, maskWidth, maskHeight, plate);

  const paper = new Uint8Array(walls.length);
  for (let i = 0; i < paper.length; i++) {
    paper[i] = plate[i] && walkable[i] && !exterior[i] ? 1 : 0;
  }

  const { labels, components } = labelledPaperComponents(paper, maskWidth, maskHeight);
  const contourAreaM2 = roomAreaM2({ polygon: contour } as never);
  const eps = Math.max(1.25, 0.008 * Math.max(maskWidth, maskHeight));

  const candidates: Vec2[][] = [];
  const valid: Vec2[][] = [];
  for (const comp of components) {
    const areaM2 = pixelAreaToM2(underlay, maskWidth, maskHeight, comp.area);
    if (areaM2 < 0.25) continue;
    const raw = officialTraceOuterInkRing(labels, maskWidth, maskHeight, comp.id);
    if (!raw || raw.length < 3) continue;
    const simplified = officialRoomRingFromPixelTrace(raw, eps);
    let world = ringToWorld(underlay, simplified, maskWidth, maskHeight);
    if (!world) continue;
    let ok = officialValidateFromPlanRoomRing(world);
    if (!ok) {
      const hull = officialConvexHullRing(world);
      ok = officialValidateFromPlanRoomRing(hull);
      if (!ok) continue;
      world = ok;
    } else {
      world = ok;
    }
    candidates.push(world);
    if (contourAreaM2 > 0 && roomAreaM2({ polygon: ok } as never) >= contourAreaM2 * EMPTY_PLATE_AREA_RATIO) {
      continue;
    }
    valid.push(ok);
  }

  // A single leftover region that is almost the whole plate is not a room layout.
  if (valid.length === 1) {
    const only = valid[0]!;
    if (contourAreaM2 > 0 && roomAreaM2({ polygon: only } as never) >= contourAreaM2 * EMPTY_PLATE_AREA_RATIO) {
      return { rooms: [], layoutFound: false, candidateRings: candidates.slice(0, CANDIDATE_RING_CAP) };
    }
  }

  const rooms = officialFilterFromPlanRoomRings(valid, contour);
  return {
    rooms,
    layoutFound: rooms.length > 0,
    candidateRings: candidates.slice(0, CANDIDATE_RING_CAP),
  };
}

export function officialRasterRoomAnalysisSummary(
  underlay: RasterUnderlayMapping,
  ink: Uint8Array,
  maskWidth: number,
  maskHeight: number,
  contour: Vec2[] | null,
  rooms: ReadonlyArray<Vec2[]>,
  candidateRings: ReadonlyArray<Vec2[]> = rooms
): OfficialRoomAnalysisSummary {
  const entities = lineworkEntitiesFromInk(underlay, ink, maskWidth, maskHeight);
  const boundsCorners = [
    officialUnderlayPixelToWorldM(underlay, 0, 0),
    officialUnderlayPixelToWorldM(underlay, underlay.sourceWidthPx ?? maskWidth, 0),
    officialUnderlayPixelToWorldM(underlay, underlay.sourceWidthPx ?? maskWidth, underlay.sourceHeightPx ?? maskHeight),
    officialUnderlayPixelToWorldM(underlay, 0, underlay.sourceHeightPx ?? maskHeight),
  ].filter((p): p is Vec2 => Boolean(p));
  const summary = officialBuildRoomAnalysisSummary(entities, contour, candidateRings.slice(), {
    acceptedRooms: rooms,
    sourceUsed: "full",
    cropToContour: false,
  });
  if (boundsCorners.length >= 2) {
    summary.bounds = {
      minX: Math.min(...boundsCorners.map((p) => p.x)),
      minY: Math.min(...boundsCorners.map((p) => p.y)),
      maxX: Math.max(...boundsCorners.map((p) => p.x)),
      maxY: Math.max(...boundsCorners.map((p) => p.y)),
    };
  }
  return summary;
}

/**
 * Official storey contour plus local rooms from a calibrated plan luma image.
 * Uncalibrated underlays are refused and no scale is invented. If the contour
 * cannot be found, no rooms are invented.
 */
export function officialStoreyAndRoomsFromLuma(
  underlay: RasterUnderlayMapping,
  luma: Uint8Array,
  width: number,
  height: number
): OfficialRasterRoomsFromPlanResult {
  const blocked = officialRasterStoreyContourBlockedReason(underlay);
  if (blocked) {
    return {
      ok: false,
      reason: blocked.reason,
      status: blocked.status,
      outline: null,
      rooms: [],
      layoutFound: false,
      analysis: emptyAnalysis(null),
      shouldAnalyseLeftover: false,
    };
  }
  const ink = officialInkMaskFromLuma(luma, width, height);
  const contour = officialStoreyContourFromInkMask(underlay, ink, width, height);
  if (!contour.ok) {
    return {
      ok: false,
      reason: contour.reason,
      status: contour.status,
      outline: null,
      rooms: [],
      layoutFound: false,
      analysis: emptyAnalysis(null),
      shouldAnalyseLeftover: false,
    };
  }
  const found = officialRoomsFromInkMask(underlay, ink, width, height, contour.outline);
  const analysis = officialRasterRoomAnalysisSummary(
    underlay,
    ink,
    width,
    height,
    contour.outline,
    found.rooms,
    found.candidateRings
  );
  return {
    ok: true,
    outline: contour.outline,
    rooms: found.rooms,
    layoutFound: found.layoutFound,
    analysis,
    shouldAnalyseLeftover: officialShouldAnalyseLeftoverSpace(contour.outline, found.rooms),
  };
}
