import { readFileSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { parseIes } from "../../photometry/src/index";
import { rectPolygon } from "./geometry";
import { defaultSceneV2 } from "./migrate";
import { officialNewRoom } from "./new-room-defaults";
import {
  officialAddTiltedCalcSurface,
  officialClampTiltedCalcSurfaceHeightM,
  officialClampTiltedCalcSurfaceTiltDeg,
  officialDeleteTiltedCalcSurface,
  officialNormalizeTiltedCalcSurfaceHeadingDeg,
  officialRenameTiltedCalcSurface,
  officialSetTiltedCalcSurfacePlane,
  officialTiltedCalcSurfaceLiesInRoom,
  officialTiltedCalcSurfaceNormal,
  officialTiltedCalcSurfacesForRoom,
  officialValidateTiltedCalcSurface,
  TILTED_CALC_SURFACE_REFUSE_AREA_STATUS,
  TILTED_CALC_SURFACE_REFUSE_CROSS_STATUS,
  TILTED_CALC_SURFACE_REFUSE_NO_ROOM_STATUS,
  TILTED_CALC_SURFACE_REFUSE_OUTSIDE_STATUS,
  TILTED_CALC_SURFACE_REFUSE_VOLUME_STATUS,
} from "./official-tilted-calc-surfaces";
import { officialAddCalcSurface } from "./official-calc-surfaces";
import { officialAddVerticalCalcSurface } from "./official-vertical-calc-surfaces";
import { calculateRoomTiltedCalcSurfaces } from "./tilted-calc-surface-calc";
import { calculateRoomCalcSurfaces } from "./calc-surface-calc";
import type { FixtureInstance, ProjectSceneV2, RoomV2 } from "./types";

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
    position: { x: 3, y: 2.5, z: 2.6 },
    rotationDeg: 0,
  };
}

describe("official tilted calc surface geometry and persistence", () => {
  it("adds a tilted surface with plane params and persists on the scene", () => {
    const room = roomRect();
    const scene = sceneWithRoom(room);
    const added = officialAddTiltedCalcSurface(scene, {
      id: "t1",
      roomId: room.id,
      polygon: rectPolygon(1, 1, 2, 1.5),
      heightM: 1.0,
      tiltDeg: 20,
      headingDeg: 90,
    });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(added.surface.name).toMatch(/Tilted calculation surface 1/);
    expect(added.surface.name).toMatch(/傾斜計算面 1/);
    expect(added.surface.heightM).toBe(1.0);
    expect(added.surface.tiltDeg).toBe(20);
    expect(added.surface.headingDeg).toBe(90);
    expect(officialTiltedCalcSurfacesForRoom(added.scene, room.id)).toHaveLength(1);
    expect(officialValidateTiltedCalcSurface(added.scene, added.surface)).toBeNull();
  });

  it("refuses no room, self-crossing, area, outside, and volume violations", () => {
    const room = roomRect();
    const scene = sceneWithRoom(room);
    const noRoom = officialAddTiltedCalcSurface(scene, {
      id: "x",
      roomId: "missing",
      polygon: rectPolygon(1, 1, 2, 2),
    });
    expect(noRoom.ok).toBe(false);
    if (!noRoom.ok) expect(noRoom.status).toBe(TILTED_CALC_SURFACE_REFUSE_NO_ROOM_STATUS);

    const bow = [
      { x: 1, y: 1 },
      { x: 3, y: 3 },
      { x: 1, y: 3 },
      { x: 3, y: 1 },
    ];
    const cross = officialAddTiltedCalcSurface(scene, {
      id: "cx",
      roomId: room.id,
      polygon: bow,
    });
    expect(cross.ok).toBe(false);
    if (!cross.ok) expect(cross.status).toBe(TILTED_CALC_SURFACE_REFUSE_CROSS_STATUS);

    const tiny = officialAddTiltedCalcSurface(scene, {
      id: "tiny",
      roomId: room.id,
      polygon: rectPolygon(1, 1, 0.05, 0.05),
    });
    expect(tiny.ok).toBe(false);
    if (!tiny.ok) expect(tiny.status).toBe(TILTED_CALC_SURFACE_REFUSE_AREA_STATUS);

    const outside = officialAddTiltedCalcSurface(scene, {
      id: "out",
      roomId: room.id,
      polygon: rectPolygon(5.5, 1, 2, 1),
    });
    expect(outside.ok).toBe(false);
    if (!outside.ok) expect(outside.status).toBe(TILTED_CALC_SURFACE_REFUSE_OUTSIDE_STATUS);

    // Large tilt on a wide polygon near floor/ceiling leaves the volume.
    const volume = officialAddTiltedCalcSurface(scene, {
      id: "vol",
      roomId: room.id,
      polygon: rectPolygon(0.5, 0.5, 5, 4),
      heightM: 0.2,
      tiltDeg: 60,
      headingDeg: 0,
    });
    expect(volume.ok).toBe(false);
    if (!volume.ok) expect(volume.status).toBe(TILTED_CALC_SURFACE_REFUSE_VOLUME_STATUS);
  });

  it("clamps height/tilt, normalises heading, treats edge as inside, rename/delete", () => {
    expect(officialClampTiltedCalcSurfaceHeightM(-1, 2.8)).toBe(0);
    expect(officialClampTiltedCalcSurfaceHeightM(9, 2.8)).toBe(2.8);
    expect(officialClampTiltedCalcSurfaceTiltDeg(120)).toBe(89);
    expect(officialNormalizeTiltedCalcSurfaceHeadingDeg(-90)).toBe(270);
    const room = roomRect();
    expect(officialTiltedCalcSurfaceLiesInRoom(rectPolygon(0, 0, 2, 2), room)).toBe(true);
    let scene = sceneWithRoom(room);
    const added = officialAddTiltedCalcSurface(scene, {
      id: "t2",
      roomId: room.id,
      polygon: rectPolygon(1, 1, 2, 2),
      heightM: 1.2,
      tiltDeg: 15,
      headingDeg: 0,
    });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    scene = added.scene;
    const plane = officialSetTiltedCalcSurfacePlane(scene, "t2", { tiltDeg: 25, headingDeg: 45 });
    expect(plane.ok).toBe(true);
    if (!plane.ok) return;
    expect(plane.surface.tiltDeg).toBe(25);
    expect(plane.surface.headingDeg).toBe(45);
    const renamed = officialRenameTiltedCalcSurface(plane.scene, "t2", "Ramp");
    expect(renamed.ok).toBe(true);
    if (!renamed.ok) return;
    expect(renamed.surface.name).toBe("Ramp");
    const deleted = officialDeleteTiltedCalcSurface(renamed.scene, "t2");
    expect(deleted.ok).toBe(true);
    if (!deleted.ok) return;
    expect(officialTiltedCalcSurfacesForRoom(deleted.scene, room.id)).toHaveLength(0);
  });
});

