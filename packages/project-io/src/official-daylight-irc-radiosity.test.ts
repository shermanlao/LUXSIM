import { readFileSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { parseIes } from "../../photometry/src/index";
import { calculate } from "../../solver/src/calculate";
import { calculateOfficialRoomDaylight } from "./official-daylight";
import { rectPolygon } from "./geometry";
import { clipResultsToPolygon, roomToCalcOptions } from "./room-adapter";
import { defaultSceneV2 } from "./migrate";
import { officialAddWindowAt } from "./official-windows";
import { calculateRoomCeiling } from "./ceiling-surfaces";
import { calculateRoomWalls } from "./wall-surfaces";
import { calculateRoomVerticalCalcSurfaces } from "./vertical-calc-surface-calc";
import { calculateRoomTiltedCalcSurfaces } from "./tilted-calc-surface-calc";
import type { FixtureInstance, ProjectSceneV2, RoomV2 } from "./types";

function sceneWithRoom(polygon: Array<{ x: number; y: number }>, interreflection = true): ProjectSceneV2 {
  const scene = defaultSceneV2();
  const storeyId = scene.storeys[0]!.id;
  return {
    ...scene,
    rooms: [
      {
        id: "room_a",
        storeyId,
        name: "Room A",
        polygon,
        heightM: 3,
        workplaneHeightM: 0.8,
        reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
        calc: { gridSpacing: 0.5, interreflection, bounces: 2, computeUgr: false },
      },
    ],
    ui: { ...scene.ui, activeStoreyId: storeyId, activeRoomId: "room_a" },
    daylight: { include: true, skyType: "cie_overcast", designOutdoorHorizontalLux: 10000 },
  };
}

function addWindow(scene: ProjectSceneV2, point: { x: number; y: number }): ProjectSceneV2 {
  const added = officialAddWindowAt(scene, {
    id: "win_1",
    storeyId: scene.ui.activeStoreyId,
    point,
    maxDistanceM: 0.3,
    preferHostId: "room_a",
    widthM: 2,
    heightM: 1.5,
    sillHeightM: 0.9,
  });
  expect(added.ok).toBe(true);
  if (!added.ok) throw new Error("window");
  return { ...added.scene, daylight: scene.daylight };
}

function daylight(scene: ProjectSceneV2) {
  const dl = calculateOfficialRoomDaylight(scene, scene.rooms[0]!);
  expect(dl).not.toBeNull();
  return dl!;
}

const shift = (poly: Array<{ x: number; y: number }>, dx: number, dy: number) =>
  poly.map((p) => ({ x: p.x + dx, y: p.y + dy }));

const L = [
  { x: 0, y: 0 },
  { x: 6, y: 0 },
  { x: 6, y: 3 },
  { x: 3, y: 3 },
  { x: 3, y: 6 },
  { x: 0, y: 6 },
];

describe("official daylight IRC uses the room enclosure radiosity", () => {
  it("a room offset from the origin matches the same room at the origin (rectangle and L)", () => {
    for (const poly of [rectPolygon(0, 0, 5, 4), L]) {
      const a = daylight(addWindow(sceneWithRoom(poly), { x: 2, y: 0 }));
      const b = daylight(addWindow(sceneWithRoom(shift(poly, 10, 20)), { x: 12, y: 20 }));
      expect(b.grid.lux.length).toBe(a.grid.lux.length);
      for (let i = 0; i < a.grid.lux.length; i += 1) {
        expect(b.grid.lux[i]!).toBeCloseTo(a.grid.lux[i]!, 8);
        expect(b.grid.df[i]!).toBeCloseTo(a.grid.df[i]!, 10);
      }
      expect(b.meta.ircBoostLux!).toBeCloseTo(a.meta.ircBoostLux!, 8);
      expect(a.meta.ircBoostLux!).toBeGreaterThan(0);
    }
  });

  it("L-shaped room: notch samples stay 0 and IRC varies across the workplane", () => {
    const dl = daylight(addWindow(sceneWithRoom(L), { x: 1.5, y: 0 }));
    const { originX, originY, spacing, nx, ny, lux } = dl.grid;
    let notch = 0;
    const inside: number[] = [];
    for (let j = 0; j < ny; j += 1) {
      for (let i = 0; i < nx; i += 1) {
        const x = originX + i * spacing;
        const y = originY + j * spacing;
        if (x > 3 && y > 3) {
          notch += 1;
          expect(lux[j * nx + i]).toBe(0);
        } else {
          inside.push(lux[j * nx + i]!);
        }
      }
    }
    expect(notch).toBeGreaterThan(0);
    expect(Math.min(...inside)).toBeGreaterThan(0);
  });

  it("official daylight IRC is not gated by the electric interreflection flag", () => {
    const on = daylight(addWindow(sceneWithRoom(rectPolygon(0, 0, 5, 4), true), { x: 2.5, y: 0 }));
    const off = daylight(addWindow(sceneWithRoom(rectPolygon(0, 0, 5, 4), false), { x: 2.5, y: 0 }));
    for (let i = 0; i < on.grid.lux.length; i += 1) {
      expect(off.grid.lux[i]!).toBeCloseTo(on.grid.lux[i]!, 10);
    }
    expect(off.meta.includesIrc).toBe(true);
    expect(off.meta.ircBoostLux!).toBeGreaterThan(0);
  });
});

describe("electric radiosity numbers unchanged from c3353bf", () => {
  const { data: ies } = parseIes(
    readFileSync(path.join(process.cwd(), "fixtures/sample-downlight.ies"), "utf8")
  );
  const photometry = { lum: ies };
  const wattsById = { lum: 30 };
  const room: RoomV2 = {
    id: "r1",
    storeyId: "s1",
    name: "Office",
    polygon: rectPolygon(0, 0, 6, 5),
    heightM: 2.8,
    workplaneHeightM: 0.75,
    reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
    calc: { gridSpacing: 0.5, interreflection: true, bounces: 2, computeUgr: false },
  };
  const instances: FixtureInstance[] = [
    {
      instanceId: "i1",
      luminaireId: "lum",
      storeyId: "s1",
      roomId: "r1",
      name: "DL",
      position: { x: 3, y: 2.5, z: 2.6 },
      rotationDeg: 0,
    },
  ];

  it("workplane, walls, vertical, ceiling, and tilted match the c3353bf signatures", () => {
    const opts = roomToCalcOptions(room, instances, photometry, wattsById);
    const got = {
      workplane: clipResultsToPolygon(room, calculate(opts), opts.luminaires).grid.lux,
      walls: calculateRoomWalls({ room, instances, photometry, wattsById }).map((w) => w.grid.lux),
      ceiling: calculateRoomCeiling({ room, instances, photometry, wattsById })?.grid.lux ?? [],
      vertical: calculateRoomVerticalCalcSurfaces({
        room,
        surfaces: [
          {
            id: "v1",
            storeyId: room.storeyId,
            roomId: room.id,
            name: "V1",
            polyline: [room.polygon[0]!, room.polygon[1]!],
            bottomM: 0,
            topM: room.heightM,
          },
        ],
        instances,
        photometry,
        wattsById,
      }).map((v) => v.grid.lux),
      tilted: calculateRoomTiltedCalcSurfaces({
        room,
        surfaces: [
          {
            id: "t1",
            storeyId: room.storeyId,
            roomId: room.id,
            name: "T1",
            polygon: rectPolygon(1, 1, 4, 3),
            heightM: 1.2,
            tiltDeg: 30,
            headingDeg: 0,
          },
        ],
        instances,
        photometry,
        wattsById,
      }).map((t) => t.grid.lux),
    };
    const sig = (a: unknown) => {
      const flat: number[] = [];
      const walk = (x: unknown) => {
        if (Array.isArray(x)) x.forEach(walk);
        else flat.push(x as number);
      };
      walk(a);
      return {
        n: flat.length,
        sum: flat.reduce((t, e) => t + e, 0),
        weighted: flat.reduce((t, e, i) => t + e * Math.sin(i + 1), 0),
        min: Math.min(...flat),
        max: Math.max(...flat),
      };
    };
    for (const k of Object.keys(EXPECTED) as Array<keyof typeof EXPECTED>) {
      const g = sig(got[k]);
      const e = EXPECTED[k];
      expect(g.n).toBe(e.n);
      for (const f of ["sum", "weighted", "min", "max"] as const) {
        expect(g[f]).toBeCloseTo(e[f], 6);
      }
    }
  });
});

// Recorded at commit c3353bf (6×5 m room, one downlight at (3, 2.5, 2.6), bounces 2).
const EXPECTED = {
  workplane: { n: 120, sum: 8021.210716030594, weighted: -550.8187091296215, min: 9.476269657131121, max: 304.5309318820701 },
  walls: { n: 264, sum: 4554.092019279121, weighted: -10.235563655635001, min: 4.601319926726777, max: 38.19707129995699 },
  ceiling: { n: 120, sum: 1479.3900087250859, weighted: -141.4275846006918, min: 5.356215996329963, max: 71.52634022940424 },
  vertical: { n: 72, sum: 1331.5618811387317, weighted: 11.765037131753253, min: 4.601319926726777, max: 38.19707129995699 },
  tilted: { n: 48, sum: 6096.098503839316, weighted: 469.54971396847395, min: 17.499642379585886, max: 557.2849737356121 },
};
