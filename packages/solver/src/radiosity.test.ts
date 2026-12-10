import { describe, expect, it } from "vitest";
import { parseIes } from "../../photometry/src/index";
import { readFileSync } from "fs";
import path from "path";
import { calculate } from "./calculate";
import {
  buildEnclosurePatches,
  floorCeilingAreaSums,
  interreflectedWorkplaneField,
  mergeWallEdges,
  polygonAreaAbs,
  RADIOSITY_MAX_PATCHES,
  resolveRoomPolygon,
  segmentVisibleInPolygon,
} from "./radiosity";
import type { RoomSpec } from "./types";

const fixture = readFileSync(
  path.join(process.cwd(), "fixtures/sample-downlight.ies"),
  "utf8"
);

function baseRoom(over: Partial<RoomSpec> = {}): RoomSpec {
  return {
    width: 4,
    depth: 4,
    height: 2.8,
    reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
    workplaneHeight: 0.75,
    ...over,
  };
}

function centeredDownlight() {
  const { data } = parseIes(fixture);
  return {
    id: "1",
    name: "Demo",
    position: { x: 2, y: 2, z: 2.6 },
    rotationDeg: 0,
    photometry: data,
    watts: 30,
  };
}

/** L-shape: 6×4 AABB but only 6×2 + 2×2 = 16 m² (not 24). */
const L_POLYGON = [
  { x: 0, y: 0 },
  { x: 6, y: 0 },
  { x: 6, y: 2 },
  { x: 2, y: 2 },
  { x: 2, y: 4 },
  { x: 0, y: 4 },
];

