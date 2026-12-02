import type { Underlay, Vec2 } from "./types";
import { officialConvexHullRing } from "./official-layout-plan";
import { officialValidateSimplePolygon } from "./official-storey-outline";
import { isDisplayableRasterUnderlay, isUnderlayScaleCalibrated, officialHasParsedCadLinework } from "./underlay";

export const UNCALIBRATED_STOREY_CONTOUR_FROM_PLAN_STATUS =
  "Calibrate scale first — Create from plan needs a real distance on the plan. / 請先校正比例 — 「從圖則建立」需要圖則上的實際距離。";

export const STOREY_CONTOUR_FROM_PLAN_NO_RASTER_STATUS =
  "Create from plan needs an imported PDF or image plan on this storey. / 「從圖則建立」需要此樓層上已匯入 PDF 或圖像圖則。";

export const STOREY_CONTOUR_FROM_PLAN_NO_OUTLINE_STATUS =
  "Could not find a storey outline on this plan. Check the plan is clear and the scale is calibrated, or draw the storey contour yourself. / 無法在此圖則上找到樓層外廓。請確認圖則清晰且已校正比例，或自行描繪樓層輪廓。";

export const STOREY_CONTOUR_FROM_PLAN_CREATED_STATUS =
  "Storey contour created from the plan. You can open 3D. Rooms from a PDF or image plan are not in this command yet. / 已從圖則建立樓層輪廓。現在可以開啟 3D。此指令尚未支援由 PDF 或圖像建立房間。";

export const STOREY_CONTOUR_FROM_PLAN_REPLACED_STATUS =
  "Storey contour updated from the plan. You can open 3D. Rooms from a PDF or image plan are not in this command yet. / 已從圖則更新樓層輪廓。現在可以開啟 3D。此指令尚未支援由 PDF 或圖像建立房間。";

export const STOREY_CONTOUR_FROM_PLAN_USE_DXF_STATUS =
  "This plan has CAD linework. Use Create rooms from DXF. / 此圖則已有 CAD 描線。請使用「從 DXF 建立房間」。";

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

export type OfficialRasterStoreyContourFailure =
  | "no-underlay"
  | "not-raster"
  | "has-cad-linework"
  | "uncalibrated"
  | "unknown-size"
  | "no-outline";

export type OfficialRasterStoreyContourResult =
  | { ok: true; outline: Vec2[] }
  | { ok: false; reason: OfficialRasterStoreyContourFailure; status: string };

/**
 * Official Construction command for a PDF/image underlay with no parsed CAD
 * linework. Visible even when scale is not yet calibrated, so a click can
 * prompt the user to calibrate instead of inventing a scale.
 */
export function officialCanShowCreateStoreyContourFromPlan(
  underlay: { kind?: string } | null | undefined
): boolean {
  if (!underlay || !isDisplayableRasterUnderlay(underlay as Pick<Underlay, "kind">)) {
    return false;
  }
  return !officialHasParsedCadLinework(underlay);
}

export function officialRasterStoreyContourBlockedReason(
  underlay: RasterUnderlayMapping | null | undefined
): { reason: OfficialRasterStoreyContourFailure; status: string } | null {
  if (!underlay) {
    return { reason: "no-underlay", status: STOREY_CONTOUR_FROM_PLAN_NO_RASTER_STATUS };
  }
  const hasCad = Boolean(officialHasParsedCadLinework(underlay));
  if (!isDisplayableRasterUnderlay(underlay)) {
    return hasCad
      ? { reason: "has-cad-linework", status: STOREY_CONTOUR_FROM_PLAN_USE_DXF_STATUS }
      : { reason: "not-raster", status: STOREY_CONTOUR_FROM_PLAN_NO_RASTER_STATUS };
  }
  if (hasCad) {
    return { reason: "has-cad-linework", status: STOREY_CONTOUR_FROM_PLAN_USE_DXF_STATUS };
  }
  const w = underlay.sourceWidthPx;
  const h = underlay.sourceHeightPx;
  if (!(typeof w === "number" && typeof h === "number" && w > 0 && h > 0)) {
    return { reason: "unknown-size", status: STOREY_CONTOUR_FROM_PLAN_NO_OUTLINE_STATUS };
  }
  if (!isUnderlayScaleCalibrated(underlay)) {
    return { reason: "uncalibrated", status: UNCALIBRATED_STOREY_CONTOUR_FROM_PLAN_STATUS };
  }
  return null;
}

