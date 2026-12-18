"use client";

import {
  OFFICIAL_OBJECT_VISIBILITY_ALL_SHOWN,
  type OfficialObjectVisibility,
} from "@/lib/official-object-visibility";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Scene3dBackground } from "@/components/editor/Scene3dBackground";
import { OrbitControls, Edges, OrthographicCamera } from "@react-three/drei";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { OrthographicCamera as OrthographicCameraImpl, PerspectiveCamera } from "three";
import type { PhotometricData } from "@luxsim/photometry";
import type {
  Camera3dView,
  Display3dMode,
  DxfEntity,
  FalseColorScale,
  OfficialSectionBox3d,
  ProjectSceneV2,
  ResultsV2,
} from "@luxsim/project-io";
import { editorRoomCamera, officialDisplayIlluminanceResults, officialFurnitureOnStorey, officialDisplayModelsOnStorey, officialLightingSensorsOf, officialObtrusiveObserversOf, officialEscapeRouteOutlinePolygon, officialEscapeRoutesOf, officialAntiPanicAreasOf, officialOutdoorAreasOf, officialRoadsOf, officialRoadCarriagewayPolygon, officialRoadLaneDividerSegments, officialSportsAreasOf, officialCalcSurfacesOf, officialTaskAreasOf, officialVerticalCalcSurfacesOf, officialDoorPlanEnds, officialDoorsForHost, officialSkylightPlanRect, officialSkylightsForRoom, officialStoreyOutlineRing, officialTiltedCalcSurfacesOf, officialWindowPlanEnds, officialWindowsForHost, officialUgrUserObserversOf, officialUgrViewHeadingDeg, officialUnderlayDisplayVisible, polygonCentroid, resolveEditorCamera, roomBounds, UGR_EYE_HEIGHT_M } from "@luxsim/project-io";
import { FalseColorPlane } from "./FalseColorPlane";
import { FalseColorWalls } from "./FalseColorWalls";
import { TiltedCalcSurfaces3D } from "./TiltedCalcSurfaces3D";
import { sectionBoxWorldPlanes } from "@/lib/section-box-3d";
import { OrbitViewBridge, type Scene3dViewQueryApi } from "./OrbitViewBridge";
import { PlanUnderlay3D } from "./PlanUnderlay3D";
import { DisplayModel3D } from "./DisplayModel3D";
import { LuminaireBodyMesh } from "./LuminaireBody";
import { FixtureEmissionGizmo } from "./FixtureEmissionGizmo";
import { Scene3dIsoluxOverlay } from "./Scene3dIsoluxOverlay";
import {
  EDITOR_BG,
  STOREY_CONTOUR_EDGE_COLOR,
  STOREY_CONTOUR_FLOOR_COLOR,
  STOREY_CONTOUR_WALL_COLOR,
  STOREY_CONTOUR_WALL_OPACITY,
  createCeilingGeometry,
  createFloorGeometry,
  createStoreyContourFloorGeometry,
  createStoreyContourWallGeometry,
  createWallGeometry,
  createWorkplanePlateGeometry,
  setMirroredFrontFace,
  wallShellOpacity,
} from "@/lib/scene-3d-model";
import { planToThree } from "@/lib/scene-3d-isolux";
import { officialIlluminanceFieldHeightM } from "@/lib/workplane-display";
import { next3dFixtureSelection } from "@/lib/scene-3d-selection";

/** 3D obtrusive-observer marker + facing arrow at the observer height (0 deg = plan +Y, like Top). */
function ObtrusiveObserverMarker3D({
  x,
  y,
  z,
  facingDeg,
}: {
  x: number;
  y: number;
  z: number;
  facingDeg: number;
}) {
  const rad = ((Number.isFinite(facingDeg) ? facingDeg : 0) * Math.PI) / 180;
  // planToThree maps plan (x, y) to three (x, z=height, y); plan +Y is three +Z.
  const dir = new THREE.Vector3(Math.sin(rad), 0, Math.cos(rad)).normalize();
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  const len = 0.9;
  return (
    <group position={planToThree(x, y, z)} userData={{ officialObtrusiveObserver3d: true }}>
      <mesh raycast={() => null}>
        <sphereGeometry args={[0.14, 16, 12]} />
        <meshStandardMaterial color="#b45a3c" roughness={0.7} metalness={0.05} />
      </mesh>
      <group quaternion={quat}>
        <mesh position={[0, len / 2, 0]} raycast={() => null}>
          <cylinderGeometry args={[0.025, 0.025, len, 8]} />
          <meshStandardMaterial color="#d09070" roughness={0.7} />
        </mesh>
        <mesh position={[0, len + 0.09, 0]} raycast={() => null}>
          <coneGeometry args={[0.08, 0.18, 12]} />
          <meshStandardMaterial color="#d09070" roughness={0.7} />
        </mesh>
      </group>
    </group>
  );
}

type AreaOutline3DLine = {
  key: string;
  kind: "outdoor" | "road" | "lane" | "antiPanic" | "sports" | "task" | "calcSurface" | "verticalCalc";
  points: [number, number, number][];
};

const AREA_OUTLINE_3D_COLORS = {
  outdoor: "#4a9a68",
  road: "#8aa0c0",
  lane: "#8aa0c0",
  antiPanic: "#c07050",
  sports: "#c070a0",
  task: "#5a8cc8",
  calcSurface: "#8c6eb4",
  verticalCalc: "#c07840",
} as const;

/** Stored outlines of outdoor/road/anti-panic/sports/task areas, horizontal calculation surfaces, and vertical calculation surfaces, shown with or without results. Display only. */
function AreaOutline3D({ line }: { line: AreaOutline3DLine }) {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const v = line.points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    const pairs: THREE.Vector3[] = [];
    for (let i = 0; i + 1 < v.length; i += 1) pairs.push(v[i]!, v[i + 1]!);
    g.setFromPoints(pairs);
    return g;
  }, [line.points]);
  useLayoutEffect(() => () => geo.dispose(), [geo]);
  return (
    <lineSegments geometry={geo} raycast={() => null} userData={{ officialAreaOutline3d: line.kind }}>
      <lineBasicMaterial color={AREA_OUTLINE_3D_COLORS[line.kind]} depthTest />
    </lineSegments>
  );
}

type EscapeRouteLine3D = { key: string; kind: "outline" | "centre"; points: [number, number, number][] };

/** Escape-route width outline and centre line at floor level (same small lift as the 3D lux labels). Display only. */
function EscapeRouteOutline3D({ line }: { line: EscapeRouteLine3D }) {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const v = line.points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    const pairs: THREE.Vector3[] = [];
    for (let i = 0; i + 1 < v.length; i += 1) pairs.push(v[i]!, v[i + 1]!);
    g.setFromPoints(pairs);
    return g;
  }, [line.points]);
  useLayoutEffect(() => () => geo.dispose(), [geo]);
  return (
    <lineSegments geometry={geo} raycast={() => null} userData={{ officialEscapeRoute3d: line.kind }}>
      <lineBasicMaterial color={line.kind === "outline" ? "#b07830" : "#c09040"} depthTest />
    </lineSegments>
  );
}

type OpeningOutline = {
  key: string;
  kind: "window" | "door" | "skylight";
  points: [number, number, number][];
};

const OPENING_OUTLINE_COLORS = { window: "#5cb8e6", door: "#c48a4a", skylight: "#7ec8a3" } as const;

function ringSignedArea(ring: { x: number; y: number }[]): number {
  let a = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const p = ring[i]!;
    const q = ring[(i + 1) % ring.length]!;
    a += p.x * q.y - q.x * p.y;
  }
  return a / 2;
}

function dedupeRing(poly: { x: number; y: number }[]): { x: number; y: number }[] {
  if (poly.length >= 2) {
    const f = poly[0]!;
    const l = poly[poly.length - 1]!;
    if (Math.hypot(f.x - l.x, f.y - l.y) < 1e-9) return poly.slice(0, -1);
  }
  return poly;
}

