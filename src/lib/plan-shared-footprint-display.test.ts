import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import { rectPolygon } from "@luxsim/project-io";
import {
  officialPlanIsoluxPaintOrder,
  officialPlanPolygonsShareFootprint,
  officialPlanRoomFillPaintOrder,
  officialPlanSurfaceOutlineVisibleRoomIds,
} from "@/lib/plan-shared-footprint-display";

describe("officialPlanPolygonsShareFootprint", () => {
  it("detects identical and overlapping footprints, not distant rooms", () => {
    const a = rectPolygon(0, 0, 6, 5);
    const b = rectPolygon(0, 0, 6, 5);
    const c = rectPolygon(10, 10, 4, 4);
    const d = rectPolygon(3, 2, 6, 5); // overlaps a
    expect(officialPlanPolygonsShareFootprint(a, b)).toBe(true);
    expect(officialPlanPolygonsShareFootprint(a, c)).toBe(false);
    expect(officialPlanPolygonsShareFootprint(a, d)).toBe(true);
  });
});

describe("officialPlanSurfaceOutlineVisibleRoomIds", () => {
  it("shows active room outlines and hides other rooms that share its footprint", () => {
    const rooms = [
      { id: "r1", polygon: rectPolygon(0, 0, 6, 5) },
      { id: "r2", polygon: rectPolygon(0, 0, 6, 5) },
      { id: "r3", polygon: rectPolygon(20, 0, 4, 4) },
    ];
    const withActive = officialPlanSurfaceOutlineVisibleRoomIds({
      rooms,
      activeRoomId: "r2",
    });
    expect(withActive.has("r2")).toBe(true);
    expect(withActive.has("r1")).toBe(false);
    expect(withActive.has("r3")).toBe(true);

    const noActive = officialPlanSurfaceOutlineVisibleRoomIds({
      rooms,
      activeRoomId: null,
    });
    expect(noActive.has("r1")).toBe(true);
    expect(noActive.has("r2")).toBe(false);
    expect(noActive.has("r3")).toBe(true);
  });
});

describe("officialPlanIsoluxPaintOrder / room fills", () => {
  it("paints the active room last so shared-footprint false colour reads on top", () => {
    const entries = [
      { roomId: "a", n: 1 },
      { roomId: "b", n: 2 },
      { roomId: "c", n: 3 },
    ];
    expect(officialPlanIsoluxPaintOrder(entries, "b").map((e) => e.roomId)).toEqual([
      "a",
      "c",
      "b",
    ]);
    expect(
      officialPlanRoomFillPaintOrder(
        [
          { id: "a" },
          { id: "b" },
          { id: "c" },
        ],
        "a"
      ).map((r) => r.id)
    ).toEqual(["b", "c", "a"]);
  });
});

describe("Top view and static plan clip wiring", () => {
  it("clips false colour to room polygons and filters surface outlines by footprint rule", () => {
    const raster = readFileSync(
      path.join(process.cwd(), "src/lib/plan-static-raster.ts"),
      "utf8"
    );
    const top = readFileSync(
      path.join(process.cwd(), "src/components/editor/TopView2D.tsx"),
      "utf8"
    );
    const guide = readFileSync(path.join(process.cwd(), "docs/USER_GUIDE.md"), "utf8");
    expect(raster).toContain("clipCtxToWorldPolygon");
    expect(raster).toContain("clipPolygon");
    expect(top).toContain("officialPlanSurfaceOutlineVisibleRoomIds");
    expect(top).toContain("clipPolygon: room.polygon");
    expect(top).toContain("officialPlanIsoluxPaintOrder");
    expect(top).toContain("surfaceOutlineRoomIds.has");
    expect(guide).toMatch(/share or overlap a plan footprint|共用或重疊平面輪廓/);
  });
});
