"use client";

import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import {
  official3dBackgroundOf,
  normalizeOfficial3dBackgroundImage,
  type ProjectSceneV2,
} from "@luxsim/project-io";
import { EDITOR_BG } from "@/lib/scene-3d-model";

type SkyPreset = "clear" | "overcast" | "dusk";

const SKY_STOPS: Record<SkyPreset, [number, string][]> = {
  clear: [
    [0, "#2f6fb5"],
    [0.55, "#7fb0dc"],
    [1, "#d6e8f5"],
  ],
  overcast: [
    [0, "#8d979e"],
    [0.6, "#b9c0c5"],
    [1, "#dde1e3"],
  ],
  dusk: [
    [0, "#2b3a67"],
    [0.5, "#8a5a7a"],
    [0.8, "#e08a5a"],
    [1, "#f3c38a"],
  ],
};

function skyTexture(preset: SkyPreset): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 4;
  canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
  for (const [stop, color] of SKY_STOPS[preset]) g.addColorStop(stop, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Display-only 3D background from the project setting. */
export function Scene3dBackground({ scene }: { scene: ProjectSceneV2 }) {
  const glScene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  const mode = official3dBackgroundOf(scene);
  const image = normalizeOfficial3dBackgroundImage(scene.ui?.view3dBackgroundImage);
  useEffect(() => {
    let disposed = false;
    let texture: THREE.Texture | null = null;
    const previous = glScene.background;
    if (mode === "clear" || mode === "overcast" || mode === "dusk") {
      texture = skyTexture(mode);
      glScene.background = texture;
    } else if (mode === "image" && image) {
      new THREE.TextureLoader().load(image, (tex) => {
        if (disposed) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        texture = tex;
        glScene.background = tex;
        invalidate();
      });
    } else {
      glScene.background = new THREE.Color(EDITOR_BG);
    }
    invalidate();
    return () => {
      disposed = true;
      texture?.dispose();
      glScene.background = previous instanceof THREE.Texture ? new THREE.Color(EDITOR_BG) : previous;
    };
  }, [glScene, invalidate, mode, image]);
  return null;
}
