"use client";

import { useLayoutEffect, useMemo } from "react";
import * as THREE from "three";
import type { ProjectSceneV2, ResultsV2, RoomV2 } from "@luxsim/project-io";
import { isolineSettingsFromUi } from "@luxsim/project-io";
import {
  ISOLUX_CONTOUR_COLOR,
  ISOLUX_CONTOUR_LABEL_FILL,
  ISOLUX_CONTOUR_LABEL_HEIGHT_M,
  ISOLUX_VALUE_LABEL_FILL,
  ISOLUX_VALUE_LABEL_HEIGHT_M,
  createOfficial3dIsoluxLabelTexture,
  isoluxLabelSpriteScale,
  official3dIsoluxOverlaysForRooms,
  official3dIsoluxOverlaysForOutdoorAreas,
  official3dIsoluxOverlaysForRoads,
  official3dIsoluxOverlaysForSportsAreas,
  official3dIsoluxOverlaysForAntiPanicAreas,
  official3dIsoluxOverlaysForTaskAreas,
  official3dIsoluxOverlaysForCalcSurfaces,
  official3dIsoluxOverlaysForCeilings,
  official3dIsoluxOverlaysForTiltedCalcSurfaces,
  official3dIsoluxOverlaysForVerticalCalcSurfaces,
  official3dIsoluxOverlaysForWallSurfaces,
  official3dEscapeRouteValueLabels,
  official3dObtrusiveObserverValueLabels,
  type Official3dIsoluxLabel,
  type Official3dIsoluxOverlay,
} from "@/lib/scene-3d-isolux";

function makeLabelTexture(text: string, fill: string): THREE.CanvasTexture {
  return createOfficial3dIsoluxLabelTexture(text, fill) ?? new THREE.CanvasTexture(document.createElement("canvas"));
}

function IsoluxLabels({
  labels,
  fill,
  heightM,
}: {
  labels: Official3dIsoluxLabel[];
  fill: string;
  heightM: number;
}) {
  const textures = useMemo(
    () => labels.map((label) => makeLabelTexture(label.text, fill)),
    [labels, fill]
  );
  useLayoutEffect(() => {
    return () => {
      for (const texture of textures) texture.dispose();
    };
  }, [textures]);
  const scale = isoluxLabelSpriteScale(heightM);
  return (
    <group>
      {labels.map((label, i) => (
        <sprite key={`${label.text}-${i}`} position={label.position} scale={scale} renderOrder={3}>
          <spriteMaterial
            map={textures[i]}
            transparent
            depthTest
            depthWrite={false}
            sizeAttenuation
          />
        </sprite>
      ))}
    </group>
  );
}

