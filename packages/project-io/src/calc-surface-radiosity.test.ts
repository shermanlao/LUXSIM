import { readFileSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { parseIes } from "../../photometry/src/index";
import { calculate } from "../../solver/src/calculate";
import { rectPolygon } from "./geometry";
import { clipResultsToPolygon, roomToCalcOptions } from "./room-adapter";
import { calculateRoomCeiling } from "./ceiling-surfaces";
import { calculateRoomWalls } from "./wall-surfaces";
import { calculateRoomVerticalCalcSurfaces } from "./vertical-calc-surface-calc";
import type { FixtureInstance, OfficialVerticalCalcSurface, RoomV2 } from "./types";

const { data: ies } = parseIes(
  readFileSync(path.join(process.cwd(), "fixtures/sample-downlight.ies"), "utf8")
);

function room(over: Partial<RoomV2> = {}, ox = 0, oy = 0): RoomV2 {
  return {
    id: "r1",
    storeyId: "s1",
    name: "Office",
    polygon: rectPolygon(ox, oy, 6, 5),
    heightM: 2.8,
    workplaneHeightM: 0.75,
    reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
    calc: { gridSpacing: 0.5, interreflection: true, bounces: 2, computeUgr: false },
    ...over,
  };
}

function inst(r: RoomV2, x: number, y: number): FixtureInstance {
  return {
    instanceId: "i1",
    luminaireId: "lum",
    storeyId: "s1",
    roomId: r.id,
    name: "DL",
    position: { x, y, z: 2.6 },
    rotationDeg: 0,
  };
}

function run(r: RoomV2, instances: FixtureInstance[]) {
  const photometry = { lum: ies };
  const wattsById = { lum: 30 };
  const vertical: OfficialVerticalCalcSurface[] = [
    {
      id: "v1",
      storeyId: r.storeyId,
      roomId: r.id,
      name: "V1",
      polyline: [r.polygon[0]!, r.polygon[1]!],
      bottomM: 0,
      topM: r.heightM,
    },
  ];
  return {
    walls: calculateRoomWalls({ room: r, instances, photometry, wattsById }).flatMap(
      (w) => w.grid.lux
    ),
    ceiling: (calculateRoomCeiling({ room: r, instances, photometry, wattsById })?.grid.lux ?? [])
      .filter((e) => e > 0),
    vertical: calculateRoomVerticalCalcSurfaces({
      room: r,
      surfaces: vertical,
      instances,
      photometry,
      wattsById,
    }).flatMap((v) => v.grid.lux),
  };
}

const avg = (a: number[]) => a.reduce((s, e) => s + e, 0) / Math.max(a.length, 1);
const maxAbsDiff = (a: number[], b: number[]) => {
  expect(a.length).toBe(b.length);
  let m = 0;
  for (let i = 0; i < a.length; i += 1) m = Math.max(m, Math.abs(a[i]! - b[i]!));
  return m;
};

describe("wall / ceiling calc surfaces gather from enclosure radiosity", () => {
  const r = room();
  const instances = [inst(r, 3, 2.5)];

  it("interreflection off: wall, ceiling, and vertical calc results are direct-only", () => {
    const off = run(room({ calc: { ...r.calc, interreflection: false } }), instances);
    const onZeroRho = run(
      room({ reflectance: { floor: 0, ceiling: 0, walls: 0 } }),
      instances
    );
    // Zero reflectance gives zero radiosity, so it is the direct-only reference.
    expect(maxAbsDiff(off.walls, onZeroRho.walls)).toBe(0);
    expect(maxAbsDiff(off.ceiling, onZeroRho.ceiling)).toBe(0);
    expect(maxAbsDiff(off.vertical, onZeroRho.vertical)).toBe(0);
  });

  it("all reflectances 0: indirect ≈ 0 even with interreflection on", () => {
    const off = run(room({ calc: { ...r.calc, interreflection: false } }), instances);
    const zero = run(room({ reflectance: { floor: 0, ceiling: 0, walls: 0 } }), instances);
    for (const k of ["walls", "ceiling", "vertical"] as const) {
      for (let i = 0; i < off[k].length; i += 1) {
        expect(zero[k][i]! - off[k][i]!).toBeCloseTo(0, 9);
      }
    }
  });

  it("higher reflectance increases wall / ceiling / vertical indirect", () => {
    const off = run(room({ calc: { ...r.calc, interreflection: false } }), instances);
    const on = run(r, instances);
    const high = run(room({ reflectance: { floor: 0.5, ceiling: 0.8, walls: 0.8 } }), instances);
    for (const k of ["walls", "ceiling", "vertical"] as const) {
      const indOn = avg(on[k]) - avg(off[k]);
      const indHigh = avg(high[k]) - avg(off[k]);
      expect(indOn).toBeGreaterThan(0);
      expect(indHigh).toBeGreaterThan(indOn);
    }
  });

  it("indirect varies across a wall (not one uniform boost) and is offset-invariant", () => {
    const off = run(room({ calc: { ...r.calc, interreflection: false } }), instances);
    const on = run(r, instances);
    const ind = on.walls.map((e, i) => e - off.walls[i]!);
    expect(Math.max(...ind) - Math.min(...ind)).toBeGreaterThan(0.5);
    expect(Math.min(...ind)).toBeGreaterThanOrEqual(0);

    const ro = room({}, 10, 20);
    const io = [inst(ro, 13, 22.5)];
    const onShift = run(ro, io);
    expect(maxAbsDiff(on.walls, onShift.walls)).toBeLessThan(1e-6);
    expect(maxAbsDiff(on.ceiling, onShift.ceiling)).toBeLessThan(1e-6);
    expect(maxAbsDiff(on.vertical, onShift.vertical)).toBeLessThan(1e-6);
  });

  it("electric workplane radiosity numbers are unchanged from 0e7a16e (L-shaped room)", () => {
    const L = [
      { x: 0, y: 0 },
      { x: 6, y: 0 },
      { x: 6, y: 2 },
      { x: 2, y: 2 },
      { x: 2, y: 4 },
      { x: 0, y: 4 },
    ];
    const lum = {
      id: "1",
      name: "Demo",
      position: { x: 2, y: 2, z: 2.6 },
      rotationDeg: 0,
      photometry: ies,
      watts: 30,
    };
    // Recorded at commit 0e7a16e (first radiosity slice), bounces = 2.
    const expectedB2 = [
      27.5221195543143, 39.7244836466583, 52.3513211605956, 61.5569625315194, 61.1175800688672, 50.9779475178818, 37.2729348553365, 25.5060204991796, 16.5089436777171, 10.8567209732235, 7.28217015460787, 4.82434964896728, 39.7846446609508, 63.2158373799384, 93.7573457877390, 118.176511027360, 117.626596497355, 91.8115668842601, 59.8283591472771, 37.0207567148932, 22.5846313323895, 14.0466499902290, 9.13332661665842, 5.87795000147402, 52.5311293457419, 93.8977001603070, 154.085818743471, 211.377845615017, 210.861221461718, 151.794174407695, 89.2112419507072, 48.4868817028220, 27.7214388096518, 16.3454947892292, 10.2401974615457, 6.41417475957118, 61.9497770034818, 118.604493441743, 211.703909858402, 301.430399409423, 300.049732732894, 207.766613424844, 112.412496942498, 56.7023079774253, 30.4094873787836, 17.2335899615536, 10.3782492676028, 6.41185490088034, 61.8902877075529, 118.549747811801, 211.742156631671, 301.082367354540, 292.311573499115, 201.569884997649, 107.446325517603, 52.5659173917537, 27.0765668177188, 14.4111098841647, 7.86380500782867, 4.38900406138543, 52.3920428591209, 93.6867243602175, 153.839728952139, 209.587733063095, 201.569884997649, 143.738675066735, 82.8658750853122, 43.3031220029682, 23.5669723422930, 12.9071320641587, 7.18698359941532, 4.06888038991896, 39.6002158795793, 62.9369456906784, 93.0313536466155, 115.786894344259, 107.446325517603, 82.8658750853122, 52.5659173917537, 31.3594822593859, 18.2220750259511, 10.4795854750691, 6.04727256247200, 3.51275504244592, 27.3924483864509, 39.4092920954464, 51.8810454475121, 59.8827656984707, 52.5659173917537, 43.3031220029682, 31.3594822593859, 20.6579039194216, 12.9071320641587, 7.86380500782867, 4.74207326819592, 2.84582906599147,
    ];
    const res = calculate({
      room: {
        width: 6,
        depth: 4,
        height: 2.8,
        reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
        workplaneHeight: 0.75,
      },
      luminaires: [lum],
      grid: { spacing: 0.5 },
      interreflection: true,
      bounces: 2,
      computeUgr: false,
      polygon: L,
    });
    expect(res.grid.lux.length).toBe(expectedB2.length);
    for (let i = 0; i < expectedB2.length; i += 1) {
      expect(res.grid.lux[i]!).toBeCloseTo(expectedB2[i]!, 9);
    }
  });
});
