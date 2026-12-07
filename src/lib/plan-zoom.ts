export type PlanZoom = {
  zoom: number;
  panX: number;
  panY: number;
};

/** Default view: zoom 1 and pan 0 is exactly the centred auto-fit. */
export const DEFAULT_PLAN_ZOOM: PlanZoom = { zoom: 1, panX: 0, panY: 0 };

export const PLAN_ZOOM_MIN = 0.25;
export const PLAN_ZOOM_MAX = 128;

export function clampPlanZoom(zoom: number, min = PLAN_ZOOM_MIN, max = PLAN_ZOOM_MAX): number {
  if (!Number.isFinite(zoom)) return 1;
  return Math.min(max, Math.max(min, zoom));
}

/**
 * Convert a wheel deltaY into a multiplicative zoom factor.
 * Zero or non-finite delta leaves the view unchanged (factor 1).
 * Scroll up (negative deltaY) zooms in; scroll down zooms out.
 */
export function wheelZoomFactor(deltaY: number): number {
  if (!Number.isFinite(deltaY) || deltaY === 0) return 1;
  return Math.exp(-deltaY * 0.0015);
}

/** Centred auto-fit origin used by the official plan at zoom 1. */
export function centeredFitOrigin(
  viewW: number,
  viewH: number,
  worldW: number,
  worldD: number,
  fitScale: number
): { ox: number; oy: number } {
  return {
    ox: (viewW - worldW * fitScale) / 2,
    oy: (viewH - worldD * fitScale) / 2,
  };
}

/**
 * Map a user zoom/pan onto a fitted view.
 * At zoom=1 and pan=0 this is exactly the provided fit origin and scale.
 */
export function planViewTransform(
  fitOx: number,
  fitOy: number,
  fitScale: number,
  viewW: number,
  viewH: number,
  view: PlanZoom
): { scale: number; ox: number; oy: number } {
  const zoom = clampPlanZoom(view.zoom);
  return {
    scale: fitScale * zoom,
    ox: viewW / 2 - (viewW / 2 - fitOx) * zoom + view.panX,
    oy: viewH / 2 - (viewH / 2 - fitOy) * zoom + view.panY,
  };
}

/**
 * Zoom so the SVG/viewBox point under the cursor stays put.
 * The official fitted bounds are not changed; only the user zoom/pan layer is.
 */
export function zoomPlanToward(
  view: PlanZoom,
  opts: {
    factor: number;
    cursorX: number;
    cursorY: number;
    viewW: number;
    viewH: number;
    fitOx: number;
    fitOy: number;
    fitScale: number;
  }
): PlanZoom {
  if (!Number.isFinite(opts.factor) || opts.factor === 1) return view;
  const nextZoom = clampPlanZoom(view.zoom * opts.factor);
  if (nextZoom === view.zoom) return view;
  const before = planViewTransform(opts.fitOx, opts.fitOy, opts.fitScale, opts.viewW, opts.viewH, view);
  const worldOffsetX = (opts.cursorX - before.ox) / before.scale;
  const worldOffsetY = (opts.cursorY - before.oy) / before.scale;
  const afterBase = planViewTransform(opts.fitOx, opts.fitOy, opts.fitScale, opts.viewW, opts.viewH, {
    zoom: nextZoom,
    panX: 0,
    panY: 0,
  });
  return {
    zoom: nextZoom,
    panX: opts.cursorX - (afterBase.ox + afterBase.scale * worldOffsetX),
    panY: opts.cursorY - (afterBase.oy + afterBase.scale * worldOffsetY),
  };
}

/** Middle mouse button (the scroll-wheel button). Left-click must not pan. */
export const PLAN_PAN_BUTTON = 1;

/** Pixels a touch must move before a one-finger pan starts, so a tap can still select. */
export const PLAN_TOUCH_PAN_SLOP_PX = 8;

/**
 * Middle-button pan always. When touch navigation is enabled, a touch or
 * stylus primary pointer may also pan. A mouse left-click never pans.
 */
export function isPlanTouchPanPointer(
  ev: { pointerType: string; button: number },
  touchNav: boolean
): boolean {
  if (ev.button === PLAN_PAN_BUTTON) return true;
  if (!touchNav) return false;
  return ev.pointerType !== "mouse" && ev.button === 0;
}

export function pinchDistance(
  a: { x: number; y: number },
  b: { x: number; y: number }
): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function pinchMidpoint(
  a: { x: number; y: number },
  b: { x: number; y: number }
): { x: number; y: number } {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/** Distance ratio for pinch zoom. Non-positive distances leave the view unchanged. */
export function pinchZoomFactor(prevDist: number, nextDist: number): number {
  if (!(prevDist > 0) || !(nextDist > 0) || !Number.isFinite(prevDist) || !Number.isFinite(nextDist)) {
    return 1;
  }
  return nextDist / prevDist;
}

/**
 * Translate the user pan layer by SVG/view units.
 * A zero or non-finite delta leaves the view unchanged.
 */
export function panPlanBy(view: PlanZoom, dx: number, dy: number): PlanZoom {
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || (dx === 0 && dy === 0)) return view;
  return { ...view, panX: view.panX + dx, panY: view.panY + dy };
}

/**
 * Convert a pointer movement in CSS pixels into viewBox units.
 * When the SVG is displayed at the same aspect as its viewBox this is a
 * uniform scale; a zero-sized client box yields a zero delta.
 */
export function pointerDeltaToView(
  dx: number,
  dy: number,
  clientWidth: number,
  clientHeight: number,
  viewW: number,
  viewH: number
): { dx: number; dy: number } {
  if (!(clientWidth > 0) || !(clientHeight > 0)) return { dx: 0, dy: 0 };
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return { dx: 0, dy: 0 };
  return { dx: (dx * viewW) / clientWidth, dy: (dy * viewH) / clientHeight };
}

