"use client";

import { useLayoutEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { OrthographicCamera, PerspectiveCamera } from "three";
import { enforcePlanAlignedOrbit, type Camera3dView } from "@luxsim/project-io";
import type { Persp3dFrustumQuery } from "@/lib/editor-calc-view";
import {
  orbitPoseForSelection,
  type OrbitPose,
  type OfficialSelectionBounds,
} from "@/lib/official-zoom-selection";

export type { Camera3dView };

export type Scene3dViewQueryApi = {
  getFrustumQuery: () => Persp3dFrustumQuery | null;
  /** Zoom to selection: keep the orbit direction and frame a world box. */
  fitWorldBox?: (bounds: OfficialSelectionBounds, elev: number) => boolean;
};

function sameView(a: Camera3dView, b: Camera3dView): boolean {
  return (
    a.position[0] === b.position[0] &&
    a.position[1] === b.position[1] &&
    a.position[2] === b.position[2] &&
    a.target[0] === b.target[0] &&
    a.target[1] === b.target[1] &&
    a.target[2] === b.target[2]
  );
}

/** Tracks orbit pose and restores a saved view once controls are ready.
 *  When frameKey changes (for example a different isolated room), the camera is reframed.
 *  Near-plan views are kept on the south side so the floor plate matches Top.
 *  Alignment is not applied while the user is rotating, panning, or zooming,
 *  so a close zoom into a room can still be dragged with the middle button. */
export function OrbitViewBridge({
  viewRef,
  initialView,
  frameKey,
  mirrorPivotX,
  viewQueryApiRef,
}: {
  viewRef: React.MutableRefObject<Camera3dView | null>;
  initialView: Camera3dView | null;
  frameKey?: string;
  /** Official mirrored-root pivot X (BuildingScene3D start target X). */
  mirrorPivotX?: number;
  viewQueryApiRef?: React.MutableRefObject<Scene3dViewQueryApi | null>;
}) {
  const { camera, gl } = useThree();
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null;
  const appliedKey = useRef<string | undefined>(undefined);
  const navigating = useRef(false);
  const pivotRef = useRef(mirrorPivotX ?? initialView?.target[0] ?? 0);
  pivotRef.current = mirrorPivotX ?? initialView?.target[0] ?? pivotRef.current;

  useLayoutEffect(() => {
    const raw = initialView ?? viewRef.current;
    if (!raw || !controls) return;
    const key = frameKey ?? "__init__";
    if (appliedKey.current === key) return;
    const view = enforcePlanAlignedOrbit(raw);
    camera.position.set(...view.position);
    camera.up.set(0, 1, 0);
    camera.updateProjectionMatrix();
    controls.target.set(...view.target);
    controls.update();
    appliedKey.current = key;
  }, [camera, controls, initialView, viewRef, frameKey]);

  useLayoutEffect(() => {
    const el = gl.domElement;
    el.style.touchAction = "none";
    const isTouchNav = (e: PointerEvent | MouseEvent) =>
      ("pointerType" in e && e.pointerType !== "mouse") ||
      e.button === 0 ||
      e.button === 1 ||
      e.button === 2;
    const onDown = (e: PointerEvent | MouseEvent) => {
      if (e.button === 1) e.preventDefault();
      if ("pointerType" in e && e.pointerType !== "mouse") e.preventDefault();
      if (isTouchNav(e)) navigating.current = true;
    };
    const onUp = () => {
      navigating.current = false;
    };
    const captureNonPassive = { capture: true, passive: false } as const;
    const capture = { capture: true } as const;
    el.addEventListener("pointerdown", onDown, captureNonPassive);
    el.addEventListener("mousedown", onDown, captureNonPassive);
    el.addEventListener("auxclick", onDown, captureNonPassive);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("mouseup", onUp);
    return () => {
      el.removeEventListener("pointerdown", onDown, capture);
      el.removeEventListener("mousedown", onDown, capture);
      el.removeEventListener("auxclick", onDown, capture);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("mouseup", onUp);
    };
  }, [gl]);

  useFrame(() => {
    if (!controls) return;
    const current: Camera3dView = {
      position: [camera.position.x, camera.position.y, camera.position.z],
      target: [controls.target.x, controls.target.y, controls.target.z],
    };
    if (navigating.current) {
      viewRef.current = current;
    } else {
      const aligned = enforcePlanAlignedOrbit(current);
      if (!sameView(current, aligned)) {
        camera.position.set(...aligned.position);
        camera.up.set(0, 1, 0);
        controls.update();
      }
      viewRef.current = aligned;
    }

    if (viewQueryApiRef) {
      const cam = camera as PerspectiveCamera;
      const live = viewRef.current;
      viewQueryApiRef.current = {
        getFrustumQuery: () => {
          if (!live) return null;
          const ortho = (camera as unknown as OrthographicCamera).isOrthographicCamera
            ? (camera as unknown as OrthographicCamera)
            : null;
          const canvasAspect =
            gl.domElement.clientWidth > 2 && gl.domElement.clientHeight > 2
              ? gl.domElement.clientWidth / gl.domElement.clientHeight
              : 1.5;
          const aspect = ortho
            ? canvasAspect
            : cam.aspect > 1e-6 && Number.isFinite(cam.aspect)
              ? cam.aspect
              : canvasAspect;
          return {
            position: live.position,
            target: live.target,
            fovDeg: cam.fov || 45,
            ...(ortho
              ? {
                  orthoHalfHeight:
                    Math.abs(ortho.top - ortho.bottom) / 2 / (ortho.zoom > 1e-6 ? ortho.zoom : 1),
                }
              : {}),
            aspect,
            near: cam.near > 0 ? cam.near : 0.05,
            far: cam.far > 0 ? cam.far : 800,
            mirrorPivotX: pivotRef.current,
          };
        },
        fitWorldBox: (bounds, elev) => {
          const cam = camera as PerspectiveCamera;
          const live: OrbitPose = viewRef.current ?? {
            position: [camera.position.x, camera.position.y, camera.position.z],
            target: controls
              ? [controls.target.x, controls.target.y, controls.target.z]
              : [camera.position.x, camera.position.y - 1, camera.position.z],
          };
          const canvasAspect =
            gl.domElement.clientWidth > 2 && gl.domElement.clientHeight > 2
              ? gl.domElement.clientWidth / gl.domElement.clientHeight
              : 1.5;
          const aspect =
            cam.aspect > 1e-6 && Number.isFinite(cam.aspect) ? cam.aspect : canvasAspect;
          const next = orbitPoseForSelection(bounds, live, {
            mirrorPivotX: pivotRef.current,
            elev,
            fovDeg: cam.fov || 45,
            aspect,
          });
          if (!next) return false;
          const aligned = enforcePlanAlignedOrbit(next);
          camera.position.set(...aligned.position);
          camera.up.set(0, 1, 0);
          camera.updateProjectionMatrix();
          if (controls) {
            controls.target.set(...aligned.target);
            controls.update();
          } else {
            camera.lookAt(...aligned.target);
          }
          const orthoCam = camera as unknown as OrthographicCamera;
          if (orthoCam.isOrthographicCamera) {
            const d = Math.hypot(
              aligned.position[0] - aligned.target[0],
              aligned.position[1] - aligned.target[1],
              aligned.position[2] - aligned.target[2]
            );
            const visibleH = 2 * Math.max(0.05, d) * Math.tan(((cam.fov || 45) * Math.PI) / 360);
            orthoCam.zoom = Math.max(1e-4, gl.domElement.clientHeight / visibleH);
            orthoCam.updateProjectionMatrix();
          }
          viewRef.current = {
            position: aligned.position,
            target: aligned.target,
          };
          return true;
        },
      };
    }
  });

  useLayoutEffect(() => {
    return () => {
      if (viewQueryApiRef) viewQueryApiRef.current = null;
    };
  }, [viewQueryApiRef]);

  return null;
}
