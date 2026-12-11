import { describe, expect, it } from "vitest";
import { defaultSceneV2, migrateSceneV1toV2, normalizeScene } from "./migrate";
import { rectPolygon } from "./geometry";
import type { OfficialDoor, ProjectSceneV2, SceneJson } from "./types";
import { officialAddWindowAt } from "./official-windows";
import {
  officialAddDoorAt,
  officialDeleteDoor,
  officialUpdateDoor,
  officialValidateDoor,
  officialDoorsOf,
  officialRebindDoorsOnHost,
  OFFICIAL_DEFAULT_DOOR_HEIGHT_M,
  OFFICIAL_DEFAULT_DOOR_THRESHOLD_M,
  OFFICIAL_DEFAULT_DOOR_WIDTH_M,
} from "./official-doors";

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
        calc: { gridSpacing: 0.5, interreflection: true, bounces: 2, computeUgr: true },
      },
    ],
    ui: { ...scene.ui, activeStoreyId: storeyId, activeRoomId: "room_a" },
  };
}

function addDoorAt(
  scene: ProjectSceneV2,
  point: { x: number; y: number },
  id = "door_1",
  dims?: { widthM?: number; heightM?: number; sillHeightM?: number }
) {
  return officialAddDoorAt(scene, {
    id,
    storeyId: scene.ui.activeStoreyId,
    point,
    maxDistanceM: 0.3,
    preferHostId: scene.ui.activeRoomId,
    ...dims,
  });
}