/** Same mapping as plan-code detection: Y-up world, optional flip, uniform metres per pixel. */
export function officialUnderlayPixelToWorldM(
  underlay: Pick<
    Underlay,
    "offsetX" | "offsetY" | "sourceWidthPx" | "sourceHeightPx" | "metersPerUnit" | "flipX" | "flipY"
  >,
  px: number,
  py: number
): Vec2 | null {
  const w = underlay.sourceWidthPx;
  const h = underlay.sourceHeightPx;
  if (!(w && h && w > 0 && h > 0)) return null;
  const mpu = underlay.metersPerUnit > 0 ? underlay.metersPerUnit : 1;
  let ix = px;
  let iy = py;
  if (underlay.flipX) ix = w - px;
  if (underlay.flipY) iy = h - py;
  return {
    x: underlay.offsetX + ix * mpu,
    y: underlay.offsetY + (h - iy) * mpu,
  };
}

/** Otsu threshold on 8-bit luma. */
export function officialOtsuThreshold(luma: Uint8Array): number {
  const hist = new Uint32Array(256);
  for (let i = 0; i < luma.length; i++) hist[luma[i]!]!++;
  const total = luma.length;
  let sum = 0;
  for (let t = 0; t < 256; t++) sum += t * (hist[t] ?? 0);
  let sumB = 0;
  let wB = 0;
  let maxVar = -1;
  let threshold = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t] ?? 0;
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * (hist[t] ?? 0);
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const v = wB * wF * (mB - mF) * (mB - mF);
    if (v > maxVar) {
      maxVar = v;
      threshold = t;
    }
  }
  return threshold;
}

/**
 * Ink = 1, background = 0. Dark strokes on light paper are the usual case.
 * If most of the image border would be ink under that rule, invert.
 */
export function officialInkMaskFromLuma(
  luma: Uint8Array,
  width: number,
  height: number
): Uint8Array {
  const threshold = officialOtsuThreshold(luma);
  const ink = new Uint8Array(luma.length);
  for (let i = 0; i < luma.length; i++) ink[i] = luma[i]! <= threshold ? 1 : 0;

  let border = 0;
  let borderInk = 0;
  const tally = (i: number) => {
    border++;
    if (ink[i]) borderInk++;
  };
  for (let x = 0; x < width; x++) {
    tally(x);
    tally((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y++) {
    tally(y * width);
    tally(y * width + width - 1);
  }
  if (border > 0 && borderInk / border > 0.45) {
    for (let i = 0; i < ink.length; i++) ink[i] = ink[i] ? 0 : 1;
  }
  morphologicalClose(ink, width, height, 1);
  return ink;
}

function morphologicalClose(ink: Uint8Array, width: number, height: number, radius: number) {
  dilate(ink, width, height, radius);
  erode(ink, width, height, radius);
}

function dilate(ink: Uint8Array, width: number, height: number, radius: number) {
  const src = ink.slice();
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let on = 0;
      for (let dy = -radius; dy <= radius && !on; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= height) continue;
        for (let dx = -radius; dx <= radius; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= width) continue;
          if (src[yy * width + xx]) {
            on = 1;
            break;
          }
        }
      }
      ink[y * width + x] = on;
    }
  }
}

function erode(ink: Uint8Array, width: number, height: number, radius: number) {
  const src = ink.slice();
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let on = 1;
      for (let dy = -radius; dy <= radius && on; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= height) {
          on = 0;
          break;
        }
        for (let dx = -radius; dx <= radius; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= width || !src[yy * width + xx]) {
            on = 0;
            break;
          }
        }
      }
      ink[y * width + x] = on;
    }
  }
}

function clearBorder(ink: Uint8Array, width: number, height: number, marginPx: number) {
  const m = Math.max(0, Math.floor(marginPx));
  if (m <= 0) return;
  for (let y = 0; y < height; y++) {
    const edge = y < m || y >= height - m;
    for (let x = 0; x < width; x++) {
      if (edge || x < m || x >= width - m) ink[y * width + x] = 0;
    }
  }
}

type Component = { id: number; area: number; minX: number; minY: number; maxX: number; maxY: number };

function labelledComponents(ink: Uint8Array, width: number, height: number): {
  labels: Int32Array;
  components: Component[];
} {
  const labels = new Int32Array(ink.length);
  const components: Component[] = [];
  let nextId = 1;
  const stack: number[] = [];
  for (let i = 0; i < ink.length; i++) {
    if (!ink[i] || labels[i]) continue;
    const id = nextId++;
    let area = 0;
    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;
    stack.push(i);
    labels[i] = id;
    while (stack.length) {
      const p = stack.pop()!;
      const x = p % width;
      const y = (p / width) | 0;
      area++;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      const neighbors = [p - 1, p + 1, p - width, p + width, p - width - 1, p - width + 1, p + width - 1, p + width + 1];
      for (const n of neighbors) {
        if (n < 0 || n >= ink.length) continue;
        const nx = n % width;
        if (Math.abs(nx - x) > 1) continue;
        if (!ink[n] || labels[n]) continue;
        labels[n] = id;
        stack.push(n);
      }
    }
    components.push({ id, area, minX, minY, maxX, maxY });
  }
  components.sort((a, b) => b.area - a.area);
  return { labels, components };
}

