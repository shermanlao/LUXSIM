"use client";

import { useEffect, useLayoutEffect, useRef, type Dispatch, type RefObject, type SetStateAction } from "react";
import {
  compositeThinSvgOverCanvas,
  copyPlanCanvas,
  hidePlanNavSnapshot,
  showPlanNavSnapshot,
  snapshotViewKey,
} from "@/lib/plan-nav-snapshot";
import {
  PLAN_PAN_BUTTON,
  PLAN_TOUCH_PAN_SLOP_PX,
  clientPointToView,
  isPlanTouchPanPointer,
  livePlanNavCssTransform,
  livePlanNavTransformAttr,
  panPlanBy,
  pinchDistance,
  pinchMidpoint,
  pinchZoomFactor,
  planViewTransform,
  pointerDeltaToView,
  type PlanZoom,
  wheelZoomFactor,
  zoomPlanToward,
} from "@/lib/plan-zoom";

type PlanPointerNavOpts = {
  viewW: number;
  viewH: number;
  fitOx: number;
  fitOy: number;
  fitScale: number;
  setPlanView: Dispatch<SetStateAction<PlanZoom>>;
  /** Untransformed view host; used for pointer mapping and nav events when present. */
  hostRef?: RefObject<HTMLElement | null>;
  /** Viewport-sized canvas that shows a bitmap snapshot during pan/zoom. */
  snapshotRef?: RefObject<HTMLCanvasElement | null>;
  /** Static CAD/underlay/false-colour raster shown at rest; reused as the snapshot base. */
  staticRasterRef?: RefObject<HTMLCanvasElement | null>;
  /** Bumps when the static raster is repainted so a warm snapshot is recaptured. */
  contentKeyRef?: RefObject<number | string>;
  /** Set true while a middle-button pan is in progress so left-click tools stay idle. */
  panningRef?: RefObject<boolean>;
  /** World-space (or already-projected) plan content, used only as a fallback. */
  navGroupRef?: RefObject<SVGGElement | null>;
  /** Latest view, including an in-progress pan or zoom. Event handlers should read this. */
  liveViewRef?: RefObject<PlanZoom>;
  /** View last committed to React state (the coordinates currently drawn). */
  committedViewRef?: RefObject<PlanZoom>;
  /** React-committed view; used to clear the live transform after a redraw. */
  planView: PlanZoom;
  /**
   * When true, a touch or stylus finger may pan and pinch-zoom.
   * Mouse left-click still never pans; middle-button pan stays on desktop.
   */
  touchNav?: boolean;
};

/** Wait this long after the last wheel event before rebuilding plan coordinates. */
export const PLAN_NAV_WHEEL_COMMIT_MS = 80;

const CAPTURE_NONPASSIVE = { capture: true, passive: false } as const;
const CAPTURE = { capture: true } as const;

function samePlanView(a: PlanZoom, b: PlanZoom): boolean {
  return a.zoom === b.zoom && a.panX === b.panX && a.panY === b.panY;
}

/**
 * Official view navigation: wheel zooms toward the cursor, and holding the
 * middle (scroll-wheel) button pans. Left-click is not used to pan.
 * When touchNav is on, a finger or stylus may also pan and pinch-zoom;
 * a short tap (below the slop) is left for selection, not treated as a pan.
 *
 * When a static plan raster is provided, the already-ready bitmap is
 * CSS-transformed immediately. The live SVG is taken out of rendering with
 * display:none. React state is committed when the gesture finishes.
 */
