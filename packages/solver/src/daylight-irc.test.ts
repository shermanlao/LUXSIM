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
    // Per-point IRC: the mean rise equals meta.ircBoostLux (mean IRC over inside samples).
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

  it("does not double-count: total = (direct + ERC) + per-point IRC, and IRC is no longer the uniform boost", () => {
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
    const irc = withIrc.grid.lux.map((e, i) => e - directOnly.grid.lux[i]!);
    for (const v of irc) expect(v).toBeGreaterThan(0);
    const meanIrc = irc.reduce((a, b) => a + b, 0) / irc.length;
    expect(withIrc.meta.ircBoostLux!).toBeCloseTo(meanIrc, 8);
    // The old uniform box-room boost is not used any more.
    const oldUniform = interreflectedWorkplaneBoost(reflectiveRoom, directOnly.summary.eave, 2);
    expect(Math.abs(meanIrc - oldUniform)).toBeGreaterThan(1);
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

  it("leaves the legacy uniform boost helper deterministic (no longer used by daylight IRC)", () => {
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
    let ircSum = 0;
    for (let i = 0; i < combined.grid.lux.length; i += 1) {
      expect(combined.grid.lux[i]!).toBeCloseTo(200 + daylight.grid.lux[i]!, 8);
      // direct here still includes default ERC; difference is the per-point IRC only.
      const irc = daylight.grid.lux[i]! - direct.grid.lux[i]!;
      expect(irc).toBeGreaterThan(0);
      ircSum += irc;
    }
    expect(ircSum / combined.grid.lux.length).toBeCloseTo(daylight.meta.ircBoostLux ?? 0, 8);
  });
});

