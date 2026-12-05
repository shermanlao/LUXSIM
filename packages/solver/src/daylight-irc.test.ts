import { describe, expect, it } from "vitest";
import { combineElectricAndDaylight } from "../../project-io/src/official-combined-illuminance";
import { calculateDaylight } from "./daylight";
import { interreflectedWorkplaneBoost } from "./interreflect";
import { solarPosition } from "./solar";
import type { CalcResults, DaylightWindowSpec } from "./types";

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

const blackRoom = {
  ...reflectiveRoom,
  reflectance: { floor: 0, ceiling: 0, walls: 0 },
};

describe("daylight internally reflected component (IRC)", () => {
  it("adds a positive IRC boost in a simple room with one window and reflective surfaces", () => {
    const withIrc = calculateDaylight({
      room: reflectiveRoom,
      windows: [sideWindow()],
      grid: { spacing: 0.5 },
      designOutdoorHorizontalLux: 10_000,
      includeInternallyReflected: true,
      bounces: 2,
    });
    const directOnly = calculateDaylight({
      room: reflectiveRoom,
      windows: [sideWindow()],
      grid: { spacing: 0.5 },
      designOutdoorHorizontalLux: 10_000,
      includeInternallyReflected: false,
    });
    expect(withIrc.meta.includesIrc).toBe(true);
    expect(withIrc.meta.ircBoostLux!).toBeGreaterThan(0);
    expect(withIrc.summary.eave).toBeGreaterThan(directOnly.summary.eave);
    // Uniform add: every interior sample rises by the same IRC lux.
    expect(withIrc.summary.eave - directOnly.summary.eave).toBeCloseTo(
      withIrc.meta.ircBoostLux!,
      6
    );
    expect(withIrc.meta.method).toBe("direct_sky_irc_erc_cie_overcast");
    expect(directOnly.meta.method).toBe("direct_sky_erc_cie_overcast");
  });

  it("raises overcast DF when IRC is included versus direct-only", () => {
    const withIrc = calculateDaylight({
      room: reflectiveRoom,
      windows: [sideWindow()],
      grid: { spacing: 0.5 },
      designOutdoorHorizontalLux: 10_000,
      includeInternallyReflected: true,
    });
    const directOnly = calculateDaylight({
      room: reflectiveRoom,
      windows: [sideWindow()],
      grid: { spacing: 0.5 },
      designOutdoorHorizontalLux: 10_000,
      includeInternallyReflected: false,
    });
    expect(withIrc.summary.dfAve!).toBeGreaterThan(directOnly.summary.dfAve!);
    expect(withIrc.summary.eave).toBeCloseTo(withIrc.summary.dfAve! * 10_000, 4);
    // Documented comparison hook: includeInternallyReflected:false recovers the prior direct-only slice.
    expect(directOnly.meta.includesIrc).toBe(false);
    expect(directOnly.meta.ircBoostLux).toBe(0);
  });

  it("does not double-count: total = direct + IRC boost, matching interreflectedWorkplaneBoost", () => {
    const directOnly = calculateDaylight({
      room: reflectiveRoom,
      windows: [sideWindow()],
      grid: { spacing: 0.5 },
      designOutdoorHorizontalLux: 10_000,
      includeInternallyReflected: false,
    });
    const withIrc = calculateDaylight({
      room: reflectiveRoom,
      windows: [sideWindow()],
      grid: { spacing: 0.5 },
      designOutdoorHorizontalLux: 10_000,
      includeInternallyReflected: true,
      bounces: 2,
    });
    const expectedIrc = interreflectedWorkplaneBoost(
      reflectiveRoom,
      directOnly.summary.eave,
      2
    );
    expect(withIrc.meta.ircBoostLux!).toBeCloseTo(expectedIrc, 8);
    for (let i = 0; i < withIrc.grid.lux.length; i += 1) {
      expect(withIrc.grid.lux[i]!).toBeCloseTo(directOnly.grid.lux[i]! + expectedIrc, 8);
    }
  });

  it("yields zero IRC on black surfaces (ρ = 0)", () => {
    const black = calculateDaylight({
      room: blackRoom,
      windows: [sideWindow()],
      grid: { spacing: 0.5 },
      designOutdoorHorizontalLux: 10_000,
      includeInternallyReflected: true,
    });
    const direct = calculateDaylight({
      room: blackRoom,
      windows: [sideWindow()],
      grid: { spacing: 0.5 },
      designOutdoorHorizontalLux: 10_000,
      includeInternallyReflected: false,
    });
    expect(black.meta.ircBoostLux).toBe(0);
    expect(black.summary.eave).toBeCloseTo(direct.summary.eave, 8);
  });

  it("includes IRC in clear-sky daylight lux without inventing DF", () => {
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
    };
    const withIrc = calculateDaylight({ ...base, includeInternallyReflected: true });
    const direct = calculateDaylight({ ...base, includeInternallyReflected: false });
    expect(withIrc.summary.dfAve).toBeNull();
    expect(withIrc.meta.method).toBe("direct_sky_sun_irc_erc_cie_clear");
    expect(withIrc.meta.ircBoostLux!).toBeGreaterThan(0);
    expect(withIrc.summary.eave).toBeGreaterThan(direct.summary.eave);
  });

  it("leaves electric interreflection math unchanged (shared boost helper, daylight-gated separately)", () => {
    // Electric-only path uses the same helper; daylight IRC must not alter its formula.
    const a = interreflectedWorkplaneBoost(reflectiveRoom, 400, 2);
    const b = interreflectedWorkplaneBoost(reflectiveRoom, 400, 2);
    expect(a).toBe(b);
    expect(a).toBeGreaterThan(0);
    expect(interreflectedWorkplaneBoost(blackRoom, 400, 2)).toBe(0);
  });

  it("combined illuminance equals electric + (direct daylight + ERC + IRC)", () => {
    const daylight = calculateDaylight({
      room: reflectiveRoom,
      windows: [sideWindow()],
      grid: { spacing: 1 },
      designOutdoorHorizontalLux: 10_000,
      includeInternallyReflected: true,
    });
    const direct = calculateDaylight({
      room: reflectiveRoom,
      windows: [sideWindow()],
      grid: { spacing: 1 },
      designOutdoorHorizontalLux: 10_000,
      includeInternallyReflected: false,
    });
    const electric: CalcResults = {
      version: 1,
      grid: {
        originX: daylight.grid.originX,
        originY: daylight.grid.originY,
        spacing: daylight.grid.spacing,
        nx: daylight.grid.nx,
        ny: daylight.grid.ny,
        z: daylight.grid.z,
        lux: daylight.grid.lux.map(() => 200),
      },
      summary: {
        eave: 200,
        emin: 200,
        emax: 200,
        uo: 1,
        ugr: null,
        lpd: null,
        totalWatts: 0,
        areaM2: 20,
      },
      meta: {
        interreflection: false,
        bounces: 0,
        calculatedAt: "2026-12-05T00:00:00.000Z",
        disclaimer: "test",
      },
    };
    const combined = combineElectricAndDaylight(electric, daylight);
    expect(combined).not.toBeNull();
    if (!combined) return;
    for (let i = 0; i < combined.grid.lux.length; i += 1) {
      expect(combined.grid.lux[i]!).toBeCloseTo(200 + daylight.grid.lux[i]!, 8);
      expect(daylight.grid.lux[i]!).toBeCloseTo(
        direct.grid.lux[i]! + (daylight.meta.ircBoostLux ?? 0),
        8
      );
      // direct here still includes default ERC; difference is IRC only.
    }
  });
});