/** Outward unit normal of host edge a->b (display only). */
function outwardNormalOfEdge(
  polygon: { x: number; y: number }[],
  a: { x: number; y: number },
  b: { x: number; y: number }
): { x: number; y: number } {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const ux = (b.x - a.x) / len;
  const uy = (b.y - a.y) / len;
  const ccw = ringSignedArea(dedupeRing(polygon)) >= 0;
  return ccw ? { x: uy, y: -ux } : { x: -uy, y: ux };
}

/**
 * 3D opening outlines on the host wall faces (windows cyan, doors brown, like Top).
 * Walls are not cut; the outline sits just outside the wall slab on both faces. Display only.
 */
function wallOpeningOutlines(
  polygon: { x: number; y: number }[],
  ends: { a: { x: number; y: number }; b: { x: number; y: number } } | null,
  elev: number,
  hostHeightM: number,
  sillM: number,
  heightM: number,
  kind: "window" | "door",
  key: string
): OpeningOutline[] {
  if (!ends) return [];
  const h = Math.max(0.1, hostHeightM);
  const sill = Math.max(0, Math.min(h, Number.isFinite(sillM) ? sillM : 0));
  const top = Math.max(sill, Math.min(h, sill + (Number.isFinite(heightM) ? heightM : 0)));
  if (!(top - sill > 1e-4)) return [];
  const out = outwardNormalOfEdge(polygon, ends.a, ends.b);
  // Slab outer face ~0.005 m inside the boundary, inner face ~0.025 m inside.
  const offsets = [-0.002, 0.03];
  return offsets.map((d, i) => {
    const ax = ends.a.x - out.x * d;
    const ay = ends.a.y - out.y * d;
    const bx = ends.b.x - out.x * d;
    const by = ends.b.y - out.y * d;
    const pts: [number, number, number][] = [
      planToThree(ax, ay, elev + sill),
      planToThree(bx, by, elev + sill),
      planToThree(bx, by, elev + top),
      planToThree(ax, ay, elev + top),
      planToThree(ax, ay, elev + sill),
    ];
    if (kind === "door") {
      pts.push(planToThree(bx, by, elev + sill), planToThree(ax, ay, elev + top));
    }
    return { key: key + "-" + i, kind, points: pts };
  });
}

/** Skylight outline just below and just above the room ceiling (green, like Top). Display only. */
function skylightOutlines(
  rect: { minX: number; minY: number; maxX: number; maxY: number },
  elev: number,
  roomHeightM: number,
  key: string
): OpeningOutline[] {
  if (!(rect.maxX > rect.minX + 1e-6) || !(rect.maxY > rect.minY + 1e-6)) return [];
  const ceil = elev + Math.max(0.1, roomHeightM);
  return [-0.006, 0.006].map((dz, i) => {
    const z = ceil + dz;
    return {
      key: key + "-" + i,
      kind: "skylight" as const,
      points: [
        planToThree(rect.minX, rect.minY, z),
        planToThree(rect.maxX, rect.minY, z),
        planToThree(rect.maxX, rect.maxY, z),
        planToThree(rect.minX, rect.maxY, z),
        planToThree(rect.minX, rect.minY, z),
      ],
    };
  });
}

function OpeningOutline3D({ outline }: { outline: OpeningOutline }) {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    // lineSegments draws point pairs: connect consecutive outline points as segments.
    const v = outline.points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    const pairs: THREE.Vector3[] = [];
    for (let i = 0; i + 1 < v.length; i += 1) {
      if (i === 4) continue; // index 4 repeats the start; door diagonal follows
      pairs.push(v[i]!, v[i + 1]!);
    }
    if (outline.kind === "door" && v.length >= 7) pairs.push(v[5]!, v[6]!);
    g.setFromPoints(pairs);
    return g;
  }, [outline.points]);
  useLayoutEffect(() => () => geo.dispose(), [geo]);
  return (
    <lineSegments geometry={geo} raycast={() => null} userData={{ officialOpeningOutline3d: outline.kind }}>
      <lineBasicMaterial color={OPENING_OUTLINE_COLORS[outline.kind]} depthTest />
    </lineSegments>
  );
}

/** Resolve plan facing for a user UGR observer (display only; does not change Calc). */
function resolveUgrUserObserverFacingDeg(
  observer: { x: number; y: number; headingDeg?: number },
  room: Parameters<typeof officialUgrViewHeadingDeg>[0]
): number {
  if (observer.headingDeg != null && Number.isFinite(observer.headingDeg)) {
    return observer.headingDeg;
  }
  const roomHeading = officialUgrViewHeadingDeg(room);
  if (roomHeading != null) return roomHeading;
  const c = polygonCentroid(room.polygon);
  if (!c) return 0;
  const dx = c.x - observer.x;
  const dy = c.y - observer.y;
  if (Math.hypot(dx, dy) < 1e-9) return 0;
  let deg = (Math.atan2(dx, dy) * 180) / Math.PI;
  if (deg < 0) deg += 360;
  return deg;
}

/** 3D user-placed UGR observer at stored eye height; teal like Top, facing arrow like obtrusive markers. Display only. */
function UgrUserObserverMarker3D({
  x,
  y,
  z,
  facingDeg,
}: {
  x: number;
  y: number;
  z: number;
  facingDeg: number;
}) {
  const rad = ((Number.isFinite(facingDeg) ? facingDeg : 0) * Math.PI) / 180;
  const dir = new THREE.Vector3(Math.sin(rad), 0, Math.cos(rad)).normalize();
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  const len = 0.75;
  const color = "#1f6f8b";
  const arrow = "#4690a8";
  return (
    <group position={planToThree(x, y, z)} userData={{ officialUgrUserObserver3d: true }}>
      <mesh raycast={() => null}>
        <sphereGeometry args={[0.13, 16, 12]} />
        <meshStandardMaterial color={color} roughness={0.65} metalness={0.05} />
      </mesh>
      <group quaternion={quat}>
        <mesh position={[0, len / 2, 0]} raycast={() => null}>
          <cylinderGeometry args={[0.022, 0.022, len, 8]} />
          <meshStandardMaterial color={arrow} roughness={0.7} />
        </mesh>
        <mesh position={[0, len + 0.08, 0]} raycast={() => null}>
          <coneGeometry args={[0.07, 0.16, 12]} />
          <meshStandardMaterial color={arrow} roughness={0.7} />
        </mesh>
      </group>
    </group>
  );
}

/** 3D lighting-sensor marker at stored height; occupancy green / daylight blue like Top. Coverage ring is plan radius; display only. */
function LightingSensorMarker3D({
  x,
  y,
  z,
  kind,
  coverageRadiusM,
}: {
  x: number;
  y: number;
  z: number;
  kind: string;
  coverageRadiusM: number;
}) {
  const daylight = kind === "daylight";
  const color = daylight ? "#4696d2" : "#64b45a";
  const ring = Number.isFinite(coverageRadiusM) && coverageRadiusM > 0 ? coverageRadiusM : 3;
  return (
    <group position={planToThree(x, y, z)} userData={{ officialLightingSensor3d: true }}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[Math.max(0.05, ring - 0.04), ring, 48]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.35}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh raycast={() => null}>
        <sphereGeometry args={[0.12, 16, 12]} />
        <meshStandardMaterial color={color} roughness={0.65} metalness={0.05} />
      </mesh>
    </group>
  );
}

function MirroredFrontFace() {
  const gl = useThree((s) => s.gl);
  useLayoutEffect(() => {
    setMirroredFrontFace(gl);
    return () => {
      const ctx = gl.getContext();
      ctx.frontFace(ctx.CCW);
    };
  }, [gl]);
  return null;
}

