/**
 * Display-only 3D view background: the default dark background, a sky preset
 * (clear, overcast, dusk), or a custom image stored in the project.
 * It changes only how the editor 3D view looks; it is not used by the
 * lighting calculation and is not drawn in the Full PDF 3D views.
 */
import type { ProjectSceneV2 } from "./types";

export const OFFICIAL_3D_BACKGROUNDS = ["default", "clear", "overcast", "dusk", "image"] as const;
export type Official3dBackground = (typeof OFFICIAL_3D_BACKGROUNDS)[number];
export const OFFICIAL_3D_BACKGROUND_IMAGE_MAX_CHARS = 3_000_000;

export const OFFICIAL_3D_BACKGROUND_LABELS: Record<Official3dBackground, string> = {
  default: "Default / 預設",
  clear: "Clear sky / 晴空",
  overcast: "Overcast sky / 陰天",
  dusk: "Dusk sky / 黃昏",
  image: "Custom image / 自訂圖片",
};

export function normalizeOfficial3dBackground(raw: unknown): Official3dBackground | undefined {
  return typeof raw === "string" && (OFFICIAL_3D_BACKGROUNDS as readonly string[]).includes(raw)
    ? (raw as Official3dBackground)
    : undefined;
}

export function normalizeOfficial3dBackgroundImage(raw: unknown): string | undefined {
  if (typeof raw !== "string" || raw.length > OFFICIAL_3D_BACKGROUND_IMAGE_MAX_CHARS) return undefined;
  if (!/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(raw)) return undefined;
  return raw;
}

/** Effective background: "image" without a stored image falls back to default. */
export function official3dBackgroundOf(scene: ProjectSceneV2): Official3dBackground {
  const mode = normalizeOfficial3dBackground(scene.ui?.view3dBackground) ?? "default";
  if (mode === "image" && !normalizeOfficial3dBackgroundImage(scene.ui?.view3dBackgroundImage)) return "default";
  return mode;
}
