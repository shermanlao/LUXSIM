import { describe, expect, it } from "vitest";
import { defaultSceneV2 } from "./migrate";
import { rectPolygon, roomAreaM2 } from "./geometry";
import {
  officialApplyFromPlanGeometry,
  officialBuildFromPlanGeometry,
} from "./official-build-from-plan";
import type { DxfEntity } from "./types";

function closedWall(points: { x: number; y: number }[]): DxfEntity {
  return { type: "LWPOLYLINE", closed: true, layer: "WALL", points };
}

describe("Create rooms keeps a saved storey contour", () => {
  const saved = rectPolygon(-1, -1, 40, 20); // (-1,-1)-(39,19) style
  const floor = rectPolygon(0, 0, 6, 4);
  const wallRoom = rectPolygon(30, 0, 3, 3);
  const entities: DxfEntity[] = [
    { ...closedWall(floor), layer: "FLOOR" },
    { ...closedWall(wallRoom), layer: "WALL" },
  ];

  it("with replaceExistingOutline false keeps the saved outline and both rooms", () => {
    const geometry = officialBuildFromPlanGeometry(entities, saved, {
      replaceExistingOutline: false,
    });
    expect(geometry.outlineExisting).toBe(true);
    const scene = defaultSceneV2();
    scene.storeys[0]!.outline = saved.map((p) => ({ ...p }));
    scene.ui.activeStoreyId = scene.storeys[0]!.id;
    const applied = officialApplyFromPlanGeometry(scene, {
      outline: geometry.outline,
      rooms: geometry.rooms,
      heightM: 2.8,
      nextRoomId: () => "r" + Math.random(),
      keepExistingOutline: true,
    });
    expect(applied.outlineReplaced).toBe(false);
    expect(applied.outlineCreated).toBe(false);
    const outline = applied.scene.storeys[0]!.outline!;
    expect(outline[0]).toEqual(saved[0]);
    const areas = applied.scene.rooms.map((r) => Math.round(roomAreaM2(r))).sort((a, b) => b - a);
    expect(areas).toEqual([24, 9]);
  });

  it("dense-hex seating room is kept when the saved outline stays", () => {
    const denseOutline = rectPolygon(-2, -2, 20, 12);
    const closed = rectPolygon(0, 0, 5, 4);
    const seating = [
      { x: 8, y: 0 },
      { x: 12, y: 0 },
      { x: 12, y: 3 },
      { x: 8, y: 3 },
    ];
    const ents: DxfEntity[] = [
      { type: "LWPOLYLINE", closed: true, layer: "WALL", points: closed },
      { type: "LINE", layer: "WALL", points: [seating[0]!, seating[1]!] },
      { type: "LINE", layer: "WALL", points: [seating[1]!, seating[2]!] },
      { type: "LINE", layer: "WALL", points: [seating[2]!, seating[3]!] },
      { type: "LINE", layer: "WALL", points: [seating[3]!, seating[0]!] },
    ];
    const geometry = officialBuildFromPlanGeometry(ents, denseOutline, {
      replaceExistingOutline: false,
    });
    const scene = defaultSceneV2();
    scene.storeys[0]!.outline = denseOutline.map((p) => ({ ...p }));
    scene.ui.activeStoreyId = scene.storeys[0]!.id;
    const applied = officialApplyFromPlanGeometry(scene, {
      outline: geometry.outline,
      rooms: geometry.rooms,
      heightM: 2.8,
      nextRoomId: () => "r" + Math.random(),
      keepExistingOutline: true,
    });
    const areas = applied.scene.rooms.map((r) => Math.round(roomAreaM2(r))).sort((a, b) => b - a);
    expect(areas).toContain(20);
    expect(areas).toContain(12);
    expect(applied.outlineReplaced).toBe(false);
  });
});