function pickComponent(ink: Uint8Array, width: number, height: number): Component | null {
  const minArea = Math.max(40, Math.floor(width * height * 0.004));
  const tryPick = (src: Uint8Array): Component | null => {
    const { components } = labelledComponents(src, width, height);
    const viable = components.filter((c) => c.area >= minArea);
    if (!viable.length) return null;
    const best = viable[0]!;
    const bboxW = best.maxX - best.minX + 1;
    const bboxH = best.maxY - best.minY + 1;
    const almostSheet = bboxW >= width * 0.92 && bboxH >= height * 0.92;
    const fill = best.area / Math.max(1, bboxW * bboxH);
    if (almostSheet && fill < 0.35 && viable.length > 1) {
      return viable[1] ?? best;
    }
    return best;
  };

  const first = tryPick(ink);
  if (first) {
    const almostSheet =
      first.maxX - first.minX + 1 >= width * 0.92 && first.maxY - first.minY + 1 >= height * 0.92;
    const fill =
      first.area / Math.max(1, (first.maxX - first.minX + 1) * (first.maxY - first.minY + 1));
    if (almostSheet && fill < 0.35) {
      const inset = ink.slice();
      clearBorder(inset, width, height, Math.max(2, Math.round(Math.min(width, height) * 0.03)));
      const retry = tryPick(inset);
      if (retry) return retry;
    }
    return first;
  }
  return null;
}

const N4: ReadonlyArray<[number, number]> = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

/**
 * 4-connected right-hand wall following of one labelled component, in pixel
 * centres. Prefer this over 8-connected Moore tracing, which can loop a 2×2
 * corner of a solid region and never leave the start.
 */
export function officialTraceOuterInkRing(
  labels: Int32Array,
  width: number,
  height: number,
  componentId: number
): Vec2[] | null {
  let start = -1;
  for (let i = 0; i < labels.length; i++) {
    if (labels[i] === componentId) {
      start = i;
      break;
    }
  }
  if (start < 0) return null;
  const sx = start % width;
  const sy = (start / width) | 0;
  const isInk = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < width && y < height && labels[y * width + x] === componentId;

  // Start at the top-left ink pixel, facing east along the top edge.
  let x = sx;
  let y = sy;
  let dir = 0;
  const ring: Vec2[] = [{ x: x + 0.5, y: y + 0.5 }];
  const startDir = 0;
  const maxSteps = Math.max(16, width * height * 2);
  for (let step = 0; step < maxSteps; step++) {
    let moved = false;
    for (const turn of [1, 0, 3, 2]) {
      const nd = (dir + turn) % 4;
      const [dx, dy] = N4[nd]!;
      const nx = x + dx;
      const ny = y + dy;
      if (isInk(nx, ny)) {
        x = nx;
        y = ny;
        dir = nd;
        moved = true;
        break;
      }
    }
    if (!moved) break;
    if (x === sx && y === sy && dir === startDir && ring.length >= 3) break;
    ring.push({ x: x + 0.5, y: y + 0.5 });
  }
  if (ring.length >= 3 && ring[0] && ring[ring.length - 1] && ring[0].x === ring[ring.length - 1]!.x && ring[0].y === ring[ring.length - 1]!.y) {
    ring.pop();
  }
  if (ring.length >= 3) return ring;

  // Thin diagonal strokes may not close under 4-connected walking; fall back
  // to the convex hull of this component's ink pixels.
  const pts: Vec2[] = [];
  for (let i = 0; i < labels.length; i++) {
    if (labels[i] !== componentId) continue;
    const px = i % width;
    const py = (i / width) | 0;
    const edge =
      !isInk(px - 1, py) || !isInk(px + 1, py) || !isInk(px, py - 1) || !isInk(px, py + 1);
    if (edge) pts.push({ x: px + 0.5, y: py + 0.5 });
  }
  const hull = officialConvexHullRing(pts);
  return hull.length >= 3 ? hull : null;
}

function perpDist(p: Vec2, a: Vec2, b: Vec2): number {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const len = Math.hypot(vx, vy);
  if (len < 1e-9) return Math.hypot(p.x - a.x, p.y - a.y);
  return Math.abs(vy * p.x - vx * p.y + b.x * a.y - b.y * a.x) / len;
}

