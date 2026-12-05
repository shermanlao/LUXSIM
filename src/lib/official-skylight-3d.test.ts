import { describe, expect, it } from "vitest";
import { rectPolygon } from "@luxsim/project-io";
import {
  createCeilingGeometry,
  createSkylightGlassGeometries,
} from "@/lib/scene-3d-model";

describe("official 3D skylight openings", () => {
  it("cuts a ceiling opening and adds a glass pane without inventing a second 3D engine", () => {
    const room = {
      id: "room_a",
      storeyId: "s1",
      name: "A",
      polygon: rectPolygon(0, 0, 6, 4),
      heightM: 2.8,
      workplaneHeightM: 0.8,
      reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
      calc: { gridSpacing: 0.5, interreflection: true, bounces: 2, computeUgr: true },
    };
    const solid = createCeilingGeometry(room as never, 0);
    const opened = createCeilingGeometry(room as never, 0, [
      { minX: 2, minY: 1.2, maxX: 4, maxY: 2.4 },
    ]);
    expect(solid).toBeTruthy();
    expect(opened).toBeTruthy();
    const solidCount = solid!.getAttribute("position")!.count;
    const openedCount = opened!.getAttribute("position")!.count;
    expect(openedCount).toBeGreaterThan(solidCount);

    const glass = createSkylightGlassGeometries(
      [{ minX: 2, minY: 1.2, maxX: 4, maxY: 2.4 }],
      0,
      2.8
    );
    expect(glass).toHaveLength(1);
    expect(glass[0]!.getAttribute("position")!.count).toBeGreaterThanOrEqual(4);
  });
});
