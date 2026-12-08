"use client";

import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import type { DxfEntity, Underlay } from "@luxsim/project-io";
import {
  isDisplayableRasterUnderlay,
  legacyScaleToMetersPerPixel,
  officialDxfEntitiesToWorld,
  officialDxfPolylineStrokePoints,
  underlayWorldSize,
} from "@luxsim/project-io";
import { PLAN_DXF_STROKE } from "@/lib/plan-static-raster";

type Props = {
  underlay: Underlay;
  /** Null/undefined for CAD-only DWG/DXF underlays with no raster payload. */
  underlayUrl?: string | null;
  elevationM: number;
  dxfEntities?: DxfEntity[];
  onSourceSize?: (widthPx: number, heightPx: number) => void;
};

/** Slightly above solid room / storey floors (elev+0.001…0.002) so the plan stays visible. */
const PLAN_RASTER_Y_OFFSET_M = 0.004;
const PLAN_CAD_Y_OFFSET_M = 0.005;

const noRaycast = () => {
  /* Show plan is display-only — never take pointer hits. */
};

/**
 * Floor-plan underlay in 3D — same world size / aspect as Top view.
 * Texture faces +Y (readable when looking down). CAD linework is one
 * batched LineSegments mesh so dense DWGs stay usable.
 */
export function PlanUnderlay3D({
  underlay,
  underlayUrl,
  elevationM,
  dxfEntities = [],
  onSourceSize,
}: Props) {
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  const [resolvedPx, setResolvedPx] = useState<{
    width: number;
    height: number;
  } | null>(null);

  useEffect(() => {
    setTexture(null);
    setResolvedPx(null);

    if (!underlayUrl || !isDisplayableRasterUnderlay(underlay)) {
      return;
    }

    let cancelled = false;
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");
    const tex = loader.load(
      underlayUrl,
      (loaded) => {
        if (cancelled) {
          loaded.dispose();
          return;
        }
        loaded.colorSpace = THREE.SRGBColorSpace;
        // Match Top look-down: Y-flip un-inverts the plan (same as 2D underlay).
        loaded.flipY = false;
        loaded.wrapT = THREE.RepeatWrapping;
        loaded.repeat.y = -1;
        loaded.offset.y = 1;
        loaded.needsUpdate = true;
        const img = loaded.image as { width?: number; height?: number };
        const width = img?.width ?? 0;
        const height = img?.height ?? 0;
        if (width > 0 && height > 0) {
          setResolvedPx({ width, height });
          onSourceSize?.(width, height);
        }
        setTexture(loaded);
      },
      undefined,
      () => {
        if (!cancelled) {
          setTexture(null);
          setResolvedPx(null);
        }
      }
    );

    return () => {
      cancelled = true;
      tex.dispose();
    };
  }, [underlay.id, underlay.kind, underlayUrl, onSourceSize]);

  const size = useMemo(() => {
    const widthPx = underlay.sourceWidthPx ?? resolvedPx?.width;
    const heightPx = underlay.sourceHeightPx ?? resolvedPx?.height;
    if (!(widthPx && heightPx)) return null;
    const metersPerUnit =
      underlay.sourceWidthPx && underlay.sourceHeightPx
        ? underlay.metersPerUnit
        : legacyScaleToMetersPerPixel(underlay.metersPerUnit, widthPx);
    return underlayWorldSize({
      sourceWidthPx: widthPx,
      sourceHeightPx: heightPx,
      metersPerUnit,
    });
  }, [underlay, resolvedPx]);

  const rasterY = elevationM + PLAN_RASTER_Y_OFFSET_M;
  const lineY = elevationM + PLAN_CAD_Y_OFFSET_M;
  const planOpacity = Math.max(0, Math.min(1, underlay.opacity));

  const lineGeometry = useMemo(() => {
    const positions: number[] = [];
    for (const ent of officialDxfEntitiesToWorld(dxfEntities, underlay)) {
      const stroke = officialDxfPolylineStrokePoints(ent);
      if (stroke.length < 2) continue;
      for (let i = 0; i < stroke.length - 1; i++) {
        const a = stroke[i]!;
        const b = stroke[i + 1]!;
        if (!(Math.hypot(b.x - a.x, b.y - a.y) > 0)) continue;
        positions.push(a.x, lineY, a.y, b.x, lineY, b.y);
      }
    }
    if (!positions.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    return geo;
  }, [dxfEntities, underlay, lineY]);

  const geometry = useMemo(() => {
    if (!size) return null;
    const geo = new THREE.PlaneGeometry(size.widthM, size.heightM);
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, [size]);

  useEffect(() => {
    return () => {
      geometry?.dispose();
    };
  }, [geometry]);

  useEffect(() => {
    return () => {
      lineGeometry?.dispose();
    };
  }, [lineGeometry]);

  return (
    <group>
      {texture && size && geometry && (
        <mesh
          geometry={geometry}
          position={[
            underlay.offsetX + size.widthM / 2,
            rasterY,
            underlay.offsetY + size.heightM / 2,
          ]}
          renderOrder={-2}
          raycast={noRaycast}
        >
          <meshBasicMaterial
            map={texture}
            transparent
            opacity={planOpacity}
            depthTest
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={4}
            polygonOffsetUnits={4}
            side={THREE.FrontSide}
            toneMapped={false}
          />
        </mesh>
      )}

      {lineGeometry && (
        <lineSegments geometry={lineGeometry} renderOrder={-1} raycast={noRaycast}>
          <lineBasicMaterial
            color={PLAN_DXF_STROKE}
            transparent
            opacity={planOpacity}
            depthWrite={false}
            toneMapped={false}
          />
        </lineSegments>
      )}
    </group>
  );
}
