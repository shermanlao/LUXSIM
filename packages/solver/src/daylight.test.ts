import { describe, expect, it } from "vitest";
import {
  CIE_OVERCAST_EH_OVER_LZ,
  calculateDaylight,
  cieOvercastRelativeLuminance,
  DEFAULT_DESIGN_OUTDOOR_HORIZONTAL_LUX,
  directSkyIlluminanceOverLz,
} from "./daylight";
import type { DaylightWindowSpec } from "./types";

/** 5 m × 4 m × 3 m room; 2 m × 1.5 m window on the +Y wall (y = 4), sill 0.9 m, τ = 0.75. */
function sideWindow(tau = 0.75): DaylightWindowSpec {
  return {
    a: { x: 1.5, y: 4 },
    b: { x: 3.5, y: 4 },
    sillHeightM: 0.9,
    heightM: 1.5,
    inward: { x: 0, y: -1 },
    visibleLightTransmittance: tau,
  };
}

describe("CIE overcast daylight math", () => {
  it("matches the CIE overcast relative luminance formula", () => {
    expect(cieOvercastRelativeLuminance(0)).toBe(0);
    expect(cieOvercastRelativeLuminance(-0.1)).toBe(0);
    expect(cieOvercastRelativeLuminance(Math.PI / 2)).toBeCloseTo(1, 10);
    expect(cieOvercastRelativeLuminance(Math.asin(0.5))).toBeCloseTo((1 + 2 * 0.5) / 3, 10);
  });

  it("uses E_h / Lz = (7/9)π for unobstructed overcast", () => {
    expect(CIE_OVERCAST_EH_OVER_LZ).toBeCloseTo((7 / 9) * Math.PI, 12);
  });

  it("gives zero daylight behind an opaque wall (cannot see the window)", () => {
    const w = sideWindow();
    // Point outside the room past the window wall — faces the exterior side.
    const outside = directSkyIlluminanceOverLz({ x: 2.5, y: 4.5, z: 0.8 }, w);
    expect(outside).toBe(0);
  });

  it("scales linearly with visible light transmittance", () => {
    const p = { x: 2.5, y: 2, z: 0.8 };
    const e075 = directSkyIlluminanceOverLz(p, sideWindow(0.75));
    const e0375 = directSkyIlluminanceOverLz(p, sideWindow(0.375));
    expect(e075).toBeGreaterThan(0);
    expect(e0375 / e075).toBeCloseTo(0.5, 5);
  });

  it("computes DF independent of design outdoor lux, and lux = DF × Eext", () => {
    const windows = [sideWindow(0.75)];
    const base = {
      room: {
        width: 5,
        depth: 4,
        height: 3,
        reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
        workplaneHeight: 0.8,
      },
      windows,
      grid: { spacing: 0.5 },
    };
    const a = calculateDaylight({ ...base, designOutdoorHorizontalLux: 10_000 });
    const b = calculateDaylight({ ...base, designOutdoorHorizontalLux: 5_000 });
    expect(a.summary.dfAve).toBeGreaterThan(0.005);
    expect(a.summary.dfAve).toBeLessThan(0.2);
    expect(a.summary.dfAve).toBeCloseTo(b.summary.dfAve, 8);
    expect(a.summary.eave).toBeCloseTo(a.summary.dfAve * 10_000, 4);
    expect(b.summary.eave).toBeCloseTo(b.summary.dfAve * 5_000, 4);
    expect(a.designOutdoorHorizontalLux).toBe(DEFAULT_DESIGN_OUTDOOR_HORIZONTAL_LUX);
    expect(a.meta.method).toBe("direct_sky_irc_erc_cie_overcast");
    expect(a.meta.includesErc).toBe(true);
    expect(a.meta.ercBoostLux!).toBeGreaterThan(0);
    expect(a.meta.includesIrc).toBe(true);
    expect(a.meta.ircBoostLux!).toBeGreaterThan(0);
    expect(a.grid.df.length).toBe(a.grid.nx * a.grid.ny);
    expect(a.grid.lux.length).toBe(a.grid.df.length);
  });

  it("leaves far-from-window samples darker than near-window samples", () => {
    const results = calculateDaylight({
      room: {
        width: 5,
        depth: 4,
        height: 3,
        reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
        workplaneHeight: 0.8,
      },
      windows: [sideWindow(0.75)],
      grid: { spacing: 0.5 },
      designOutdoorHorizontalLux: 10_000,
    });
    // Near the window wall (high local y) vs deep into the room (low local y).
    const { nx, ny, lux } = results.grid;
    const nearIdx = (ny - 1) * nx + Math.floor(nx / 2);
    const farIdx = 0 * nx + Math.floor(nx / 2);
    expect(lux[nearIdx]!).toBeGreaterThan(lux[farIdx]!);
  });
});
