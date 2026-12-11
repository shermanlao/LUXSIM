"use client";

import { useLayoutEffect, useMemo } from "react";
import * as THREE from "three";
import { Edges } from "@react-three/drei";
import type {
  FalseColorScale,
  IsoluxPalette,
  OfficialTiltedCalcSurface,
  TiltedCalcSurfaceResult,
} from "@luxsim/project-io";
import {
  createTiltedCalcSurfaceFalseColorGeometry,
  createTiltedCalcSurfacePlateGeometry,
  tiltedCalcSurfaceResultFor,
} from "@/lib/tilted-calc-surface-3d";

function TiltedPlateMesh({
  surface,
  elevationM,
  selected,
}: {
  surface: OfficialTiltedCalcSurface;
  elevationM: number;
  selected: boolean;
}) {
  const geometry = useMemo(
    () => createTiltedCalcSurfacePlateGeometry(surface, elevationM),
    [surface, elevationM]
  );
  useLayoutEffect(() => {
    return () => {
      geometry?.dispose();
    };
  }, [geometry]);
  if (!geometry) return null;
  return (
    <mesh
      geometry={geometry}
      userData={{ tiltedCalcSurfaceId: surface.id }}
      onClick={(e) => {
        e.stopPropagation();
      }}
    >
      <meshStandardMaterial
        color={selected ? "#d4a574" : "#c5d0d8"}
        roughness={0.95}
        metalness={0.02}
        transparent
        opacity={selected ? 0.55 : 0.35}
        side={THREE.DoubleSide}
        depthWrite={false}
      />
      {selected && <Edges threshold={20} color="#c45c26" />}
    </mesh>
  );
}

function TiltedFalseColorMesh({
  result,
  elevationM,
  scale,
  palette,
  selected,
}: {
  result: TiltedCalcSurfaceResult;
  elevationM: number;
  scale?: FalseColorScale;
  palette: IsoluxPalette;
  selected: boolean;
}) {
  const geometry = useMemo(
    () => createTiltedCalcSurfaceFalseColorGeometry(result, elevationM, scale, palette),
    [result, elevationM, scale, palette]
  );
  useLayoutEffect(() => {
    return () => {
      geometry?.dispose();
    };
  }, [geometry]);
  if (!geometry) return null;
  const hasColors = Boolean(geometry.getAttribute("color"));
  return (
    <mesh
      geometry={geometry}
      userData={{ tiltedCalcSurfaceId: result.tiltedCalcSurfaceId }}
      onClick={(e) => {
        e.stopPropagation();
      }}
    >
      {hasColors ? (
        <meshBasicMaterial
          vertexColors
          side={THREE.DoubleSide}
          depthWrite
          toneMapped={false}
          transparent
          opacity={0.95}
        />
      ) : (
        <meshStandardMaterial
          color={selected ? "#d4a574" : "#c5d0d8"}
          roughness={0.95}
          metalness={0.02}
          transparent
          opacity={0.45}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      )}
      {selected && <Edges threshold={20} color="#c45c26" />}
    </mesh>
  );
}

export function TiltedCalcSurfaces3D({
  surfaces,
  resultsByRoomId,
  elevationM = 0,
  showFalseColor = false,
  scale,
  palette = "falsecolor",
  selectedTiltedCalcSurfaceId = null,
  onSelectTiltedCalcSurface,
}: {
  surfaces: OfficialTiltedCalcSurface[];
  resultsByRoomId?: Record<string, TiltedCalcSurfaceResult[]> | null;
  elevationM?: number;
  /** When true and a result exists, paint shared-scale false colour / greyscale. */
  showFalseColor?: boolean;
  scale?: FalseColorScale;
  palette?: IsoluxPalette;
  selectedTiltedCalcSurfaceId?: string | null;
  onSelectTiltedCalcSurface?: (id: string | null) => void;
}) {
  if (!surfaces.length) return null;
  return (
    <group>
      {surfaces.map((surface) => {
        const selected = surface.id === selectedTiltedCalcSurfaceId;
        const roomResults = resultsByRoomId?.[surface.roomId] ?? null;
        const result = tiltedCalcSurfaceResultFor(roomResults, surface.id);
        const paint =
          showFalseColor && result != null && result.grid.lux.some((v) => v > 0);
        return (
          <group
            key={surface.id}
            onClick={(e) => {
              e.stopPropagation();
              onSelectTiltedCalcSurface?.(surface.id);
            }}
          >
            {paint && result ? (
              <TiltedFalseColorMesh
                result={result}
                elevationM={elevationM}
                scale={scale}
                palette={palette}
                selected={selected}
              />
            ) : (
              <TiltedPlateMesh
                surface={surface}
                elevationM={elevationM}
                selected={selected}
              />
            )}
          </group>
        );
      })}
    </group>
  );
}
