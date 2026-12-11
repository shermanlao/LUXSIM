import { createCanvas, loadImage } from "@napi-rs/canvas";
import type { Underlay } from "@luxsim/project-io";
import {
  officialRasterStoreyContourBlockedReason,
  officialStoreyAndRoomsFromLuma,
  officialStoreyContourFromLuma,
  type OfficialRasterRoomsFromPlanResult,
  type OfficialRasterStoreyContourResult,
} from "@luxsim/project-io";

const RASTER_CONTOUR_MAX_EDGE_PX = 1600;

export async function officialLumaFromImageBuffer(buffer: Buffer | Uint8Array): Promise<{
  width: number;
  height: number;
  luma: Uint8Array;
  sourceWidth: number;
  sourceHeight: number;
}> {
  const img = await loadImage(buffer);
  const sourceWidth = img.width;
  const sourceHeight = img.height;
  const scale = Math.min(1, RASTER_CONTOUR_MAX_EDGE_PX / Math.max(sourceWidth, sourceHeight, 1));
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, width, height);
  const data = ctx.getImageData(0, 0, width, height).data;
  const luma = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const o = i * 4;
    const a = data[o + 3] ?? 255;
    if (a < 8) {
      luma[i] = 255;
      continue;
    }
    luma[i] = Math.round(0.299 * (data[o] ?? 0) + 0.587 * (data[o + 1] ?? 0) + 0.114 * (data[o + 2] ?? 0));
  }
  return { width, height, luma, sourceWidth, sourceHeight };
}

export async function officialStoreyContourFromRasterBuffer(
  buffer: Buffer | Uint8Array,
  underlay: Underlay
): Promise<OfficialRasterStoreyContourResult> {
  const blocked = officialRasterStoreyContourBlockedReason(underlay);
  if (blocked) return { ok: false, reason: blocked.reason, status: blocked.status };
  const { width, height, luma } = await officialLumaFromImageBuffer(buffer);
  return officialStoreyContourFromLuma(underlay, luma, width, height);
}

export async function officialStoreyAndRoomsFromRasterBuffer(
  buffer: Buffer | Uint8Array,
  underlay: Underlay
): Promise<OfficialRasterRoomsFromPlanResult> {
  const blocked = officialRasterStoreyContourBlockedReason(underlay);
  if (blocked) {
    return officialStoreyAndRoomsFromLuma(underlay, new Uint8Array(1), 1, 1);
  }
  const { width, height, luma } = await officialLumaFromImageBuffer(buffer);
  return officialStoreyAndRoomsFromLuma(underlay, luma, width, height);
}