function RoomShell({
  room,
  elev,
  active,
  display3d,
}: {
  room: ProjectSceneV2["rooms"][number];
  elev: number;
  active: boolean;
  display3d: Display3dMode;
}) {
  const floor = useMemo(() => createFloorGeometry(room, elev), [room, elev]);
  const walls = useMemo(() => createWallGeometry(room, elev), [room, elev]);
  const ceiling = useMemo(() => createCeilingGeometry(room, elev), [room, elev]);

  useLayoutEffect(() => {
    return () => {
      floor?.dispose();
      walls?.dispose();
      ceiling?.dispose();
    };
  }, [floor, walls, ceiling]);

  const wallColor = active ? "#c5b7ab" : "#b0b4b8";
  const edgeColor = active ? "#c45c26" : "#2c2c2c";

  return (
    <group>
      {floor && (
        <mesh geometry={floor}>
          <meshStandardMaterial color="#c8cbcf" roughness={0.92} metalness={0.02} side={THREE.DoubleSide} />
          <Edges color={edgeColor} />
        </mesh>
      )}
      {walls && (
        <mesh geometry={walls}>
          <meshStandardMaterial
            color={wallColor}
            roughness={0.88}
            metalness={0.04}
            transparent={wallShellOpacity(display3d) < 0.999}
            opacity={wallShellOpacity(display3d)}
            depthWrite
            side={THREE.FrontSide}
          />
          <Edges threshold={20} color={edgeColor} />
        </mesh>
      )}
      {ceiling && (
        <mesh geometry={ceiling}>
          <meshStandardMaterial color="#d8dce0" roughness={0.9} metalness={0.02} side={THREE.FrontSide} />
          <Edges color={edgeColor} />
        </mesh>
      )}
    </group>
  );
}

function StoreyContour({
  polygon,
  elev,
  heightM,
}: {
  polygon: { x: number; y: number }[];
  elev: number;
  heightM: number;
}) {
  const floor = useMemo(() => createStoreyContourFloorGeometry(polygon, elev), [polygon, elev]);
  const walls = useMemo(
    () => createStoreyContourWallGeometry(polygon, elev, Math.max(0.1, heightM)),
    [polygon, elev, heightM]
  );

  useLayoutEffect(() => {
    return () => {
      floor?.dispose();
      walls?.dispose();
    };
  }, [floor, walls]);

  return (
    <group>
      {floor && (
        <mesh geometry={floor}>
          <meshStandardMaterial
            color={STOREY_CONTOUR_FLOOR_COLOR}
            roughness={0.92}
            metalness={0.02}
            side={THREE.DoubleSide}
          />
          <Edges color={STOREY_CONTOUR_EDGE_COLOR} />
        </mesh>
      )}
      {walls && (
        <mesh geometry={walls}>
          <meshStandardMaterial
            color={STOREY_CONTOUR_WALL_COLOR}
            roughness={0.88}
            metalness={0.04}
            transparent
            opacity={STOREY_CONTOUR_WALL_OPACITY}
            depthWrite
            side={THREE.FrontSide}
          />
          <Edges threshold={20} color={STOREY_CONTOUR_EDGE_COLOR} />
        </mesh>
      )}
    </group>
  );
}

function WorkplanePlate({
  room,
  elev,
}: {
  room: ProjectSceneV2["rooms"][number];
  elev: number;
}) {
  const geometry = useMemo(() => createWorkplanePlateGeometry(room, elev), [room, elev]);
  useLayoutEffect(() => {
    return () => {
      geometry?.dispose();
    };
  }, [geometry]);
  if (!geometry) return null;
  return (
    <mesh geometry={geometry} userData={{ workplane: true }}>
      <meshStandardMaterial
        color="#c5d0d8"
        roughness={0.95}
        metalness={0.02}
        transparent
        opacity={0.35}
        side={THREE.DoubleSide}
        depthWrite={false}
      />
    </mesh>
  );
}

const ORTHO_FOV_DEG = 45;

function orthoZoomForDistance(distance: number, viewportHeightPx: number): number {
  const visibleH = 2 * Math.max(0.05, distance) * Math.tan((ORTHO_FOV_DEG * Math.PI) / 360);
  return Math.max(1e-4, viewportHeightPx / visibleH);
}

/**
 * Orthographic 3D: swaps in an orthographic camera that frames the same view as
 * the perspective camera at the orbit distance. Orbit zoom changes camera.zoom,
 * so the pose distance is rewritten from the zoom to keep the saved view scale.
 */
function OrthographicProjectionSync({
  viewRef,
}: {
  viewRef: React.MutableRefObject<Camera3dView | null>;
}) {
  const { camera, size, controls } = useThree();
  const ortho = camera as unknown as OrthographicCameraImpl;
  const appliedSize = useRef("");
  useLayoutEffect(() => {
    if (!ortho.isOrthographicCamera) return;
    const key = size.width + "x" + size.height;
    if (appliedSize.current === key) return;
    const c = controls as { target?: THREE.Vector3 } | null;
    const target = c?.target;
    const dist = target ? camera.position.distanceTo(target) : 10;
    ortho.zoom = orthoZoomForDistance(dist, size.height);
    ortho.near = 0.05;
    ortho.far = 5000;
    ortho.updateProjectionMatrix();
    appliedSize.current = key;
  }, [ortho, camera, size, controls]);
  useFrame(() => {
    if (!ortho.isOrthographicCamera || !appliedSize.current) return;
    const c = controls as { target?: THREE.Vector3 } | null;
    if (!c?.target) return;
    const visibleH = size.height / (ortho.zoom > 1e-6 ? ortho.zoom : 1);
    const want = visibleH / (2 * Math.tan((ORTHO_FOV_DEG * Math.PI) / 360));
    const dir = camera.position.clone().sub(c.target);
    const len = dir.length();
    if (len < 1e-6 || Math.abs(len - want) < 1e-4) return;
    dir.multiplyScalar(want / len);
    camera.position.copy(c.target).add(dir);
    const live = viewRef.current;
    if (live) {
      viewRef.current = {
        position: [camera.position.x, camera.position.y, camera.position.z],
        target: live.target,
      };
    }
  });
  return null;
}


function SectionBoxClip({
  enabled,
  box,
  mirrorPivotX,
}: {
  enabled: boolean;
  box: OfficialSectionBox3d | null | undefined;
  mirrorPivotX: number;
}) {
  const { gl } = useThree();
  const boxKey = box
    ? [box.minX, box.maxX, box.minY, box.maxY, box.minZ, box.maxZ].join(",")
    : "";
  useLayoutEffect(() => {
    if (!enabled || !box) {
      gl.clippingPlanes = [];
      return;
    }
    gl.clippingPlanes = sectionBoxWorldPlanes(box, mirrorPivotX);
    return () => {
      gl.clippingPlanes = [];
    };
    // boxKey tracks the numeric extents; box is read for the plane build.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, enabled, boxKey, mirrorPivotX]);
  return null;
}

function ViewportSync() {
  const { gl, camera, set } = useThree();
  useLayoutEffect(() => {
    const el = gl.domElement.parentElement;
    if (!el) return;
    const apply = () => {
      const { width, height } = el.getBoundingClientRect();
      if (width < 2 || height < 2) return;
      gl.setSize(width, height, false);
      const cam = camera as PerspectiveCamera;
      cam.aspect = width / height;
      cam.updateProjectionMatrix();
      set({ size: { width, height, top: 0, left: 0 } });
    };
    apply();
    const ro = new ResizeObserver(() => requestAnimationFrame(apply));
    ro.observe(el);
    return () => ro.disconnect();
  }, [gl, camera, set]);
  return null;
}

function ViewReadySignal({
  active = true,
  generation = 0,
  onViewReady,
}: {
  active?: boolean;
  generation?: number;
  onViewReady?: () => void;
}) {
  const { invalidate } = useThree();
  const last = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (active) invalidate();
  }, [active, generation, invalidate]);
  useFrame(() => {
    if (!active || !onViewReady) return;
    if (last.current === generation) return;
    last.current = generation;
    onViewReady();
  });
  return null;
}

function ScaleFieldReadySignal({
  token,
  onReady,
}: {
  token: string;
  onReady?: () => void;
}) {
  const last = useRef<string | null>(null);
  useFrame(() => {
    if (!onReady) return;
    if (last.current === token) return;
    last.current = token;
    onReady();
  });
  return null;
}

