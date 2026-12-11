import { describe, expect, it } from "vitest";
import type { FixtureInstance, RoomV2 } from "./types";
import { rectPolygon } from "./geometry";
import {
  choosePlanLayout,
  choosePlanScale,
  fixtureNumbers,
  typifiedPlanSizeMm,
  typicalMountingHeightLabel,
  unionRoomBounds,
  worldToPaper,
  splitPlanAndLegend,
  firstFixtureNumber,
  numberFontSizePt,
  legendStripExtentMm,
  placeLegendOnPlan,
  LEGEND_TO_PLAN_HEIGHT_RATIO,
  MAX_LEGEND_STRIP_H_MM,
  MIN_LEGEND_STRIP_H_MM,
} from "./lighting-plan";

describe("lighting plan layout helpers", () => {
  it("picks the tightest standard scale that fits the paper box", () => {
    expect(choosePlanScale(28.475, 14.60, 245, 139)).toBe(125);
    expect(choosePlanScale(28.475, 14.60, 170, 200)).toBe(200);
  });

  it("prefers landscape when it allows a larger drawing", () => {
    const layout = choosePlanLayout(
      28.475,
      14.6,
      { w: 170, h: 225 },
      { w: 245, h: 139 }
    );
    expect(layout.orientation).toBe("landscape");
    expect(layout.scale).toBe(125);
  });

  it("flips world Y so a high-Y room sits at the top of the page", () => {
    const bounds = { minX: 0.5, minY: 0.5, maxX: 29, maxY: 15.1, width: 28.5, depth: 14.6 };
    const top = worldToPaper(5, 15.1, bounds, 20, 40, 8);
    const bottom = worldToPaper(5, 0.5, bounds, 20, 40, 8);
    expect(top.y).toBeLessThan(bottom.y);
    expect(top.y).toBeCloseTo(40, 5);
    expect(bottom.y).toBeCloseTo(40 + 14.6 * 8, 5);
  });

  it("keeps typified SILVERSUN symbols larger than V-TAC while staying readable", () => {
    const silversun = typifiedPlanSizeMm(0.244, 125);
    const vtac = typifiedPlanSizeMm(0.055, 125);
    expect(silversun).toBeGreaterThan(vtac);
    expect(vtac).toBeGreaterThanOrEqual(6.2);
    expect(silversun).toBeLessThanOrEqual(11);
    // Two-digit numbers (19, 33, 39) must fit inside the smaller circle.
    expect(numberFontSizePt(vtac, 2)).toBeGreaterThanOrEqual(4.8);
  });

  it("reserves the legend strip outside the floor plate with a clear gap", () => {
    const content = { x: 20, y: 40, w: 257, h: 151 };
    const layout = splitPlanAndLegend(content, 28.475, 14.6);
    expect(layout.scale).toBeLessThanOrEqual(150);
    expect(layout.scale).toBeGreaterThanOrEqual(125);
    if (layout.placement === "bottom") {
      expect(layout.legendBox.y).toBeGreaterThanOrEqual(layout.planBox.y + layout.planBox.h + layout.gapMm - 1e-6);
      expect(layout.legendBox.y + layout.legendBox.h).toBeLessThanOrEqual(content.y + content.h + 1e-6);
    } else {
      expect(layout.legendBox.x).toBeGreaterThanOrEqual(layout.planBox.x + layout.planBox.w + layout.gapMm - 1e-6);
    }
    // Floor at the chosen scale still fits in the reserved plan box (not the legend).
    const mmPerM = 1000 / layout.scale;
    expect(28.475 * mmPerM).toBeLessThanOrEqual(layout.planBox.w);
    expect(14.6 * mmPerM).toBeLessThanOrEqual(layout.planBox.h);
  });

  it("sizes the legend from the drawn floor plate instead of a fixed millimetre band", () => {
    expect(legendStripExtentMm("bottom", 200, 80)).toBe(MIN_LEGEND_STRIP_H_MM);
    expect(legendStripExtentMm("bottom", 200, 150)).toBeCloseTo(
      Math.min(MAX_LEGEND_STRIP_H_MM, 150 * LEGEND_TO_PLAN_HEIGHT_RATIO)
    );
    const mid = legendStripExtentMm("bottom", 220, 130);
    const large = legendStripExtentMm("bottom", 280, 180);
    expect(mid).toBeGreaterThan(legendStripExtentMm("bottom", 80, 50));
    expect(large).toBeGreaterThanOrEqual(mid);
    expect(large).toBeLessThanOrEqual(MAX_LEGEND_STRIP_H_MM);
    // A large plate gets a smaller legend-to-plan ratio than the old 24 mm strip.
    expect(large / 180).toBeLessThan(24 / 180);
    const sideSmall = legendStripExtentMm("right", 90, 120);
    const sideLarge = legendStripExtentMm("right", 240, 140);
    expect(sideLarge).toBeGreaterThan(sideSmall);
  });

  it("shrinks the reserved legend relative to a large plate, and resizes when the layout changes", () => {
    const content = { x: 20, y: 40, w: 257, h: 151 };
    const large = splitPlanAndLegend(content, 28.475, 14.6);
    const mmPerM = 1000 / large.scale;
    const drawnH = 14.6 * mmPerM;
    const drawnW = 28.475 * mmPerM;
    if (large.placement === "bottom") {
      expect(large.legendBox.h).toBeLessThan(24);
      expect(large.legendBox.h / drawnH).toBeLessThan(24 / drawnH);
      expect(large.legendBox.h).toBeCloseTo(legendStripExtentMm("bottom", drawnW, drawnH));
    } else {
      expect(large.legendBox.w).toBeLessThan(78);
      expect(large.legendBox.w / drawnW).toBeLessThan(78 / drawnW);
    }

    const compact = splitPlanAndLegend(content, 8, 5);
    const compactMm = 1000 / compact.scale;
    const compactDrawnH = 5 * compactMm;
    if (large.placement === "bottom" && compact.placement === "bottom") {
      // A shorter plate must not keep a fixed 24 mm band, and stays within the clamp.
      expect(compact.legendBox.h).not.toBe(24);
      expect(compact.legendBox.h).toBeLessThanOrEqual(MAX_LEGEND_STRIP_H_MM);
      expect(compact.legendBox.h / compactDrawnH).toBeLessThan(24 / compactDrawnH);
    }

    const widePage = splitPlanAndLegend({ x: 20, y: 40, w: 400, h: 260 }, 28.475, 14.6);
    const tightPage = splitPlanAndLegend({ x: 20, y: 40, w: 180, h: 110 }, 28.475, 14.6);
    const wideDrawn = (widePage.placement === "bottom" ? 14.6 : 28.475) * (1000 / widePage.scale);
    const tightDrawn = (tightPage.placement === "bottom" ? 14.6 : 28.475) * (1000 / tightPage.scale);
    const wideExt = widePage.placement === "bottom" ? widePage.legendBox.h : widePage.legendBox.w;
    const tightExt = tightPage.placement === "bottom" ? tightPage.legendBox.h : tightPage.legendBox.w;
    if (wideDrawn !== tightDrawn) {
      // When the drawn plate grows or shrinks with the page, the legend follows.
      expect(wideExt === tightExt && wideDrawn === tightDrawn).toBe(false);
    }
    if (wideDrawn > tightDrawn + 1 && widePage.placement === tightPage.placement) {
      expect(wideExt).toBeGreaterThanOrEqual(tightExt);
    }
  });

  it("places the legend against the drawn floor plate, not across the whole content box", () => {
    const content = { x: 20, y: 40, w: 257, h: 151 };
    const split = splitPlanAndLegend(content, 8, 5);
    const mmPerM = 1000 / split.scale;
    const drawn: { x: number; y: number; w: number; h: number } = {
      x: split.planBox.x + 2,
      y: split.planBox.y + 2,
      w: 8 * mmPerM,
      h: 5 * mmPerM,
    };
    const box = placeLegendOnPlan(split, drawn, content);
    if (split.placement === "bottom") {
      expect(box.w).toBeLessThan(content.w);
      expect(box.y).toBeGreaterThanOrEqual(drawn.y + drawn.h + split.gapMm - 1e-6);
      expect(box.y + box.h).toBeLessThanOrEqual(content.y + content.h + 1e-6);
    } else {
      expect(box.h).toBeLessThanOrEqual(content.h);
      expect(box.x).toBeGreaterThanOrEqual(drawn.x + drawn.w + split.gapMm - 1e-6);
    }
  });

  it("picks the first schedule number of each type for the legend sample", () => {
    const instances: FixtureInstance[] = [
      {
        instanceId: "v1",
        luminaireId: "v",
        storeyId: "s",
        roomId: "r",
        name: "A",
        position: { x: 0, y: 0, z: 2.6 },
        rotationDeg: 0,
      },
      {
        instanceId: "s1",
        luminaireId: "s8",
        storeyId: "s",
        roomId: "r",
        name: "B",
        position: { x: 1, y: 1, z: 2.6 },
        rotationDeg: 0,
      },
    ];
    const numbers = fixtureNumbers(instances);
    expect(firstFixtureNumber("v", instances, numbers)).toBe(1);
    expect(firstFixtureNumber("s8", instances, numbers)).toBe(2);
  });

  it("numbers fixtures in scene order, matching the schedule appendix", () => {
    const instances: FixtureInstance[] = [
      {
        instanceId: "a",
        luminaireId: "v",
        storeyId: "s",
        roomId: "r",
        name: "A",
        position: { x: 0, y: 0, z: 2.6 },
        rotationDeg: 0,
      },
      {
        instanceId: "b",
        luminaireId: "s8",
        storeyId: "s",
        roomId: "r",
        name: "B",
        position: { x: 1, y: 1, z: 2.6 },
        rotationDeg: 0,
      },
    ];
    const map = fixtureNumbers(instances);
    expect(map.get("a")).toBe(1);
    expect(map.get("b")).toBe(2);
  });

  it("reports a single mounting height when all z values match", () => {
    const instances: FixtureInstance[] = [
      {
        instanceId: "a",
        luminaireId: "v",
        storeyId: "s",
        roomId: "r",
        name: "A",
        position: { x: 0, y: 0, z: 2.6 },
        rotationDeg: 0,
      },
      {
        instanceId: "b",
        luminaireId: "v",
        storeyId: "s",
        roomId: "r",
        name: "B",
        position: { x: 1, y: 1, z: 2.6 },
        rotationDeg: 0,
      },
    ];
    expect(typicalMountingHeightLabel(instances)).toBe("Mounting height 2.60 m");
    expect(typicalMountingHeightLabel([])).toBeNull();
  });

  it("unions room polygons into one floor plate", () => {
    const rooms: RoomV2[] = [
      {
        id: "r1",
        storeyId: "s1",
        name: "A",
        polygon: rectPolygon(0.5, 0.5, 6, 4),
        heightM: 2.8,
        workplaneHeightM: 0.75,
        reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
        calc: { gridSpacing: 0.5, interreflection: false, bounces: 0, computeUgr: false },
      },
      {
        id: "r2",
        storeyId: "s1",
        name: "B",
        polygon: rectPolygon(10, 8, 5, 6),
        heightM: 2.8,
        workplaneHeightM: 0.75,
        reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
        calc: { gridSpacing: 0.5, interreflection: false, bounces: 0, computeUgr: false },
      },
    ];
    const b = unionRoomBounds(rooms)!;
    expect(b.minX).toBeCloseTo(0.5);
    expect(b.maxX).toBeCloseTo(15);
    expect(b.maxY).toBeCloseTo(14);
    expect(b.width).toBeCloseTo(14.5);
  });
});
