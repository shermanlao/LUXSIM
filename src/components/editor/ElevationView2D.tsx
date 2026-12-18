"use client";

import {
  OFFICIAL_OBJECT_VISIBILITY_ALL_SHOWN,
  type OfficialObjectVisibility,
} from "@/lib/official-object-visibility";
import { useEffect, useRef, useState } from "react";
import type { FixtureInstance, ProjectSceneV2 } from "@luxsim/project-io";
import {
  officialStoreyOutlineRing,
  roomBounds,
  officialWindowsOf,
  officialDoorsOf,
  officialSkylightsOf,
  officialWindowHostPolygon,
  officialWindowPlanEnds,
  officialDoorPlanEnds,
  officialSkylightPlanRect,
  officialLightingSensorsOf,
  officialUgrUserObserversOf,
  officialObtrusiveObserversOf,
  officialEscapeRoutesOf,
  officialTaskAreasOf,
  officialCalcSurfacesOf,
  officialOutdoorAreasOf,
  officialRoadsOf,
  officialRoadCarriagewayPolygon,
  officialAntiPanicAreasOf,
  officialSportsAreasOf,
  officialVerticalCalcSurfacesOf,
  officialFurnitureOnStorey,
  officialFurniturePlanCorners,
  officialDisplayModelsOnStorey,
  officialDisplayModelWorld,
  officialMeshEdges,
  officialTiltedCalcSurfacesOf,
  officialTiltedCalcSurfaceCentroid,
  officialTiltedCalcSurfaceNormal,
  officialTiltedCalcSurfaceZAt,
} from "@luxsim/project-io";
import { clientToSvgPoint } from "./svg-coords";
import type { PhotometricData } from "@luxsim/photometry";
import { planSymbolGeom } from "./LuminaireBody";
import { useViewElementSize } from "@/lib/use-view-element-size";
import { usePlanPointerNav } from "./usePlanPointerNav";
import {
  DEFAULT_PLAN_ZOOM,
  PLAN_PAN_BUTTON,
  planViewTransform,
} from "@/lib/plan-zoom";
import {
  elevationPlanZoomForSelection,
  type OfficialSelectionBounds,
} from "@/lib/official-zoom-selection";
import {
  visibleElevationRangeFromScreen,
  type ElevationRange,
} from "@/lib/editor-calc-view";

export type ElevationViewQueryApi = {
  getVisibleRange: () => ElevationRange | null;
  /** Zoom to selection: fit the elevation to a world box. Returns false if the view is not ready. */
  fitWorldBox?: (bounds: OfficialSelectionBounds) => boolean;
};
import {
  OFFICIAL_PLAN_FIT_MARGIN,
  OFFICIAL_PLAN_VIEW_H,
  OFFICIAL_PLAN_VIEW_W,
} from "@/lib/official-plan-world-bounds";
import { useLocalizedText } from "@/components/AppLangProvider";

type Props = {
  scene: ProjectSceneV2;
  mode: "front" | "side";
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onDropLuminaire: (luminaireId: string, a: number, z: number) => void;
  onMoveInstance: (instanceId: string, a: number, z: number) => void;
  onBeginMoveInstance?: (instanceId: string) => boolean;
  photometry?: Record<string, PhotometricData>;
  readOnly?: boolean;
  /** When false, hide lighting fixture symbols and do not let them take hits. Default shown. */
  showFixtures?: boolean;
  /** Show / hide object categories (furniture, openings, calculation objects, sensors and observers). Default all shown. */
  objectVisibility?: OfficialObjectVisibility;
  /** Optional API for Calc current view — visible elevation range after pan/zoom. */
  viewQueryApiRef?: React.MutableRefObject<ElevationViewQueryApi | null>;
};