export function officialSimplifyClosedRing(points: Vec2[], epsilon: number): Vec2[] {
  if (points.length <= 3) return points.map((p) => ({ x: p.x, y: p.y }));
  const open = points[0] && points[points.length - 1] && points[0].x === points[points.length - 1]!.x && points[0].y === points[points.length - 1]!.y
    ? points.slice(0, -1)
    : points;
  const rdp = (pts: Vec2[], eps: number): Vec2[] => {
    if (pts.length <= 2) return pts.map((p) => ({ x: p.x, y: p.y }));
    let maxD = -1;
    let idx = 0;
    const a = pts[0]!;
    const b = pts[pts.length - 1]!;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = perpDist(pts[i]!, a, b);
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (maxD > eps) {
      const left = rdp(pts.slice(0, idx + 1), eps);
      const right = rdp(pts.slice(idx), eps);
      return left.slice(0, -1).concat(right);
    }
    return [
      { x: a.x, y: a.y },
      { x: b.x, y: b.y },
    ];
  };
  // Closed-polygon RDP: split at an opposite vertex so the closing edge is also simplified.
  let far = 1;
  let farD = -1;
  const a0 = open[0]!;
  for (let i = 1; i < open.length; i++) {
    const d = Math.hypot(open[i]!.x - a0.x, open[i]!.y - a0.y);
    if (d > farD) {
      farD = d;
      far = i;
    }
  }
  const chain = open.concat([open[0]!]);
  const left = rdp(chain.slice(0, far + 1), epsilon);
  const right = rdp(chain.slice(far), epsilon);
  const merged = left.slice(0, -1).concat(right.slice(0, -1));
  return merged.length >= 3 ? merged : open.map((p) => ({ x: p.x, y: p.y }));
}

export function officialPixelRingFromInkMask(
  ink: Uint8Array,
  width: number,
  height: number
): Vec2[] | null {
  const chosen = pickComponent(ink, width, height);
  if (!chosen) return null;
  const { labels } = labelledComponents(ink, width, height);
  const raw = officialTraceOuterInkRing(labels, width, height, chosen.id);
  if (!raw) return null;
  const eps = Math.max(1.25, 0.008 * Math.max(width, height));
  return officialSimplifyClosedRing(raw, eps);
}

/**
 * Build a valid official storey contour from a calibrated raster ink mask.
 * Pixel rings are in the mask's pixel space and scaled to the underlay source size.
 * Refuses (does not invent a scale) when the underlay is not calibrated.
 */
export function officialStoreyContourFromInkMask(
  underlay: RasterUnderlayMapping,
  ink: Uint8Array,
  maskWidth: number,
  maskHeight: number
): OfficialRasterStoreyContourResult {
  const blocked = officialRasterStoreyContourBlockedReason(underlay);
  if (blocked) return { ok: false, reason: blocked.reason, status: blocked.status };

  const ringPx = officialPixelRingFromInkMask(ink, maskWidth, maskHeight);
  if (!ringPx || ringPx.length < 3) {
    return { ok: false, reason: "no-outline", status: STOREY_CONTOUR_FROM_PLAN_NO_OUTLINE_STATUS };
  }

  const srcW = underlay.sourceWidthPx!;
  const srcH = underlay.sourceHeightPx!;
  const sx = srcW / maskWidth;
  const sy = srcH / maskHeight;
  const world: Vec2[] = [];
  for (const p of ringPx) {
    const mapped = officialUnderlayPixelToWorldM(underlay, p.x * sx, p.y * sy);
    if (!mapped) {
      return { ok: false, reason: "unknown-size", status: STOREY_CONTOUR_FROM_PLAN_NO_OUTLINE_STATUS };
    }
    world.push(mapped);
  }

  const valid = officialValidateSimplePolygon(world);
  if (valid.ok) return { ok: true, outline: valid.ring };

  const hull = officialConvexHullRing(world);
  const hullValid = officialValidateSimplePolygon(hull);
  if (hullValid.ok) return { ok: true, outline: hullValid.ring };

  return { ok: false, reason: "no-outline", status: STOREY_CONTOUR_FROM_PLAN_NO_OUTLINE_STATUS };
}

export function officialStoreyContourFromLuma(
  underlay: RasterUnderlayMapping,
  luma: Uint8Array,
  width: number,
  height: number
): OfficialRasterStoreyContourResult {
  const blocked = officialRasterStoreyContourBlockedReason(underlay);
  if (blocked) return { ok: false, reason: blocked.reason, status: blocked.status };
  const ink = officialInkMaskFromLuma(luma, width, height);
  return officialStoreyContourFromInkMask(underlay, ink, width, height);
}
