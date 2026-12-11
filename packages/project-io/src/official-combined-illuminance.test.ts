import { describe, expect, it } from "vitest";
import type { CalcResults, DaylightResults } from "../../solver/src/types";
import {
  combineElectricAndDaylight,
  officialDisplayIlluminanceResults,
} from "./official-combined-illuminance";
import type { ResultsV2 } from "./types";

function electric(lux: number[]): CalcResults {
  const n = Math.sqrt(lux.length);
  const nx = Number.isInteger(n) ? n : lux.length;
  const ny = lux.length / nx;
  return {
    version: 1,
    grid: {
      originX: 0.25,
      originY: 0.25,
      spacing: 0.5,
      nx,
      ny,
      z: 0.8,
      lux,
    },
    summary: {
      eave: lux.reduce((a, b) => a + b, 0) / lux.length,
      emin: Math.min(...lux),
      emax: Math.max(...lux),
      uo: 0.5,
      ugr: null,
      lpd: null,
      totalWatts: 100,
      areaM2: 20,
    },
    meta: {
      interreflection: true,
      bounces: 2,
      calculatedAt: "2026-12-05T00:00:00.000Z",
      disclaimer: "electric",
    },
  };
}

function daylight(lux: number[], df?: number[]): DaylightResults {
  const n = lux.length;
  return {
    version: 1,
    skyType: "cie_overcast",
    designOutdoorHorizontalLux: 10000,
    grid: {
      originX: 0.25,
      originY: 0.25,
      spacing: 0.5,
      nx: n,
      ny: 1,
      z: 0.8,
      lux,
      df: df ?? lux.map((e) => e / 10000),
    },
    summary: {
      eave: lux.reduce((a, b) => a + b, 0) / lux.length,
      emin: Math.min(...lux),
      emax: Math.max(...lux),
      uo: 0.5,
      dfAve: 0.01,
      dfMin: 0.005,
      dfMax: 0.02,
    },
    meta: {
      method: "direct_sky_cie_overcast",
      calculatedAt: "2026-12-05T00:00:00.000Z",
      disclaimer: "daylight",
    },
  };
}

describe("combineElectricAndDaylight", () => {
  it("adds electric and daylight per point without double-counting", () => {
    const e = electric([100, 200, 300, 400]);
    // reshape electric to 4x1 for match with daylight helper above - fix grids
    e.grid.nx = 4;
    e.grid.ny = 1;
    const d = daylight([10, 20, 30, 40]);
    const c = combineElectricAndDaylight(e, d);
    expect(c).not.toBeNull();
    if (!c) return;
    expect(c.source).toBe("electric+daylight");
    expect(c.grid.lux).toEqual([110, 220, 330, 440]);
    expect(c.summary.eave).toBeCloseTo((110 + 220 + 330 + 440) / 4, 6);
    // originals unchanged
    expect(e.grid.lux).toEqual([100, 200, 300, 400]);
    expect(d.grid.lux).toEqual([10, 20, 30, 40]);
  });


  it("matches the sky type in the combined disclaimer", () => {
    const overcast = combineElectricAndDaylight(null, daylight([50, 60]));
    expect(overcast?.meta.disclaimer).toMatch(/CIE overcast daylight/);
    const clear = daylight([50, 60]);
    clear.skyType = "cie_clear";
    clear.meta.method = "direct_sky_sun_cie_clear";
    expect(combineElectricAndDaylight(null, clear)?.meta.disclaimer).toMatch(/CIE clear daylight/);
    const mid = daylight([50, 60]);
    mid.skyType = "cie_intermediate";
    mid.meta.method = "direct_sky_sun_cie_intermediate";
    expect(combineElectricAndDaylight(null, mid)?.meta.disclaimer).toMatch(/CIE intermediate daylight/);
  });

  it("equals daylight when there is no electric component", () => {
    const d = daylight([50, 60]);
    const c = combineElectricAndDaylight(null, d);
    expect(c?.source).toBe("daylight");
    expect(c?.grid.lux).toEqual([50, 60]);
  });

  it("returns null when daylight is missing (no invented combined)", () => {
    expect(combineElectricAndDaylight(electric([100]), null)).toBeNull();
    expect(combineElectricAndDaylight(null, null)).toBeNull();
  });

  it("returns null on mismatched grids instead of inventing a sum", () => {
    const e = electric([100, 200]);
    e.grid.nx = 2;
    e.grid.ny = 1;
    const d = daylight([10, 20, 30]);
    expect(combineElectricAndDaylight(e, d)).toBeNull();
  });
});

describe("officialDisplayIlluminanceResults", () => {
  it("prefers combined over electric for false colour display", () => {
    const e = electric([100]);
    e.grid.nx = 1;
    e.grid.ny = 1;
    const results: ResultsV2 = {
      version: 2,
      byRoomId: { r1: e },
      combinedByRoomId: {
        r1: {
          version: 1,
          source: "electric+daylight",
          grid: { ...e.grid, lux: [150] },
          summary: { eave: 150, emin: 150, emax: 150, uo: 1 },
          meta: { calculatedAt: "t", disclaimer: "c" },
        },
      },
    };
    const display = officialDisplayIlluminanceResults(results, "r1");
    expect(display?.grid.lux).toEqual([150]);
    expect(results.byRoomId.r1?.grid.lux).toEqual([100]);
  });

  it("falls back to electric when combined is absent", () => {
    const e = electric([80]);
    e.grid.nx = 1;
    e.grid.ny = 1;
    const results: ResultsV2 = { version: 2, byRoomId: { r1: e } };
    expect(officialDisplayIlluminanceResults(results, "r1")?.grid.lux).toEqual([80]);
  });
});
