import { describe, expect, it } from "vitest";
import {
  officialCanShowCreateStoreyContourFromPlan,
  officialInkMaskFromLuma,
  officialRasterStoreyContourBlockedReason,
  officialStoreyContourFromInkMask,
  officialStoreyContourFromLuma,
  officialUnderlayPixelToWorldM,
  STOREY_CONTOUR_FROM_PLAN_CREATED_STATUS,
  STOREY_CONTOUR_FROM_PLAN_NO_OUTLINE_STATUS,
  UNCALIBRATED_STOREY_CONTOUR_FROM_PLAN_STATUS,
} from "./official-storey-contour-from-raster";
import { officialImportedUnderlay, applyUnderlayCalibration, officialHasParsedCadLinework } from "./underlay";
import { officialSetStoreyOutline } from "./official-storey-outline";
import { officialValidateSimplePolygon } from "./official-storey-outline";
import type { ProjectSceneV2, Underlay } from "./types";

function calibratedImage(over: Partial<Underlay> = {}): Underlay {
  const raw = officialImportedUnderlay({
    id: "u1",
    storeyId: "s1",
    assetId: "a1",
    assetKind: "image",
    sourceWidthPx: 200,
    sourceHeightPx: 150,
  });
  const calibrated = applyUnderlayCalibration(raw, { x: 0, y: 0 }, { x: 100, y: 0 }, 10);
  return { ...calibrated, ...over, scaleCalibrated: over.scaleCalibrated ?? true };
}

function uncalibratedImage(): Underlay {
  return officialImportedUnderlay({
    id: "u1",
    storeyId: "s1",
    assetId: "a1",
    assetKind: "image",
    sourceWidthPx: 200,
    sourceHeightPx: 150,
  });
}

function filledRectLuma(
  width: number,
  height: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): Uint8Array {
  const luma = new Uint8Array(width * height);
  luma.fill(250);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      luma[y * width + x] = 10;
    }
  }
  return luma;
}

function inkRect(
  width: number,
  height: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): Uint8Array {
  const ink = new Uint8Array(width * height);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      ink[y * width + x] = 1;
    }
  }
  return ink;
}

describe("officialCanShowCreateStoreyContourFromPlan", () => {
  it("is true for an image or PDF underlay with no CAD linework", () => {
    expect(officialCanShowCreateStoreyContourFromPlan(uncalibratedImage())).toBe(true);
    expect(
      officialCanShowCreateStoreyContourFromPlan(
        officialImportedUnderlay({
          id: "u1",
          storeyId: "s1",
          assetId: "a1",
          assetKind: "pdf",
          sourceWidthPx: 200,
          sourceHeightPx: 150,
          pageRasterAssetId: "r1",
        })
      )
    ).toBe(true);
  });

  it("is false for DXF/DWG linework and when there is no underlay", () => {
    expect(officialCanShowCreateStoreyContourFromPlan(null)).toBe(false);
    const dxf = officialImportedUnderlay({
      id: "u1",
      storeyId: "s1",
      assetId: "a1",
      assetKind: "dxf",
      dxfEntities: [{ type: "LINE", layer: "0", start: { x: 0, y: 0 }, end: { x: 1, y: 0 } } as never],
    });
    expect(officialHasParsedCadLinework(dxf)).toBe(true);
    expect(officialCanShowCreateStoreyContourFromPlan(dxf)).toBe(false);
  });
});

describe("officialRasterStoreyContourBlockedReason", () => {
  it("refuses an uncalibrated image or PDF and does not invent a scale", () => {
    const blocked = officialRasterStoreyContourBlockedReason(uncalibratedImage());
    expect(blocked?.reason).toBe("uncalibrated");
    expect(blocked?.status).toBe(UNCALIBRATED_STOREY_CONTOUR_FROM_PLAN_STATUS);
    const luma = filledRectLuma(200, 150, 20, 30, 160, 120);
    const result = officialStoreyContourFromLuma(uncalibratedImage(), luma, 200, 150);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe("uncalibrated");
      expect(result.status).toBe(UNCALIBRATED_STOREY_CONTOUR_FROM_PLAN_STATUS);
    }
  });

  it("does not block a calibrated image", () => {
    expect(officialRasterStoreyContourBlockedReason(calibratedImage())).toBeNull();
  });
});

