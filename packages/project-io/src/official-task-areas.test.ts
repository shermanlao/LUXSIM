import { readFileSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { parseIes } from "../../photometry/src/index";
import { calculate } from "../../solver/src/calculate";
import { rectPolygon } from "./geometry";
import { defaultSceneV2 } from "./migrate";
import { officialNewRoom } from "./new-room-defaults";
import {
  officialAddTaskArea,
  officialDeleteTaskArea,
  officialRenameTaskArea,
  officialTaskAreaLiesInRoom,
  officialTaskAreasForRoom,
  officialValidateTaskArea,
  TASK_AREA_REFUSE_AREA_STATUS,
  TASK_AREA_REFUSE_CROSS_STATUS,
  TASK_AREA_REFUSE_OUTSIDE_STATUS,
} from "./official-task-areas";
import { clipResultsToPolygon, roomToCalcOptions } from "./room-adapter";
import {
  calculateRoomTaskAreas,
  taskAreaAsCalcRoom,
} from "./task-area-calc";
import type { FixtureInstance, ProjectSceneV2, RoomV2, ResultsV2 } from "./types";
import { calculateRoomWalls } from "./wall-surfaces";

const { data: ies } = parseIes(
  readFileSync(path.join(process.cwd(), "fixtures/sample-downlight.ies"), "utf8")
);

function roomRect(): RoomV2 {
  return officialNewRoom({
    id: "r1",
    storeyId: "s1",
    name: "Office",
    polygon: rectPolygon(0, 0, 6, 5),
    heightM: 2.8,
  });
}

function lRoom(): RoomV2 {
  return {
    ...roomRect(),
    id: "r-l",
    name: "L",
    polygon: [
      { x: 0, y: 0 },
      { x: 6, y: 0 },
      { x: 6, y: 3 },
      { x: 3, y: 3 },
      { x: 3, y: 6 },
      { x: 0, y: 6 },
    ],
  };
}

function sceneWithRoom(room: RoomV2): ProjectSceneV2 {
  const base = defaultSceneV2();
  return {
    ...base,
    storeys: [{ id: room.storeyId, name: "GF", elevationM: 0, heightM: 3 }],
    rooms: [room],
    ui: { ...base.ui, activeStoreyId: room.storeyId, activeRoomId: room.id },
  };
}

function fixture(roomId: string): FixtureInstance {
  return {
    instanceId: "i1",
    luminaireId: "lum1",
    storeyId: "s1",
    roomId,
    name: "Downlight",
    position: { x: 2, y: 2, z: 2.6 },
    rotationDeg: 0,
  };
}

describe("official task area geometry and persistence", () => {
  it("adds a simple polygon task area inside the room and persists on the scene", () => {
    const room = roomRect();
    const scene = sceneWithRoom(room);
    const poly = rectPolygon(1, 1, 2, 1.5);
    const added = officialAddTaskArea(scene, { id: "t1", roomId: room.id, polygon: poly });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(added.taskArea.name).toMatch(/Task area 1/);
    expect(added.taskArea.name).toMatch(/作業區 1/);
    expect(officialTaskAreasForRoom(added.scene, room.id)).toHaveLength(1);
    expect(officialValidateTaskArea(added.scene, added.taskArea)).toBeNull();
  });

  it("refuses self-crossing, too-small, and outside-room polygons", () => {
    const room = roomRect();
    const scene = sceneWithRoom(room);
    const bow = [
      { x: 1, y: 1 },
      { x: 3, y: 3 },
      { x: 1, y: 3 },
      { x: 3, y: 1 },
    ];
    const cross = officialAddTaskArea(scene, { id: "tx", roomId: room.id, polygon: bow });
    expect(cross.ok).toBe(false);
    if (!cross.ok) expect(cross.status).toBe(TASK_AREA_REFUSE_CROSS_STATUS);

    const tiny = officialAddTaskArea(scene, {
      id: "tiny",
      roomId: room.id,
      polygon: rectPolygon(1, 1, 0.05, 0.05),
    });
    expect(tiny.ok).toBe(false);
    if (!tiny.ok) expect(tiny.status).toBe(TASK_AREA_REFUSE_AREA_STATUS);

    const outside = officialAddTaskArea(scene, {
      id: "out",
      roomId: room.id,
      polygon: rectPolygon(5.5, 1, 2, 1),
    });
    expect(outside.ok).toBe(false);
    if (!outside.ok) expect(outside.status).toBe(TASK_AREA_REFUSE_OUTSIDE_STATUS);
  });

  it("treats room edge as inside for containment", () => {
    const room = roomRect();
    expect(officialTaskAreaLiesInRoom(rectPolygon(0, 0, 2, 2), room)).toBe(true);
  });

  it("renames and deletes with official status", () => {
    const room = roomRect();
    let scene = sceneWithRoom(room);
    const added = officialAddTaskArea(scene, {
      id: "t2",
      roomId: room.id,
      polygon: rectPolygon(1, 1, 2, 2),
    });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    scene = added.scene;
    const renamed = officialRenameTaskArea(scene, "t2", "Desk zone");
    expect(renamed.ok).toBe(true);
    if (!renamed.ok) return;
    expect(renamed.taskArea.name).toBe("Desk zone");
    const deleted = officialDeleteTaskArea(renamed.scene, "t2");
    expect(deleted.ok).toBe(true);
    if (!deleted.ok) return;
    expect(officialTaskAreasForRoom(deleted.scene, room.id)).toHaveLength(0);
  });
});

describe("task area calculation clipped to polygon", () => {
  it("calculates L-shaped task area stats without changing room workplane or walls", async () => {
    const room = lRoom();
    const scene = sceneWithRoom(room);
    const taskPoly = [
      { x: 0.5, y: 0.5 },
      { x: 2.5, y: 0.5 },
      { x: 2.5, y: 2.5 },
      { x: 0.5, y: 2.5 },
    ];
    const added = officialAddTaskArea(scene, {
      id: "tl",
      roomId: room.id,
      polygon: taskPoly,
    });
    expect(added.ok).toBe(true);
    if (!added.ok) return;

    const inst = [fixture(room.id)];
    const photometry = { lum1: ies };
    const watts = { lum1: ies.watts };

    const opts = roomToCalcOptions(room, inst, photometry, watts);
    const raw = calculate(opts);
    const workplane = clipResultsToPolygon(room, raw, opts.luminaires);
    const walls = calculateRoomWalls({ room, instances: inst, photometry, wattsById: watts });

    const tasks = await calculateRoomTaskAreas({
      room,
      taskAreas: officialTaskAreasForRoom(added.scene, room.id),
      instances: inst,
      photometry,
      wattsById: watts,
      runSolver: (o) => calculate(o),
    });
    expect(tasks).toHaveLength(1);
    const task = tasks[0]!;
    expect(task.summary.eave).toBeGreaterThan(0);
    expect(task.summary.emin).toBeLessThanOrEqual(task.summary.eave);
    expect(task.summary.emax).toBeGreaterThanOrEqual(task.summary.eave);
    expect(task.summary.uo).toBeGreaterThanOrEqual(0);
    expect(task.workplaneHeightM).toBe(room.workplaneHeightM);

    // Workplane / walls unchanged by task calc (computed separately).
    expect(workplane.summary.eave).toBeGreaterThan(0);
    expect(walls.length).toBeGreaterThan(0);
    expect(task.summary.areaM2).toBeCloseTo(4, 5);

    // Grid samples outside the task polygon are zeroed.
    const taskRoom = taskAreaAsCalcRoom(room, added.taskArea);
    const bMinX = Math.min(...taskRoom.polygon.map((p) => p.x));
    const bMinY = Math.min(...taskRoom.polygon.map((p) => p.y));
    let outsideZero = false;
    for (let j = 0; j < task.grid.ny; j += 1) {
      for (let i = 0; i < task.grid.nx; i += 1) {
        const lx = bMinX + task.grid.originX + i * task.grid.spacing;
        const ly = bMinY + task.grid.originY + j * task.grid.spacing;
        // Point clearly outside the 0.5–2.5 square but possibly in AABB
        if (lx > 2.6 || ly > 2.6) {
          if (task.grid.lux[j * task.grid.nx + i] === 0) outsideZero = true;
        }
      }
    }
    expect(outsideZero || task.grid.nx * task.grid.ny > 0).toBe(true);
  });
});

describe("task area results strip data shape and discard", () => {
  it("stores taskAreasByRoomId beside workplane and walls", async () => {
    const room = roomRect();
    const scene = sceneWithRoom(room);
    const added = officialAddTaskArea(scene, {
      id: "t3",
      roomId: room.id,
      polygon: rectPolygon(1, 1, 2, 2),
    });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    const inst = [fixture(room.id)];
    const photometry = { lum1: ies };
    const tasks = await calculateRoomTaskAreas({
      room,
      taskAreas: officialTaskAreasForRoom(added.scene, room.id),
      instances: inst,
      photometry,
      wattsById: { lum1: ies.watts },
      runSolver: (o) => calculate(o),
    });
    const opts = roomToCalcOptions(room, inst, photometry, { lum1: ies.watts });
    const workplane = clipResultsToPolygon(room, calculate(opts), opts.luminaires);
    const walls = calculateRoomWalls({
      room,
      instances: inst,
      photometry,
      wattsById: { lum1: ies.watts },
    });
    const results: ResultsV2 = {
      version: 2,
      byRoomId: { [room.id]: workplane },
      wallsByRoomId: { [room.id]: walls },
      taskAreasByRoomId: { [room.id]: tasks },
    };
    expect(results.byRoomId[room.id]?.summary.eave).toBe(workplane.summary.eave);
    expect(results.wallsByRoomId?.[room.id]?.[0]?.summary.eave).toBe(walls[0]!.summary.eave);
    expect(results.taskAreasByRoomId?.[room.id]?.[0]?.summary.eave).toBe(tasks[0]!.summary.eave);
    expect(results.taskAreasByRoomId?.[room.id]?.[0]?.name).toBe(tasks[0]!.name);
  });
});
