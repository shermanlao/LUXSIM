import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import {
  officialTiltedCalcSurfaceNormal,
  type OfficialTiltedCalcSurface,
  type TiltedCalcSurfaceResult,
} from "@luxsim/project-io";
import {
  createTiltedCalcSurfaceFalseColorGeometry,
  createTiltedCalcSurfacePlateGeometry,
  sampleTiltedCalcSurfaceLux,
  tiltedCalcSurfaceResultFor,
  tiltedCalcSurfaceWorldHeightM,
} from "./tilted-calc-surface-3d";

function surface(partial?: Partial<OfficialTiltedCalcSurface>): OfficialTiltedCalcSurface {
  return {
    id: "t1",
    storeyId: "s1",
    roomId: "r1",
    name: "Tilted calculation surface 1 / 傾斜計算面 1",
    polygon: [
      { x: 1, y: 1 },
      { x: 3, y: 1 },
      { x: 3, y: 3 },
      { x: 1, y: 3 },
    ],
    heightM: 0.75,
    tiltDeg: 30,
    headingDeg: 0,
    ...partial,
  };
}

function stubResult(s: OfficialTiltedCalcSurface): TiltedCalcSurfaceResult {
  const normal = officialTiltedCalcSurfaceNormal(s.tiltDeg, s.headingDeg);
  const nx = 3;
  const ny = 3;
  const spacing = 1;
  const originX = 1;
  const originY = 1;
  const lux = new Array(nx * ny).fill(0);
  const z = new Array(nx * ny).fill(0);
  for (let j = 0; j < ny; j += 1) {
    for (let i = 0; i < nx; i += 1) {
      const idx = j * nx + i;
      lux[idx] = 100 + i * 50 + j * 10;
      z[idx] = s.heightM;
    }
  }
  return {
    id: `r1-tcalcSurface-${s.id}`,
    roomId: s.roomId,
    tiltedCalcSurfaceId: s.id,
    name: s.name,
    polygon: s.polygon.map((p) => ({ ...p })),
    heightM: s.heightM,
    tiltDeg: s.tiltDeg,
    headingDeg: s.headingDeg,
    normal,
    grid: { originX, originY, spacing, nx, ny, z, lux },
    summary: { eave: 150, emin: 100, emax: 210, uo: 100 / 150, areaM2: 4 },
  };
}

describe("tilted calculation surface 3D display", () => {
  it("places plate vertices on the official tilted plane (Three Y-up)", () => {
    const s = surface({ tiltDeg: 30, headingDeg: 0, heightM: 1 });
    const geo = createTiltedCalcSurfacePlateGeometry(s, 2);
    expect(geo).not.toBeNull();
    const pos = geo!.getAttribute("position") as THREE.BufferAttribute;
    expect(pos.count).toBeGreaterThanOrEqual(3);

    // Centroid (2,2): z = elev + heightM = 3 when tilt heading keeps centroid height.
    const mid = tiltedCalcSurfaceWorldHeightM(s, 2, 2, 2);
    expect(mid).toBeCloseTo(3, 5);

    // Heading 0° → normal y > 0; moving +Y lowers world height for upward-biased plane.
    const atNorth = tiltedCalcSurfaceWorldHeightM(s, 2, 3, 2);
    const atSouth = tiltedCalcSurfaceWorldHeightM(s, 2, 1, 2);
    expect(atNorth).toBeLessThan(mid);
    expect(atSouth).toBeGreaterThan(mid);

    // Every mesh vertex Y matches the plane equation at its plan (x, z→y).
    for (let i = 0; i < pos.count; i += 1) {
      const x = pos.getX(i);
      const yThree = pos.getY(i);
      const planY = pos.getZ(i);
      expect(yThree).toBeCloseTo(tiltedCalcSurfaceWorldHeightM(s, x, planY, 2), 5);
    }
    geo!.dispose();
  });

  it("samples tilted lux grids in absolute plan XY and builds a coloured mesh", () => {
    const s = surface();
    const result = stubResult(s);
    expect(sampleTiltedCalcSurfaceLux(result.grid, 1, 1)).toBeCloseTo(100, 5);
    expect(sampleTiltedCalcSurfaceLux(result.grid, 2, 1)).toBeCloseTo(150, 5);

    const geo = createTiltedCalcSurfaceFalseColorGeometry(result, 0, { minLux: 0, maxLux: 300 }, "falsecolor");
    expect(geo).not.toBeNull();
    expect(geo!.getAttribute("color")).toBeTruthy();
    const pos = geo!.getAttribute("position") as THREE.BufferAttribute;
    expect(pos.count).toBeGreaterThanOrEqual(3);
    // Heights still follow the tilted plane.
    for (let i = 0; i < Math.min(pos.count, 12); i += 1) {
      const x = pos.getX(i);
      const planY = pos.getZ(i);
      expect(pos.getY(i)).toBeCloseTo(tiltedCalcSurfaceWorldHeightM(s, x, planY, 0), 4);
    }
    geo!.dispose();
  });

  it("matches results to scene surfaces and wires Orbit / report builders", () => {
    const s = surface();
    const result = stubResult(s);
    expect(tiltedCalcSurfaceResultFor([result], "t1")?.summary.eave).toBe(150);
    expect(tiltedCalcSurfaceResultFor([result], "missing")).toBeNull();

    const helper = readFileSync("src/lib/tilted-calc-surface-3d.ts", "utf8");
    expect(helper).toContain("createTiltedCalcSurfacePlateGeometry");
    expect(helper).toContain("createTiltedCalcSurfaceFalseColorGeometry");
    expect(helper).toContain("officialTiltedCalcSurfaceZAt");

    const scene3d = readFileSync("src/components/editor/BuildingScene3D.tsx", "utf8");
    expect(scene3d).toContain("TiltedCalcSurfaces3D");
    expect(scene3d).toContain("tiltedCalcSurfacesByRoomId");
    expect(scene3d).toContain("selectedTiltedCalcSurfaceId");

    const comp = readFileSync("src/components/editor/TiltedCalcSurfaces3D.tsx", "utf8");
    expect(comp).toContain("createTiltedCalcSurfaceFalseColorGeometry");
    expect(comp).toContain("createTiltedCalcSurfacePlateGeometry");

    const model = readFileSync("src/lib/scene-3d-model.ts", "utf8");
    expect(model).toContain("createTiltedCalcSurfaceFalseColorGeometry");
    expect(model).toContain("tiltedCalcSurfacesByRoomId");

    const editor = readFileSync("src/components/editor/BuildingEditor.tsx", "utf8");
    expect(editor).toContain("selectedTiltedCalcSurfaceId={selectedTiltedCalcSurfaceId}");
    expect(editor).toContain("onSelectTiltedCalcSurface={setSelectedTiltedCalcSurfaceId}");
  });
});
