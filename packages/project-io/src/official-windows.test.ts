import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import { defaultSceneV2, migrateSceneV1toV2, normalizeScene } from "./migrate";
import { rectPolygon } from "./geometry";
import type { OfficialWindow, ProjectSceneV2, SceneJson } from "./types";
import {
  officialAddWindowAt,
  officialDeleteWindow,
  officialPickWallAt,
  officialRebindWindowsOnHost,
  officialUpdateWindow,
  officialValidateWindow,
  officialWindowsOf,
  OFFICIAL_DEFAULT_WINDOW_HEIGHT_M,
  OFFICIAL_DEFAULT_WINDOW_SILL_M,
  OFFICIAL_DEFAULT_WINDOW_WIDTH_M,
} from "./official-windows";

function roomScene(): ProjectSceneV2 {
  const scene = defaultSceneV2();
  const storeyId = scene.storeys[0]!.id;
  return {
    ...scene,
    rooms: [
      {
        id: "room_a",
        storeyId,
        name: "Room A",
        polygon: rectPolygon(0, 0, 6, 4),
        heightM: 2.8,
        workplaneHeightM: 0.75,
        reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
        calc: {
          gridSpacing: 0.5,
          interreflection: true,
          bounces: 2,
          computeUgr: true,
        },
      },
    ],
    ui: { ...scene.ui, activeStoreyId: storeyId, activeRoomId: "room_a" },
  };
}

function addAt(
  scene: ProjectSceneV2,
  point: { x: number; y: number },
  id = "win_1",
  dims?: { widthM?: number; heightM?: number; sillHeightM?: number }
) {
  return officialAddWindowAt(scene, {
    id,
    storeyId: scene.ui.activeStoreyId,
    point,
    maxDistanceM: 0.3,
    preferHostId: scene.ui.activeRoomId,
    ...dims,
  });
}