describe("electric workplane radiosity (first slice)", () => {
  it("interreflection false: lux equals direct", () => {
    const lum = centeredDownlight();
    const off = calculate({
      room: baseRoom(),
      luminaires: [lum],
      grid: { spacing: 0.5 },
      interreflection: false,
      bounces: 2,
      computeUgr: false,
    });
    const onZeroRho = calculate({
      room: baseRoom({ reflectance: { floor: 0, ceiling: 0, walls: 0 } }),
      luminaires: [lum],
      grid: { spacing: 0.5 },
      interreflection: true,
      bounces: 2,
      computeUgr: false,
    });
    // Direct-only path matches zero-ρ radiosity (indirect ≈ 0).
    expect(off.grid.lux.length).toBe(onZeroRho.grid.lux.length);
    for (let i = 0; i < off.grid.lux.length; i += 1) {
      expect(onZeroRho.grid.lux[i]!).toBeCloseTo(off.grid.lux[i]!, 6);
    }
  });

  it("all reflectances 0: indirect ≈ 0", () => {
    const lum = centeredDownlight();
    const direct = calculate({
      room: baseRoom({ reflectance: { floor: 0, ceiling: 0, walls: 0 } }),
      luminaires: [lum],
      grid: { spacing: 0.5 },
      interreflection: false,
      bounces: 2,
      computeUgr: false,
    });
    const withIrc = calculate({
      room: baseRoom({ reflectance: { floor: 0, ceiling: 0, walls: 0 } }),
      luminaires: [lum],
      grid: { spacing: 0.5 },
      interreflection: true,
      bounces: 3,
      computeUgr: false,
    });
    expect(withIrc.summary.eave).toBeCloseTo(direct.summary.eave, 6);
    for (let i = 0; i < direct.grid.lux.length; i += 1) {
      expect(withIrc.grid.lux[i]! - direct.grid.lux[i]!).toBeCloseTo(0, 6);
    }
  });

  it("higher reflectance increases average indirect", () => {
    const lum = centeredDownlight();
    const low = calculate({
      room: baseRoom({ reflectance: { floor: 0.1, ceiling: 0.3, walls: 0.2 } }),
      luminaires: [lum],
      grid: { spacing: 0.5 },
      interreflection: true,
      bounces: 2,
      computeUgr: false,
    });
    const high = calculate({
      room: baseRoom({ reflectance: { floor: 0.4, ceiling: 0.8, walls: 0.6 } }),
      luminaires: [lum],
      grid: { spacing: 0.5 },
      interreflection: true,
      bounces: 2,
      computeUgr: false,
    });
    const direct = calculate({
      room: baseRoom({ reflectance: { floor: 0, ceiling: 0, walls: 0 } }),
      luminaires: [lum],
      grid: { spacing: 0.5 },
      interreflection: true,
      bounces: 2,
      computeUgr: false,
    });
    const lowInd = low.summary.eave - direct.summary.eave;
    const highInd = high.summary.eave - direct.summary.eave;
    expect(lowInd).toBeGreaterThan(0);
    expect(highInd).toBeGreaterThan(lowInd);
  });

  it("symmetric rectangular room with centered downlight: indirect field roughly symmetric", () => {
    const lum = centeredDownlight();
    const room = baseRoom();
    const res = calculate({
      room,
      luminaires: [lum],
      grid: { spacing: 0.5 },
      interreflection: true,
      bounces: 2,
      computeUgr: false,
    });
    const direct = calculate({
      room: baseRoom({ reflectance: { floor: 0, ceiling: 0, walls: 0 } }),
      luminaires: [lum],
      grid: { spacing: 0.5 },
      interreflection: true,
      bounces: 2,
      computeUgr: false,
    });
    const { nx, ny, lux } = res.grid;
    const dLux = direct.grid.lux;
    // Mirror across room centre (grid is symmetric for 4×4 @ 0.5).
    for (let j = 0; j < ny; j += 1) {
      for (let i = 0; i < nx; i += 1) {
        const a = lux[j * nx + i]! - dLux[j * nx + i]!;
        const b = lux[j * nx + (nx - 1 - i)]! - dLux[j * nx + (nx - 1 - i)]!;
        const c = lux[(ny - 1 - j) * nx + i]! - dLux[(ny - 1 - j) * nx + i]!;
        expect(Math.abs(a - b)).toBeLessThan(1.5);
        expect(Math.abs(a - c)).toBeLessThan(1.5);
      }
    }
  });

  it("L-shaped polygon: floor/ceiling patch area sums to polygon area, not AABB; wing visibility blocked", () => {
    const polyArea = polygonAreaAbs(L_POLYGON);
    expect(polyArea).toBeCloseTo(16, 6);
    expect(6 * 4).toBe(24); // AABB

    const room: RoomSpec = {
      width: 6,
      depth: 4,
      height: 2.8,
      reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
      workplaneHeight: 0.75,
    };
    const sums = floorCeilingAreaSums(room, L_POLYGON);
    expect(sums.floor).toBeCloseTo(polyArea, 3);
    expect(sums.ceiling).toBeCloseTo(polyArea, 3);
    expect(sums.floor).toBeLessThan(23);
    expect(sums.patchCount).toBeLessThanOrEqual(RADIOSITY_MAX_PATCHES);

    // Left wing centre (1,3) vs right wing centre (5,1): connector leaves the L.
    expect(
      segmentVisibleInPolygon({ x: 1, y: 3 }, { x: 5, y: 1 }, L_POLYGON)
    ).toBe(false);
    // Same wing: visible.
    expect(
      segmentVisibleInPolygon({ x: 1, y: 1 }, { x: 5, y: 1 }, L_POLYGON)
    ).toBe(true);
  });

  it("more bounces with ρ>0 does not make indirect negative or infinite", () => {
    const lum = centeredDownlight();
    const room = baseRoom({ reflectance: { floor: 0.5, ceiling: 0.8, walls: 0.6 } });
    const points = [
      { x: 1, y: 1, z: 0.75 },
      { x: 2, y: 2, z: 0.75 },
      { x: 3, y: 3, z: 0.75 },
    ];
    const a = interreflectedWorkplaneField({
      room,
      luminaires: [lum],
      points,
      bounces: 1,
    });
    const b = interreflectedWorkplaneField({
      room,
      luminaires: [lum],
      points,
      bounces: 5,
    });
    for (let i = 0; i < points.length; i += 1) {
      expect(a[i]!).toBeGreaterThanOrEqual(0);
      expect(b[i]!).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(a[i]!)).toBe(true);
      expect(Number.isFinite(b[i]!)).toBe(true);
      expect(b[i]!).toBeGreaterThanOrEqual(a[i]! - 1e-6);
      expect(b[i]!).toBeLessThan(1e6);
    }
  });

  it("default polygon is the AABB rectangle when none is supplied", () => {
    const room = baseRoom();
    const poly = resolveRoomPolygon(room, null);
    expect(poly).toEqual([
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 4, y: 4 },
      { x: 0, y: 4 },
    ]);
  });

  it("merges nearly colinear wall segments so curved walls stay within patch cap", () => {
    // Faceted quarter-circle-ish arc (many short colinear-ish edges) + three square sides.
    const arc: { x: number; y: number }[] = [];
    const n = 24;
    for (let i = 0; i <= n; i += 1) {
      const t = (i / n) * (Math.PI / 2);
      arc.push({ x: 4 * Math.cos(t), y: 4 * Math.sin(t) });
    }
    // Close: arc from (4,0) to (0,4), then to origin and back.
    const poly = [...arc, { x: 0, y: 0 }];
    const merged = mergeWallEdges(poly);
    expect(merged.length).toBeLessThan(poly.length);
    const room = baseRoom({ width: 4, depth: 4 });
    const patches = buildEnclosurePatches(room, poly);
    expect(patches.length).toBeLessThanOrEqual(RADIOSITY_MAX_PATCHES);
  });
});
