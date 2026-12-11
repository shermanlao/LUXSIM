import { readFileSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { parseIes } from "../../photometry/src/index";
import { calculate } from "../../solver/src/calculate";
import { interreflectedWorkplaneBoost } from "../../solver/src/interreflect";
import { pointInOrOnPolygon, rectPolygon, roomBounds } from "./geometry";
import { clipResultsToPolygon, roomToCalcOptions } from "./room-adapter";
import { calculateRoomCeiling } from "./ceiling-surfaces";
import { calculateRoomWalls } from "./wall-surfaces";
import { calculateRoomVerticalCalcSurfaces } from "./vertical-calc-surface-calc";
import { calculateRoomTiltedCalcSurfaces } from "./tilted-calc-surface-calc";
import type {
  FixtureInstance,
  OfficialTiltedCalcSurface,
  RoomV2,
  TiltedCalcSurfaceResult,
} from "./types";

const { data: ies } = parseIes(
  readFileSync(path.join(process.cwd(), "fixtures/sample-downlight.ies"), "utf8")
);
const photometry = { lum: ies };
const wattsById = { lum: 30 };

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

/** 4×3 m tilted surface inside the 6×5 m room, reference height 1.2 m. */
function tilt(r: RoomV2, ox = 0, oy = 0, tiltDeg = 30, headingDeg = 0): OfficialTiltedCalcSurface {
  return {
    id: "t1",
    storeyId: r.storeyId,
    roomId: r.id,
    name: "T1",
    polygon: rectPolygon(ox + 1, oy + 1, 4, 3),
    heightM: 1.2,
    tiltDeg,
    headingDeg,
  };
}

function tilted(r: RoomV2, ox = 0, oy = 0, tiltDeg = 30, headingDeg = 0) {
  const res = calculateRoomTiltedCalcSurfaces({
    room: r,
    surfaces: [tilt(r, ox, oy, tiltDeg, headingDeg)],
    instances: [inst(r, ox + 3, oy + 2.5)],
    photometry,
    wattsById,
  });
  expect(res).toHaveLength(1);
  return res[0]!;
}

/** Lux values of grid samples inside the surface polygon (outside cells are 0). */
function insideLux(t: TiltedCalcSurfaceResult): number[] {
  const { originX, originY, spacing, nx, ny, lux } = t.grid;
  const out: number[] = [];
  for (let j = 0; j < ny; j += 1) {
    for (let i = 0; i < nx; i += 1) {
      const p = { x: originX + i * spacing, y: originY + j * spacing };
      if (pointInOrOnPolygon(p, t.polygon)) out.push(lux[j * nx + i]!);
    }
  }
  return out;
}

const avg = (a: number[]) => a.reduce((s, e) => s + e, 0) / Math.max(a.length, 1);
const diff = (a: number[], b: number[]) => {
  expect(a.length).toBe(b.length);
  return a.map((e, i) => e - b[i]!);
};
function expectSameNumbers(a: unknown, b: unknown) {
  const flat = (x: unknown): number[] =>
    Array.isArray(x) ? x.flatMap(flat) : [x as number];
  const fa = flat(a);
  const fb = flat(b);
  expect(fa.length).toBe(fb.length);
  for (let i = 0; i < fa.length; i += 1) expect(fa[i]!).toBeCloseTo(fb[i]!, 9);
}

function otherSurfaces(r: RoomV2, ox = 0, oy = 0) {
  const instances = [inst(r, ox + 3, oy + 2.5)];
  const opts = roomToCalcOptions(r, instances, photometry, wattsById);
  return {
    walls: calculateRoomWalls({ room: r, instances, photometry, wattsById }).map((w) => w.grid.lux),
    ceiling: calculateRoomCeiling({ room: r, instances, photometry, wattsById })?.grid.lux ?? [],
    vertical: calculateRoomVerticalCalcSurfaces({
      room: r,
      surfaces: [
        {
          id: "v1",
          storeyId: r.storeyId,
          roomId: r.id,
          name: "V1",
          polyline: [r.polygon[0]!, r.polygon[1]!],
          bottomM: 0,
          topM: r.heightM,
        },
      ],
      instances,
      photometry,
      wattsById,
    }).map((v) => v.grid.lux),
    workplane: clipResultsToPolygon(r, calculate(opts), opts.luminaires).grid.lux,
  };
}

describe("tilted calc surfaces gather from enclosure radiosity", () => {
  const r = room();
  const offRoom = room({ calc: { ...r.calc, interreflection: false } });

  it("indirect varies across the tilted surface (not one uniform boost)", () => {
    const on = insideLux(tilted(r));
    const off = insideLux(tilted(offRoom));
    const ind = diff(on, off);
    expect(Math.min(...ind)).toBeGreaterThan(0);
    expect(Math.max(...ind) - Math.min(...ind)).toBeGreaterThan(1);

    // Old uniform boost for the same room / direct mean is a single constant.
    const b = roomBounds(r);
    const oldBoost = interreflectedWorkplaneBoost(
      { width: b.width, depth: b.depth, height: r.heightM, reflectance: r.reflectance, workplaneHeight: r.workplaneHeightM },
      avg(off),
      2
    );
    expect(oldBoost).toBeGreaterThan(Math.max(...ind));
  });

  it("higher reflectance increases tilted indirect", () => {
    const off = insideLux(tilted(offRoom));
    const on = insideLux(tilted(r));
    const high = insideLux(tilted(room({ reflectance: { floor: 0.5, ceiling: 0.8, walls: 0.8 } })));
    const indOn = avg(on) - avg(off);
    const indHigh = avg(high) - avg(off);
    expect(indOn).toBeGreaterThan(0);
    expect(indHigh).toBeGreaterThan(indOn);
  });

  it("interreflection off (or all reflectances 0): tilted results are direct-only", () => {
    const off = tilted(offRoom);
    const zero = tilted(room({ reflectance: { floor: 0, ceiling: 0, walls: 0 } }));
    expectSameNumbers(zero.grid.lux, off.grid.lux);
    expect(off.summary.eave).toBeCloseTo(avg(insideLux(off)), 9);
  });

  it("a room offset to (10, 20) gives the same tilted results as at the origin", () => {
    const ro = room({}, 10, 20);
    for (const [tiltDeg, headingDeg] of [
      [30, 0],
      [45, 90],
      [0, 0],
    ] as const) {
      const atOrigin = tilted(r, 0, 0, tiltDeg, headingDeg);
      const atOffset = tilted(ro, 10, 20, tiltDeg, headingDeg);
      expectSameNumbers(atOffset.grid.lux, atOrigin.grid.lux);
      expectSameNumbers(atOffset.grid.z, atOrigin.grid.z);
      expect(atOffset.summary.eave).toBeCloseTo(atOrigin.summary.eave, 9);
    }
  });

  it("electric workplane, wall, vertical, and ceiling radiosity numbers match the finer-mesh signatures", () => {
    // Recorded at finer-mesh / exact form-factor slice (6×5 m room, one downlight at (3, 2.5, 2.6), bounces 2).
    const base = otherSurfaces(room());
    const shifted = otherSurfaces(room({}, 10, 20), 10, 20);
    // Same fixture set-up as calc-surface-radiosity.test.ts: offset room must match.
    expectSameNumbers(shifted.walls, base.walls);
    expectSameNumbers(shifted.ceiling, base.ceiling);
    expectSameNumbers(shifted.vertical, base.vertical);
    expectSameNumbers(shifted.workplane, base.workplane);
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
    for (const k of ["workplane", "walls", "ceiling", "vertical"] as const) {
      const got = sig(base[k]);
      const exp = EXPECTED[k];
      expect(got.n).toBe(exp.n);
      for (const f of ["sum", "weighted", "min", "max"] as const) {
        expect(got[f]).toBeCloseTo(exp[f], 6);
      }
    }
  });
});

// Recorded at finer-mesh / exact form-factor slice: cell count, sum, Σ v_i·sin(i+1), min, max.
const EXPECTED = {
  workplane: { n: 120, sum: 8009.995894605088, weighted: -556.0031667160533, min: 10.991302655640686, max: 302.4142586458982 },
  walls: { n: 264, sum: 4500.873251016694, weighted: -15.976020760563951, min: 5.56502831511061, max: 37.265926592200074 },
  ceiling: { n: 120, sum: 1456.6305197063439, weighted: -141.96943838262777, min: 5.1551083669248055, max: 71.35470876837223 },
  vertical: { n: 72, sum: 1316.809170909702, weighted: 10.507589749880271, min: 5.565028315110612, max: 37.265926592200074 },
};