describe("official doors model", () => {
  it("migrates older projects without doors so they open empty", () => {
    const fresh = defaultSceneV2();
    expect(fresh.doors).toEqual([]);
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
    expect(migrateSceneV1toV2(v1).doors).toEqual([]);
    const missing = { ...roomScene() };
    delete (missing as { doors?: OfficialDoor[] }).doors;
    const normalized = normalizeScene(missing);
    expect(normalized.doors).toEqual([]);
    expect(normalized.windows).toEqual([]);
    expect(normalized.rooms[0]!.polygon.length).toBeGreaterThanOrEqual(3);
  });

  it("adds, edits, and deletes a door on a room wall", () => {
    const base = roomScene();
    const added = addDoorAt(base, { x: 3, y: 0 });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(added.door.hostKind).toBe("room");
    expect(added.door.hostId).toBe("room_a");
    expect(added.door.widthM).toBe(OFFICIAL_DEFAULT_DOOR_WIDTH_M);
    expect(added.door.heightM).toBe(OFFICIAL_DEFAULT_DOOR_HEIGHT_M);
    expect(added.door.sillHeightM).toBe(OFFICIAL_DEFAULT_DOOR_THRESHOLD_M);
    expect(added.scene.rooms[0]!.polygon).toEqual(base.rooms[0]!.polygon);
    expect(Object.keys(added.scene.rooms[0]!)).not.toContain("holes");

    const moved = officialUpdateDoor(added.scene, added.door.id, { offsetM: 4 });
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    expect(moved.door.offsetM).toBe(4);

    const sized = officialUpdateDoor(moved.scene, added.door.id, {
      widthM: 0.8,
      heightM: 2.0,
      sillHeightM: 0,
    });
    expect(sized.ok).toBe(true);

    const deleted = officialDeleteDoor(sized.ok ? sized.scene : moved.scene, added.door.id);
    expect(deleted.ok).toBe(true);
    expect(officialDoorsOf(deleted.scene)).toHaveLength(0);
  });

  it("can place a door on the official storey contour", () => {
    const storeyId = roomScene().storeys[0]!.id;
    const scene: ProjectSceneV2 = {
      ...defaultSceneV2(),
      storeys: [{ id: storeyId, name: "GF", elevationM: 0, heightM: 3, outline: rectPolygon(0, 0, 10, 8) }],
      rooms: [],
      ui: { ...defaultSceneV2().ui, activeStoreyId: storeyId, activeRoomId: null },
    };
    const added = officialAddDoorAt(scene, {
      id: "door_contour",
      storeyId,
      point: { x: 5, y: 0 },
      maxDistanceM: 0.3,
    });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(added.door.hostKind).toBe("storey");
    expect(added.door.hostId).toBe(storeyId);
  });

  it("refuses invalid placement and overlap with another door or a window", () => {
    const base = roomScene();
    const offWall = addDoorAt(base, { x: 3, y: 2 });
    expect(offWall.ok).toBe(false);
    if (!offWall.ok) expect(offWall.reason).toBe("wall");

    const onWall = addDoorAt(base, { x: 3, y: 0 });
    expect(onWall.ok).toBe(true);
    if (!onWall.ok) return;

    const tiny = officialUpdateDoor(onWall.scene, onWall.door.id, { widthM: 0.01 });
    expect(tiny.ok).toBe(false);
    if (!tiny.ok) expect(tiny.reason).toBe("size");

    const tooTall = officialUpdateDoor(onWall.scene, onWall.door.id, {
      sillHeightM: 1.0,
      heightM: 2.1,
    });
    expect(tooTall.ok).toBe(false);
    if (!tooTall.ok) expect(tooTall.reason).toBe("height");

    const tooWide = officialUpdateDoor(onWall.scene, onWall.door.id, { widthM: 7 });
    expect(tooWide.ok).toBe(false);
    if (!tooWide.ok) expect(tooWide.reason).toBe("fit");

    const overlapDoor = officialAddDoorAt(onWall.scene, {
      id: "door_2",
      storeyId: onWall.door.storeyId,
      point: { x: 3.1, y: 0 },
      maxDistanceM: 0.3,
    });
    expect(overlapDoor.ok).toBe(false);
    if (!overlapDoor.ok) expect(overlapDoor.reason).toBe("overlap");

    const withWindow = officialAddWindowAt(base, {
      id: "win_1",
      storeyId: base.ui.activeStoreyId,
      point: { x: 3, y: 0 },
      maxDistanceM: 0.3,
    });
    expect(withWindow.ok).toBe(true);
    if (!withWindow.ok) return;
    const overlapWindow = officialAddDoorAt(withWindow.scene, {
      id: "door_over_window",
      storeyId: base.ui.activeStoreyId,
      point: { x: 3.1, y: 0 },
      maxDistanceM: 0.3,
    });
    expect(overlapWindow.ok).toBe(false);
    if (!overlapWindow.ok) expect(overlapWindow.reason).toBe("overlap");

    const overlapFromWindow = officialAddWindowAt(onWall.scene, {
      id: "win_over_door",
      storeyId: onWall.door.storeyId,
      point: { x: 3.1, y: 0 },
      maxDistanceM: 0.3,
    });
    expect(overlapFromWindow.ok).toBe(false);
    if (!overlapFromWindow.ok) expect(overlapFromWindow.reason).toBe("overlap");
  });

  it("keeps official rooms as simple polygons without holes after door edits", () => {
    const added = addDoorAt(roomScene(), { x: 1.5, y: 0 });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    const room = added.scene.rooms[0]!;
    expect(room.polygon).toEqual(rectPolygon(0, 0, 6, 4));
    expect(Object.keys(room)).not.toContain("holes");
    expect(officialValidateDoor(added.scene, added.door)).toBeNull();
  });

  it("rebinds a door onto the edited wall", () => {
    const added = addDoorAt(roomScene(), { x: 3, y: 0 });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    const stretched = rectPolygon(0, 0, 8, 4);
    const rebound = officialRebindDoorsOnHost(
      { ...added.scene, rooms: added.scene.rooms.map((r) => (r.id === "room_a" ? { ...r, polygon: stretched } : r)) },
      { hostKind: "room", hostId: "room_a" },
      added.scene.rooms[0]!.polygon,
      stretched
    );
    const door = officialDoorsOf(rebound)[0]!;
    expect(door.offsetM).toBeCloseTo(3, 5);
    expect(door.widthM).toBe(OFFICIAL_DEFAULT_DOOR_WIDTH_M);
  });
});
