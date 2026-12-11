import { readFileSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { parseIes } from "../../photometry/src/index";
import { calculate } from "../../solver/src/calculate";
import { calculateRoomCeiling } from "./ceiling-surfaces";
import { rectPolygon } from "./geometry";
import { defaultSceneV2 } from "./migrate";
import { officialNewRoom } from "./new-room-defaults";
import {
  officialAddCalcSurface,
  officialClampCalcSurfaceHeightM,
  officialDeleteCalcSurface,
  officialRenameCalcSurface,
  officialSetCalcSurfaceHeight,
  officialCalcSurfaceLiesInRoom,
  officialCalcSurfacesForRoom,
  officialValidateCalcSurface,
  CALC_SURFACE_REFUSE_AREA_STATUS,
  CALC_SURFACE_REFUSE_CROSS_STATUS,
  CALC_SURFACE_REFUSE_OUTSIDE_STATUS,
} from "./official-calc-surfaces";
import { officialAddTaskArea, officialTaskAreasForRoom } from "./official-task-areas";
import { clipResultsToPolygon, roomToCalcOptions } from "./room-adapter";
import { calculateRoomCalcSurfaces, calcSurfaceAsCalcRoom } from "./calc-surface-calc";
import { calculateRoomTaskAreas } from "./task-area-calc";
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

describe("official calc surface geometry and persistence", () => {
  it("adds a simple polygon surface with height and persists on the scene", () => {
    const room = roomRect();
    const scene = sceneWithRoom(room);
    const poly = rectPolygon(1, 1, 2, 1.5);
    const added = officialAddCalcSurface(scene, {
      id: "c1",
      roomId: room.id,
      polygon: poly,
      heightM: 1.2,
    });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(added.surface.name).toMatch(/Calculation surface 1/);
    expect(added.surface.name).toMatch(/計算面 1/);
    expect(added.surface.heightM).toBe(1.2);
    expect(officialCalcSurfacesForRoom(added.scene, room.id)).toHaveLength(1);
    expect(officialValidateCalcSurface(added.scene, added.surface)).toBeNull();
  });

  it("clamps height to [0, room.heightM] and refuses bad polygons", () => {
    const room = roomRect();
    expect(officialClampCalcSurfaceHeightM(-1, room.heightM)).toBe(0);
    expect(officialClampCalcSurfaceHeightM(9, room.heightM)).toBe(room.heightM);
    expect(officialClampCalcSurfaceHeightM(1.5, room.heightM)).toBe(1.5);

    const scene = sceneWithRoom(room);
    const bow = [
      { x: 1, y: 1 },
      { x: 3, y: 3 },
      { x: 1, y: 3 },
      { x: 3, y: 1 },
    ];
    const cross = officialAddCalcSurface(scene, { id: "cx", roomId: room.id, polygon: bow });
    expect(cross.ok).toBe(false);
    if (!cross.ok) expect(cross.status).toBe(CALC_SURFACE_REFUSE_CROSS_STATUS);

    const tiny = officialAddCalcSurface(scene, {
      id: "tiny",
      roomId: room.id,
      polygon: rectPolygon(1, 1, 0.05, 0.05),
    });
    expect(tiny.ok).toBe(false);
    if (!tiny.ok) expect(tiny.status).toBe(CALC_SURFACE_REFUSE_AREA_STATUS);

    const outside = officialAddCalcSurface(scene, {
      id: "out",
      roomId: room.id,
      polygon: rectPolygon(5.5, 1, 2, 1),
    });
    expect(outside.ok).toBe(false);
    if (!outside.ok) expect(outside.status).toBe(CALC_SURFACE_REFUSE_OUTSIDE_STATUS);
  });

  it("treats room edge as inside and clamps on set height", () => {
    const room = roomRect();
    expect(officialCalcSurfaceLiesInRoom(rectPolygon(0, 0, 2, 2), room)).toBe(true);
    let scene = sceneWithRoom(room);
    const added = officialAddCalcSurface(scene, {
      id: "c2",
      roomId: room.id,
      polygon: rectPolygon(1, 1, 2, 2),
      heightM: 0.8,
    });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    scene = added.scene;
    const high = officialSetCalcSurfaceHeight(scene, "c2", 99);
    expect(high.ok).toBe(true);
    if (!high.ok) return;
    expect(high.surface.heightM).toBe(room.heightM);
    const renamed = officialRenameCalcSurface(high.scene, "c2", "Shelf plane");
    expect(renamed.ok).toBe(true);
    if (!renamed.ok) return;
    expect(renamed.surface.name).toBe("Shelf plane");
    const deleted = officialDeleteCalcSurface(renamed.scene, "c2");
    expect(deleted.ok).toBe(true);
    if (!deleted.ok) return;
    expect(officialCalcSurfacesForRoom(deleted.scene, room.id)).toHaveLength(0);
  });
});

describe("calc surface calculation clipped to polygon", () => {
  it("calculates at the surface height without changing workplane, walls, ceiling, or task areas", async () => {
    const room = roomRect();
    let scene = sceneWithRoom(room);
    const poly = rectPolygon(1, 1, 2, 2);
    const surfaceAdd = officialAddCalcSurface(scene, {
      id: "cs",
      roomId: room.id,
      polygon: poly,
      heightM: 1.5,
    });
    expect(surfaceAdd.ok).toBe(true);
    if (!surfaceAdd.ok) return;
    scene = surfaceAdd.scene;
    const taskAdd = officialAddTaskArea(scene, {
      id: "ta",
      roomId: room.id,
      polygon: poly,
    });
    expect(taskAdd.ok).toBe(true);
    if (!taskAdd.ok) return;
    scene = taskAdd.scene;

    const inst = [fixture(room.id)];
    const photometry = { lum1: ies };
    const watts = { lum1: ies.watts };

    const opts = roomToCalcOptions(room, inst, photometry, watts);
    const raw = calculate(opts);
    const workplane = clipResultsToPolygon(room, raw, opts.luminaires);
    const walls = calculateRoomWalls({ room, instances: inst, photometry, wattsById: watts });
    const ceiling = calculateRoomCeiling({
      room,
      instances: inst,
      photometry,
      wattsById: watts,
    });
    const tasks = await calculateRoomTaskAreas({
      room,
      taskAreas: officialTaskAreasForRoom(scene, room.id),
      instances: inst,
      photometry,
      wattsById: watts,
      runSolver: (o) => calculate(o),
    });
    const surfaces = await calculateRoomCalcSurfaces({
      room,
      surfaces: officialCalcSurfacesForRoom(scene, room.id),
      instances: inst,
      photometry,
      wattsById: watts,
      runSolver: (o) => calculate(o),
    });

    expect(surfaces).toHaveLength(1);
    const surface = surfaces[0]!;
    expect(surface.heightM).toBe(1.5);
    expect(surface.normal).toEqual({ x: 0, y: 0, z: 1 });
    expect(surface.summary.eave).toBeGreaterThan(0);
    expect(surface.summary.emin).toBeLessThanOrEqual(surface.summary.eave);
    expect(surface.summary.emax).toBeGreaterThanOrEqual(surface.summary.eave);
    expect(surface.grid.z).toBeCloseTo(1.5, 5);

    // Unchanged companions
    expect(workplane.summary.eave).toBeGreaterThan(0);
    expect(walls.length).toBeGreaterThan(0);
    expect(ceiling?.summary.eave).toBeGreaterThan(0);
    expect(tasks[0]!.workplaneHeightM).toBe(room.workplaneHeightM);
    expect(tasks[0]!.summary.eave).toBeGreaterThan(0);

    const surfaceRoom = calcSurfaceAsCalcRoom(room, surfaceAdd.surface);
    expect(surfaceRoom.workplaneHeightM).toBe(1.5);
  });
});

describe("calc surface results strip data shape", () => {
  it("stores calcSurfacesByRoomId beside workplane, walls, task areas, and ceiling", async () => {
    const room = roomRect();
    const scene = sceneWithRoom(room);
    const added = officialAddCalcSurface(scene, {
      id: "c3",
      roomId: room.id,
      polygon: rectPolygon(1, 1, 2, 2),
      heightM: 1.0,
    });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    const inst = [fixture(room.id)];
    const photometry = { lum1: ies };
    const watts = { lum1: ies.watts };
    const surfaces = await calculateRoomCalcSurfaces({
      room,
      surfaces: officialCalcSurfacesForRoom(added.scene, room.id),
      instances: inst,
      photometry,
      wattsById: watts,
      runSolver: (o) => calculate(o),
    });
    const opts = roomToCalcOptions(room, inst, photometry, watts);
    const workplane = clipResultsToPolygon(room, calculate(opts), opts.luminaires);
    const walls = calculateRoomWalls({ room, instances: inst, photometry, wattsById: watts });
    const ceiling = calculateRoomCeiling({
      room,
      instances: inst,
      photometry,
      wattsById: watts,
    });
    const results: ResultsV2 = {
      version: 2,
      byRoomId: { [room.id]: workplane },
      wallsByRoomId: { [room.id]: walls },
      calcSurfacesByRoomId: { [room.id]: surfaces },
      ...(ceiling ? { ceilingsByRoomId: { [room.id]: ceiling } } : {}),
    };
    expect(results.byRoomId[room.id]?.summary.eave).toBe(workplane.summary.eave);
    expect(results.wallsByRoomId?.[room.id]?.[0]?.summary.eave).toBe(walls[0]!.summary.eave);
    expect(results.calcSurfacesByRoomId?.[room.id]?.[0]?.summary.eave).toBe(
      surfaces[0]!.summary.eave
    );
    expect(results.calcSurfacesByRoomId?.[room.id]?.[0]?.heightM).toBe(1.0);
    if (ceiling) {
      expect(results.ceilingsByRoomId?.[room.id]?.summary.eave).toBe(ceiling.summary.eave);
    }
  });
});
