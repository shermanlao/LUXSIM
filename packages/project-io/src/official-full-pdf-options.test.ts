import { describe, expect, it } from "vitest";
import {
  defaultOfficialFullPdfSelection,
  filterSceneForOfficialReport,
  officialFullPdfNeedsAny3d,
  officialFullPdfNeedsFalseColorSnapshots,
} from "./official-full-pdf-options";
import type { ProjectSceneV2 } from "./types";

const scene: ProjectSceneV2 = {
  version: 2,
  storeys: [
    { id: "s1", name: "L1", elevationM: 0, heightM: 3 },
    { id: "s2", name: "L2", elevationM: 3.2, heightM: 3 },
  ],
  rooms: [
    {
      id: "r1",
      storeyId: "s1",
      name: "Office",
      polygon: [
        { x: 0, y: 0 },
        { x: 4, y: 0 },
        { x: 4, y: 4 },
        { x: 0, y: 4 },
      ],
      heightM: 2.8,
      workplaneHeightM: 0.75,
      reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
      calc: { gridSpacing: 0.5, interreflection: false, bounces: 0, computeUgr: false },
    },
    {
      id: "r2",
      storeyId: "s2",
      name: "Board",
      polygon: [
        { x: 5, y: 0 },
        { x: 8, y: 0 },
        { x: 8, y: 3 },
        { x: 5, y: 3 },
      ],
      heightM: 2.8,
      workplaneHeightM: 0.75,
      reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
      calc: { gridSpacing: 0.5, interreflection: false, bounces: 0, computeUgr: false },
    },
  ],
  underlays: [],
  fixtureLibraryIds: ["lum1"],
  instances: [
    {
      instanceId: "i1",
      luminaireId: "lum1",
      storeyId: "s1",
      roomId: "r1",
      name: "L1",
      position: { x: 1, y: 1, z: 2.4 },
      rotationDeg: 0,
    },
    {
      instanceId: "i2",
      luminaireId: "lum1",
      storeyId: "s2",
      roomId: "r2",
      name: "L2",
      position: { x: 6, y: 1, z: 2.4 },
      rotationDeg: 0,
    },
  ],
  ui: { activeStoreyId: "s1", activeRoomId: "r1", viewMode: "top", tool: "select" },
};

describe("official Full PDF selection", () => {
  it("defaults to every official section and all rooms", () => {
    const def = defaultOfficialFullPdfSelection();
    expect(def.roomIds).toBeNull();
    expect(def.sections).toContain("cover");
    expect(def.sections).toContain("luminaireSchedule");
    expect(def.sections).not.toContain("contents" as never);
  });

  it("omits unselected rooms from the filtered scene", () => {
    const filtered = filterSceneForOfficialReport(scene, ["r2"]);
    expect(filtered.rooms.map((room) => room.id)).toEqual(["r2"]);
    expect(filtered.storeys.map((storey) => storey.id)).toEqual(["s2"]);
    expect(filtered.instances.map((inst) => inst.instanceId)).toEqual(["i2"]);
  });

  it("skips 3D and false-colour work when those sections are off", () => {
    expect(officialFullPdfNeedsAny3d(["cover", "projectSummary"])).toBe(false);
    expect(officialFullPdfNeedsFalseColorSnapshots(["cover", "luminaireList"])).toBe(false);
    expect(officialFullPdfNeedsFalseColorSnapshots(["perRoomSummary"])).toBe(true);
  });
});