/** Map a client (CSS pixel) point into viewBox units of an untransformed host. */
export function clientPointToView(
  clientX: number,
  clientY: number,
  rectLeft: number,
  rectTop: number,
  clientWidth: number,
  clientHeight: number,
  viewW: number,
  viewH: number
): { x: number; y: number } {
  const delta = pointerDeltaToView(
    clientX - rectLeft,
    clientY - rectTop,
    clientWidth,
    clientHeight,
    viewW,
    viewH
  );
  return { x: delta.dx, y: delta.dy };
}

export type PlanScreenTransform = { scale: number; ox: number; oy: number };

/**
 * SVG transform that shows a live pan/zoom on content already drawn with
 * the committed screen transform, so the view can move without a React redraw.
 */
export function livePlanNavTransform(
  committed: PlanScreenTransform,
  live: PlanScreenTransform
): { tx: number; ty: number; k: number } {
  const base = committed.scale;
  const k = base !== 0 && Number.isFinite(base) ? live.scale / base : 1;
  return { tx: live.ox - committed.ox * k, ty: live.oy - committed.oy * k, k };
}

export function livePlanNavTransformAttr(
  committed: PlanScreenTransform,
  live: PlanScreenTransform
): string {
  const { tx, ty, k } = livePlanNavTransform(committed, live);
  if (Math.abs(k - 1) < 1e-12 && Math.abs(tx) < 1e-9 && Math.abs(ty) < 1e-9) return "";
  return `translate(${tx} ${ty}) scale(${k})`;
}

/**
 * CSS transform for a viewport-sized snapshot canvas that already shows the
 * committed view. Applied only to that bitmap, never to the live plan SVG.
 */
export function livePlanNavCssTransform(
  committed: PlanScreenTransform,
  live: PlanScreenTransform,
  cssPerViewX: number,
  cssPerViewY: number
): string {
  const { tx, ty, k } = livePlanNavTransform(committed, live);
  if (Math.abs(k - 1) < 1e-12 && Math.abs(tx) < 1e-9 && Math.abs(ty) < 1e-9) return "";
  const x = tx * cssPerViewX;
  const y = ty * cssPerViewY;
  return `translate3d(${x}px, ${y}px, 0) scale(${k})`;
}


export type PlanFitBase = {
  fitOx: number;
  fitOy: number;
  fitScale: number;
  viewW: number;
  viewH: number;
};

export type PlanWorldAnchor = {
  minX: number;
  minY: number;
  depth: number;
};

function samePlanFitBase(a: PlanFitBase, b: PlanFitBase): boolean {
  return (
    a.fitOx === b.fitOx &&
    a.fitOy === b.fitOy &&
    a.fitScale === b.fitScale &&
    a.viewW === b.viewW &&
    a.viewH === b.viewH
  );
}

function samePlanWorldAnchor(a: PlanWorldAnchor, b: PlanWorldAnchor): boolean {
  return a.minX === b.minX && a.minY === b.minY && a.depth === b.depth;
}

/**
 * When the official fit box or world bounds change (for example switching
 * Construction ↔ Calculation changes the viewport size), keep the same world
 * point under the view centre so a zoomed Top view does not jump away.
 * Zoom is unchanged; only pan is rewritten. Returns the same object when
 * nothing needs to change.
 */
export function reanchorPlanViewAfterFitChange(
  view: PlanZoom,
  prevFit: PlanFitBase,
  prevWorld: PlanWorldAnchor,
  nextFit: PlanFitBase,
  nextWorld: PlanWorldAnchor
): PlanZoom {
  if (
    samePlanFitBase(prevFit, nextFit) &&
    samePlanWorldAnchor(prevWorld, nextWorld)
  ) {
    return view;
  }
  if (
    !(prevFit.viewW > 0) ||
    !(prevFit.viewH > 0) ||
    !(nextFit.viewW > 0) ||
    !(nextFit.viewH > 0) ||
    !(prevFit.fitScale > 0) ||
    !(nextFit.fitScale > 0) ||
    !Number.isFinite(prevWorld.depth) ||
    !Number.isFinite(nextWorld.depth)
  ) {
    return view;
  }

  const prevT = planViewTransform(
    prevFit.fitOx,
    prevFit.fitOy,
    prevFit.fitScale,
    prevFit.viewW,
    prevFit.viewH,
    view
  );
  if (!(prevT.scale > 0) || !Number.isFinite(prevT.scale)) return view;

  const anchorX = prevFit.viewW / 2;
  const anchorY = prevFit.viewH / 2;
  const worldX = prevWorld.minX + (anchorX - prevT.ox) / prevT.scale;
  const worldY = prevWorld.minY + prevWorld.depth - (anchorY - prevT.oy) / prevT.scale;
  if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) return view;

  const nextT0 = planViewTransform(
    nextFit.fitOx,
    nextFit.fitOy,
    nextFit.fitScale,
    nextFit.viewW,
    nextFit.viewH,
    { zoom: view.zoom, panX: 0, panY: 0 }
  );
  if (!(nextT0.scale > 0) || !Number.isFinite(nextT0.scale)) return view;

  const contentX = worldX - nextWorld.minX;
  const contentY = nextWorld.minY + nextWorld.depth - worldY;
  const panX = nextFit.viewW / 2 - (nextT0.ox + nextT0.scale * contentX);
  const panY = nextFit.viewH / 2 - (nextT0.oy + nextT0.scale * contentY);
  if (!Number.isFinite(panX) || !Number.isFinite(panY)) return view;
  if (panX === view.panX && panY === view.panY) return view;
  return { zoom: view.zoom, panX, panY };
}