describe("tilted calc surface illuminance uses plane normal", () => {
  it("tilted normal differs from horizontal-only (+Z) and existing surfaces still work", async () => {
    const room = roomRect();
    const scene = sceneWithRoom(room);
    const poly = rectPolygon(1.5, 1.5, 2, 2);
    const tilted = officialAddTiltedCalcSurface(scene, {
      id: "t3",
      roomId: room.id,
      polygon: poly,
      heightM: 0.8,
      tiltDeg: 30,
      headingDeg: 0,
    });
    expect(tilted.ok).toBe(true);
    if (!tilted.ok) return;
    const horiz = officialAddCalcSurface(tilted.scene, {
      id: "h1",
      roomId: room.id,
      polygon: poly,
      heightM: 0.8,
    });
    expect(horiz.ok).toBe(true);
    if (!horiz.ok) return;
    const vert = officialAddVerticalCalcSurface(horiz.scene, {
      id: "v1",
      roomId: room.id,
      polyline: [
        { x: 1, y: 1 },
        { x: 1, y: 4 },
      ],
      bottomM: 0,
      topM: 2.5,
    });
    expect(vert.ok).toBe(true);
    if (!vert.ok) return;

    const n = officialTiltedCalcSurfaceNormal(30, 0);
    expect(n.z).toBeGreaterThan(0.8);
    expect(Math.abs(n.y)).toBeGreaterThan(0.4);
    expect(Math.abs(n.x)).toBeLessThan(1e-9);

    const inst = [fixture(room.id)];
    const photometry = { lum1: ies };
    const tiltedResults = calculateRoomTiltedCalcSurfaces({
      room,
      surfaces: [tilted.surface],
      instances: inst,
      photometry,
    });
    expect(tiltedResults.length).toBe(1);
    const tr = tiltedResults[0]!;
    expect(tr.normal.z).toBeCloseTo(n.z, 5);
    expect(tr.normal.y).toBeCloseTo(n.y, 5);
    expect(tr.summary.eave).toBeGreaterThan(0);

    const horizResults = await calculateRoomCalcSurfaces({
      room,
      surfaces: [horiz.surface],
      instances: inst,
      photometry,
    });
    expect(horizResults.length).toBe(1);
    expect(horizResults[0]!.normal).toEqual({ x: 0, y: 0, z: 1 });
    // A horizontal-only calc at the same height would use +Z; tilted mean differs.
    expect(Math.abs(tr.summary.eave - horizResults[0]!.summary.eave)).toBeGreaterThan(0.5);
  });
});