function IsoluxContours({ overlay }: { overlay: Official3dIsoluxOverlay }) {
  const lines = useMemo(() => {
    const material = new THREE.LineBasicMaterial({
      color: ISOLUX_CONTOUR_COLOR,
      depthTest: true,
      depthWrite: false,
    });
    const out: THREE.Line[] = [];
    for (const contour of overlay.contours) {
      for (const polyline of contour.polylines) {
        if (polyline.length < 2) continue;
        const geo = new THREE.BufferGeometry();
        geo.setFromPoints(polyline.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
        out.push(new THREE.Line(geo, material));
      }
    }
    return out;
  }, [overlay]);

  useLayoutEffect(() => {
    return () => {
      const mat = lines[0]?.material;
      for (const line of lines) line.geometry.dispose();
      if (mat && !Array.isArray(mat)) mat.dispose();
    };
  }, [lines]);

  return (
    <group>
      {lines.map((line, i) => (
        <primitive key={i} object={line} renderOrder={2} />
      ))}
    </group>
  );
}

export function Scene3dIsoluxOverlay({
  scene,
  rooms,
  results,
  elevationM,
  showValueLabels,
  showIsolines = true,
  showWorkplane = true,
  showCalcObjects = true,
  showSensorsObservers = true,
}: {
  scene: ProjectSceneV2;
  rooms: RoomV2[];
  results: ResultsV2;
  elevationM: number;
  showValueLabels: boolean;
  /** When false, contours/contour labels are omitted (value labels may still show). */
  showIsolines?: boolean;
  showWorkplane?: boolean;
  /** Show / hide objects: calculation-object isolines and value labels (incl. escape-route labels). */
  showCalcObjects?: boolean;
  /** Show / hide objects: obtrusive-observer value labels. */
  showSensorsObservers?: boolean;
}) {
  const isolineSettings = isolineSettingsFromUi(scene.ui);
  const storeyId = rooms[0]?.storeyId ?? scene.ui.activeStoreyId ?? null;
  const overlays = useMemo(
    () => {
      const roomOverlays = official3dIsoluxOverlaysForRooms(rooms, results, elevationM, scene.instances, {
        showWorkplane,
        isolineSettings,
      });
      if (!showCalcObjects) {
        return roomOverlays
          .concat(official3dIsoluxOverlaysForCeilings(results, rooms, elevationM, { isolineSettings }))
          .concat(official3dIsoluxOverlaysForWallSurfaces(results, rooms, elevationM, { isolineSettings }));
      }
      const outdoorOverlays = official3dIsoluxOverlaysForOutdoorAreas(results, storeyId, elevationM, {
        isolineSettings,
      });
      const roadOverlays = official3dIsoluxOverlaysForRoads(results, storeyId, elevationM, {
        isolineSettings,
      });
      const sportsOverlays = official3dIsoluxOverlaysForSportsAreas(results, storeyId, elevationM, {
        isolineSettings,
      });
      const antiPanicOverlays = official3dIsoluxOverlaysForAntiPanicAreas(results, storeyId, elevationM, {
        isolineSettings,
      });
      const taskOverlays = official3dIsoluxOverlaysForTaskAreas(results, rooms, elevationM, {
        isolineSettings,
      });
      const calcSurfaceOverlays = official3dIsoluxOverlaysForCalcSurfaces(results, rooms, elevationM, {
        isolineSettings,
      });
      const ceilingOverlays = official3dIsoluxOverlaysForCeilings(results, rooms, elevationM, {
        isolineSettings,
      });
      const tiltedOverlays = official3dIsoluxOverlaysForTiltedCalcSurfaces(results, rooms, elevationM, {
        isolineSettings,
      });
      const verticalOverlays = official3dIsoluxOverlaysForVerticalCalcSurfaces(results, rooms, elevationM, {
        isolineSettings,
      });
      const wallOverlays = official3dIsoluxOverlaysForWallSurfaces(results, rooms, elevationM, {
        isolineSettings,
      });
      return roomOverlays.concat(outdoorOverlays, roadOverlays, sportsOverlays, antiPanicOverlays, taskOverlays, calcSurfaceOverlays, ceilingOverlays, tiltedOverlays, verticalOverlays, wallOverlays);
    },
    [rooms, results, elevationM, scene.instances, showWorkplane, isolineSettings.mode, isolineSettings.levels, storeyId, showCalcObjects]
  );
  const escapeValueLabels = useMemo(
    () => (showValueLabels && showCalcObjects ? official3dEscapeRouteValueLabels(results, storeyId, elevationM) : []),
    [showValueLabels, results, storeyId, elevationM, showCalcObjects]
  );
  const obtrusiveValueLabels = useMemo(
    () => (showValueLabels && showSensorsObservers ? official3dObtrusiveObserverValueLabels(results, storeyId, elevationM) : []),
    [showValueLabels, results, storeyId, elevationM, showSensorsObservers]
  );
  if (overlays.length === 0 && escapeValueLabels.length === 0 && obtrusiveValueLabels.length === 0) return null;
  return (
    <group>
      {overlays.map((overlay) => (
        <group key={overlay.roomId}>
          {showIsolines && <IsoluxContours overlay={overlay} />}
          {showIsolines && (
            <IsoluxLabels labels={overlay.contourLabels} fill={ISOLUX_CONTOUR_LABEL_FILL} heightM={ISOLUX_CONTOUR_LABEL_HEIGHT_M} />
          )}
          {showValueLabels && (
            <IsoluxLabels labels={overlay.valueLabels} fill={ISOLUX_VALUE_LABEL_FILL} heightM={ISOLUX_VALUE_LABEL_HEIGHT_M} />
          )}
        </group>
      ))}
      {escapeValueLabels.length > 0 && (
        <IsoluxLabels
          labels={escapeValueLabels}
          fill="#f0d090"
          heightM={ISOLUX_VALUE_LABEL_HEIGHT_M}
        />
      )}
      {obtrusiveValueLabels.length > 0 && (
        <IsoluxLabels
          labels={obtrusiveValueLabels}
          fill="#f0b080"
          heightM={ISOLUX_VALUE_LABEL_HEIGHT_M}
        />
      )}
    </group>
  );
}
