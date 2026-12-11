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

  it("electric workplane radiosity numbers match the finer-mesh / exact-FF L-shaped signature", () => {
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
    // Recorded at finer-mesh / exact form-factor slice (parent c92a976).
    // Numbers changed because RADIOSITY_TARGET_PATCH_M is 0.5 (was 1) and form
    // factors use the exact differential-area → polygon formula (was centroid).
    const expectedB2 = [
      31.7667879882736, 43.3988878202606, 56.7435791299556, 66.8451303905446, 66.3647753013159, 55.2059676374491, 40.7530866597673, 27.6929226984572, 18.1072779562711, 11.8221198389484, 7.98882739116912, 5.89690427084647, 43.41401810981, 63.8434306284289, 94.3514721685238, 119.038539658109, 118.492997177344, 92.5169297839671, 60.4123363967415, 37.5024682694906, 22.8722679499074, 14.2100305366652, 9.28796441284177, 6.7846508878633, 56.8844089630293, 94.4834546325296, 154.905688111505, 212.496258212075, 211.772028622368, 152.600202924352, 90.1069061778877, 49.0514359196871, 27.9570799515901, 16.5116451345061, 10.388993640708, 7.41104054910583, 67.2251732953565, 119.44424169057, 212.801577850137, 303.167566690658, 302.357609444107, 209.586344042996, 114.006377936385, 57.793701445955, 31.2402051347168, 17.8188609243918, 10.8575064481622, 7.52128859877334, 67.1286387143589, 119.345831501629, 212.723749655431, 303.368461317255, 292.311573499115, 201.569884997649, 107.446325517603, 52.5659173917537, 27.0765668177188, 14.4111098841647, 7.86380500782867, 4.38900406138543, 56.6227071846737, 94.1884369610247, 154.476158897476, 211.429665272671, 201.569884997649, 143.738675066735, 82.8658750853122, 43.3031220029682, 23.566972342293, 12.9071320641587, 7.18698359941532, 4.06888038991896, 43.0926105349997, 63.432097526255, 93.694375110195, 117.446591444985, 107.446325517603, 82.8658750853122, 52.5659173917537, 31.3594822593859, 18.2220750259511, 10.4795854750691, 6.047272562472, 3.51275504244592, 31.5571470190057, 43.099822955021, 56.2137115010878, 65.1896359590936, 52.5659173917537, 43.3031220029682, 31.3594822593859, 20.6579039194216, 12.9071320641587, 7.86380500782867, 4.74207326819592, 2.84582906599147,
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
