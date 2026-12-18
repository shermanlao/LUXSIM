/**
 * User images inserted into the Full PDF report at a chosen position.
 *
 * Each image is placed on its own portrait report page, inserted directly
 * before or after a chosen report chapter (or after a chosen room's pages).
 * Images are stored in the project as JPEG/PNG data URLs.
 */
import type { ProjectSceneV2 } from "./types";

export const OFFICIAL_REPORT_IMAGE_ANCHORS = [
  "cover",
  "contents",
  "projectSummary",
  "luminaireList",
  "roomList",
  "calculationObjects",
  "lightingPlan",
  "threeDViews",
  "threeDIsolines",
  "perRoomSummary",
  "productSheets",
  "luminaireSchedule",
] as const;

export type OfficialReportImageAnchor = (typeof OFFICIAL_REPORT_IMAGE_ANCHORS)[number];
export type OfficialReportImageSide = "before" | "after";

export interface OfficialReportImage {
  id: string;
  name: string;
  /** Optional caption printed under the image. */
  caption: string;
  /** JPEG or PNG data URL. */
  dataUrl: string;
  widthPx: number;
  heightPx: number;
  anchor: OfficialReportImageAnchor;
  side: OfficialReportImageSide;
  /** When anchor is perRoomSummary: a room id to place after that room's pages; null = after all room pages. */
  roomId: string | null;
}

export const OFFICIAL_REPORT_IMAGE_MAX_COUNT = 30;
export const OFFICIAL_REPORT_IMAGE_MAX_DATA_CHARS = 3_000_000;

export const REPORT_IMAGE_ANCHOR_LABELS: Record<OfficialReportImageAnchor, string> = {
  cover: "Cover / 封面",
  contents: "Contents / 目錄",
  projectSummary: "Project summary / 專案摘要",
  luminaireList: "Luminaire list / 燈具列表",
  roomList: "Room list / 房間列表",
  calculationObjects: "Calculation objects / 計算物件",
  lightingPlan: "Lighting plan / 燈光平面圖",
  threeDViews: "3D views / 3D 視圖",
  threeDIsolines: "3D isolines / 3D 等照度線",
  perRoomSummary: "Room pages / 房間頁",
  productSheets: "Product data sheets / 產品資料頁",
  luminaireSchedule: "Luminaire schedule / 燈具座標附錄",
};

export function officialReportImagesOf(scene: ProjectSceneV2): OfficialReportImage[] {
  return Array.isArray(scene.reportImages) ? scene.reportImages : [];
}

export function officialReportImageAnchorOf(raw: unknown): OfficialReportImageAnchor {
  return (OFFICIAL_REPORT_IMAGE_ANCHORS as readonly string[]).includes(String(raw))
    ? (raw as OfficialReportImageAnchor)
    : "cover";
}

export function officialReportImageSideOf(raw: unknown): OfficialReportImageSide {
  return raw === "before" ? "before" : "after";
}

export function officialNormalizeReportImages(raw: unknown): OfficialReportImage[] {
  if (!Array.isArray(raw)) return [];
  const out: OfficialReportImage[] = [];
  const used = new Set<string>();
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const rec = row as Partial<OfficialReportImage>;
    const id = typeof rec.id === "string" ? rec.id.trim() : "";
    if (!id || used.has(id)) continue;
    const dataUrl = typeof rec.dataUrl === "string" ? rec.dataUrl : "";
    if (!/^data:image\/(png|jpeg|jpg);base64,/.test(dataUrl)) continue;
    if (dataUrl.length > OFFICIAL_REPORT_IMAGE_MAX_DATA_CHARS) continue;
    used.add(id);
    const w = Number(rec.widthPx);
    const h = Number(rec.heightPx);
    out.push({
      id,
      name: typeof rec.name === "string" && rec.name.trim() ? rec.name.trim() : `Image ${out.length + 1}`,
      caption: typeof rec.caption === "string" ? rec.caption : "",
      dataUrl,
      widthPx: Number.isFinite(w) && w > 0 ? w : 0,
      heightPx: Number.isFinite(h) && h > 0 ? h : 0,
      anchor: officialReportImageAnchorOf(rec.anchor),
      side: officialReportImageSideOf(rec.side),
      roomId: typeof rec.roomId === "string" && rec.roomId ? rec.roomId : null,
    });
    if (out.length >= OFFICIAL_REPORT_IMAGE_MAX_COUNT) break;
  }
  return out;
}