describe("officialStoreyContourFromInkMask", () => {
  it("builds a valid official storey contour from a calibrated filled rectangle", () => {
    const underlay = calibratedImage({ metersPerUnit: 0.1, offsetX: 2, offsetY: 3, scaleCalibrated: true });
    const ink = inkRect(200, 150, 20, 30, 160, 120);
    const result = officialStoreyContourFromInkMask(underlay, ink, 200, 150);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const valid = officialValidateSimplePolygon(result.outline);
    expect(valid.ok).toBe(true);

    const xs = result.outline.map((p) => p.x);
    const ys = result.outline.map((p) => p.y);
    // Pixel (20,30)..(160,120) at 0.1 m/px, offset (2,3), y-up:
    // x: 2+2.0 .. 2+16.0; y: 3+(150-120)*0.1 .. 3+(150-30)*0.1 → 6 .. 15
    expect(Math.min(...xs)).toBeCloseTo(4.0, 0);
    expect(Math.max(...xs)).toBeCloseTo(18.0, 0);
    expect(Math.min(...ys)).toBeCloseTo(6.0, 0);
    expect(Math.max(...ys)).toBeCloseTo(15.0, 0);
    expect(STOREY_CONTOUR_FROM_PLAN_CREATED_STATUS).toMatch(/Storey contour created from the plan/);
  });

  it("maps flipped rasters with the official underlay formula", () => {
    const p = officialUnderlayPixelToWorldM(
      {
        offsetX: 0,
        offsetY: 0,
        sourceWidthPx: 10,
        sourceHeightPx: 10,
        metersPerUnit: 1,
        flipX: true,
        flipY: false,
      },
      0,
      0
    );
    expect(p).toEqual({ x: 10, y: 10 });
  });

  it("builds a valid contour from a hollow rectangular plan outline", () => {
    const underlay = calibratedImage({ metersPerUnit: 0.1, offsetX: 0, offsetY: 0, scaleCalibrated: true });
    const ink = new Uint8Array(200 * 150);
    const stroke = (x: number, y: number) => {
      if (x >= 0 && y >= 0 && x < 200 && y < 150) ink[y * 200 + x] = 1;
    };
    for (let x = 20; x <= 160; x++) {
      stroke(x, 30);
      stroke(x, 31);
      stroke(x, 119);
      stroke(x, 120);
    }
    for (let y = 30; y <= 120; y++) {
      stroke(20, y);
      stroke(21, y);
      stroke(159, y);
      stroke(160, y);
    }
    const result = officialStoreyContourFromInkMask(underlay, ink, 200, 150);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(officialValidateSimplePolygon(result.outline).ok).toBe(true);
    const xs = result.outline.map((p) => p.x);
    const ys = result.outline.map((p) => p.y);
    expect(Math.min(...xs)).toBeCloseTo(2.0, 0);
    expect(Math.max(...xs)).toBeCloseTo(16.0, 0);
    expect(Math.min(...ys)).toBeCloseTo(3.0, 0);
    expect(Math.max(...ys)).toBeCloseTo(12.0, 0);
  });

  it("fails clearly when the mask has no usable outline", () => {
    const underlay = calibratedImage({ metersPerUnit: 0.1, scaleCalibrated: true });
    const empty = new Uint8Array(200 * 150);
    const result = officialStoreyContourFromInkMask(underlay, empty, 200, 150);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe("no-outline");
      expect(result.status).toBe(STOREY_CONTOUR_FROM_PLAN_NO_OUTLINE_STATUS);
    }
  });

  it("does not create rooms — only returns a storey outline", () => {
    const underlay = calibratedImage({ metersPerUnit: 0.1, scaleCalibrated: true });
    const ink = inkRect(200, 150, 20, 30, 160, 120);
    const result = officialStoreyContourFromInkMask(underlay, ink, 200, 150);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect("rooms" in result).toBe(false);

    const scene = {
      version: 2,
      buildings: [{ id: "b1", name: "Building", storeyIds: ["s1"] }],
      storeys: [{ id: "s1", name: "GF", buildingId: "b1", elevationM: 0, heightM: 3, outline: null }],
      rooms: [],
      fixtures: [],
      underlays: [underlay],
      ui: { activeStoreyId: "s1", activeRoomId: null },
    } as unknown as ProjectSceneV2;
    const applied = officialSetStoreyOutline(scene, "s1", result.outline);
    expect(applied.ok).toBe(true);
    expect(applied.scene.rooms).toEqual([]);
    expect(applied.scene.storeys[0]?.outline?.length).toBeGreaterThanOrEqual(3);
  });
});

describe("officialInkMaskFromLuma", () => {
  it("treats a dark rectangle on a light field as ink", () => {
    const luma = filledRectLuma(80, 60, 10, 10, 50, 40);
    const ink = officialInkMaskFromLuma(luma, 80, 60);
    let inkCount = 0;
    for (let i = 0; i < ink.length; i++) if (ink[i]) inkCount++;
    expect(inkCount).toBeGreaterThan(800);
    expect(ink[0]).toBe(0);
    expect(ink[25 * 80 + 30]).toBe(1);
  });
});
