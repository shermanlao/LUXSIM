import { describe, expect, it } from "vitest";
import {
  calculateDaylight,
  directSkyIlluminanceOverLzFromSkylight,
  sunRayHitsSkylight,
} from "./daylight";
import type { DaylightSkylightSpec } from "./types";

function centreSkylight(tau = 0.75): DaylightSkylightSpec {
  return {
    minX: 1.5,
    minY: 1.5,
    maxX: 3.5,
    maxY: 2.5,
    zM: 3,
    visibleLightTransmittance: tau,
  };
}

describe("official skylight daylight math", () => {
  it("scales linearly with τ and lights the workplane under the opening", () => {
    const p = { x: 2.5, y: 2, z: 0.8 };
    const e075 = directSkyIlluminanceOverLzFromSkylight(p, centreSkylight(0.75));
    const e0375 = directSkyIlluminanceOverLzFromSkylight(p, centreSkylight(0.375));
    expect(e075).toBeGreaterThan(0);
    expect(e0375 / e075).toBeCloseTo(0.5, 5);
  });

  it("adds skylight-only overcast DF without windows", () => {
    const results = calculateDaylight({
      room: {
        width: 5,
        depth: 4,
        height: 3,
        reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
        workplaneHeight: 0.8,
      },
      windows: [],
      skylights: [centreSkylight(0.75)],
      grid: { spacing: 0.5 },
      designOutdoorHorizontalLux: 10_000,
      includeExternallyReflected: true,
      includeInternallyReflected: true,
    });
    expect(results.summary.dfAve).toBeGreaterThan(0.01);
    expect(results.summary.eave).toBeCloseTo(results.summary.dfAve * 10_000, 2);
    expect(results.meta.method).toBe("direct_sky_irc_erc_cie_overcast");
  });

  it("detects a vertical sun ray through the skylight and rejects after sunset direction", () => {
    const sky = centreSkylight();
    const p = { x: 2.5, y: 2, z: 0.8 };
    expect(sunRayHitsSkylight(p, { x: 0, y: 0, z: 1 }, sky)).toBe(true);
    expect(sunRayHitsSkylight(p, { x: 0, y: 0, z: -1 }, sky)).toBe(false);
    expect(sunRayHitsSkylight(p, { x: 1, y: 0, z: 0.05 }, sky)).toBe(false);
  });
});
