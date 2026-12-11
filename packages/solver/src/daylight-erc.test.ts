import { describe, expect, it } from "vitest";
import {
  applyDaylightErc,
  calculateDaylight,
} from "./daylight";
import {
  DEFAULT_GROUND_REFLECTANCE,
  ERC_FORM_TO_WORKPLANE,
  externallyReflectedWorkplaneBoost,
} from "./interreflect";
import { solarPosition } from "./solar";
import type { DaylightWindowSpec } from "./types";

/** 5 m × 4 m × 3 m room; 2 m × 1.5 m window on the +Y wall (y = 4), sill 0.9 m. */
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

const reflectiveRoom = {
  width: 5,
  depth: 4,
  height: 3,
  reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
  workplaneHeight: 0.8,
};

describe("daylight externally reflected component (ERC)", () => {
  it("matches the simplified ground-façade formula for one window", () => {
    const windows = [sideWindow(0.75)];
    // Aw = 2 × 1.5 = 3; τAw = 2.25; E_g_vert = ρ·E/2; boost = τAw · E_g_vert · 0.4 / 20
    const expected =
      (2.25 * ((0.2 * 10_000) / 2) * ERC_FORM_TO_WORKPLANE) / 20;
    expect(externallyReflectedWorkplaneBoost(windows, reflectiveRoom, 10_000, 0.2)).toBeCloseTo(
      expected,
      10
    );
    expect(expected).toBeCloseTo(45, 10);
    expect(DEFAULT_GROUND_REFLECTANCE).toBe(0.2);
  });

  it("adds light versus IRC-only (ρ_ground > 0)", () => {
    const base = {
      room: reflectiveRoom,
      windows: [sideWindow()],
      grid: { spacing: 0.5 },
      designOutdoorHorizontalLux: 10_000,
      includeInternallyReflected: true,
    };
    const withErc = calculateDaylight({
      ...base,
      includeExternallyReflected: true,
      groundReflectance: 0.2,
    });
    const ircOnly = calculateDaylight({
      ...base,
      includeExternallyReflected: false,
      groundReflectance: 0.2,
    });
    expect(withErc.meta.includesErc).toBe(true);
    expect(withErc.meta.ercBoostLux!).toBeGreaterThan(0);
    expect(withErc.summary.eave).toBeGreaterThan(ircOnly.summary.eave);
    expect(ircOnly.meta.includesErc).toBe(false);
    expect(ircOnly.meta.ercBoostLux).toBe(0);
    expect(withErc.meta.method).toBe("direct_sky_irc_erc_cie_overcast");
    expect(ircOnly.meta.method).toBe("direct_sky_irc_cie_overcast");
  });

  it("does not add ERC when ρ_ground = 0", () => {
    const base = {
      room: reflectiveRoom,
      windows: [sideWindow()],
      grid: { spacing: 0.5 },
      designOutdoorHorizontalLux: 10_000,
      includeInternallyReflected: true,
      includeExternallyReflected: true,
    };
    const zeroG = calculateDaylight({ ...base, groundReflectance: 0 });
    const ircOnly = calculateDaylight({
      ...base,
      includeExternallyReflected: false,
      groundReflectance: 0.2,
    });
    expect(zeroG.meta.includesErc).toBe(true);
    expect(zeroG.meta.ercBoostLux).toBe(0);
    expect(zeroG.summary.eave).toBeCloseTo(ircOnly.summary.eave, 8);
    expect(zeroG.summary.dfAve!).toBeCloseTo(ircOnly.summary.dfAve!, 8);
  });

  it("raises overcast DF when ERC is included versus IRC-only", () => {
    const withErc = calculateDaylight({
      room: reflectiveRoom,
      windows: [sideWindow()],
      grid: { spacing: 0.5 },
      designOutdoorHorizontalLux: 10_000,
      includeInternallyReflected: true,
      includeExternallyReflected: true,
      groundReflectance: 0.2,
    });
    const ircOnly = calculateDaylight({
      room: reflectiveRoom,
      windows: [sideWindow()],
      grid: { spacing: 0.5 },
      designOutdoorHorizontalLux: 10_000,
      includeInternallyReflected: true,
      includeExternallyReflected: false,
    });
    expect(withErc.summary.dfAve!).toBeGreaterThan(ircOnly.summary.dfAve!);
    expect(withErc.summary.eave).toBeCloseTo(withErc.summary.dfAve! * 10_000, 4);
  });

  it("keeps daylight-off electric path unchanged (ERC is daylight-only)", () => {
    // ERC lives only in calculateDaylight; electric calculate is untouched.
    // Smoke: zero windows → ERC helper returns 0; applyDaylightErc with include false is identity.
    const lux = [100, 200, 300];
    const off = applyDaylightErc(lux, [sideWindow()], reflectiveRoom, 10_000, {
      includeExternallyReflected: false,
      groundReflectance: 0.2,
    });
    expect(off.includesErc).toBe(false);
    expect(off.ercBoostLux).toBe(0);
    expect(off.lux).toEqual(lux);
  });

  it("includes ERC in clear-sky daylight lux without inventing DF", () => {
    const solar = solarPosition({
      latitudeDeg: 22.3193,
      longitudeDeg: 114.1694,
      dateLocal: "2026-06-21",
      timeLocal: "12:00",
      utcOffsetHours: 8,
    });
    const base = {
      room: reflectiveRoom,
      windows: [sideWindow()],
      grid: { spacing: 0.5 },
      designOutdoorHorizontalLux: 10_000,
      skyType: "cie_clear" as const,
      solar,
      northDegCwFromPosY: 0,
      includeInternallyReflected: true,
    };
    const withErc = calculateDaylight({
      ...base,
      includeExternallyReflected: true,
      groundReflectance: 0.2,
    });
    const ircOnly = calculateDaylight({
      ...base,
      includeExternallyReflected: false,
    });
    expect(withErc.summary.dfAve).toBeNull();
    expect(withErc.meta.method).toBe("direct_sky_sun_irc_erc_cie_clear");
    expect(withErc.meta.ercBoostLux!).toBeGreaterThan(0);
    expect(withErc.summary.eave).toBeGreaterThan(ircOnly.summary.eave);
  });

  it("scales ERC linearly with ground reflectance", () => {
    const a = externallyReflectedWorkplaneBoost(
      [sideWindow()],
      reflectiveRoom,
      10_000,
      0.2
    );
    const b = externallyReflectedWorkplaneBoost(
      [sideWindow()],
      reflectiveRoom,
      10_000,
      0.4
    );
    expect(b / a).toBeCloseTo(2, 10);
  });
});
