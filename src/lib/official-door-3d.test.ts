import { describe, expect, it } from "vitest";
import { rectPolygon } from "@luxsim/project-io";
import {
  createDoorLeafGeometries,
  createPolygonWallGeometry,
  createWindowGlassGeometries,
} from "@/lib/scene-3d-model";

describe("official 3D door openings", () => {
  it("cuts a wall opening and adds a door leaf without inventing a second 3D engine", () => {
    const polygon = rectPolygon(0, 0, 6, 4);
    const solid = createPolygonWallGeometry(polygon, 0, 2.8);
    const doorOpening = { wallIndex: 0, offsetM: 3, widthM: 0.9, sillHeightM: 0, heightM: 2.1 };
    const opened = createPolygonWallGeometry(polygon, 0, 2.8, [doorOpening]);
    expect(solid).toBeTruthy();
    expect(opened).toBeTruthy();
    const solidCount = solid!.getAttribute("position")!.count;
    const openedCount = opened!.getAttribute("position")!.count;
    expect(openedCount).toBeGreaterThan(solidCount);

    const leaves = createDoorLeafGeometries(polygon, 0, 2.8, [doorOpening]);
    expect(leaves).toHaveLength(1);
    expect(leaves[0]!.getAttribute("position")!.count).toBeGreaterThanOrEqual(6);

    const windowOpening = { wallIndex: 2, offsetM: 2, widthM: 1.2, sillHeightM: 0.9, heightM: 1.5 };
    const glass = createWindowGlassGeometries(polygon, 0, 2.8, [windowOpening]);
    expect(glass).toHaveLength(1);
    expect(createDoorLeafGeometries(polygon, 0, 2.8, [windowOpening])).toHaveLength(1);
    const withBoth = createPolygonWallGeometry(polygon, 0, 2.8, [doorOpening, windowOpening]);
    expect(withBoth!.getAttribute("position")!.count).toBeGreaterThan(openedCount);
  });
});
