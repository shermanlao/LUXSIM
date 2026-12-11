import { describe, expect, it } from "vitest";
import { createCanvas } from "@napi-rs/canvas";
import { applyUnderlayCalibration, officialImportedUnderlay, officialValidateSimplePolygon } from "@luxsim/project-io";
import {
  officialStoreyAndRoomsFromRasterBuffer,
  officialStoreyContourFromRasterBuffer,
} from "./official-storey-contour-from-raster";
import { officialValidateFromPlanRoomRing, UNCALIBRATED_STOREY_CONTOUR_FROM_PLAN_STATUS } from "@luxsim/project-io";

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

function pngWithTwoRooms(): Buffer {
  const width = 200;
  const height = 150;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#f5f5f5";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = "#111111";
  ctx.lineWidth = 3;
  ctx.strokeRect(10.5, 15.5, 180, 120);
  ctx.beginPath();
  ctx.moveTo(100.5, 15);
  ctx.lineTo(100.5, 135);
  ctx.stroke();
  return canvas.toBuffer("image/png");
}

describe("officialStoreyAndRoomsFromRasterBuffer", () => {
  it("refuses an uncalibrated plan without inventing rooms or a scale", async () => {
    const underlay = officialImportedUnderlay({
      id: "u1",
      storeyId: "s1",
      assetId: "a1",
      assetKind: "image",
      sourceWidthPx: 200,
      sourceHeightPx: 150,
    });
    const result = await officialStoreyAndRoomsFromRasterBuffer(pngWithTwoRooms(), underlay);
    expect(result.ok).toBe(false);
    expect(result.rooms).toEqual([]);
    if (!result.ok) expect(result.reason).toBe("uncalibrated");
  });

  it("creates official rooms from a calibrated two-room PNG", async () => {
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
    // 100 source units = 10 m, but we need a known metres-per-pixel: force 0.1 m/px.
    const underlay = { ...calibrated, metersPerUnit: 0.1, scaleCalibrated: true as const };
    const result = await officialStoreyAndRoomsFromRasterBuffer(pngWithTwoRooms(), underlay);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.layoutFound).toBe(true);
    expect(result.rooms.length).toBe(2);
    for (const ring of result.rooms) {
      expect(officialValidateFromPlanRoomRing(ring)).not.toBeNull();
    }
    expect("windows" in result).toBe(false);
    expect("doors" in result).toBe(false);
  });
});
