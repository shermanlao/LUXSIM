import { describe, expect, it } from "vitest";
import { parseIes } from "../../photometry/src/index";
import { readFileSync } from "fs";
import path from "path";
import { calculate } from "./calculate";

const fixture = readFileSync(
  path.join(process.cwd(), "fixtures/sample-downlight.ies"),
  "utf8"
);

describe("calculate", () => {
  it("produces positive workplane lux for a centered downlight", () => {
    const { data } = parseIes(fixture);
    const results = calculate({
      room: {
        width: 4,
        depth: 4,
        height: 2.8,
        reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
        workplaneHeight: 0.75,
      },
      luminaires: [
        {
          id: "1",
          name: "Demo",
          position: { x: 2, y: 2, z: 2.6 },
          rotationDeg: 0,
          photometry: data,
          watts: 30,
        },
      ],
      grid: { spacing: 0.5 },
      interreflection: true,
      bounces: 2,
      computeUgr: true,
    });

    expect(results.summary.eave).toBeGreaterThan(50);
    expect(results.summary.emin).toBeGreaterThan(0);
    expect(results.summary.ugr).not.toBeNull();
    expect(results.grid.lux.length).toBe(results.grid.nx * results.grid.ny);
    expect(results.meta.disclaimer).toMatch(/design-assist/i);
    expect(results.summary.totalWatts).toBe(30);
    expect(results.summary.lpd).toBeCloseTo(30 / 16);
    expect(results.summary.annualEnergyKwh).toBeCloseTo((30 * 2500) / 1000);
    expect(results.summary.leni).toBeCloseTo(((30 * 2500) / 1000) / 16);
    expect(results.meta.annualOperatingHours).toBe(2500);
  });

  it("uses custom annual operating hours for energy and LENI", () => {
    const { data } = parseIes(fixture);
    const results = calculate({
      room: {
        width: 4,
        depth: 4,
        height: 2.8,
        reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
        workplaneHeight: 0.75,
      },
      luminaires: [
        {
          id: "1",
          name: "Demo",
          position: { x: 2, y: 2, z: 2.6 },
          rotationDeg: 0,
          photometry: data,
          watts: 40,
        },
      ],
      grid: { spacing: 0.5 },
      interreflection: false,
      bounces: 0,
      computeUgr: false,
      annualOperatingHours: 2000,
    });
    expect(results.summary.totalWatts).toBe(40);
    expect(results.summary.annualEnergyKwh).toBeCloseTo(80);
    expect(results.summary.leni).toBeCloseTo(80 / 16);
    expect(results.meta.annualOperatingHours).toBe(2000);
  });

  it("applies occupancy and constant-illuminance factors to energy and LENI", () => {
    const { data } = parseIes(fixture);
    const results = calculate({
      room: {
        width: 4,
        depth: 4,
        height: 2.8,
        reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
        workplaneHeight: 0.75,
      },
      luminaires: [
        {
          id: "1",
          name: "Demo",
          position: { x: 2, y: 2, z: 2.6 },
          rotationDeg: 0,
          photometry: data,
          watts: 40,
        },
      ],
      grid: { spacing: 0.5 },
      interreflection: false,
      bounces: 0,
      computeUgr: false,
      annualOperatingHours: 2000,
      occupancyFactor: 0.5,
      constantIlluminanceFactor: 0.8,
      daylightDependencyFactor: 0.5,
    });
    // 40 W × 2000 h × 0.5 × 0.8 × 0.5 / 1000 = 16 kWh/a
    expect(results.summary.totalWatts).toBe(40);
    expect(results.summary.lpd).toBeCloseTo(40 / 16);
    expect(results.summary.annualEnergyKwh).toBeCloseTo(16);
    expect(results.summary.leni).toBeCloseTo(16 / 16);
    expect(results.meta.occupancyFactor).toBe(0.5);
    expect(results.meta.constantIlluminanceFactor).toBe(0.8);
    expect(results.meta.daylightDependencyFactor).toBe(0.5);
  });

  it("leaves energy empty when there are no fixtures", () => {
    const results = calculate({
      room: {
        width: 4,
        depth: 4,
        height: 2.8,
        reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
        workplaneHeight: 0.75,
      },
      luminaires: [],
      grid: { spacing: 0.5 },
      interreflection: false,
      bounces: 0,
      computeUgr: false,
    });
    expect(results.summary.totalWatts).toBe(0);
    expect(results.summary.lpd).toBeNull();
    expect(results.summary.annualEnergyKwh).toBeNull();
    expect(results.summary.leni).toBeNull();
  });

  it("leaves UGR empty when there are no fixtures", () => {
    const results = calculate({
      room: {
        width: 4,
        depth: 4,
        height: 2.8,
        reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
        workplaneHeight: 0.75,
      },
      luminaires: [],
      grid: { spacing: 0.5 },
      interreflection: false,
      bounces: 0,
      computeUgr: true,
    });
    expect(results.summary.ugr).toBeNull();
    expect(results.ugrObservers).toBeUndefined();
    expect(results.summary.totalWatts).toBe(0);
    expect(results.summary.annualEnergyKwh).toBeNull();
  });

});