describe("official windows model", () => {
  it("migrates older projects without windows so they open empty", () => {
    const fresh = defaultSceneV2();
    expect(fresh.windows).toEqual([]);
    const v1: SceneJson = {
      version: 1,
      room: {
        width: 8,
        depth: 6,
        height: 2.8,
        reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
        workplaneHeight: 0.75,
      },
      gridSpacing: 0.5,
      luminaires: [],
      calcOptions: { interreflection: true, bounces: 2, computeUgr: true },
    };
    const upgraded = migrateSceneV1toV2(v1);
    expect(upgraded.windows).toEqual([]);
    const missing = { ...roomScene() };
    delete (missing as { windows?: OfficialWindow[] }).windows;
    const normalized = normalizeScene(missing);
    expect(normalized.windows).toEqual([]);
    expect(normalized.rooms[0]!.polygon.length).toBeGreaterThanOrEqual(3);
  });

  it("adds, edits, and deletes a window on a room wall", () => {
    const base = roomScene();
    const added = addAt(base, { x: 3, y: 0 });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(added.window.hostKind).toBe("room");
    expect(added.window.hostId).toBe("room_a");
    expect(added.window.widthM).toBe(OFFICIAL_DEFAULT_WINDOW_WIDTH_M);
    expect(added.window.heightM).toBe(OFFICIAL_DEFAULT_WINDOW_HEIGHT_M);
    expect(added.window.sillHeightM).toBe(OFFICIAL_DEFAULT_WINDOW_SILL_M);
    expect(base.rooms[0]!.polygon).toEqual(roomScene().rooms[0]!.polygon);
    expect(added.scene.rooms[0]!.polygon).toEqual(base.rooms[0]!.polygon);
    expect("holes" in (added.scene.rooms[0] as object)).toBe(false);

    const moved = officialUpdateWindow(added.scene, added.window.id, { offsetM: 4 });
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    expect(moved.window.offsetM).toBe(4);
    expect(moved.scene.rooms[0]!.polygon).toEqual(base.rooms[0]!.polygon);

    const sized = officialUpdateWindow(moved.scene, added.window.id, {
      widthM: 1.0,
      heightM: 1.2,
      sillHeightM: 1.0,
    });
    expect(sized.ok).toBe(true);

    const deleted = officialDeleteWindow(sized.ok ? sized.scene : moved.scene, added.window.id);
    expect(deleted.ok).toBe(true);
    expect(officialWindowsOf(deleted.scene)).toHaveLength(0);
  });

  it("can place a window on the official storey contour", () => {
    const storeyId = roomScene().storeys[0]!.id;
    const scene: ProjectSceneV2 = {
      ...defaultSceneV2(),
      storeys: [{ id: storeyId, name: "GF", elevationM: 0, heightM: 3, outline: rectPolygon(0, 0, 10, 8) }],
      rooms: [],
      ui: { ...defaultSceneV2().ui, activeStoreyId: storeyId, activeRoomId: null },
    };
    const added = officialAddWindowAt(scene, {
      id: "win_contour",
      storeyId,
      point: { x: 5, y: 0 },
      maxDistanceM: 0.3,
    });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(added.window.hostKind).toBe("storey");
    expect(added.window.hostId).toBe(storeyId);
  });

  it("refuses a placement that is not on a wall, an invalid size, a poor fit, or an overlap", () => {
    const base = roomScene();
    const offWall = addAt(base, { x: 3, y: 2 });
    expect(offWall.ok).toBe(false);
    if (!offWall.ok) expect(offWall.reason).toBe("wall");

    const onWall = addAt(base, { x: 3, y: 0 });
    expect(onWall.ok).toBe(true);
    if (!onWall.ok) return;

    const tiny = officialUpdateWindow(onWall.scene, onWall.window.id, { widthM: 0.01 });
    expect(tiny.ok).toBe(false);
    if (!tiny.ok) expect(tiny.reason).toBe("size");

    const tooTall = officialUpdateWindow(onWall.scene, onWall.window.id, {
      sillHeightM: 2.0,
      heightM: 1.5,
    });
    expect(tooTall.ok).toBe(false);
    if (!tooTall.ok) expect(tooTall.reason).toBe("height");

    const tooWide = officialUpdateWindow(onWall.scene, onWall.window.id, { widthM: 7 });
    expect(tooWide.ok).toBe(false);
    if (!tooWide.ok) expect(tooWide.reason).toBe("fit");

    const overlap = officialAddWindowAt(onWall.scene, {
      id: "win_2",
      storeyId: onWall.window.storeyId,
      point: { x: 3.1, y: 0 },
      maxDistanceM: 0.3,
    });
    expect(overlap.ok).toBe(false);
    if (!overlap.ok) expect(overlap.reason).toBe("overlap");
  });

  it("keeps official rooms as simple polygons without holes after window edits", () => {
    const added = addAt(roomScene(), { x: 1.5, y: 0 });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    const room = added.scene.rooms[0]!;
    expect(Array.isArray(room.polygon)).toBe(true);
    expect(room.polygon).toEqual(rectPolygon(0, 0, 6, 4));
    expect(Object.keys(room)).not.toContain("holes");
    expect(officialValidateWindow(added.scene, added.window)).toBeNull();
  });

  it("rebinds a window onto the edited wall and does not invent a door object", () => {
    const added = addAt(roomScene(), { x: 3, y: 0 });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    const stretched = rectPolygon(0, 0, 8, 4);
    const rebound = officialRebindWindowsOnHost(
      { ...added.scene, rooms: added.scene.rooms.map((r) => (r.id === "room_a" ? { ...r, polygon: stretched } : r)) },
      { hostKind: "room", hostId: "room_a" },
      added.scene.rooms[0]!.polygon,
      stretched
    );
    const window = officialWindowsOf(rebound)[0]!;
    expect(window.offsetM).toBeCloseTo(3, 5);
    expect(window.widthM).toBe(OFFICIAL_DEFAULT_WINDOW_WIDTH_M);

    const pickScene = roomScene();
    expect(officialPickWallAt(pickScene, pickScene.ui.activeStoreyId, { x: 0, y: 2 }, 0.3)?.hostKind).toBe(
      "room"
    );

    const types = readFileSync(path.join(process.cwd(), "packages/project-io/src/types.ts"), "utf8");
    expect(types).toContain("export interface OfficialWindow");
    expect(types).toContain("Not a door object");
    expect(types).not.toMatch(/export interface OfficialDoor/);
    expect(types).not.toMatch(/\bdoors\s*\?:/);
    const moduleSrc = readFileSync(path.join(process.cwd(), "packages/project-io/src/official-windows.ts"), "utf8");
    expect(moduleSrc).not.toMatch(/\bdoors\s*:/);
    expect(moduleSrc).not.toMatch(/export interface OfficialDoor/);
  });
});