export function usePlanPointerNav(
  svgRef: RefObject<SVGSVGElement | null>,
  opts: PlanPointerNavOpts
) {
  const optsRef = useRef(opts);
  optsRef.current = opts;

  const gestureCommittedRef = useRef<PlanZoom | null>(null);
  const gestureLiveRef = useRef<PlanZoom | null>(null);
  const wheelTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const pendingLiveRef = useRef<PlanZoom | null>(null);
  const snapshotActiveRef = useRef(false);
  const snapshotPendingRef = useRef(0);
  const snapshotWarmReadyRef = useRef(false);
  const snapshotWarmKeyRef = useRef("");
  const idleCaptureRef = useRef<number | null>(null);
  const gestureActiveRef = useRef(false);
  const endSnapshotRef = useRef<() => void>(() => {});
  const scheduleWarmRef = useRef<() => void>(() => {});

  useLayoutEffect(() => {
    const view = opts.planView;
    if (opts.liveViewRef) opts.liveViewRef.current = view;
    if (opts.committedViewRef) opts.committedViewRef.current = view;
    gestureCommittedRef.current = view;
    gestureLiveRef.current = view;
    opts.navGroupRef?.current?.removeAttribute("transform");
    endSnapshotRef.current();
    scheduleWarmRef.current();
  }, [opts.planView, opts.liveViewRef, opts.committedViewRef, opts.navGroupRef]);

  useEffect(() => {
    const svg = svgRef.current;
    const host = optsRef.current.hostRef?.current ?? null;
    if (!svg || !host) return;
    const eventTarget = host;

    const screenOf = (view: PlanZoom) => {
      const o = optsRef.current;
      return planViewTransform(o.fitOx, o.fitOy, o.fitScale, o.viewW, o.viewH, view);
    };

    const hostBox = () => {
      const el = host ?? svg;
      const rect = el.getBoundingClientRect();
      return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    };

    const readCommitted = (): PlanZoom | null =>
      gestureCommittedRef.current ?? optsRef.current.committedViewRef?.current ?? null;

    const readLive = (): PlanZoom | null =>
      gestureLiveRef.current ?? optsRef.current.liveViewRef?.current ?? readCommitted();

    const cancelIdleCapture = () => {
      if (idleCaptureRef.current == null) return;
      const cancelIdle = window.cancelIdleCallback;
      if (typeof cancelIdle === "function") cancelIdle(idleCaptureRef.current);
      else window.clearTimeout(idleCaptureRef.current);
      idleCaptureRef.current = null;
    };

    const endSnapshot = () => {
      snapshotActiveRef.current = false;
      hidePlanNavSnapshot(
        optsRef.current.snapshotRef?.current ?? null,
        svg,
        optsRef.current.staticRasterRef?.current ?? null
      );
    };
    endSnapshotRef.current = endSnapshot;

    const paintLive = (view: PlanZoom) => {
      gestureLiveRef.current = view;
      if (optsRef.current.liveViewRef) optsRef.current.liveViewRef.current = view;
      const committed = readCommitted();
      if (!committed) return;
      const o = optsRef.current;
      const canvas = o.snapshotRef?.current;
      if (snapshotActiveRef.current && canvas) {
        const box = hostBox();
        const cssX = box.width > 0 ? box.width / o.viewW : 1;
        const cssY = box.height > 0 ? box.height / o.viewH : 1;
        canvas.style.transform = livePlanNavCssTransform(screenOf(committed), screenOf(view), cssX, cssY);
        o.navGroupRef?.current?.removeAttribute("transform");
        return;
      }
      if (snapshotPendingRef.current !== 0 && o.staticRasterRef?.current) {
        // Wait for an immediate static copy; do not transform the live SVG.
        return;
      }
      const g = o.navGroupRef?.current;
      if (!g) return;
      const attr = livePlanNavTransformAttr(screenOf(committed), screenOf(view));
      if (attr) g.setAttribute("transform", attr);
      else g.removeAttribute("transform");
    };

    const cancelRaf = () => {
      if (rafRef.current != null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      pendingLiveRef.current = null;
    };

    const applyLive = (view: PlanZoom) => {
      pendingLiveRef.current = view;
      gestureLiveRef.current = view;
      if (optsRef.current.liveViewRef) optsRef.current.liveViewRef.current = view;
      if (rafRef.current != null) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        const next = pendingLiveRef.current;
        pendingLiveRef.current = null;
        if (next) paintLive(next);
      });
    };

    const flushLive = () => {
      const next = pendingLiveRef.current ?? gestureLiveRef.current;
      cancelRaf();
      if (next) paintLive(next);
    };

    const currentSnapshotKey = (box = hostBox()) => {
      const view = readCommitted();
      const o = optsRef.current;
      if (!view) return "";
      const content = o.contentKeyRef ? String(o.contentKeyRef.current ?? "") : "";
      return `${snapshotViewKey(view, box.width, box.height, o.viewW, o.viewH)}:${content}`;
    };

    const activateSnapshot = () => {
      const canvas = optsRef.current.snapshotRef?.current;
      if (!canvas) return false;
      showPlanNavSnapshot(canvas, svg, optsRef.current.staticRasterRef?.current ?? null);
      snapshotActiveRef.current = true;
      snapshotWarmReadyRef.current = true;
      snapshotWarmKeyRef.current = currentSnapshotKey();
      return true;
    };

    const startCapture = (forGesture: boolean) => {
      const canvas = optsRef.current.snapshotRef?.current;
      const baseCanvas = optsRef.current.staticRasterRef?.current ?? null;
      if (!canvas || !baseCanvas) return;
      const box = hostBox();
      if (!(box.width > 0) || !(box.height > 0)) return;
      const key = currentSnapshotKey(box);
      if (forGesture && snapshotWarmReadyRef.current && snapshotWarmKeyRef.current === key) {
        activateSnapshot();
        const view = readLive();
        if (view) paintLive(view);
        return;
      }
      // The static raster is already painted at rest. Start moving it immediately.
      // Never wait to serialize CAD — CAD is not in the live SVG.
      if (forGesture && copyPlanCanvas(baseCanvas, canvas, box.width, box.height)) {
        activateSnapshot();
        const view = readLive();
        if (view) paintLive(view);
      }
      const token = snapshotPendingRef.current + 1;
      snapshotPendingRef.current = token;
      void compositeThinSvgOverCanvas(svg, canvas, box.width, box.height, baseCanvas).then((ok) => {
        if (snapshotPendingRef.current !== token) return;
        snapshotPendingRef.current = 0;
        if (!ok) {
          snapshotWarmReadyRef.current = false;
          snapshotWarmKeyRef.current = "";
          return;
        }
        snapshotWarmReadyRef.current = true;
        snapshotWarmKeyRef.current = key;
        if (forGesture && gestureActiveRef.current) {
          activateSnapshot();
          const view = readLive();
          if (view) paintLive(view);
        }
      });
    };

    const scheduleWarmSnapshot = () => {
      cancelIdleCapture();
      if (!optsRef.current.staticRasterRef?.current || !optsRef.current.snapshotRef?.current) return;
      if (gestureActiveRef.current || snapshotActiveRef.current) return;
      const run = () => {
        idleCaptureRef.current = null;
        if (gestureActiveRef.current || snapshotActiveRef.current) return;
        const key = currentSnapshotKey();
        if (snapshotWarmReadyRef.current && snapshotWarmKeyRef.current === key) return;
        startCapture(false);
      };
      if (typeof window.requestIdleCallback === "function") {
        idleCaptureRef.current = window.requestIdleCallback(run, { timeout: 240 });
      } else {
        idleCaptureRef.current = window.setTimeout(run, 50);
      }
    };
    scheduleWarmRef.current = scheduleWarmSnapshot;

    const clearWheelTimer = () => {
      if (wheelTimerRef.current != null) {
        window.clearTimeout(wheelTimerRef.current);
        wheelTimerRef.current = null;
      }
    };

    const commitLive = () => {
      clearWheelTimer();
      flushLive();
      const view = gestureLiveRef.current ?? readLive();
      if (!view) return;
      gestureCommittedRef.current = view;
      gestureLiveRef.current = view;
      if (optsRef.current.liveViewRef) optsRef.current.liveViewRef.current = view;
      if (optsRef.current.committedViewRef) optsRef.current.committedViewRef.current = view;
      gestureActiveRef.current = false;
      const current = optsRef.current.planView;
      optsRef.current.setPlanView(view);
      if (samePlanView(current, view)) {
        endSnapshot();
        scheduleWarmSnapshot();
      }
    };

    const beginGesture = () => {
      if (!gestureCommittedRef.current) {
        const current = readLive();
        if (current) gestureCommittedRef.current = current;
      }
      if (gestureActiveRef.current && (snapshotActiveRef.current || snapshotPendingRef.current !== 0)) {
        return;
      }
      gestureActiveRef.current = true;
      cancelIdleCapture();
      if (optsRef.current.staticRasterRef?.current && optsRef.current.snapshotRef?.current) {
        startCapture(true);
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const o = optsRef.current;
      const box = hostBox();
      const cursor = clientPointToView(
        e.clientX,
        e.clientY,
        box.left,
        box.top,
        box.width,
        box.height,
        o.viewW,
        o.viewH
      );
      const factor = wheelZoomFactor(e.deltaY);
      beginGesture();
      const base = readLive();
      if (!base) return;
      applyLive(
        zoomPlanToward(base, {
          factor,
          cursorX: cursor.x,
          cursorY: cursor.y,
          viewW: o.viewW,
          viewH: o.viewH,
          fitOx: o.fitOx,
          fitOy: o.fitOy,
          fitScale: o.fitScale,
        })
      );
      clearWheelTimer();
      wheelTimerRef.current = window.setTimeout(commitLive, PLAN_NAV_WHEEL_COMMIT_MS);
    };

    const pointers = new Map<number, { x: number; y: number }>();
    let panning = false;
    let touchPending = false;
    let pinching = false;
    let pinchDist = 0;
    let pinchMid = { x: 0, y: 0 };
    let lastX = 0;
    let lastY = 0;
    let pointerId = -1;
    let panBoxW = 0;
    let panBoxH = 0;

    const setPanning = (value: boolean) => {
      panning = value;
      if (optsRef.current.panningRef) optsRef.current.panningRef.current = value;
    };

    const captureBox = () => {
      const box = hostBox();
      panBoxW = box.width;
      panBoxH = box.height;
    };

    const tryCapture = (id: number) => {
      try {
        eventTarget.setPointerCapture(id);
      } catch {
        /* already captured or released */
      }
    };

    const tryRelease = (id: number) => {
      try {
        eventTarget.releasePointerCapture(id);
      } catch {
        /* already released */
      }
    };

    const startPanAt = (x: number, y: number, id: number) => {
      beginGesture();
      setPanning(true);
      touchPending = false;
      pinching = false;
      lastX = x;
      lastY = y;
      captureBox();
      pointerId = id;
      eventTarget.style.cursor = "grabbing";
    };

    const startPinch = () => {
      if (pointers.size < 2) return;
      const [a, b] = [...pointers.values()];
      if (!gestureActiveRef.current) beginGesture();
      setPanning(false);
      touchPending = false;
      pinching = true;
      pointerId = -1;
      pinchDist = pinchDistance(a, b);
      pinchMid = pinchMidpoint(a, b);
      captureBox();
      eventTarget.style.cursor = "grabbing";
    };

    const finishNavGesture = () => {
      const shouldCommit = gestureActiveRef.current;
      setPanning(false);
      touchPending = false;
      pinching = false;
      pointerId = -1;
      pinchDist = 0;
      eventTarget.style.cursor = "";
      if (shouldCommit) commitLive();
    };

    const preventMiddleAutoScroll = (e: MouseEvent | PointerEvent) => {
      if (e.button !== PLAN_PAN_BUTTON) return;
      e.preventDefault();
      e.stopPropagation();
    };

    const onPointerDown = (e: PointerEvent) => {
      if (!isPlanTouchPanPointer(e, optsRef.current.touchNav === true)) return;
      if (e.button === PLAN_PAN_BUTTON) preventMiddleAutoScroll(e);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size >= 2) {
        e.preventDefault();
        tryCapture(e.pointerId);
        startPinch();
        return;
      }
      const touchLike = e.pointerType !== "mouse";
      if (touchLike && e.button !== PLAN_PAN_BUTTON) {
        // Wait for slop so a short tap can still select a room or fixture.
        touchPending = true;
        lastX = e.clientX;
        lastY = e.clientY;
        captureBox();
        pointerId = e.pointerId;
        return;
      }
      tryCapture(e.pointerId);
      startPanAt(e.clientX, e.clientY, e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      const tracked = pointers.get(e.pointerId);
      if (tracked) {
        tracked.x = e.clientX;
        tracked.y = e.clientY;
      }
      if (pinching && pointers.size >= 2 && tracked) {
        e.preventDefault();
        const pts = [...pointers.values()];
        const dist = pinchDistance(pts[0], pts[1]);
        const mid = pinchMidpoint(pts[0], pts[1]);
        const factor = pinchZoomFactor(pinchDist, dist);
        const o = optsRef.current;
        const box = hostBox();
        const cursor = clientPointToView(
          mid.x,
          mid.y,
          box.left,
          box.top,
          box.width,
          box.height,
          o.viewW,
          o.viewH
        );
        const midDelta = pointerDeltaToView(
          mid.x - pinchMid.x,
          mid.y - pinchMid.y,
          box.width,
          box.height,
          o.viewW,
          o.viewH
        );
        const base = readLive();
        if (!base) return;
        let next = base;
        if (factor !== 1) {
          next = zoomPlanToward(next, {
            factor,
            cursorX: cursor.x,
            cursorY: cursor.y,
            viewW: o.viewW,
            viewH: o.viewH,
            fitOx: o.fitOx,
            fitOy: o.fitOy,
            fitScale: o.fitScale,
          });
        }
        next = panPlanBy(next, midDelta.dx, midDelta.dy);
        pinchDist = dist > 0 ? dist : pinchDist;
        pinchMid = mid;
        applyLive(next);
        return;
      }
      if (touchPending && e.pointerId === pointerId) {
        const moved = Math.hypot(e.clientX - lastX, e.clientY - lastY);
        if (moved < PLAN_TOUCH_PAN_SLOP_PX) return;
        e.preventDefault();
        tryCapture(e.pointerId);
        startPanAt(e.clientX, e.clientY, e.pointerId);
      }
      if (!panning || e.pointerId !== pointerId) return;
      e.preventDefault();
      const o = optsRef.current;
      const delta = pointerDeltaToView(
        e.clientX - lastX,
        e.clientY - lastY,
        panBoxW,
        panBoxH,
        o.viewW,
        o.viewH
      );
      lastX = e.clientX;
      lastY = e.clientY;
      const base = readLive();
      if (!base) return;
      applyLive(panPlanBy(base, delta.dx, delta.dy));
    };

    const endPan = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId) && !panning && !touchPending && !pinching) return;
      if (pointers.has(e.pointerId)) pointers.delete(e.pointerId);
      tryRelease(e.pointerId);
      if (pointers.size >= 2) {
        startPinch();
        return;
      }
      if (pointers.size === 1) {
        const [id, pt] = [...pointers.entries()][0];
        startPanAt(pt.x, pt.y, id);
        return;
      }
      if (!panning && !touchPending && !pinching && !gestureActiveRef.current) return;
      finishNavGesture();
    };

    const onLostCapture = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId) && !panning) return;
      pointers.delete(e.pointerId);
      if (pointers.size >= 1) {
        if (pointers.size >= 2) startPinch();
        else {
          const [id, pt] = [...pointers.entries()][0];
          startPanAt(pt.x, pt.y, id);
        }
        return;
      }
      if (!panning && !pinching && !gestureActiveRef.current) {
        touchPending = false;
        pointerId = -1;
        return;
      }
      finishNavGesture();
    };

    const onDocMiddleDown = (e: MouseEvent) => {
      if (e.button !== PLAN_PAN_BUTTON) return;
      const box = hostBox();
      if (
        e.clientX < box.left ||
        e.clientY < box.top ||
        e.clientX > box.left + box.width ||
        e.clientY > box.top + box.height
      ) {
        return;
      }
      e.preventDefault();
    };

    eventTarget.addEventListener("wheel", onWheel, CAPTURE_NONPASSIVE);
    eventTarget.addEventListener("pointerdown", onPointerDown, CAPTURE_NONPASSIVE);
    eventTarget.addEventListener("pointermove", onPointerMove, CAPTURE_NONPASSIVE);
    eventTarget.addEventListener("pointerup", endPan, CAPTURE);
    eventTarget.addEventListener("pointercancel", endPan, CAPTURE);
    eventTarget.addEventListener("lostpointercapture", onLostCapture);
    eventTarget.addEventListener("auxclick", preventMiddleAutoScroll, CAPTURE_NONPASSIVE);
    eventTarget.addEventListener("mousedown", preventMiddleAutoScroll, CAPTURE_NONPASSIVE);
    window.addEventListener("mousedown", onDocMiddleDown, CAPTURE_NONPASSIVE);
    scheduleWarmSnapshot();
    return () => {
      clearWheelTimer();
      cancelRaf();
      cancelIdleCapture();
      snapshotPendingRef.current += 1;
      endSnapshot();
      endSnapshotRef.current = () => {};
      scheduleWarmRef.current = () => {};
      eventTarget.style.cursor = "";
      eventTarget.removeEventListener("wheel", onWheel, CAPTURE_NONPASSIVE);
      eventTarget.removeEventListener("pointerdown", onPointerDown, CAPTURE_NONPASSIVE);
      eventTarget.removeEventListener("pointermove", onPointerMove, CAPTURE_NONPASSIVE);
      eventTarget.removeEventListener("pointerup", endPan, CAPTURE);
      eventTarget.removeEventListener("pointercancel", endPan, CAPTURE);
      eventTarget.removeEventListener("lostpointercapture", onLostCapture);
      eventTarget.removeEventListener("auxclick", preventMiddleAutoScroll, CAPTURE_NONPASSIVE);
      eventTarget.removeEventListener("mousedown", preventMiddleAutoScroll, CAPTURE_NONPASSIVE);
      window.removeEventListener("mousedown", onDocMiddleDown, CAPTURE_NONPASSIVE);
    };
  }, [svgRef]);
}
