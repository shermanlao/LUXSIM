import { describe, expect, it } from "vitest";
import { rectPolygon } from "@luxsim/project-io";
import { createPolygonWallGeometry, createWindowGlassGeometries } from "@/lib/scene-3d-model";

describe("official 3D window openings", () => {
  it("cuts a wall opening and adds a glass pane without inventing a second 3D engine", () => {
    const polygon = rectPolygon(0, 0, 6, 4);
    const solid = createPolygonWallGeometry(polygon, 0, 2.8);
    const opened = createPolygonWallGeometry(polygon, 0, 2.8, [
      { wallIndex: 0, offsetM: 3, widthM: 1.2, sillHeightM: 0.9, heightM: 1.5 },
    ]);
    expect(solid).toBeTruthy();
    expect(opened).toBeTruthy();
    const solidCount = solid!.getAttribute("position")!.count;
    const openedCount = opened!.getAttribute("position")!.count;
    expect(openedCount).toBeGreaterThan(solidCount);

    const glass = createWindowGlassGeometries(polygon, 0, 2.8, [
      { wallIndex: 0, offsetM: 3, widthM: 1.2, sillHeightM: 0.9, heightM: 1.5 },
    ]);
    expect(glass).toHaveLength(1);
    expect(glass[0]!.getAttribute("position")!.count).toBeGreaterThanOrEqual(6);

    const unchanged = createPolygonWallGeometry(polygon, 0, 2.8);
    expect(unchanged!.getAttribute("position")!.count).toBe(solidCount);
  });
});
