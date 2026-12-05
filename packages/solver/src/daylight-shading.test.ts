import { describe, expect, it } from "vitest";
import {
  calculateDaylight,
  directSkyIlluminanceOverLz,
  directSkyIlluminanceOverLzFromSkylight,
  sunRayHitsSkylight,
  sunRayHitsWindow,
} from "./daylight";
import type { DaylightSkylightSpec, DaylightWindowSpec } from "./types";

function southWindow(shade?: { overhangDepthM?: number; finDepthM?: number }): DaylightWindowSpec {
  return {
    a: { x: 1, y: 0 },
    b: { x: 3, y: 0 },
    sillHeightM: 0.9,
    heightM: 1.5,
    inward: { x: 0, y: 1 },
    visibleLightTransmittance: 0.75,
    overhangDepthM: shade?.overhangDepthM ?? 0,
    finDepthM: shade?.finDepthM ?? 0,
  };
}

function centreSkylight(revealDepthM = 0): DaylightSkylightSpec {
  return {
    minX: 1.5,
    minY: 1.5,
    maxX: 3.5,
    maxY: 2.5,
    zM: 3,
    visibleLightTransmittance: 0.75,
    revealDepthM,
  };
}

describe("official simple exterior shading", () => {
  it("zero/off window shading matches unshaded direct sky", () => {
    const p = { x: 2, y: 2, z: 0.8 };
    const plain = directSkyIlluminanceOverLz(p, southWindow());
    const zero = directSkyIlluminanceOverLz(p, southWindow({ overhangDepthM: 0, finDepthM: 0 }));
    expect(plain).toBeGreaterThan(0);
    expect(zero).toBeCloseTo(plain, 10);
  });

  it("a deeper window overhang reduces workplane daylight vs no shade", () => {
    const p = { x: 2, y: 2, z: 0.8 };
    const none = directSkyIlluminanceOverLz(p, southWindow());
    const shallow = directSkyIlluminanceOverLz(p, southWindow({ overhangDepthM: 0.3 }));
    const deep = directSkyIlluminanceOverLz(p, southWindow({ overhangDepthM: 1.2 }));
    expect(shallow).toBeLessThan(none);
    expect(deep).toBeLessThan(shallow);
  });

  it("side fins reduce daylight and zero fins match unshaded", () => {
    const p = { x: 2, y: 1.2, z: 0.8 };
    const none = directSkyIlluminanceOverLz(p, southWindow());
    const fins = directSkyIlluminanceOverLz(p, southWindow({ finDepthM: 0.6 }));
    expect(fins).toBeLessThan(none);
    expect(directSkyIlluminanceOverLz(p, southWindow({ finDepthM: 0 }))).toBeCloseTo(none, 10);
  });

  it("zero skylight reveal matches unshaded; deeper reveal reduces DF", () => {
    const p = { x: 2.5, y: 2, z: 0.8 };
    const none = directSkyIlluminanceOverLzFromSkylight(p, centreSkylight(0));
    const deep = directSkyIlluminanceOverLzFromSkylight(p, centreSkylight(1.5));
    expect(none).toBeGreaterThan(0);
    expect(deep).toBeLessThan(none);
    expect(directSkyIlluminanceOverLzFromSkylight(p, centreSkylight())).toBeCloseTo(none, 10);
  });

  it("overcast room mean falls when window overhang is added", () => {
    const base = {
      room: {
        width: 5,
        depth: 4,
        height: 3,
        reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
        workplaneHeight: 0.8,
      },
      grid: { spacing: 0.5 },
      designOutdoorHorizontalLux: 10_000,
      includeExternallyReflected: true,
      includeInternallyReflected: true,
    };
    const open = calculateDaylight({ ...base, windows: [southWindow()] });
    const shaded = calculateDaylight({
      ...base,
      windows: [southWindow({ overhangDepthM: 1.0 })],
    });
    expect(shaded.summary.eave).toBeLessThan(open.summary.eave);
    expect(shaded.summary.dfAve!).toBeLessThan(open.summary.dfAve!);
  });

  it("sun through a window can be blocked by a deep overhang", () => {
    const w = southWindow({ overhangDepthM: 2.0 });
    const p = { x: 2, y: 2, z: 0.8 };
    // Toward window head centre, then continuing outward/up into the overhang
    const aim = { x: 0, y: -2, z: 0.85 };
    const len = Math.hypot(aim.x, aim.y, aim.z);
    const dir = { x: aim.x / len, y: aim.y / len, z: aim.z / len };
    expect(sunRayHitsWindow(p, dir, southWindow())).toBe(true);
    expect(sunRayHitsWindow(p, dir, w)).toBe(false);
  });

  it("skylight reveal can block a grazing sun ray that clear glass still admits", () => {
    const p = { x: 2.5, y: 2, z: 0.8 };
    // Hits near the +X edge of the skylight, then a tall reveal clips the exit
    const aim = { x: 0.9, y: 0, z: 2.2 };
    const len = Math.hypot(aim.x, aim.y, aim.z);
    const dir = { x: aim.x / len, y: aim.y / len, z: aim.z / len };
    expect(sunRayHitsSkylight(p, dir, centreSkylight(0))).toBe(true);
    expect(sunRayHitsSkylight(p, dir, centreSkylight(2.0))).toBe(false);
  });
});
