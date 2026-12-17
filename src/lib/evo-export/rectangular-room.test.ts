import { describe, expect, it } from "vitest";
import {
  chooseFixtureGrid,
  evaluateEvoAdminTrialScene,
  evoAdminTrialLimitMessage,
  isAxisAlignedRectangle,
} from "@/lib/evo-export/rectangular-room";
import type { ProjectSceneV2 } from "@luxsim/project-io";

function scene(partial: Partial<ProjectSceneV2> & Pick<ProjectSceneV2, "storeys" | "rooms" | "instances">): ProjectSceneV2 {
  return {
    version: 2,
    underlays: [],
    fixtureLibraryIds: [],
    ...partial,
  } as ProjectSceneV2;
}

describe("evo admin trial rectangular room", () => {
  it("accepts an axis-aligned rectangle", () => {
    const rect = isAxisAlignedRectangle([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 6 },
      { x: 0, y: 6 },
    ]);
    expect(rect.ok).toBe(true);
    expect(rect.lengthM).toBe(10);
    expect(rect.widthM).toBe(6);
  });

  it("rejects a non-rectangle", () => {
    const rect = isAxisAlignedRectangle([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 8, y: 6 },
      { x: 0, y: 6 },
    ]);
    expect(rect.ok).toBe(false);
    expect(rect.reason).toBe("not_axis_aligned");
  });

  it("chooses a grid near the room aspect", () => {
    expect(chooseFixtureGrid(6, 12, 6)).toEqual({ nx: 3, ny: 2 });
  });

  it("rejects multi-room projects with a bilingual message", () => {
    const result = evaluateEvoAdminTrialScene(
      scene({
        storeys: [{ id: "s1", name: "L1", elevationM: 0, heightM: 3 }],
        rooms: [
          {
            id: "r1",
            storeyId: "s1",
            name: "A",
            polygon: [
              { x: 0, y: 0 },
              { x: 5, y: 0 },
              { x: 5, y: 4 },
              { x: 0, y: 4 },
            ],
            heightM: 3,
            workplaneHeightM: 0.8,
            reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
            calc: { gridSpacing: 0.5, interreflection: true, bounces: 3, computeUgr: false },
          },
          {
            id: "r2",
            storeyId: "s1",
            name: "B",
            polygon: [
              { x: 6, y: 0 },
              { x: 10, y: 0 },
              { x: 10, y: 4 },
              { x: 6, y: 4 },
            ],
            heightM: 3,
            workplaneHeightM: 0.8,
            reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
            calc: { gridSpacing: 0.5, interreflection: true, bounces: 3, computeUgr: false },
          },
        ],
        instances: [],
      })
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(evoAdminTrialLimitMessage(result.reason)).toMatch(/rectangular room/);
      expect(evoAdminTrialLimitMessage(result.reason)).toMatch(/矩形/);
    }
  });
});
