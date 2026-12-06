import { readFileSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { parseIes } from "../../photometry/src/index";
import { rectPolygon } from "./geometry";
import { defaultSceneV2 } from "./migrate";
import { officialNewRoom } from "./new-room-defaults";
import {
  officialAddVerticalCalcSurface,
  officialClampVerticalCalcSurfaceBand,
  officialDeleteVerticalCalcSurface,
  officialOpenPolylineSelfIntersects,
  officialRenameVerticalCalcSurface,
  officialSetVerticalCalcSurfaceHeights,
  officialValidateVerticalCalcSurface,
  officialVerticalCalcSurfacesForRoom,
  VERTICAL_CALC_SURFACE_REFUSE_CROSS_STATUS,
  VERTICAL_CALC_SURFACE_REFUSE_LENGTH_STATUS,
  VERTICAL_CALC_SURFACE_REFUSE_OUTSIDE_STATUS,
} from "./official-vertical-calc-surfaces";
import { calculateRoomVerticalCalcSurfaces } from "./vertical-calc-surface-calc";
import { calculateRoomWalls } from "./wall-surfaces";
import { wallZoneM } from "./report-model";
import type { FixtureInstance, ProjectSceneV2, RoomV2, ResultsV2 } from "./types";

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

describe("official vertical calc surface geometry and persistence", () => {
  it("adds an open polyline with default 0–room height band", () => {
    const room = roomRect();
    const scene = sceneWithRoom(room);
    const added = officialAddVerticalCalcSurface(scene, {
      id: "v1",
      roomId: room.id,
      polyline: [
        { x: 1, y: 1 },
        { x: 4, y: 1 },
      ],
    });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(added.surface.name).toMatch(/Vertical calculation surface 1/);
    expect(added.surface.name).toMatch(/垂直計算面 1/);
    expect(added.surface.bottomM).toBe(0);
    expect(added.surface.topM).toBe(room.heightM);
    expect(officialVerticalCalcSurfacesForRoom(added.scene, room.id)).toHaveLength(1);
    expect(officialValidateVerticalCalcSurface(added.scene, added.surface)).toBeNull();
  });

  it("clamps bottom/top and refuses bad traces", () => {
    const room = roomRect();
    expect(officialClampVerticalCalcSurfaceBand(-1, 9, room.heightM)).toEqual({
      bottomM: 0,
      topM: room.heightM,
    });
    expect(officialClampVerticalCalcSurfaceBand(2.5, 1.0, room.heightM)).toEqual({
      bottomM: 1.0,
      topM: 1.0,
    });

    const scene = sceneWithRoom(room);
    const cross = officialAddVerticalCalcSurface(scene, {
      id: "cx",
      roomId: room.id,
      polyline: [
        { x: 1, y: 1 },
        { x: 3, y: 3 },
        { x: 1, y: 3 },
        { x: 3, y: 1 },
      ],
    });
    expect(cross.ok).toBe(false);
    if (!cross.ok) expect(cross.status).toBe(VERTICAL_CALC_SURFACE_REFUSE_CROSS_STATUS);

    const zero = officialAddVerticalCalcSurface(scene, {
      id: "z",
      roomId: room.id,
      polyline: [
        { x: 1, y: 1 },
        { x: 1, y: 1 },
      ],
    });
    expect(zero.ok).toBe(false);
    if (!zero.ok) {
      expect(
        zero.status === VERTICAL_CALC_SURFACE_REFUSE_LENGTH_STATUS ||
          zero.reason === "degenerate-vertices"
      ).toBe(true);
    }

    const outside = officialAddVerticalCalcSurface(scene, {
      id: "out",
      roomId: room.id,
      polyline: [
        { x: 5.5, y: 1 },
        { x: 7, y: 1 },
      ],
    });
    expect(outside.ok).toBe(false);
    if (!outside.ok) expect(outside.status).toBe(VERTICAL_CALC_SURFACE_REFUSE_OUTSIDE_STATUS);

    expect(
      officialOpenPolylineSelfIntersects([
        { x: 0, y: 0 },
        { x: 2, y: 2 },
        { x: 0, y: 2 },
        { x: 2, y: 0 },
      ])
    ).toBe(true);
  });

  it("treats room edge as inside; rename / heights / delete work", () => {
    const room = roomRect();
    const scene = sceneWithRoom(room);
    const added = officialAddVerticalCalcSurface(scene, {
      id: "edge",
      roomId: room.id,
      polyline: [
        { x: 0, y: 1 },
        { x: 0, y: 4 },
      ],
      bottomM: 0.5,
      topM: 2.0,
    });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(added.surface.bottomM).toBe(0.5);
    expect(added.surface.topM).toBe(2.0);

    const renamed = officialRenameVerticalCalcSurface(added.scene, "edge", "Wall band / 牆帶");
    expect(renamed.ok).toBe(true);
    if (!renamed.ok) return;
    expect(renamed.surface.name).toBe("Wall band / 牆帶");

    const heights = officialSetVerticalCalcSurfaceHeights(renamed.scene, "edge", 0.2, 1.8);
    expect(heights.ok).toBe(true);
    if (!heights.ok) return;
    expect(heights.surface.bottomM).toBe(0.2);
    expect(heights.surface.topM).toBe(1.8);

    const deleted = officialDeleteVerticalCalcSurface(heights.scene, "edge");
    expect(deleted.ok).toBe(true);
    if (!deleted.ok) return;
    expect(officialVerticalCalcSurfacesForRoom(deleted.scene, room.id)).toHaveLength(0);
  });
});

describe("vertical calc surface illuminance", () => {
  it("uses wall grid inset/spacing and into-room normals; does not replace walls", () => {
    const room = roomRect();
    const scene = sceneWithRoom(room);
    const added = officialAddVerticalCalcSurface(scene, {
      id: "v1",
      roomId: room.id,
      polyline: [
        { x: 1, y: 0.5 },
        { x: 5, y: 0.5 },
      ],
      bottomM: 0,
      topM: 2.0,
    });
    expect(added.ok).toBe(true);
    if (!added.ok) return;

    const inst = [fixture(room.id)];
    const photometry = { lum1: ies };
    const walls = calculateRoomWalls({ room, instances: inst, photometry });
    const vertical = calculateRoomVerticalCalcSurfaces({
      room,
      surfaces: [added.surface],
      instances: inst,
      photometry,
    });
    expect(vertical).toHaveLength(1);
    expect(vertical[0]!.insetM).toBe(wallZoneM(room));
    expect(vertical[0]!.grid.spacing).toBe(walls[0]!.grid.spacing);
    expect(vertical[0]!.summary.eave).toBeGreaterThan(0);
    // Into-room: for a bottom-edge line drawn left→right in a CCW room, +Y is inward.
    expect(vertical[0]!.normal.y).toBeGreaterThan(0);
    expect(Math.abs(vertical[0]!.normal.z ?? 0)).toBe(0);
    expect(walls.length).toBeGreaterThan(0);

    const results: ResultsV2 = {
      version: 2,
      byRoomId: {},
      wallsByRoomId: { [room.id]: walls },
      verticalCalcSurfacesByRoomId: { [room.id]: vertical },
    };
    expect(results.wallsByRoomId?.[room.id]?.length).toBe(walls.length);
    expect(results.verticalCalcSurfacesByRoomId?.[room.id]?.[0]?.bottomM).toBe(0);
    expect(results.verticalCalcSurfacesByRoomId?.[room.id]?.[0]?.topM).toBe(2.0);
  });
});

describe("guide and gap mention vertical calculation surfaces", () => {
  it("USER_GUIDE and DIALUX_GAP record official vertical surfaces", () => {
    const guide = readFileSync(path.join(process.cwd(), "docs/USER_GUIDE.md"), "utf8");
    const gap = readFileSync(path.join(process.cwd(), "docs/DIALUX_GAP.md"), "utf8");
    expect(guide).toMatch(/Draw vertical calculation surface/);
    expect(guide).toMatch(/垂直計算面/);
    expect(guide).toMatch(/Draw tilted calculation surface/);
    expect(gap).toMatch(/Official user-drawn vertical calculation surfaces/);
    expect(gap).not.toMatch(/Custom vertical surfaces are not yet available/);
    expect(gap).toMatch(/Official user-drawn tilted/);
    expect(gap).not.toMatch(/Tilted \/ arbitrary-plane surfaces are not yet available/);
  });
});