describe("daylight IRC from daylight-driven enclosure radiosity", () => {
  type Opts = Parameters<typeof calculateDaylight>[0];
  const base = (over: Partial<Opts> = {}): Opts => ({
    room: reflectiveRoom,
    windows: [sideWindow()],
    grid: { spacing: 0.5 },
    designOutdoorHorizontalLux: 10_000,
    bounces: 2,
    ...over,
  });
  const ircOf = (over: Partial<Opts> = {}) => {
    const on = calculateDaylight(base({ ...over, includeInternallyReflected: true }));
    const off = calculateDaylight(base({ ...over, includeInternallyReflected: false }));
    return {
      on,
      off,
      irc: on.grid.lux.map((e, i) => e - off.grid.lux[i]!),
    };
  };
  const mean = (a: number[]) => a.reduce((s, e) => s + e, 0) / Math.max(a.length, 1);

  it("IRC varies across the workplane (overcast, clear, intermediate)", () => {
    const solar = solarPosition({
      latitudeDeg: 22.3193,
      longitudeDeg: 114.1694,
      dateLocal: "2026-06-21",
      timeLocal: "12:00",
      utcOffsetHours: 8,
    });
    for (const skyType of ["cie_overcast", "cie_clear", "cie_intermediate"] as const) {
      const { irc } = ircOf({ skyType, solar, northDegCwFromPosY: 0 });
      expect(Math.min(...irc)).toBeGreaterThan(0);
      expect(Math.max(...irc) - Math.min(...irc)).toBeGreaterThan(1);
    }
  });

  it("higher surface reflectance raises IRC", () => {
    const def = ircOf();
    const high = ircOf({
      room: { ...reflectiveRoom, reflectance: { floor: 0.5, ceiling: 0.8, walls: 0.7 } },
    });
    expect(mean(def.irc)).toBeGreaterThan(0);
    expect(mean(high.irc)).toBeGreaterThan(mean(def.irc));
    expect(high.on.meta.ircBoostLux!).toBeGreaterThan(def.on.meta.ircBoostLux!);
  });

  it("black surfaces give zero IRC at every point", () => {
    const { on, off } = ircOf({ room: blackRoom });
    for (let i = 0; i < on.grid.lux.length; i += 1) {
      expect(on.grid.lux[i]!).toBeCloseTo(off.grid.lux[i]!, 10);
    }
    expect(on.meta.ircBoostLux).toBe(0);
  });

  it("includeInternallyReflected false gives no IRC", () => {
    const off = calculateDaylight(base({ includeInternallyReflected: false }));
    const noErc = calculateDaylight(
      base({ includeInternallyReflected: false, includeExternallyReflected: false })
    );
    expect(off.meta.includesIrc).toBe(false);
    expect(off.meta.ircBoostLux).toBe(0);
    // Direct + ERC only: removing ERC leaves the pure direct field, never negative.
    for (let i = 0; i < off.grid.lux.length; i += 1) {
      expect(off.grid.lux[i]!).toBeGreaterThanOrEqual(noErc.grid.lux[i]! - 1e-9);
    }
  });

  it("ERC contributes to IRC: IRC with ERC on is larger than with ERC off", () => {
    const withErc = ircOf({ includeExternallyReflected: true, groundReflectance: 0.2 });
    const noErc = ircOf({ includeExternallyReflected: false });
    expect(noErc.on.meta.ercBoostLux).toBe(0);
    expect(mean(withErc.irc)).toBeGreaterThan(mean(noErc.irc));
  });

  // L-shaped 6×6 m AABB with the 3×3 m corner x>3, y>3 cut away; window on y = 0.
  const lPoly = [
    { x: 0, y: 0 },
    { x: 6, y: 0 },
    { x: 6, y: 3 },
    { x: 3, y: 3 },
    { x: 3, y: 6 },
    { x: 0, y: 6 },
  ];
  const inL = (x: number, y: number) => !(x > 3 && y > 3);
  const lRoom = { ...reflectiveRoom, width: 6, depth: 6 };
  const lWindow: DaylightWindowSpec = {
    a: { x: 1, y: 0 },
    b: { x: 2.5, y: 0 },
    sillHeightM: 0.9,
    heightM: 1.5,
    inward: { x: 0, y: 1 },
    visibleLightTransmittance: 0.75,
  };
  const cellCentre = (g: { originX: number; originY: number; spacing: number; nx: number }, i: number) => ({
    x: g.originX + (i % g.nx) * g.spacing,
    y: g.originY + Math.floor(i / g.nx) * g.spacing,
  });

  it("L-shaped polygon: notch stays 0 and IRC differs from the AABB rectangle", () => {
    const l = ircOf({ room: lRoom, windows: [lWindow], polygon: lPoly, pointInside: inL });
    const rect = ircOf({ room: lRoom, windows: [lWindow] });
    let notch = 0;
    let diffInside = 0;
    for (let i = 0; i < l.on.grid.lux.length; i += 1) {
      const c = cellCentre(l.on.grid, i);
      if (!inL(c.x, c.y)) {
        notch += 1;
        expect(l.on.grid.lux[i]).toBe(0);
        expect(l.off.grid.lux[i]).toBe(0);
        expect(l.irc[i]).toBe(0);
      } else if (Math.abs(l.irc[i]! - rect.irc[i]!) > 0.5) {
        diffInside += 1;
      }
    }
    expect(notch).toBeGreaterThan(0);
    expect(diffInside).toBeGreaterThan(0);
  });

  it("L polygon is used by the enclosure: same L mask without polygon (AABB rectangle) gives different IRC", () => {
    const l = ircOf({ room: lRoom, windows: [lWindow], polygon: lPoly, pointInside: inL });
    const maskedRect = ircOf({ room: lRoom, windows: [lWindow], pointInside: inL });
    let diff = 0;
    for (let i = 0; i < l.on.grid.lux.length; i += 1) {
      const c = cellCentre(l.on.grid, i);
      if (!inL(c.x, c.y)) {
        expect(maskedRect.irc[i]).toBe(0);
        continue;
      }
      if (Math.abs(l.irc[i]! - maskedRect.irc[i]!) > 0.5) diff += 1;
    }
    expect(diff).toBeGreaterThan(0);
  });

  it("no polygon supplied falls back to the AABB rectangle", () => {
    const a = calculateDaylight(base());
    const b = calculateDaylight(
      base({
        polygon: [
          { x: 0, y: 0 },
          { x: 5, y: 0 },
          { x: 5, y: 4 },
          { x: 0, y: 4 },
        ],
      })
    );
    for (let i = 0; i < a.grid.lux.length; i += 1) {
      expect(b.grid.lux[i]!).toBeCloseTo(a.grid.lux[i]!, 10);
    }
  });
});
