"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Edges } from "@react-three/drei";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { PerspectiveCamera } from "three";
import type { PhotometricData } from "@luxsim/photometry";
import type {
  Camera3dView,
  Display3dMode,
  DxfEntity,
  FalseColorScale,
  ProjectSceneV2,
  ResultsV2,
} from "@luxsim/project-io";
import { editorRoomCamera, officialDisplayIlluminanceResults, officialFurnitureOnStorey, officialLightingSensorsOf, officialObtrusiveObserversOf, officialStoreyOutlineRing, officialTiltedCalcSurfacesOf, officialUgrUserObserversOf, officialUgrViewHeadingDeg, officialUnderlayDisplayVisible, polygonCentroid, resolveEditorCamera, roomBounds, UGR_EYE_HEIGHT_M } from "@luxsim/project-io";
import { FalseColorPlane } from "./FalseColorPlane";
import { FalseColorWalls } from "./FalseColorWalls";
import { TiltedCalcSurfaces3D } from "./TiltedCalcSurfaces3D";
import { OrbitViewBridge, type Scene3dViewQueryApi } from "./OrbitViewBridge";
import { PlanUnderlay3D } from "./PlanUnderlay3D";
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
  active = true,
  viewReadyGeneration = 0,
  onViewReady,
  onFalseColorFieldReady,
  readOnly = false,
  viewQueryApiRef,
  selectedTiltedCalcSurfaceId = null,
  onSelectTiltedCalcSurface,
  selectedFurnitureId = null,
  onSelectFurniture,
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
  /** When false, keep the WebGL tree mounted but pause rendering and input. */
  active?: boolean;
  /** Bumped each time the 3D view is shown so onViewReady can fire again. */
  viewReadyGeneration?: number;
  onViewReady?: () => void;
  /** Called after a frame with the applied false-colour / greyscale field. */
  onFalseColorFieldReady?: () => void;
  readOnly?: boolean;
  /** Optional API for Calc current view — live camera frustum. */
  viewQueryApiRef?: React.MutableRefObject<Scene3dViewQueryApi | null>;
  selectedTiltedCalcSurfaceId?: string | null;
  onSelectTiltedCalcSurface?: (id: string | null) => void;
  selectedFurnitureId?: string | null;
  onSelectFurniture?: (id: string | null) => void;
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

  const startView = useMemo(() => {
    if (isolateId) {
      const room = scene.rooms.find((r) => r.id === isolateId);
      if (room) return editorRoomCamera(room, elev);
    }
    return resolveEditorCamera(initialView ?? viewRef.current, scene, storeyId);
    // Reframe when the isolated room or storey changes; orbit is then owned by OrbitViewBridge.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeyId, isolateId, elev]);
  const startPosition = useRef(startView.position);
  const startTarget = useRef(startView.target);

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
        camera={{
          position: startPosition.current,
          fov: 45,
        }}
        frameloop={active ? "always" : "never"}
        gl={{ preserveDrawingBuffer: true, antialias: true }}
        style={{ position: "absolute", inset: 0, touchAction: "none" }}
        resize={{ debounce: 0 }}
      >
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
        <color attach="background" args={[EDITOR_BG]} />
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

        {showIlluminanceField &&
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

        {showIlluminanceField &&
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

        {showIlluminanceField &&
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

        {showIlluminanceField &&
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

        {showIlluminanceField &&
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

        {showIlluminanceField &&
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

        {showIlluminanceField &&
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

        {tiltedSurfaces.length > 0 && (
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
                />
              )}
            </group>
          );
        })}
        {lightingSensors3d.map((sensor) => (
          <LightingSensorMarker3D
            key={"lightsensor-3d-" + sensor.id}
            x={sensor.position.x}
            y={sensor.position.y}
            z={elev + (Number.isFinite(sensor.heightM) ? sensor.heightM : 0)}
            kind={sensor.kind}
            coverageRadiusM={sensor.coverageRadiusM ?? 3}
          />
        ))}
        {ugrUserObservers3d.map((obs) => (
          <UgrUserObserverMarker3D
            key={"ugr-user-3d-" + obs.id}
            x={obs.x}
            y={obs.y}
            z={elev + obs.heightM}
            facingDeg={obs.facingDeg}
          />
        ))}
        {obtrusiveObservers3d.map((obs) => (
          <ObtrusiveObserverMarker3D
            key={"obtrusive-3d-" + obs.id}
            x={obs.position.x}
            y={obs.position.y}
            z={elev + (Number.isFinite(obs.heightM) ? obs.heightM : 0)}
            facingDeg={obs.facingDeg}
          />
        ))}
        {furnitureItems.map((item) => {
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
            </group>
          </group>
        </group>

        <OrbitControls
          makeDefault
          target={startTarget.current}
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