export function BuildingScene3D({
  scene,
  results,
  display3d = "greyscale",
  selectedId,
  onSelect,
  onDropLuminaire,
  className = "h-[520px]",
  underlayUrl,
  dxfEntities = [],
  onUnderlaySourceSize,
  viewRef,
  initialView,
  photometry,
  falseColorScale,
  showIlluminanceField = true,
  showValueLabels = false,
  showIsolines = false,
  showWorkplane = true,
  showFixtures = true,
  objectVisibility = OFFICIAL_OBJECT_VISIBILITY_ALL_SHOWN,
  active = true,
  viewReadyGeneration = 0,
  onViewReady,
  onFalseColorFieldReady,
  readOnly = false,
  sectionBoxEnabled = false,
  sectionBox = null,
  orthographic = false,
  viewQueryApiRef,
  selectedTiltedCalcSurfaceId = null,
  onSelectTiltedCalcSurface,
  selectedFurnitureId = null,
  onSelectFurniture,
  selectedDisplayModelId = null,
  onSelectDisplayModel,
}: {
  scene: ProjectSceneV2;
  results: ResultsV2 | null;
  display3d?: Display3dMode;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onDropLuminaire: (luminaireId: string, x: number, y: number, z: number) => void;
  className?: string;
  underlayUrl?: string | null;
  dxfEntities?: DxfEntity[];
  onUnderlaySourceSize?: (widthPx: number, heightPx: number) => void;
  viewRef: React.MutableRefObject<Camera3dView | null>;
  initialView: Camera3dView | null;
  photometry?: Record<string, PhotometricData>;
  falseColorScale?: FalseColorScale;
  /** When false, hide the false-colour / greyscale field meshes. Isolines stay. */
  showIlluminanceField?: boolean;
  showValueLabels?: boolean;
  showIsolines?: boolean;
  showWorkplane?: boolean;
  /** When false, hide lighting fixture meshes and do not let them take hits. Default shown. */
  showFixtures?: boolean;
  /** Show / hide object categories (furniture, openings, calculation objects, sensors and observers). Default all shown. */
  objectVisibility?: OfficialObjectVisibility;
  /** When false, keep the WebGL tree mounted but pause rendering and input. */
  active?: boolean;
  /** Bumped each time the 3D view is shown so onViewReady can fire again. */
  viewReadyGeneration?: number;
  onViewReady?: () => void;
  /** Called after a frame with the applied false-colour / greyscale field. */
  onFalseColorFieldReady?: () => void;
  readOnly?: boolean;
  /** Optional API for Calc current view — live camera frustum. */
  /** Clip the 3D view to an axis-aligned section box (plan XY, world height Z). */
  sectionBoxEnabled?: boolean;
  sectionBox?: OfficialSectionBox3d | null;
  orthographic?: boolean;
  viewQueryApiRef?: React.MutableRefObject<Scene3dViewQueryApi | null>;
  selectedTiltedCalcSurfaceId?: string | null;
  onSelectTiltedCalcSurface?: (id: string | null) => void;
  selectedFurnitureId?: string | null;
  onSelectFurniture?: (id: string | null) => void;
  selectedDisplayModelId?: string | null;
  onSelectDisplayModel?: (id: string | null) => void;
}) {
  const storeyId = scene.ui.activeStoreyId;
  const storey = scene.storeys.find((s) => s.id === storeyId);
  const isolateId = scene.ui.activeRoomId ?? null;
  const rooms = scene.rooms.filter((r) => {
    if (r.storeyId !== storeyId) return false;
    return isolateId ? r.id === isolateId : true;
  });
  const instances = scene.instances.filter((i) => {
    if (i.storeyId !== storeyId) return false;
    return isolateId ? i.roomId === isolateId : true;
  });
  const obtrusiveObservers3d = officialObtrusiveObserversOf(scene).filter((o) => o.storeyId === storeyId);
  const lightingSensors3d = officialLightingSensorsOf(scene).filter((sensor) => {
    const room = scene.rooms.find((r) => r.id === sensor.roomId);
    if (!room || room.storeyId !== storeyId) return false;
    return isolateId ? sensor.roomId === isolateId : true;
  });
  const ugrUserObservers3d: {
    id: string;
    roomId: string;
    x: number;
    y: number;
    heightM: number;
    facingDeg: number;
  }[] = [];
  for (const room of scene.rooms) {
    if (room.storeyId !== storeyId) continue;
    if (isolateId && room.id !== isolateId) continue;
    for (const observer of officialUgrUserObserversOf(room)) {
      ugrUserObservers3d.push({
        id: observer.id,
        roomId: room.id,
        x: observer.x,
        y: observer.y,
        heightM: Number.isFinite(observer.heightM) ? observer.heightM : UGR_EYE_HEIGHT_M,
        facingDeg: resolveUgrUserObserverFacingDeg(observer, room),
      });
    }
  }
  const furnitureItems = officialFurnitureOnStorey(scene, storeyId ?? "").filter((f) =>
    isolateId ? f.roomId === isolateId : true
  );
  // Show plan wins over room-isolate: keep the storey underlay when the plan is shown,
  // even if only one room is isolated. Isolate still filters rooms / fixtures / outline.
  const underlay = scene.underlays.find((u) => u.storeyId === storeyId);
  const tiltedSurfaces = officialTiltedCalcSurfacesOf(scene).filter((s) => {
    if (s.storeyId !== storeyId) return false;
    return isolateId ? s.roomId === isolateId : true;
  });
  const elev = storey?.elevationM ?? 0;
  const outlineRing = isolateId ? null : officialStoreyOutlineRing(storey);
  const escapeRouteLines3d: EscapeRouteLine3D[] = [];
  const areaOutlines3d: AreaOutline3DLine[] = [];
  {
    const closed = (poly: { x: number; y: number }[], z: number): [number, number, number][] =>
      poly.length >= 3 ? [...poly, poly[0]!].map((p) => planToThree(p.x, p.y, z)) : [];
    const planeZ = (heightM: number | undefined) =>
      officialIlluminanceFieldHeightM(
        { workplaneHeightM: Number.isFinite(heightM) ? (heightM as number) : 0 },
        elev,
        showWorkplane
      );
    if (!isolateId) {
      for (const oa of officialOutdoorAreasOf(scene)) {
        if (oa.storeyId !== storeyId) continue;
        const pts = closed(oa.polygon, planeZ(oa.heightM));
        if (pts.length) areaOutlines3d.push({ key: "outdoor3d-" + oa.id, kind: "outdoor", points: pts });
      }
      for (const road of officialRoadsOf(scene)) {
        if (road.storeyId !== storeyId) continue;
        const z = planeZ(road.heightM);
        const pts = closed(officialRoadCarriagewayPolygon(road), z);
        if (pts.length) areaOutlines3d.push({ key: "road3d-" + road.id, kind: "road", points: pts });
        officialRoadLaneDividerSegments(road).forEach((seg, i) => {
          areaOutlines3d.push({
            key: "road3d-lane-" + road.id + "-" + i,
            kind: "lane",
            points: [planToThree(seg.start.x, seg.start.y, z), planToThree(seg.end.x, seg.end.y, z)],
          });
        });
      }
      for (const sr of officialSportsAreasOf(scene)) {
        if (sr.storeyId !== storeyId) continue;
        const pts = closed(sr.polygon, planeZ(0));
        if (pts.length) areaOutlines3d.push({ key: "sports3d-" + sr.id, kind: "sports", points: pts });
      }
    }
    for (const ap of officialAntiPanicAreasOf(scene)) {
      if (ap.storeyId !== storeyId) continue;
      if (isolateId && ap.roomId !== isolateId) continue;
      const pts = closed(ap.polygon, planeZ(0));
      if (pts.length) areaOutlines3d.push({ key: "antipanic3d-" + ap.id, kind: "antiPanic", points: pts });
    }
    for (const ta of officialTaskAreasOf(scene)) {
      if (ta.storeyId !== storeyId) continue;
      if (isolateId && ta.roomId !== isolateId) continue;
      const room = scene.rooms.find((r) => r.id === ta.roomId);
      const wp = room && Number.isFinite(room.workplaneHeightM) ? room.workplaneHeightM : 0;
      const pts = closed(ta.polygon, planeZ(wp));
      if (pts.length) areaOutlines3d.push({ key: "task3d-" + ta.id, kind: "task", points: pts });
    }
    for (const cs of officialCalcSurfacesOf(scene)) {
      if (cs.storeyId !== storeyId) continue;
      if (isolateId && cs.roomId !== isolateId) continue;
      const pts = closed(cs.polygon, planeZ(cs.heightM));
      if (pts.length) areaOutlines3d.push({ key: "csurf3d-" + cs.id, kind: "calcSurface", points: pts });
    }
    for (const vs of officialVerticalCalcSurfacesOf(scene)) {
      if (vs.storeyId !== storeyId) continue;
      if (isolateId && vs.roomId !== isolateId) continue;
      const poly = vs.polyline;
      if (!poly || poly.length < 2) continue;
      const bot = elev + (Number.isFinite(vs.bottomM) ? vs.bottomM : 0);
      const top = elev + (Number.isFinite(vs.topM) ? vs.topM : bot);
      if (!(top - bot > 1e-4)) continue;
      for (let i = 0; i + 1 < poly.length; i += 1) {
        const a = poly[i]!;
        const b = poly[i + 1]!;
        if (Math.hypot(b.x - a.x, b.y - a.y) < 1e-6) continue;
        // One rectangular panel outline per polyline segment (bottom, top, and two uprights).
        areaOutlines3d.push({
          key: "vcalc3d-" + vs.id + "-" + i,
          kind: "verticalCalc",
          points: [
            planToThree(a.x, a.y, bot),
            planToThree(b.x, b.y, bot),
            planToThree(b.x, b.y, top),
            planToThree(a.x, a.y, top),
            planToThree(a.x, a.y, bot),
          ],
        });
      }
    }
  }
  {
    const zEsc = elev + 0.02;
    for (const route of officialEscapeRoutesOf(scene)) {
      if (route.storeyId !== storeyId) continue;
      if (isolateId && route.roomId !== isolateId) continue;
      const poly = officialEscapeRouteOutlinePolygon(route);
      if (poly.length >= 3) {
        const ring = [...poly, poly[0]!];
        escapeRouteLines3d.push({
          key: "escape3d-outline-" + route.id,
          kind: "outline",
          points: ring.map((p) => planToThree(p.x, p.y, zEsc)),
        });
      }
      if (route.centreLine.length >= 2) {
        escapeRouteLines3d.push({
          key: "escape3d-centre-" + route.id,
          kind: "centre",
          points: route.centreLine.map((p) => planToThree(p.x, p.y, zEsc)),
        });
      }
    }
  }
  const openingOutlines3d: OpeningOutline[] = [];
  for (const room of rooms) {
    const roomH = Number.isFinite(room.heightM) ? room.heightM : 3;
    for (const w of officialWindowsForHost(scene, "room", room.id)) {
      openingOutlines3d.push(
        ...wallOpeningOutlines(room.polygon, officialWindowPlanEnds(room.polygon, w), elev, roomH, w.sillHeightM, w.heightM, "window", "win3d-" + w.id)
      );
    }
    for (const d of officialDoorsForHost(scene, "room", room.id)) {
      openingOutlines3d.push(
        ...wallOpeningOutlines(room.polygon, officialDoorPlanEnds(room.polygon, d), elev, roomH, d.sillHeightM, d.heightM, "door", "door3d-" + d.id)
      );
    }
    for (const sk of officialSkylightsForRoom(scene, room.id)) {
      openingOutlines3d.push(...skylightOutlines(officialSkylightPlanRect(sk), elev, roomH, "sky3d-" + sk.id));
    }
  }
  if (!isolateId && outlineRing && storeyId) {
    const contourH = Math.max(0.1, storey?.heightM ?? 3);
    for (const w of officialWindowsForHost(scene, "storey", storeyId)) {
      openingOutlines3d.push(
        ...wallOpeningOutlines(outlineRing, officialWindowPlanEnds(outlineRing, w), elev, contourH, w.sillHeightM, w.heightM, "window", "win3d-" + w.id)
      );
    }
    for (const d of officialDoorsForHost(scene, "storey", storeyId)) {
      openingOutlines3d.push(
        ...wallOpeningOutlines(outlineRing, officialDoorPlanEnds(outlineRing, d), elev, contourH, d.sillHeightM, d.heightM, "door", "door3d-" + d.id)
      );
    }
  }

  const startView = useMemo(() => {
    if (isolateId) {
      const room = scene.rooms.find((r) => r.id === isolateId);
      if (room) return editorRoomCamera(room, elev);
    }
    return resolveEditorCamera(initialView ?? viewRef.current, scene, storeyId);
    // Reframe when the isolated room or storey changes; orbit is then owned by OrbitViewBridge.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeyId, isolateId, elev]);
  // Orthographic 3D: remounting the Canvas for a projection switch starts from the live orbit pose.
  const projectionMountView = viewRef.current ?? startView;
  const projectionStartPosition = projectionMountView.position;
  const projectionStartTarget = projectionMountView.target;

  return (
    <div
      className={`cad-scene-3d relative w-full ${className}`}
      style={{ background: EDITOR_BG, touchAction: "none" }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (readOnly) return;
        const luminaireId = e.dataTransfer.getData("application/x-luxsim-luminaire");
        if (!luminaireId) return;
        const room =
          scene.rooms.find((r) => r.id === scene.ui.activeRoomId) ?? rooms[0];
        if (!room) return;
        const b = roomBounds(room);
        onDropLuminaire(
          luminaireId,
          (b.minX + b.maxX) / 2,
          (b.minY + b.maxY) / 2,
          room.heightM - 0.1
        );
      }}
    >
      <Canvas
        key={orthographic ? "ortho" : "persp"}
        camera={{
          position: projectionStartPosition,
          fov: 45,
        }}
        frameloop={active ? "always" : "never"}
        gl={{ preserveDrawingBuffer: true, antialias: true }}
        style={{ position: "absolute", inset: 0, touchAction: "none" }}
        resize={{ debounce: 0 }}
      >
        {orthographic && (
          <OrthographicCamera makeDefault position={projectionStartPosition} near={0.05} far={5000} />
        )}
        {orthographic && (
          <OrthographicProjectionSync viewRef={viewRef} />
        )}
        <SectionBoxClip
          enabled={sectionBoxEnabled}
          box={sectionBox}
          mirrorPivotX={projectionStartTarget[0]}
        />
        <ViewReadySignal
          active={active}
          generation={viewReadyGeneration}
          onViewReady={onViewReady}
        />
        <ScaleFieldReadySignal
          token={`${showIlluminanceField}:${falseColorScale?.minLux}:${falseColorScale?.maxLux}:${falseColorScale?.tMin}:${falseColorScale?.tMax}:${falseColorScale?.winMin}:${falseColorScale?.winMax}`}
          onReady={onFalseColorFieldReady}
        />
        <ViewportSync />
        <MirroredFrontFace />
        <Scene3dBackground scene={scene} />
        <group position={[startView.target[0], 0, 0]}>
          <group scale={[-1, 1, 1]}>
            <group position={[-startView.target[0], 0, 0]}>
        <ambientLight intensity={0.55} />
        <directionalLight position={[20, 30, -10]} intensity={0.85} />
        <directionalLight position={[-16, 10, 14]} intensity={0.22} />

        {underlay &&
          officialUnderlayDisplayVisible(underlay) &&
          (Boolean(underlayUrl) || dxfEntities.length > 0) && (
          <PlanUnderlay3D
            underlay={underlay}
            underlayUrl={underlayUrl}
            elevationM={elev}
            dxfEntities={dxfEntities}
            onSourceSize={onUnderlaySourceSize}
          />
        )}

        {outlineRing && (
          <StoreyContour polygon={outlineRing} elev={elev} heightM={storey?.heightM ?? 3} />
        )}

        {rooms.map((room) => (
          <group key={room.id}>
            <RoomShell
              room={room}
              elev={elev}
              active={room.id === scene.ui.activeRoomId}
              display3d={display3d}
            />
            {showWorkplane && !(results && officialDisplayIlluminanceResults(results, room.id)) && (
              <WorkplanePlate room={room} elev={elev} />
            )}
          </group>
        ))}

        {showIlluminanceField &&
          (display3d === "falsecolor" || display3d === "greyscale") &&
          results &&
          rooms.map((room) => {
            const res = officialDisplayIlluminanceResults(results, room.id);
            const walls = results.wallsByRoomId?.[room.id] ?? [];
            if (!res && !walls.length) return null;
            const palette = display3d === "greyscale" ? "greyscale" : "falsecolor";
            return (
              <group key={`fc-${room.id}`}>
                {res && (
                  <FalseColorPlane
                    room={room}
                    results={res}
                    elevationM={elev}
                    scale={falseColorScale}
                    palette={palette}
                    showWorkplane={showWorkplane}
                  />
                )}
                <FalseColorWalls
                  surfaces={walls}
                  elevationM={elev}
                  scale={falseColorScale}
                  palette={palette}
                />
              </group>
            );
          })}

        {objectVisibility.calcObjects && showIlluminanceField &&
          (display3d === "falsecolor" || display3d === "greyscale") &&
          results &&
          (results.outdoorAreasByStoreyId?.[storeyId ?? ""] ?? []).map((oa) => {
            if (!oa.grid || !Array.isArray(oa.grid.lux) || !(oa.grid.nx > 0) || !(oa.grid.ny > 0)) {
              return null;
            }
            const fakeRoom = {
              id: oa.id,
              storeyId: oa.storeyId,
              name: oa.name,
              polygon: oa.polygon.map((p) => ({ x: p.x, y: p.y })),
              heightM: Math.max(3, oa.heightM + 1, 8),
              workplaneHeightM: oa.heightM,
              reflectance: { floor: 0, ceiling: 0, walls: 0 },
              calc: {
                gridSpacing: oa.grid.spacing,
                interreflection: false,
                bounces: 0,
                computeUgr: false,
                maintenanceFactor: oa.maintenanceFactor,
                en12464TemplateId: "",
              },
            } as unknown as Parameters<typeof FalseColorPlane>[0]["room"];
            const calc = {
              grid: {
                originX: oa.grid.originX,
                originY: oa.grid.originY,
                spacing: oa.grid.spacing,
                nx: oa.grid.nx,
                ny: oa.grid.ny,
                z: oa.grid.z,
                lux: oa.grid.lux,
              },
              summary: {
                eave: oa.summary.eave,
                emin: oa.summary.emin,
                emax: oa.summary.emax,
                uo: oa.summary.uo,
                areaM2: oa.summary.areaM2,
                totalWatts: 0,
                lpd: null,
                annualEnergyKwh: null,
                leni: null,
                ugr: null,
              },
            } as unknown as Parameters<typeof FalseColorPlane>[0]["results"];
            return (
              <group key={"fc-outdoor-" + oa.id}>
                <FalseColorPlane
                  room={fakeRoom}
                  results={calc}
                  elevationM={elev}
                  scale={falseColorScale}
                  palette={display3d === "greyscale" ? "greyscale" : "falsecolor"}
                  showWorkplane={showWorkplane}
                />
              </group>
            );
          })}

        {objectVisibility.calcObjects && showIlluminanceField &&
          (display3d === "falsecolor" || display3d === "greyscale") &&
          results &&
          (results.roadsByStoreyId?.[storeyId ?? ""] ?? []).map((rr) => {
            if (!rr.grid || !Array.isArray(rr.grid.lux) || !(rr.grid.nx > 0) || !(rr.grid.ny > 0)) {
              return null;
            }
            const fakeRoom = {
              id: rr.id,
              storeyId: rr.storeyId,
              name: rr.name,
              polygon: rr.polygon.map((p) => ({ x: p.x, y: p.y })),
              heightM: Math.max(3, rr.heightM + 1, 8),
              workplaneHeightM: rr.heightM,
              reflectance: { floor: 0, ceiling: 0, walls: 0 },
              calc: {
                gridSpacing: rr.grid.spacing,
                interreflection: false,
                bounces: 0,
                computeUgr: false,
                maintenanceFactor: rr.maintenanceFactor,
                en12464TemplateId: "",
              },
            } as unknown as Parameters<typeof FalseColorPlane>[0]["room"];
            const calc = {
              grid: {
                originX: rr.grid.originX,
                originY: rr.grid.originY,
                spacing: rr.grid.spacing,
                nx: rr.grid.nx,
                ny: rr.grid.ny,
                z: rr.grid.z,
                lux: rr.grid.lux,
              },
              summary: {
                eave: rr.summary.eave,
                emin: rr.summary.emin,
                emax: rr.summary.emax,
                uo: rr.summary.uo,
                areaM2: rr.summary.areaM2,
                totalWatts: 0,
                lpd: null,
                annualEnergyKwh: null,
                leni: null,
                ugr: null,
              },
            } as unknown as Parameters<typeof FalseColorPlane>[0]["results"];
            return (
              <group key={"fc-road-" + rr.id}>
                <FalseColorPlane
                  room={fakeRoom}
                  results={calc}
                  elevationM={elev}
                  scale={falseColorScale}
                  palette={display3d === "greyscale" ? "greyscale" : "falsecolor"}
                  showWorkplane={showWorkplane}
                />
              </group>
            );
          })}

        {objectVisibility.calcObjects && showIlluminanceField &&
          (display3d === "falsecolor" || display3d === "greyscale") &&
          results &&
          (results.antiPanicAreasByStoreyId?.[storeyId ?? ""] ?? []).map((ap) => {
            if (!ap.grid || !Array.isArray(ap.grid.lux) || !(ap.grid.nx > 0) || !(ap.grid.ny > 0)) {
              return null;
            }
            const fakeRoom = {
              id: ap.id,
              storeyId: ap.storeyId,
              name: ap.name,
              polygon: ap.polygon.map((p) => ({ x: p.x, y: p.y })),
              heightM: 8,
              workplaneHeightM: 0,
              reflectance: { floor: 0, ceiling: 0, walls: 0 },
              calc: {
                gridSpacing: ap.grid.spacing,
                interreflection: false,
                bounces: 0,
                computeUgr: false,
                maintenanceFactor: 0.8,
                en12464TemplateId: "",
              },
            } as unknown as Parameters<typeof FalseColorPlane>[0]["room"];
            const calc = {
              grid: {
                originX: ap.grid.originX,
                originY: ap.grid.originY,
                spacing: ap.grid.spacing,
                nx: ap.grid.nx,
                ny: ap.grid.ny,
                z: ap.grid.z,
                lux: ap.grid.lux,
              },
              summary: {
                eave: ap.summary.eave,
                emin: ap.summary.emin,
                emax: ap.summary.emax,
                uo: ap.summary.uo,
                areaM2: ap.summary.areaM2,
                totalWatts: 0,
                lpd: null,
                annualEnergyKwh: null,
                leni: null,
                ugr: null,
              },
            } as unknown as Parameters<typeof FalseColorPlane>[0]["results"];
            return (
              <group key={"fc-antipanic-" + ap.id}>
                <FalseColorPlane
                  room={fakeRoom}
                  results={calc}
                  elevationM={elev}
                  scale={falseColorScale}
                  palette={display3d === "greyscale" ? "greyscale" : "falsecolor"}
                  showWorkplane={showWorkplane}
                />
              </group>
            );
          })}

        {objectVisibility.calcObjects && showIlluminanceField &&
          (display3d === "falsecolor" || display3d === "greyscale") &&
          results &&
          (results.sportsAreasByStoreyId?.[storeyId ?? ""] ?? []).map((sr) => {
            if (!sr.grid || !Array.isArray(sr.grid.lux) || !(sr.grid.nx > 0) || !(sr.grid.ny > 0)) {
              return null;
            }
            // Sports-area grid as a horizontal false-colour plane: same shared scale as rooms.
            const fakeRoom = {
              id: sr.id,
              storeyId: sr.storeyId,
              name: sr.name,
              polygon: sr.polygon.map((p) => ({ x: p.x, y: p.y })),
              heightM: 8,
              workplaneHeightM: 0,
              reflectance: { floor: 0, ceiling: 0, walls: 0 },
              calc: {
                gridSpacing: sr.grid.spacing,
                interreflection: false,
                bounces: 0,
                computeUgr: false,
                maintenanceFactor: 0.8,
                en12464TemplateId: "",
              },
            } as unknown as Parameters<typeof FalseColorPlane>[0]["room"];
            const calc = {
              grid: {
                originX: sr.grid.originX,
                originY: sr.grid.originY,
                spacing: sr.grid.spacing,
                nx: sr.grid.nx,
                ny: sr.grid.ny,
                z: sr.grid.z,
                lux: sr.grid.lux,
              },
              summary: {
                eave: sr.summary.eave,
                emin: sr.summary.emin,
                emax: sr.summary.emax,
                uo: sr.summary.uo,
                areaM2: 0,
                totalWatts: 0,
                lpd: null,
                annualEnergyKwh: null,
                leni: null,
                ugr: null,
              },
            } as unknown as Parameters<typeof FalseColorPlane>[0]["results"];
            return (
              <group key={`fc-sports-${sr.id}`}>
                <FalseColorPlane
                  room={fakeRoom}
                  results={calc}
                  elevationM={elev}
                  scale={falseColorScale}
                  palette={display3d === "greyscale" ? "greyscale" : "falsecolor"}
                  showWorkplane={showWorkplane}
                />
              </group>
            );
          })}

        {objectVisibility.calcObjects && showIlluminanceField &&
          (display3d === "falsecolor" || display3d === "greyscale") &&
          results &&
          rooms.flatMap((room) =>
            (results.taskAreasByRoomId?.[room.id] ?? []).map((ta) => {
              if (!ta.grid || !Array.isArray(ta.grid.lux) || !(ta.grid.nx > 0) || !(ta.grid.ny > 0)) {
                return null;
              }
              const wp = Number.isFinite(ta.workplaneHeightM) ? ta.workplaneHeightM : ta.grid.z;
              const fakeRoom = {
                id: ta.id,
                storeyId: room.storeyId,
                name: ta.name,
                polygon: ta.polygon.map((p) => ({ x: p.x, y: p.y })),
                heightM: Math.max(3, (Number.isFinite(wp) ? wp : 0) + 1, 8),
                workplaneHeightM: Number.isFinite(wp) ? wp : 0,
                reflectance: { floor: 0, ceiling: 0, walls: 0 },
                calc: {
                  gridSpacing: ta.grid.spacing,
                  interreflection: false,
                  bounces: 0,
                  computeUgr: false,
                  maintenanceFactor: 0.8,
                  en12464TemplateId: "",
                },
              } as unknown as Parameters<typeof FalseColorPlane>[0]["room"];
              const calc = {
                grid: {
                  originX: ta.grid.originX,
                  originY: ta.grid.originY,
                  spacing: ta.grid.spacing,
                  nx: ta.grid.nx,
                  ny: ta.grid.ny,
                  z: ta.grid.z,
                  lux: ta.grid.lux,
                },
                summary: {
                  eave: ta.summary.eave,
                  emin: ta.summary.emin,
                  emax: ta.summary.emax,
                  uo: ta.summary.uo,
                  areaM2: ta.summary.areaM2,
                  totalWatts: 0,
                  lpd: null,
                  annualEnergyKwh: null,
                  leni: null,
                  ugr: null,
                },
              } as unknown as Parameters<typeof FalseColorPlane>[0]["results"];
              return (
                <group key={`fc-task-${ta.id}`}>
                  <FalseColorPlane
                    room={fakeRoom}
                    results={calc}
                    elevationM={elev}
                    scale={falseColorScale}
                    palette={display3d === "greyscale" ? "greyscale" : "falsecolor"}
                    showWorkplane={showWorkplane}
                  />
                </group>
              );
            })
          )}

        {objectVisibility.calcObjects && showIlluminanceField &&
          (display3d === "falsecolor" || display3d === "greyscale") &&
          results &&
          rooms.flatMap((room) =>
            (results.calcSurfacesByRoomId?.[room.id] ?? []).map((cs) => {
              if (!cs.grid || !Array.isArray(cs.grid.lux) || !(cs.grid.nx > 0) || !(cs.grid.ny > 0)) {
                return null;
              }
              const hp = Number.isFinite(cs.heightM) ? cs.heightM : cs.grid.z;
              const fakeRoom = {
                id: cs.id,
                storeyId: room.storeyId,
                name: cs.name,
                polygon: cs.polygon.map((p) => ({ x: p.x, y: p.y })),
                heightM: Math.max(3, (Number.isFinite(hp) ? hp : 0) + 1, 8),
                workplaneHeightM: Number.isFinite(hp) ? hp : 0,
                reflectance: { floor: 0, ceiling: 0, walls: 0 },
                calc: {
                  gridSpacing: cs.grid.spacing,
                  interreflection: false,
                  bounces: 0,
                  computeUgr: false,
                  maintenanceFactor: 0.8,
                  en12464TemplateId: "",
                },
              } as unknown as Parameters<typeof FalseColorPlane>[0]["room"];
              const calc = {
                grid: {
                  originX: cs.grid.originX,
                  originY: cs.grid.originY,
                  spacing: cs.grid.spacing,
                  nx: cs.grid.nx,
                  ny: cs.grid.ny,
                  z: cs.grid.z,
                  lux: cs.grid.lux,
                },
                summary: {
                  eave: cs.summary.eave,
                  emin: cs.summary.emin,
                  emax: cs.summary.emax,
                  uo: cs.summary.uo,
                  areaM2: cs.summary.areaM2,
                  totalWatts: 0,
                  lpd: null,
                  annualEnergyKwh: null,
                  leni: null,
                  ugr: null,
                },
              } as unknown as Parameters<typeof FalseColorPlane>[0]["results"];
              return (
                <group key={`fc-calc-${cs.id}`}>
                  <FalseColorPlane
                    room={fakeRoom}
                    results={calc}
                    elevationM={elev}
                    scale={falseColorScale}
                    palette={display3d === "greyscale" ? "greyscale" : "falsecolor"}
                    showWorkplane={true}
                  />
                </group>
              );
            })
          )}

        {objectVisibility.calcObjects && showIlluminanceField &&
          (display3d === "falsecolor" || display3d === "greyscale") &&
          results &&
          (() => {
            const palette = display3d === "greyscale" ? "greyscale" : "falsecolor";
            return rooms.flatMap((room) =>
              (results.verticalCalcSurfacesByRoomId?.[room.id] ?? []).map((vs) => {
                if (!vs.grid || !(vs.grid.nu > 0) || !(vs.grid.nv > 0)) return null;
                const bandH = Math.max(0.05, (Number.isFinite(vs.topM) ? vs.topM : 0) - (Number.isFinite(vs.bottomM) ? vs.bottomM : 0));
                const wallLike = {
                  id: vs.id,
                  roomId: vs.roomId,
                  name: vs.name,
                  polyline: vs.polyline,
                  normals: vs.normals,
                  heightM: bandH,
                  insetM: vs.insetM,
                  normal: vs.normal,
                  widthM: vs.widthM,
                  curved: false,
                  grid: vs.grid,
                  summary: vs.summary,
                } as unknown as Parameters<typeof FalseColorWalls>[0]["surfaces"][number];
                return (
                  <group key={`fc-vcalc-${vs.id}`}>
                    <FalseColorWalls
                      surfaces={[wallLike]}
                      elevationM={elev + (Number.isFinite(vs.bottomM) ? vs.bottomM : 0)}
                      scale={falseColorScale}
                      palette={palette}
                    />
                  </group>
                );
              })
            );
          })()}

        {showIlluminanceField &&
          (display3d === "falsecolor" || display3d === "greyscale") &&
          results &&
          rooms.map((room) => {
            const ceiling = results.ceilingsByRoomId?.[room.id];
            if (!ceiling?.grid || !Array.isArray(ceiling.grid.lux) || !(ceiling.grid.nx > 0) || !(ceiling.grid.ny > 0)) {
              return null;
            }
            const hp = Number.isFinite(ceiling.heightM) ? ceiling.heightM : ceiling.grid.z;
            const fakeRoom = {
              id: ceiling.id,
              storeyId: room.storeyId,
              name: ceiling.name,
              polygon: room.polygon.map((p) => ({ x: p.x, y: p.y })),
              heightM: Math.max(room.heightM, (Number.isFinite(hp) ? hp : 0) + 0.1, 8),
              workplaneHeightM: Number.isFinite(hp) ? hp : 0,
              reflectance: { floor: 0, ceiling: 0, walls: 0 },
              calc: {
                gridSpacing: ceiling.grid.spacing,
                interreflection: false,
                bounces: 0,
                computeUgr: false,
                maintenanceFactor: 0.8,
                en12464TemplateId: "",
              },
            } as unknown as Parameters<typeof FalseColorPlane>[0]["room"];
            const calc = {
              grid: {
                originX: ceiling.grid.originX,
                originY: ceiling.grid.originY,
                spacing: ceiling.grid.spacing,
                nx: ceiling.grid.nx,
                ny: ceiling.grid.ny,
                z: ceiling.grid.z,
                lux: ceiling.grid.lux,
              },
              summary: {
                eave: ceiling.summary.eave,
                emin: ceiling.summary.emin,
                emax: ceiling.summary.emax,
                uo: ceiling.summary.uo,
                areaM2: ceiling.summary.areaM2,
                totalWatts: 0,
                lpd: null,
                annualEnergyKwh: null,
                leni: null,
                ugr: null,
              },
            } as unknown as Parameters<typeof FalseColorPlane>[0]["results"];
            return (
              <group key={`fc-ceiling-${ceiling.id}`}>
                <FalseColorPlane
                  room={fakeRoom}
                  results={calc}
                  elevationM={elev}
                  scale={falseColorScale}
                  palette={display3d === "greyscale" ? "greyscale" : "falsecolor"}
                  showWorkplane={true}
                />
              </group>
            );
          })}

        {objectVisibility.calcObjects && tiltedSurfaces.length > 0 && (
          <TiltedCalcSurfaces3D
            surfaces={tiltedSurfaces}
            resultsByRoomId={results?.tiltedCalcSurfacesByRoomId}
            elevationM={elev}
            showFalseColor={
              Boolean(showIlluminanceField) &&
              (display3d === "falsecolor" || display3d === "greyscale")
            }
            scale={falseColorScale}
            palette={display3d === "greyscale" ? "greyscale" : "falsecolor"}
            selectedTiltedCalcSurfaceId={selectedTiltedCalcSurfaceId}
            onSelectTiltedCalcSurface={readOnly ? undefined : onSelectTiltedCalcSurface}
          />
        )}

        {(showIsolines || showValueLabels) && results && (
          <Scene3dIsoluxOverlay
            scene={scene}
            rooms={rooms}
            results={results}
            elevationM={elev}
            showValueLabels={showValueLabels}
            showIsolines={showIsolines}
            showWorkplane={showWorkplane}
            showCalcObjects={objectVisibility.calcObjects}
            showSensorsObservers={objectVisibility.sensorsObservers}
          />
        )}

        {showFixtures && instances.map((lum) => {
          const selected = lum.instanceId === selectedId;
          return (
            <group
              key={lum.instanceId}
              position={planToThree(
                lum.position.x,
                lum.position.y,
                elev + lum.position.z
              )}
              rotation={[0, (-lum.rotationDeg * Math.PI) / 180, 0]}
              onClick={(e) => {
                e.stopPropagation();
                onSelect(next3dFixtureSelection(selectedId, lum.instanceId));
              }}
            >
              <LuminaireBodyMesh
                photo={photometry?.[lum.luminaireId]}
                selected={selected}
              />
              {selected && (
                <FixtureEmissionGizmo
                  photo={photometry?.[lum.luminaireId]}
                  fixtureZ={lum.position.z}
                  room={scene.rooms.find((r) => r.id === lum.roomId) ?? null}
                  aimTiltDeg={lum.aimTiltDeg ?? 0}
                />
              )}
            </group>
          );
        })}
        {(objectVisibility.calcObjects ? areaOutlines3d : []).map((l) => (
          <AreaOutline3D key={l.key} line={l} />
        ))}
        {(objectVisibility.calcObjects ? escapeRouteLines3d : []).map((l) => (
          <EscapeRouteOutline3D key={l.key} line={l} />
        ))}
        {(objectVisibility.openings ? openingOutlines3d : []).map((o) => (
          <OpeningOutline3D key={o.key} outline={o} />
        ))}
        {(objectVisibility.sensorsObservers ? lightingSensors3d : []).map((sensor) => (
          <LightingSensorMarker3D
            key={"lightsensor-3d-" + sensor.id}
            x={sensor.position.x}
            y={sensor.position.y}
            z={elev + (Number.isFinite(sensor.heightM) ? sensor.heightM : 0)}
            kind={sensor.kind}
            coverageRadiusM={sensor.coverageRadiusM ?? 3}
          />
        ))}
        {(objectVisibility.sensorsObservers ? ugrUserObservers3d : []).map((obs) => (
          <UgrUserObserverMarker3D
            key={"ugr-user-3d-" + obs.id}
            x={obs.x}
            y={obs.y}
            z={elev + obs.heightM}
            facingDeg={obs.facingDeg}
          />
        ))}
        {(objectVisibility.sensorsObservers ? obtrusiveObservers3d : []).map((obs) => (
          <ObtrusiveObserverMarker3D
            key={"obtrusive-3d-" + obs.id}
            x={obs.position.x}
            y={obs.position.y}
            z={elev + (Number.isFinite(obs.heightM) ? obs.heightM : 0)}
            facingDeg={obs.facingDeg}
          />
        ))}
        {(objectVisibility.furniture ? furnitureItems : []).map((item) => {
          const selected = item.id === selectedFurnitureId;
          const color = selected ? "#e8c27a" : "#b08968";
          return (
            <group
              key={item.id}
              position={planToThree(
                item.center.x,
                item.center.y,
                elev + item.heightM / 2
              )}
              rotation={[0, (-item.rotationDeg * Math.PI) / 180, 0]}
              onClick={(e) => {
                e.stopPropagation();
                onSelectFurniture?.(item.id);
                onSelect(null);
              }}
            >
              <mesh userData={{ officialFurniture: item.id }}>
                <boxGeometry args={[item.widthM, item.heightM, item.depthM]} />
                <meshStandardMaterial
                  color={color}
                  roughness={0.85}
                  metalness={0.05}
                />
                <Edges threshold={15} color={selected ? "#ffe2a8" : "#6b5344"} />
              </mesh>
            </group>
          );
        })}
        {(objectVisibility.furniture
          ? officialDisplayModelsOnStorey(scene, storeyId ?? "").filter((m) =>
              isolateId ? m.roomId === isolateId : true
            )
          : []
        ).map((model) => (
          <DisplayModel3D
            key={model.id}
            model={model}
            storeyElevationM={elev}
            selected={model.id === selectedDisplayModelId}
            onSelect={(id) => {
              onSelectDisplayModel?.(id);
              onSelect(null);
            }}
          />
        ))}
            </group>
          </group>
        </group>

        <OrbitControls
          makeDefault
          target={projectionStartTarget}
          minPolarAngle={0.2}
          maxPolarAngle={Math.PI / 2 - 0.05}
          minDistance={0.05}
          enabled={active}
          enableRotate
          enableZoom
          enablePan
          screenSpacePanning
          mouseButtons={{
            LEFT: THREE.MOUSE.ROTATE,
            MIDDLE: THREE.MOUSE.PAN,
            RIGHT: THREE.MOUSE.DOLLY,
          }}
          touches={{
            ONE: THREE.TOUCH.ROTATE,
            TWO: THREE.TOUCH.DOLLY_PAN,
          }}
        />
        <OrbitViewBridge
          viewRef={viewRef}
          initialView={startView}
          frameKey={`${storeyId ?? ""}:${isolateId ?? ""}`}
          mirrorPivotX={startView.target[0]}
          viewQueryApiRef={viewQueryApiRef}
        />
      </Canvas>
    </div>
  );
}