/** Front: X–Z plane; Side: Y–Z plane */
export function ElevationView2D({
  scene,
  mode,
  selectedId,
  onSelect,
  onDropLuminaire,
  onMoveInstance,
  onBeginMoveInstance,
  photometry,
  readOnly = false,
  showFixtures = true,
  objectVisibility = OFFICIAL_OBJECT_VISIBILITY_ALL_SHOWN,
  viewQueryApiRef,
}: Props) {
  const { tx } = useLocalizedText();
  const hostRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const panningRef = useRef(false);
  const [planView, setPlanView] = useState(DEFAULT_PLAN_ZOOM);
  const navGroupRef = useRef<SVGGElement | null>(null);
  const liveViewRef = useRef(planView);
  const committedViewRef = useRef(planView);
  const grabOffset = useRef({ a: 0, z: 0 });

  const storey = scene.storeys.find((s) => s.id === scene.ui.activeStoreyId);
  const rooms = scene.rooms.filter((r) => r.storeyId === scene.ui.activeStoreyId);
  const instances = scene.instances.filter((i) => i.storeyId === scene.ui.activeStoreyId);
  const elev = storey?.elevationM ?? 0;
  const height = storey?.heightM ?? 3;
  const storeyId = scene.ui.activeStoreyId;

  useEffect(() => {
    setPlanView(DEFAULT_PLAN_ZOOM);
  }, [storeyId]);

  const outlineRing = officialStoreyOutlineRing(storey);
  const axisValues: number[] = [];
  for (const r of rooms) {
    const b = roomBounds(r);
    if (mode === "front") {
      axisValues.push(b.minX, b.maxX);
    } else {
      axisValues.push(b.minY, b.maxY);
    }
  }
  if (outlineRing) {
    for (const p of outlineRing) {
      axisValues.push(mode === "front" ? p.x : p.y);
    }
  }
  const minA = axisValues.length ? Math.min(...axisValues) : 0;
  const maxA = axisValues.length ? Math.max(...axisValues) : 10;
  const widthM = Math.max(4, maxA - minA + 2);
  const padM = 0.5;
  const heightM = height + 2 * padM;
  const { viewW, viewH } = useViewElementSize(
    hostRef,
    OFFICIAL_PLAN_VIEW_W,
    OFFICIAL_PLAN_VIEW_H
  );
  const fitScale = Math.min(viewW / widthM, viewH / heightM) * OFFICIAL_PLAN_FIT_MARGIN;
  const fitOx = (viewW - widthM * fitScale) / 2;
  const fitOy = (viewH - heightM * fitScale) / 2;
  const { scale, ox, oy } = planViewTransform(fitOx, fitOy, fitScale, viewW, viewH, planView);

  usePlanPointerNav(svgRef, {
    viewW,
    viewH,
    fitOx,
    fitOy,
    fitScale,
    setPlanView,
    hostRef,
    panningRef,
    navGroupRef,
    liveViewRef,
    committedViewRef,
    planView,
    touchNav: readOnly,
  });

  const toScreen = (a: number, z: number) => ({
    x: ox + (a - minA + 1) * scale,
    y: oy + (padM + elev + height - z) * scale,
  });

  function clientToWorld(clientX: number, clientY: number) {
    const svg = svgRef.current;
    if (!svg) return { a: 0, z: 0 };
    const { x: sx, y: sy } = clientToSvgPoint(svg, clientX, clientY);
    const live = planViewTransform(fitOx, fitOy, fitScale, viewW, viewH, liveViewRef.current);
    const a = minA - 1 + (sx - live.ox) / live.scale;
    const z = elev + height - ((sy - live.oy) / live.scale - padM);
    return { a, z };
  }

  useEffect(() => {
    if (!viewQueryApiRef) return;
    viewQueryApiRef.current = {
      getVisibleRange: () => {
        const live = planViewTransform(fitOx, fitOy, fitScale, viewW, viewH, liveViewRef.current);
        if (!(live.scale > 0) || !(viewW > 0) || !(viewH > 0)) return null;
        return visibleElevationRangeFromScreen(mode, {
          minA,
          elev,
          storeyHeightM: height,
          padM,
          transform: live,
          viewW,
          viewH,
        });
      },
      fitWorldBox: (bounds) => {
        const next = elevationPlanZoomForSelection(bounds, {
          mode,
          minA,
          elev,
          storeyHeightM: height,
          padM,
          fitOx,
          fitOy,
          fitScale,
          viewW,
          viewH,
        });
        if (!next) return false;
        liveViewRef.current = next;
        committedViewRef.current = next;
        setPlanView(next);
        return true;
      },
    };
    return () => {
      viewQueryApiRef.current = null;
    };
  }, [viewQueryApiRef, mode, minA, elev, height, padM, fitOx, fitOy, fitScale, viewW, viewH]);

  return (
    <div
      ref={hostRef}
      className="relative w-full h-full min-h-0 overflow-hidden bg-[#0f1c24]"
      style={{ touchAction: "none" }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (readOnly) return;
        const luminaireId = e.dataTransfer.getData("application/x-luxsim-luminaire");
        if (!luminaireId) return;
        const w = clientToWorld(e.clientX, e.clientY);
        onDropLuminaire(luminaireId, w.a, Math.max(0.1, Math.min(height - 0.05, w.z)));
      }}
    >
      <svg ref={svgRef} viewBox={`0 0 ${viewW} ${viewH}`} className="w-full h-full">
        <rect width={viewW} height={viewH} fill="#0f1c24" />
        <g ref={navGroupRef} data-plan-nav-layer="">
        {outlineRing && outlineRing.length >= 3 && (() => {
          const xs = outlineRing.map((p) => (mode === "front" ? p.x : p.y));
          const a0 = Math.min(...xs);
          const a1 = Math.max(...xs);
          const p0 = toScreen(a0, elev);
          const p1 = toScreen(a1, elev + height);
          return (
            <rect
              data-storey-contour=""
              x={Math.min(p0.x, p1.x)}
              y={Math.min(p0.y, p1.y)}
              width={Math.abs(p1.x - p0.x)}
              height={Math.abs(p1.y - p0.y)}
              fill="rgba(42,168,160,0.18)"
              stroke="#2aa8a0"
              strokeDasharray="8 4"
              pointerEvents="none"
            />
          );
        })()}
        {rooms.map((room) => {
          const b = roomBounds(room);
          const a0 = mode === "front" ? b.minX : b.minY;
          const a1 = mode === "front" ? b.maxX : b.maxY;
          const p0 = toScreen(a0, elev);
          const p1 = toScreen(a1, elev + room.heightM);
          return (
            <rect
              key={room.id}
              x={Math.min(p0.x, p1.x)}
              y={Math.min(p0.y, p1.y)}
              width={Math.abs(p1.x - p0.x)}
              height={Math.abs(p1.y - p0.y)}
              fill="rgba(42,59,70,0.5)"
              stroke="#8aa0ad"
            />
          );
        })}
        {/* Stored openings / sensors / observers / escape routes projected onto this storey elevation. Display only. */}
        <g data-elevation-projected="" pointerEvents="none">
          {objectVisibility.openings && ([
            ...officialWindowsOf(scene)
              .filter((w) => w.storeyId === storeyId)
              .map((w) => ({ id: w.id, host: w, ends: (() => { const poly = officialWindowHostPolygon(scene, w); return poly ? officialWindowPlanEnds(poly, w) : null; })(), sill: w.sillHeightM, h: w.heightM, kind: "window" as const })),
            ...officialDoorsOf(scene)
              .filter((d) => d.storeyId === storeyId)
              .map((d) => ({ id: d.id, host: d, ends: (() => { const poly = officialWindowHostPolygon(scene, d); return poly ? officialDoorPlanEnds(poly, d) : null; })(), sill: d.sillHeightM, h: d.heightM, kind: "door" as const })),
          ].map((op) => {
            if (!op.ends) return null;
            const aA = mode === "front" ? op.ends.a.x : op.ends.a.y;
            const aB = mode === "front" ? op.ends.b.x : op.ends.b.y;
            const sill = elev + (Number.isFinite(op.sill) ? op.sill : 0);
            const head = sill + (Number.isFinite(op.h) ? op.h : 0);
            if (!(head > sill)) return null;
            const p0 = toScreen(Math.min(aA, aB), sill);
            const p1 = toScreen(Math.max(aA, aB), head);
            const w = Math.max(Math.abs(p1.x - p0.x), 1.5);
            const color = op.kind === "window" ? "#5cb8e6" : "#c48a4a";
            return (
              <g key={"elev-" + op.kind + "-" + op.id} data-elevation-opening={op.kind}>
                <rect
                  x={Math.min(p0.x, p1.x)}
                  y={Math.min(p0.y, p1.y)}
                  width={w}
                  height={Math.abs(p1.y - p0.y)}
                  fill={op.kind === "window" ? "rgba(92,184,230,0.18)" : "rgba(196,138,74,0.18)"}
                  stroke={color}
                  strokeWidth={1.4}
                />
                {op.kind === "door" && (
                  <line
                    x1={Math.min(p0.x, p1.x)}
                    y1={Math.max(p0.y, p1.y)}
                    x2={Math.min(p0.x, p1.x) + w}
                    y2={Math.min(p0.y, p1.y)}
                    stroke={color}
                    strokeWidth={1}
                  />
                )}
              </g>
            );
          }))}
          {objectVisibility.openings && (officialSkylightsOf(scene)
            .filter((sk) => sk.storeyId === storeyId)
            .map((sk) => {
              const room = scene.rooms.find((r) => r.id === sk.roomId);
              if (!room) return null;
              const rect = officialSkylightPlanRect(sk);
              const a0 = mode === "front" ? rect.minX : rect.minY;
              const a1 = mode === "front" ? rect.maxX : rect.maxY;
              const z = elev + room.heightM;
              const p0 = toScreen(a0, z);
              const p1 = toScreen(a1, z);
              return (
                <line
                  key={"elev-sky-" + sk.id}
                  data-elevation-skylight=""
                  x1={p0.x}
                  y1={p0.y}
                  x2={p1.x}
                  y2={p1.y}
                  stroke="#7ec8a3"
                  strokeWidth={3}
                />
              );
            }))}
          {objectVisibility.sensorsObservers && (officialLightingSensorsOf(scene).map((sensor) => {
            const room = scene.rooms.find((r) => r.id === sensor.roomId);
            if (!room || room.storeyId !== storeyId) return null;
            const a = mode === "front" ? sensor.position.x : sensor.position.y;
            const z = elev + (Number.isFinite(sensor.heightM) ? sensor.heightM : 0);
            const c = toScreen(a, z);
            const color = sensor.kind === "daylight" ? "#4696d2" : "#64b45a";
            return <circle key={"elev-sensor-" + sensor.id} data-elevation-sensor={sensor.kind} cx={c.x} cy={c.y} r={4.5} fill={color} stroke="#0f1c24" strokeWidth={0.8} />;
          }))}
          {objectVisibility.sensorsObservers && (rooms.flatMap((room) =>
            officialUgrUserObserversOf(room).map((obs) => {
              const a = mode === "front" ? obs.x : obs.y;
              const z = elev + (Number.isFinite(obs.heightM) ? obs.heightM : 1.2);
              const c = toScreen(a, z);
              return <circle key={"elev-ugr-" + obs.id} data-elevation-ugr="" cx={c.x} cy={c.y} r={4.5} fill="#1f6f8b" stroke="#9fd0e0" strokeWidth={1} />;
            })
          ))}
          {objectVisibility.sensorsObservers && (officialObtrusiveObserversOf(scene)
            .filter((o) => o.storeyId === storeyId)
            .map((o) => {
              const a = mode === "front" ? o.position.x : o.position.y;
              const z = elev + (Number.isFinite(o.heightM) ? o.heightM : 0);
              const c = toScreen(a, z);
              return <circle key={"elev-obtr-" + o.id} data-elevation-obtrusive="" cx={c.x} cy={c.y} r={4.5} fill="#b45a3c" stroke="#f0c0a8" strokeWidth={1} />;
            }))}
          {objectVisibility.calcObjects && (officialEscapeRoutesOf(scene)
            .filter((r) => r.storeyId === storeyId && r.centreLine.length >= 2)
            .map((r) => {
              const pts = r.centreLine
                .map((p) => {
                  const c = toScreen(mode === "front" ? p.x : p.y, elev);
                  return c.x + "," + c.y;
                })
                .join(" ");
              return <polyline key={"elev-escape-" + r.id} data-elevation-escape="" points={pts} fill="none" stroke="#c09040" strokeWidth={2.2} />;
            }))}
          {objectVisibility.calcObjects && (officialVerticalCalcSurfacesOf(scene)
            .filter((vs) => vs.storeyId === storeyId && vs.polyline.length >= 2)
            .flatMap((vs) => {
              const bot = elev + (Number.isFinite(vs.bottomM) ? vs.bottomM : 0);
              const top = elev + (Number.isFinite(vs.topM) ? vs.topM : 0);
              if (!(top - bot > 1e-4)) return [];
              const out = [];
              for (let i = 0; i + 1 < vs.polyline.length; i += 1) {
                const a = vs.polyline[i]!;
                const b = vs.polyline[i + 1]!;
                const aA = mode === "front" ? a.x : a.y;
                const aB = mode === "front" ? b.x : b.y;
                const p0 = toScreen(Math.min(aA, aB), bot);
                const p1 = toScreen(Math.max(aA, aB), top);
                out.push(
                  <rect
                    key={"elev-vcalc-" + vs.id + "-" + i}
                    data-elevation-vertical-calc=""
                    x={Math.min(p0.x, p1.x)}
                    y={Math.min(p0.y, p1.y)}
                    width={Math.max(Math.abs(p1.x - p0.x), 1.5)}
                    height={Math.abs(p1.y - p0.y)}
                    fill="rgba(192,120,64,0.12)"
                    stroke="#c07840"
                    strokeWidth={1.5}
                    strokeDasharray="5 3"
                  />
                );
              }
              return out;
            }))}
          {objectVisibility.calcObjects && (officialTiltedCalcSurfacesOf(scene)
            .filter((ts) => ts.storeyId === storeyId && ts.polygon.length >= 3)
            .map((ts) => {
              const c = officialTiltedCalcSurfaceCentroid(ts.polygon);
              const n = officialTiltedCalcSurfaceNormal(ts.tiltDeg, ts.headingDeg);
              const pts = ts.polygon
                .map((p) => {
                  const z = elev + officialTiltedCalcSurfaceZAt(p.x, p.y, c.x, c.y, ts.heightM, n);
                  const sc = toScreen(mode === "front" ? p.x : p.y, z);
                  return sc.x + "," + sc.y;
                })
                .join(" ");
              return (
                <polygon
                  key={"elev-tilted-" + ts.id}
                  data-elevation-tilted=""
                  points={pts}
                  fill="rgba(70,140,180,0.12)"
                  stroke="#468cb4"
                  strokeWidth={1.5}
                  strokeDasharray="6 3"
                />
              );
            }))}
          {objectVisibility.furniture && (officialFurnitureOnStorey(scene, storeyId ?? "").map((f) => {
            const corners = officialFurniturePlanCorners(f);
            if (corners.length < 3) return null;
            const vals = corners.map((c) => (mode === "front" ? c.x : c.y));
            const h = Number.isFinite(f.heightM) ? f.heightM : 0;
            if (!(h > 0)) return null;
            const p0 = toScreen(Math.min(...vals), elev);
            const p1 = toScreen(Math.max(...vals), elev + h);
            return (
              <rect
                key={"elev-furn-" + f.id}
                data-elevation-furniture=""
                x={Math.min(p0.x, p1.x)}
                y={Math.min(p0.y, p1.y)}
                width={Math.max(Math.abs(p1.x - p0.x), 1.5)}
                height={Math.abs(p1.y - p0.y)}
                fill="rgba(176,137,104,0.28)"
                stroke="#b08968"
                strokeWidth={1.4}
              />
            );
          }))}
          {objectVisibility.furniture && officialDisplayModelsOnStorey(scene, storeyId ?? "").map((model) => {
            const world = officialDisplayModelWorld(model);
            const edges = officialMeshEdges(world.indices);
            const edgeStep = Math.max(1, Math.ceil(edges.length / 6000));
            let d = "";
            for (let i = 0; i < edges.length; i += edgeStep) {
              const [a, b] = edges[i]!;
              const pa = world.plan[a];
              const pb = world.plan[b];
              if (!pa || !pb) continue;
              const sa = toScreen(mode === "front" ? pa.x : pa.y, elev + (world.z[a] ?? 0));
              const sb = toScreen(mode === "front" ? pb.x : pb.y, elev + (world.z[b] ?? 0));
              d += `M${sa.x.toFixed(1)},${sa.y.toFixed(1)}L${sb.x.toFixed(1)},${sb.y.toFixed(1)}`;
            }
            if (!d) return null;
            return (
              <path
                key={"elev-display-model-" + model.id}
                data-elevation-display-model=""
                d={d}
                fill="none"
                stroke="#6fb3d2"
                strokeWidth={0.9}
                opacity={0.9}
                style={{ pointerEvents: "none" }}
              />
            );
          })}
          {objectVisibility.calcObjects && ((() => {
            // Horizontal stored areas project onto an elevation as a horizontal segment at their
            // calculation height, spanning the area's extent along this view's axis.
            const segs: { key: string; kind: string; a0: number; a1: number; z: number; color: string }[] = [];
            const span = (poly: { x: number; y: number }[]) => {
              if (poly.length < 2) return null;
              const vals = poly.map((p) => (mode === "front" ? p.x : p.y));
              return { a0: Math.min(...vals), a1: Math.max(...vals) };
            };
            const roomOf = (id: string) => scene.rooms.find((r) => r.id === id) ?? null;
            for (const ta of officialTaskAreasOf(scene)) {
              const room = roomOf(ta.roomId);
              if (ta.storeyId !== storeyId || !room) continue;
              const sp = span(ta.polygon);
              if (sp) segs.push({ key: "elev-task-" + ta.id, kind: "task", ...sp, z: elev + room.workplaneHeightM, color: "#5a8cc8" });
            }
            for (const cs of officialCalcSurfacesOf(scene)) {
              if (cs.storeyId !== storeyId) continue;
              const sp = span(cs.polygon);
              if (sp) segs.push({ key: "elev-csurf-" + cs.id, kind: "calcSurface", ...sp, z: elev + (Number.isFinite(cs.heightM) ? cs.heightM : 0), color: "#8c6eb4" });
            }
            for (const oa of officialOutdoorAreasOf(scene)) {
              if (oa.storeyId !== storeyId) continue;
              const sp = span(oa.polygon);
              if (sp) segs.push({ key: "elev-outdoor-" + oa.id, kind: "outdoor", ...sp, z: elev + (Number.isFinite(oa.heightM) ? (oa.heightM as number) : 0), color: "#4a9a68" });
            }
            for (const road of officialRoadsOf(scene)) {
              if (road.storeyId !== storeyId) continue;
              const sp = span(officialRoadCarriagewayPolygon(road));
              if (sp) segs.push({ key: "elev-road-" + road.id, kind: "road", ...sp, z: elev + (Number.isFinite(road.heightM) ? (road.heightM as number) : 0), color: "#8aa0c0" });
            }
            for (const ap of officialAntiPanicAreasOf(scene)) {
              if (ap.storeyId !== storeyId) continue;
              const sp = span(ap.polygon);
              if (sp) segs.push({ key: "elev-antipanic-" + ap.id, kind: "antiPanic", ...sp, z: elev, color: "#c07050" });
            }
            for (const sr of officialSportsAreasOf(scene)) {
              if (sr.storeyId !== storeyId) continue;
              const sp = span(sr.polygon);
              if (sp) segs.push({ key: "elev-sports-" + sr.id, kind: "sports", ...sp, z: elev, color: "#c070a0" });
            }
            return segs.map((sg) => {
              const p0 = toScreen(sg.a0, sg.z);
              const p1 = toScreen(sg.a1, sg.z);
              return (
                <line
                  key={sg.key}
                  data-elevation-area={sg.kind}
                  x1={p0.x}
                  y1={p0.y}
                  x2={p1.x}
                  y2={p1.y}
                  stroke={sg.color}
                  strokeWidth={2.4}
                  strokeDasharray="6 3"
                />
              );
            });
          })())}
        </g>
        {showFixtures && instances.map((inst) => {
          const a = mode === "front" ? inst.position.x : inst.position.y;
          const s = toScreen(a, inst.position.z);
          const selected = inst.instanceId === selectedId;
          return (
            <g
              key={inst.instanceId}
              style={{ cursor: readOnly ? "pointer" : "grab" }}
              onMouseDown={(e) => {
                if (e.button === PLAN_PAN_BUTTON || e.button !== 0 || panningRef.current) return;
                e.stopPropagation();
                onSelect(inst.instanceId);
                if (readOnly) return;
                if (onBeginMoveInstance && !onBeginMoveInstance(inst.instanceId)) return;
                const w0 = clientToWorld(e.clientX, e.clientY);
                grabOffset.current = { a: w0.a - a, z: w0.z - inst.position.z };

                const move = (ev: MouseEvent) => {
                  const w = clientToWorld(ev.clientX, ev.clientY);
                  onMoveInstance(
                    inst.instanceId,
                    w.a - grabOffset.current.a,
                    Math.max(0.1, Math.min(height - 0.05, w.z - grabOffset.current.z))
                  );
                };
                const up = () => {
                  window.removeEventListener("mousemove", move);
                  window.removeEventListener("mouseup", up);
                };
                window.addEventListener("mousemove", move);
                window.addEventListener("mouseup", up);
              }}
            >
              {(() => {
                const { body, rx } = planSymbolGeom(photometry?.[inst.luminaireId], scale, 3);
                const hPx = Math.max(body.heightM * scale, 3);
                const fill = selected ? "#c45c26" : body.housing === "black" ? "#2a2a2c" : "#d8d4cc";
                return (
                  <>
                    {body.isCircular ? (
                      <rect x={s.x - rx} y={s.y - hPx / 2} width={rx * 2} height={hPx} rx={hPx / 2} fill={fill} stroke="#fff" strokeWidth={0.8} />
                    ) : (
                      <rect x={s.x - rx} y={s.y - hPx / 2} width={rx * 2} height={hPx} fill={fill} stroke="#fff" strokeWidth={0.8} />
                    )}
                  </>
                );
              })()}
            </g>
          );
        })}
        </g>
      </svg>
      <div className="absolute bottom-2 left-2 text-[10px] text-white/60">
        {mode === "front"
          ? tx("Front (X-Z) · drag fixtures vertically / 前視 (X-Z) · 垂直拖移燈具")
          : tx("Side (Y-Z) · drag fixtures vertically / 側視 (Y-Z) · 垂直拖移燈具")}
        {planView.zoom !== 1
          ? tx(" · scroll to zoom · hold middle button to pan /  · 滾輪縮放 · 按住中鍵平移")
          : ""}
      </div>
    </div>
  );
}

export type { FixtureInstance };
