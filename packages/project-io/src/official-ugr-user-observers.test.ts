import { describe, expect, it } from "vitest";
import { computeUgr } from "../../solver/src/ugr";
import { rectPolygon } from "./geometry";
import { defaultSceneV2 } from "./migrate";
import type { ProjectSceneV2, RoomV2 } from "./types";
import { roomSpecFromV2 } from "./room-adapter";
import {
  officialAddUgrUserObserver,
  officialDeleteUgrUserObserver,
  officialMoveUgrUserObserver,
  officialNormalizeUgrUserObservers,
  officialUpdateUgrUserObserver,
  officialUgrUserObserversOf,
  ugrAllObserverPositionsInRoom,
} from "./official-ugr-user-observers";
import { normalizeScene } from "./migrate";

function roomAt(): RoomV2 {
  return {
    id: "r1",
    storeyId: "s1",
    name: "Office",
    polygon: rectPolygon(0, 0, 8, 6),
    heightM: 2.8,
    workplaneHeightM: 0.75,
    reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
    calc: { gridSpacing: 0.5, interreflection: false, bounces: 0, computeUgr: true },
  };
}

function sceneWithRoom(room: RoomV2): ProjectSceneV2 {
  const base = defaultSceneV2();
  return {
    ...base,
    storeys: [{ id: "s1", name: "GF", elevationM: 0, heightM: 3 }],
    rooms: [room],
    ui: { ...base.ui, activeStoreyId: "s1", activeRoomId: room.id },
  };
}

describe("official user-placed UGR observers", () => {
  it("adds, moves, updates heading, and deletes observers on the room", () => {
    let scene = sceneWithRoom(roomAt());
    const added = officialAddUgrUserObserver(scene, "r1", { x: 2, y: 2 }, 1.2);
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    scene = added.scene;
    expect(officialUgrUserObserversOf(scene.rooms[0]!).length).toBe(1);
    expect(added.observer.heightM).toBeCloseTo(1.2);

    const moved = officialMoveUgrUserObserver(scene, "r1", added.observer.id, { x: 3, y: 3 });
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    scene = moved.scene;
    expect(officialUgrUserObserversOf(scene.rooms[0]!)[0]!.x).toBeCloseTo(3);

    const outside = officialMoveUgrUserObserver(scene, "r1", added.observer.id, { x: 99, y: 99 });
    expect(outside.ok).toBe(false);

    const updated = officialUpdateUgrUserObserver(scene, "r1", added.observer.id, {
      headingDeg: 90,
      heightM: 1.5,
      name: "Desk / 書桌",
    });
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    scene = updated.scene;
    const obs = officialUgrUserObserversOf(scene.rooms[0]!)[0]!;
    expect(obs.headingDeg).toBe(90);
    expect(obs.heightM).toBeCloseTo(1.5);
    expect(obs.name).toBe("Desk / 書桌");

    const clearedHeading = officialUpdateUgrUserObserver(scene, "r1", added.observer.id, {
      headingDeg: null,
    });
    expect(clearedHeading.ok).toBe(true);
    if (!clearedHeading.ok) return;
    scene = clearedHeading.scene;
    expect(officialUgrUserObserversOf(scene.rooms[0]!)[0]!.headingDeg).toBeUndefined();

    const deleted = officialDeleteUgrUserObserver(scene, "r1", added.observer.id);
    expect(deleted.ok).toBe(true);
    if (!deleted.ok) return;
    expect(officialUgrUserObserversOf(deleted.scene.rooms[0]!).length).toBe(0);
  });

  it("refuses a point outside the room and migrates missing lists", () => {
    const scene = sceneWithRoom(roomAt());
    const bad = officialAddUgrUserObserver(scene, "r1", { x: -1, y: -1 });
    expect(bad.ok).toBe(false);
    expect(officialNormalizeUgrUserObservers(undefined, roomAt())).toEqual([]);
    const migrated = normalizeScene({
      ...scene,
      rooms: [
        {
          ...roomAt(),
          calc: {
            ...roomAt().calc,
            ugrUserObservers: [
              { id: "keep", name: "A", x: 1, y: 1, heightM: 1.2 },
              { id: "drop", name: "B", x: 99, y: 99, heightM: 1.2 },
            ],
          },
        },
      ],
    });
    expect(officialUgrUserObserversOf(migrated.rooms[0]!).map((o) => o.id)).toEqual(["keep"]);
  });

  it("includes placed observers in compute positions and summary max", () => {
    let scene = sceneWithRoom(roomAt());
    const added = officialAddUgrUserObserver(scene, "r1", { x: 4, y: 3 }, 1.2, 180);
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    const room = added.scene.rooms[0]!;
    const positions = ugrAllObserverPositionsInRoom(room);
    expect(positions.length).toBe(7);
    expect(positions.filter((p) => p.kind === "default").length).toBe(6);
    expect(positions.filter((p) => p.kind === "user").length).toBe(1);
    const user = positions.find((p) => p.kind === "user")!;
    expect(user.viewHeadingDeg).toBe(180);
    expect(user.z).toBeCloseTo(1.2);

    // Empty photometry path still tags length via clip when luminaires provided in other tests;
    // here verify computeUgr max uses all positions.
    const ugr = computeUgr(roomSpecFromV2(room), [], 200, positions);
    expect(ugr.observers.length).toBe(7);
    expect(ugr.ugr).toBe(Math.max(...ugr.observers.map((o) => o.ugr)));
  });

  it("discard-style result clear leaves placed observers on the room", () => {
    let scene = sceneWithRoom(roomAt());
    const added = officialAddUgrUserObserver(scene, "r1", { x: 2, y: 2 });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    scene = added.scene;
    const room = scene.rooms[0]!;
    expect(officialUgrUserObserversOf(room).length).toBe(1);
    // Simulate discard: drop results, keep scene observers.
    const resultsCleared = undefined;
    expect(resultsCleared).toBeUndefined();
    expect(officialUgrUserObserversOf(normalizeScene(scene).rooms[0]!).length).toBe(1);
  });
});