export function officialAddReportImage(
  scene: ProjectSceneV2,
  image: OfficialReportImage
): { scene: ProjectSceneV2; ok: boolean; status: string } {
  const list = officialReportImagesOf(scene);
  if (list.length >= OFFICIAL_REPORT_IMAGE_MAX_COUNT) {
    return {
      scene,
      ok: false,
      status: `Report images refused: at most ${OFFICIAL_REPORT_IMAGE_MAX_COUNT} images. / 報告圖片被拒絕：最多 ${OFFICIAL_REPORT_IMAGE_MAX_COUNT} 張。`,
    };
  }
  return {
    scene: { ...scene, reportImages: [...list, image] },
    ok: true,
    status: "Report image added. / 已加入報告圖片。",
  };
}

export function officialUpdateReportImage(
  scene: ProjectSceneV2,
  id: string,
  patch: Partial<Pick<OfficialReportImage, "name" | "caption" | "anchor" | "side" | "roomId">>
): ProjectSceneV2 {
  const list = officialReportImagesOf(scene);
  if (!list.some((img) => img.id === id)) return scene;
  return {
    ...scene,
    reportImages: list.map((img) => {
      if (img.id !== id) return img;
      const anchor = patch.anchor !== undefined ? officialReportImageAnchorOf(patch.anchor) : img.anchor;
      return {
        ...img,
        name: patch.name !== undefined ? String(patch.name).trim() || img.name : img.name,
        caption: patch.caption !== undefined ? String(patch.caption) : img.caption,
        anchor,
        side: patch.side !== undefined ? officialReportImageSideOf(patch.side) : img.side,
        roomId:
          anchor !== "perRoomSummary"
            ? null
            : patch.roomId !== undefined
              ? patch.roomId || null
              : img.roomId,
      };
    }),
  };
}

export function officialDeleteReportImage(scene: ProjectSceneV2, id: string): ProjectSceneV2 {
  const list = officialReportImagesOf(scene);
  const next = list.filter((img) => img.id !== id);
  return next.length === list.length ? scene : { ...scene, reportImages: next };
}

/** Move an image earlier (-1) or later (+1) among images at the same position. */
export function officialMoveReportImage(scene: ProjectSceneV2, id: string, dir: -1 | 1): ProjectSceneV2 {
  const list = officialReportImagesOf(scene).slice();
  const idx = list.findIndex((img) => img.id === id);
  const j = idx + dir;
  if (idx < 0 || j < 0 || j >= list.length) return scene;
  const tmp = list[idx]!;
  list[idx] = list[j]!;
  list[j] = tmp;
  return { ...scene, reportImages: list };
}

export function officialReportImagePositionLabel(img: OfficialReportImage, scene: ProjectSceneV2): string {
  const anchor = REPORT_IMAGE_ANCHOR_LABELS[img.anchor];
  if (img.anchor === "perRoomSummary") {
    const room = img.roomId ? scene.rooms.find((r) => r.id === img.roomId) : null;
    if (room) return `After room ${room.name} / 在房間 ${room.name} 之後`;
    return img.side === "before" ? `Before ${anchor} / 在${anchor.split(" / ")[1]}之前` : `After ${anchor} / 在${anchor.split(" / ")[1]}之後`;
  }
  return img.side === "before" ? `Before ${anchor}` : `After ${anchor}`;
}
