import { readFileSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { parseIes } from "../../photometry/src/index";
import { calculate } from "../../solver/src/calculate";
import { rectPolygon } from "./geometry";
import { officialNewRoom } from "./new-room-defaults";
import { officialAddTaskArea, officialTaskAreasForRoom } from "./official-task-areas";
import { clipResultsToPolygon, roomToCalcOptions } from "./room-adapter";
import { calculateRoomTaskAreas } from "./task-area-calc";
import type { FixtureInstance, ProjectSceneV2, ResultsV2, RoomV2 } from "./types";
import { calculateRoomWalls } from "./wall-surfaces";
import {
  CEILING_SURFACE_OFFSET_M,
  calculateRoomCeiling,
  ceilingGridAxes,
} from "./ceiling-surfaces";
import { defaultSceneV2 } from "./migrate";
import { wallZoneM } from "./report-model";
import { clampGridSpacingM } from "../../solver/src/grid-spacing";
import { pointInOrOnPolygon } from "./geometry";
import { buildFullReportPdf } from "./report";
import { reportPdfPlainText } from "./report-text-log";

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

function fixture(roomId: string, x = 2, y = 2): FixtureInstance {
  return {
    instanceId: "i1",
    luminaireId: "lum1",
    storeyId: "s1",
    roomId,
    name: "Downlight",
    position: { x, y, z: 2.6 },
    rotationDeg: 0,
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

describe("automatic ceiling calculation grids", () => {
  it("places a downward-normal grid at room height with workplane spacing/inset", () => {
    const room = roomRect();
    const spacing = clampGridSpacingM(room.calc.gridSpacing);
    const inset = wallZoneM(room);
    const axes = ceilingGridAxes(room, spacing, inset);
    expect(axes.xs[0]).toBeCloseTo(inset, 10);
    expect(axes.ys[0]).toBeCloseTo(inset, 10);
    expect(axes.xs.every((x, i) => i === 0 || Math.abs((x - axes.xs[i - 1]!) - spacing) < 1e-9)).toBe(
      true
    );

    const ceiling = calculateRoomCeiling({
      room,
      instances: [fixture(room.id)],
      photometry: { lum1: ies },
      wattsById: { lum1: ies.watts },
    });
    expect(ceiling).not.toBeNull();
    if (!ceiling) return;
    expect(ceiling.heightM).toBe(room.heightM);
    expect(ceiling.normal).toEqual({ x: 0, y: 0, z: -1 });
    expect(ceiling.grid.z).toBeCloseTo(room.heightM - CEILING_SURFACE_OFFSET_M, 10);
    expect(ceiling.insetM).toBeCloseTo(inset, 10);
    expect(ceiling.grid.spacing).toBeCloseTo(spacing, 10);
    expect(ceiling.summary.eave).toBeGreaterThan(0);
    expect(ceiling.summary.emin).toBeLessThanOrEqual(ceiling.summary.eave + 1e-9);
    expect(ceiling.summary.emax).toBeGreaterThanOrEqual(ceiling.summary.eave - 1e-9);
    expect(ceiling.summary.uo).toBeGreaterThanOrEqual(0);
  });

  it("clips L-shaped rooms to the polygon (edge counts as inside) without inventing exterior samples", () => {
    const room = lRoom();
    const ceiling = calculateRoomCeiling({
      room,
      instances: [fixture(room.id, 1.5, 1.5)],
      photometry: { lum1: ies },
      wattsById: { lum1: ies.watts },
    });
    expect(ceiling).not.toBeNull();
    if (!ceiling) return;

    const spacing = ceiling.grid.spacing;
    const bMinX = Math.min(...room.polygon.map((p) => p.x));
    const bMinY = Math.min(...room.polygon.map((p) => p.y));
    let insideCount = 0;
    let outsideZero = 0;
    for (let j = 0; j < ceiling.grid.ny; j += 1) {
      for (let i = 0; i < ceiling.grid.nx; i += 1) {
        const lx = bMinX + ceiling.grid.originX + i * spacing;
        const ly = bMinY + ceiling.grid.originY + j * spacing;
        const e = ceiling.grid.lux[j * ceiling.grid.nx + i]!;
        if (pointInOrOnPolygon({ x: lx, y: ly }, room.polygon)) {
          insideCount += 1;
          // Inside samples receive at least the bounce component when interreflection is on.
          expect(e).toBeGreaterThan(0);
        } else {
          expect(e).toBe(0);
          outsideZero += 1;
        }
      }
    }
    expect(insideCount).toBeGreaterThan(0);
    // The L notch (e.g. 4.5, 4.5) must not contribute positive lux.
    expect(outsideZero).toBeGreaterThan(0);
  });

  it("keeps workplane, wall, and task-area figures unchanged when ceiling is calculated", async () => {
    const room = roomRect();
    const scene = sceneWithRoom(room);
    const added = officialAddTaskArea(scene, {
      id: "t1",
      roomId: room.id,
      polygon: rectPolygon(1, 1, 2, 2),
    });
    expect(added.ok).toBe(true);
    if (!added.ok) return;

    const inst = [fixture(room.id)];
    const photometry = { lum1: ies };
    const watts = { lum1: ies.watts };
    const opts = roomToCalcOptions(room, inst, photometry, watts);
    const workplane = clipResultsToPolygon(room, calculate(opts), opts.luminaires);
    const walls = calculateRoomWalls({ room, instances: inst, photometry, wattsById: watts });
    const tasks = await calculateRoomTaskAreas({
      room,
      taskAreas: officialTaskAreasForRoom(added.scene, room.id),
      instances: inst,
      photometry,
      wattsById: watts,
      runSolver: (o) => calculate(o),
    });
    const wpEave = workplane.summary.eave;
    const wallEave = walls[0]!.summary.eave;
    const taskEave = tasks[0]!.summary.eave;

    const ceiling = calculateRoomCeiling({
      room,
      instances: inst,
      photometry,
      wattsById: watts,
    });
    expect(ceiling).not.toBeNull();

    // Recompute workplane/walls/tasks after ceiling — figures must match the earlier ones.
    const workplane2 = clipResultsToPolygon(room, calculate(opts), opts.luminaires);
    const walls2 = calculateRoomWalls({ room, instances: inst, photometry, wattsById: watts });
    const tasks2 = await calculateRoomTaskAreas({
      room,
      taskAreas: officialTaskAreasForRoom(added.scene, room.id),
      instances: inst,
      photometry,
      wattsById: watts,
      runSolver: (o) => calculate(o),
    });
    expect(workplane2.summary.eave).toBe(wpEave);
    expect(walls2[0]!.summary.eave).toBe(wallEave);
    expect(tasks2[0]!.summary.eave).toBe(taskEave);

    const results: ResultsV2 = {
      version: 2,
      byRoomId: { [room.id]: workplane2 },
      wallsByRoomId: { [room.id]: walls2 },
      taskAreasByRoomId: { [room.id]: tasks2 },
      ceilingsByRoomId: { [room.id]: ceiling! },
    };
    expect(results.byRoomId[room.id]?.summary.eave).toBe(wpEave);
    expect(results.wallsByRoomId?.[room.id]?.[0]?.summary.eave).toBe(wallEave);
    expect(results.taskAreasByRoomId?.[room.id]?.[0]?.summary.eave).toBe(taskEave);
    expect(results.ceilingsByRoomId?.[room.id]?.summary.eave).toBe(ceiling!.summary.eave);
  });

  it("Full PDF lists ceiling Ēm / Emin / Emax / Uo when present", () => {
    const room = roomRect();
    const inst = [fixture(room.id)];
    const photometry = { lum1: ies };
    const watts = { lum1: ies.watts };
    const opts = roomToCalcOptions(room, inst, photometry, watts);
    const calc = clipResultsToPolygon(room, calculate(opts), opts.luminaires);
    const ceiling = calculateRoomCeiling({
      room,
      instances: inst,
      photometry,
      wattsById: watts,
    });
    expect(ceiling).not.toBeNull();
    const scene = sceneWithRoom(room);
    scene.instances = inst;
    scene.fixtureLibraryIds = ["lum1"];
    const doc = buildFullReportPdf({
      projectName: "Ceiling grid",
      scene,
      results: {
        version: 2,
        byRoomId: { [room.id]: calc },
        ceilingsByRoomId: { [room.id]: ceiling! },
      },
      photometry,
      wattsById: watts,
      luxsimVersion: "0.1.0",
    });
    const text = reportPdfPlainText(doc);
    expect(text).toMatch(/Ceiling/);
    expect(text).toMatch(/horizontal illuminance|天花/);
    expect(text).toContain("Eavg");
    expect(text).toContain("Emin");
    expect(text).toContain("Emax");
    expect(text).toContain("Uo");
  });
});
