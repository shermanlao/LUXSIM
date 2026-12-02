import { describe, expect, it } from "vitest";
import { createCanvas } from "@napi-rs/canvas";
import { applyUnderlayCalibration, officialImportedUnderlay, officialValidateSimplePolygon } from "@luxsim/project-io";
import { officialStoreyContourFromRasterBuffer } from "./official-storey-contour-from-raster";
import { UNCALIBRATED_STOREY_CONTOUR_FROM_PLAN_STATUS } from "@luxsim/project-io";

function pngWithDarkRect(): Buffer {
  const width = 200;
  const height = 150;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#f5f5f5";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#111111";
  ctx.fillRect(20, 30, 140, 90);
  return canvas.toBuffer("image/png");
}

describe("officialStoreyContourFromRasterBuffer", () => {
  it("refuses an uncalibrated plan without inventing a scale", async () => {
    const underlay = officialImportedUnderlay({
      id: "u1",
      storeyId: "s1",
      assetId: "a1",
      assetKind: "image",
      sourceWidthPx: 200,
      sourceHeightPx: 150,
    });
    expect(underlay.scaleCalibrated).toBe(false);
    const result = await officialStoreyContourFromRasterBuffer(pngWithDarkRect(), underlay);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe("uncalibrated");
      expect(result.status).toBe(UNCALIBRATED_STOREY_CONTOUR_FROM_PLAN_STATUS);
    }
  });

  it("builds a valid official storey contour from a calibrated PNG", async () => {
    const raw = officialImportedUnderlay({
      id: "u1",
      storeyId: "s1",
      assetId: "a1",
      assetKind: "image",
      sourceWidthPx: 200,
      sourceHeightPx: 150,
    });
    const calibrated = applyUnderlayCalibration(raw, { x: 0, y: 0 }, { x: 100, y: 0 }, 10);
    if (!calibrated) throw new Error("calibration should succeed");
    const result = await officialStoreyContourFromRasterBuffer(pngWithDarkRect(), calibrated);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(officialValidateSimplePolygon(result.outline).ok).toBe(true);
    expect("rooms" in result).toBe(false);
  });
});
