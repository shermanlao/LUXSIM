import { describe, expect, it } from "vitest";
import {
  AUTOMATIC_DAYLIGHT_CONTROL_FACTOR,
  AUTOMATIC_DAYLIGHT_SUPPLY_CAP,
  DEFAULT_ANNUAL_OPERATING_HOURS,
  DEFAULT_AUTOMATIC_DAYLIGHT_DIMMING,
  DEFAULT_CONSTANT_ILLUMINANCE_FACTOR,
  DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR,
  DEFAULT_MAINTAINED_TARGET_LUX,
  DEFAULT_OCCUPANCY_FACTOR,
  clampAnnualOperatingHours,
  clampOfficialEnergyFactor,
  parseOfficialAnnualOperatingHoursInput,
  parseOfficialEnergyFactorInput,
  formatAnnualEnergyKwh,
  formatInstalledPowerW,
  formatLeni,
  officialLightingEnergyMetrics,
  officialNormalizeEnergySettings,
  officialResolveDaylightDependencyFactor,
  resultsStripEnergyMetrics,
} from "./official-energy";

describe("official lighting energy", () => {
  it("defaults annual operating hours to 2500 h/a and Fo/Fc/Fd to 1.0", () => {
    expect(DEFAULT_ANNUAL_OPERATING_HOURS).toBe(2500);
    expect(DEFAULT_OCCUPANCY_FACTOR).toBe(1);
    expect(DEFAULT_CONSTANT_ILLUMINANCE_FACTOR).toBe(1);
    expect(DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR).toBe(1);
    expect(DEFAULT_AUTOMATIC_DAYLIGHT_DIMMING).toBe(false);
    const normalized = officialNormalizeEnergySettings(undefined);
    expect(normalized.annualOperatingHours).toBe(2500);
    expect(normalized.occupancyFactor).toBe(1);
    expect(normalized.constantIlluminanceFactor).toBe(1);
    expect(normalized.daylightDependencyFactor).toBe(1);
    expect(normalized.automaticDaylightDimming).toBe(false);
    expect(officialNormalizeEnergySettings({}).occupancyFactor).toBe(1);
    expect(officialNormalizeEnergySettings({}).constantIlluminanceFactor).toBe(1);
    expect(officialNormalizeEnergySettings({}).daylightDependencyFactor).toBe(1);
    expect(officialNormalizeEnergySettings({}).automaticDaylightDimming).toBe(false);
  });

  it("persists occupancy, constant-illuminance, daylight-dependency, and auto-dimming", () => {
    const normalized = officialNormalizeEnergySettings({
      annualOperatingHours: 2000,
      occupancyFactor: 0.8,
      constantIlluminanceFactor: 0.9,
      daylightDependencyFactor: 0.7,
      automaticDaylightDimming: true,
    });
    expect(normalized).toEqual({
      annualOperatingHours: 2000,
      occupancyFactor: 0.8,
      constantIlluminanceFactor: 0.9,
      daylightDependencyFactor: 0.7,
      automaticDaylightDimming: true,
      // Defaults filled in by normalization for the later energy settings.
      daylightControlType: "automatic-continuous-dimming",
      controlStandbyPowerDensity: 0,
      emergencyChargingPowerDensity: 0,
      occupancyControlType: "manual-on-off",
      constantIlluminanceControl: "none",
    });
  });

  it("clamps hours to 0–8760", () => {
    expect(clampAnnualOperatingHours(-10)).toBe(0);
    expect(clampAnnualOperatingHours(9000)).toBe(8760);
    expect(clampAnnualOperatingHours("3000")).toBe(3000);
    expect(clampAnnualOperatingHours("nope")).toBe(2500);
  });

  it("clamps Fo/Fc/Fd to 0–1", () => {
    expect(clampOfficialEnergyFactor(-0.2)).toBe(0);
    expect(clampOfficialEnergyFactor(1.5)).toBe(1);
    expect(clampOfficialEnergyFactor("0.75")).toBe(0.75);
    expect(clampOfficialEnergyFactor("nope", 1)).toBe(1);
    expect(parseOfficialEnergyFactorInput("-0.3")).toBe(0);
    expect(parseOfficialEnergyFactorInput("1.2")).toBe(1);
  });

  it("parses typed negative hours to 0 (not a positive value)", () => {
    expect(parseOfficialAnnualOperatingHoursInput("-10")).toBe(0);
    expect(parseOfficialAnnualOperatingHoursInput(-10)).toBe(0);
    expect(parseOfficialAnnualOperatingHoursInput("-")).toBe(0);
    expect(parseOfficialAnnualOperatingHoursInput("8761")).toBe(8760);
    expect(parseOfficialAnnualOperatingHoursInput("2000")).toBe(2000);
    expect(parseOfficialAnnualOperatingHoursInput("010")).toBe(10);
  });

  it("computes energy = watts × hours / 1000 and LENI = energy / area at Fo=Fc=Fd=1", () => {
    // 480 W × 2500 h / 1000 = 1200 kWh/a; area 100 m² → LENI 12; LPD 4.8
    const m = officialLightingEnergyMetrics(480, 100, 2500);
    expect(m.installedPowerW).toBe(480);
    expect(m.lpd).toBeCloseTo(4.8);
    expect(m.annualEnergyKwh).toBeCloseTo(1200);
    expect(m.leni).toBeCloseTo(12);
    expect(m.annualOperatingHours).toBe(2500);
    expect(m.occupancyFactor).toBe(1);
    expect(m.constantIlluminanceFactor).toBe(1);
    expect(m.daylightDependencyFactor).toBe(1);
  });

  it("keeps parent 60 W / 20 m² / 2500 h numbers at default factors", () => {
    const m = officialLightingEnergyMetrics(60, 20, 2500, 1, 1, 1);
    expect(m.installedPowerW).toBe(60);
    expect(m.lpd).toBeCloseTo(3);
    expect(m.annualEnergyKwh).toBeCloseTo(150);
    expect(m.leni).toBeCloseTo(7.5);
  });

  it("scales energy with Fo, Fc, and Fd without changing power or LPD", () => {
    const base = officialLightingEnergyMetrics(60, 20, 2500, 1, 1, 1);
    expect(base.annualEnergyKwh).toBeCloseTo(150);
    expect(base.leni).toBeCloseTo(7.5);
    expect(base.lpd).toBeCloseTo(3);
    const foOnly = officialLightingEnergyMetrics(60, 20, 2500, 0.5, 1, 1);
    expect(foOnly.annualEnergyKwh).toBeCloseTo(75);
    expect(foOnly.leni).toBeCloseTo(3.75);
    expect(foOnly.installedPowerW).toBe(60);
    expect(foOnly.lpd).toBeCloseTo(3);
    const both = officialLightingEnergyMetrics(60, 20, 2500, 0.5, 0.8, 1);
    expect(both.annualEnergyKwh).toBeCloseTo(60);
    expect(both.leni).toBeCloseTo(3);
    expect(both.lpd).toBeCloseTo(3);
    const withFd = officialLightingEnergyMetrics(60, 20, 2500, 1, 1, 0.5);
    expect(withFd.annualEnergyKwh).toBeCloseTo(75);
    expect(withFd.leni).toBeCloseTo(3.75);
    expect(withFd.installedPowerW).toBe(60);
    expect(withFd.lpd).toBeCloseTo(3);
    expect(withFd.daylightDependencyFactor).toBe(0.5);
    const all = officialLightingEnergyMetrics(60, 20, 2500, 0.5, 0.8, 0.5);
    expect(all.annualEnergyKwh).toBeCloseTo(30);
    expect(all.leni).toBeCloseTo(1.5);
    expect(all.lpd).toBeCloseTo(3);
  });

  it("zero Fo, Fc, or Fd yields zero energy and LENI, not invented positives", () => {
    const fo0 = officialLightingEnergyMetrics(60, 20, 2500, 0, 1, 1);
    expect(fo0.annualEnergyKwh).toBe(0);
    expect(fo0.leni).toBe(0);
    expect(fo0.installedPowerW).toBe(60);
    expect(fo0.lpd).toBeCloseTo(3);
    const fc0 = officialLightingEnergyMetrics(60, 20, 2500, 1, 0, 1);
    expect(fc0.annualEnergyKwh).toBe(0);
    expect(fc0.leni).toBe(0);
    const fd0 = officialLightingEnergyMetrics(60, 20, 2500, 1, 1, 0);
    expect(fd0.annualEnergyKwh).toBe(0);
    expect(fd0.leni).toBe(0);
    expect(fd0.installedPowerW).toBe(60);
    expect(fd0.lpd).toBeCloseTo(3);
    expect(fd0.daylightDependencyFactor).toBe(0);
  });

  it("scales energy with hours and keeps LPD from watts/area", () => {
    const a = officialLightingEnergyMetrics(100, 50, 2000);
    expect(a.lpd).toBeCloseTo(2);
    expect(a.annualEnergyKwh).toBeCloseTo(200);
    expect(a.leni).toBeCloseTo(4);
    const b = officialLightingEnergyMetrics(100, 50, 1000);
    expect(b.annualEnergyKwh).toBeCloseTo(100);
    expect(b.leni).toBeCloseTo(2);
    expect(b.lpd).toBeCloseTo(2);
  });

  it("zero fixtures → empty energy (not invented numbers)", () => {
    const m = officialLightingEnergyMetrics(0, 80, 2500, 0.5, 0.5, 0.5);
    expect(m.installedPowerW).toBe(0);
    expect(m.lpd).toBeNull();
    expect(m.annualEnergyKwh).toBeNull();
    expect(m.leni).toBeNull();
    expect(formatInstalledPowerW(0)).toBe("—");
    expect(formatAnnualEnergyKwh(null)).toBe("—");
    expect(formatLeni(null)).toBe("—");
    const strip = resultsStripEnergyMetrics(0, 80, 2500, 0.5, 0.5, 0.5);
    expect(strip.power).toBe("—");
    expect(strip.energy).toBe("—");
    expect(strip.leni).toBe("—");
    expect(strip.hoursSub).toBe("2500 h/a");
  });

  it("unusable area keeps energy from watts×hours×Fo×Fc×Fd but null LPD/LENI", () => {
    const m = officialLightingEnergyMetrics(100, 0, 2500, 0.5, 1, 0.8);
    expect(m.annualEnergyKwh).toBeCloseTo(100);
    expect(m.lpd).toBeNull();
    expect(m.leni).toBeNull();
  });

  it("keeps user-set Fd when automatic daylight-linked dimming is off", () => {
    const r = officialResolveDaylightDependencyFactor({
      automaticDaylightDimming: false,
      userDaylightDependencyFactor: 0.7,
      daylightMeanLux: 400,
      maintainedTargetLux: 500,
    });
    expect(r.source).toBe("user");
    expect(r.daylightDependencyFactor).toBe(0.7);
    expect(r.daylightSupplyFactor).toBeNull();
  });

  it("falls back to user-set Fd when automatic dimming is on but daylight is missing", () => {
    const r = officialResolveDaylightDependencyFactor({
      automaticDaylightDimming: true,
      userDaylightDependencyFactor: 0.85,
      maintainedTargetLux: 500,
    });
    expect(r.source).toBe("user-fallback-no-daylight");
    expect(r.daylightDependencyFactor).toBe(0.85);
  });

  it("derives Fd from daylight with simplified EN 15193-style FDS×FDC", () => {
    expect(DEFAULT_MAINTAINED_TARGET_LUX).toBe(500);
    expect(AUTOMATIC_DAYLIGHT_SUPPLY_CAP).toBe(0.8);
    expect(AUTOMATIC_DAYLIGHT_CONTROL_FACTOR).toBe(0.9);
    // Ēd = Em → γ = 1 → FDS = 0.8 → Fd = 1 − 0.72 = 0.28
    const full = officialResolveDaylightDependencyFactor({
      automaticDaylightDimming: true,
      userDaylightDependencyFactor: 1,
      daylightMeanLux: 500,
      maintainedTargetLux: 500,
    });
    expect(full.source).toBe("automatic-daylight");
    expect(full.daylightRatio).toBeCloseTo(1);
    expect(full.daylightSupplyFactor).toBeCloseTo(0.8);
    expect(full.daylightControlFactor).toBeCloseTo(0.9);
    expect(full.daylightDependencyFactor).toBeCloseTo(0.28);
    // Ēd = 0 → Fd = 1
    const dark = officialResolveDaylightDependencyFactor({
      automaticDaylightDimming: true,
      userDaylightDependencyFactor: 0.5,
      daylightMeanLux: 0,
      maintainedTargetLux: 500,
    });
    expect(dark.daylightDependencyFactor).toBeCloseTo(1);
    // half target → γ = 0.5 → FDS = 0.4 → Fd = 1 − 0.36 = 0.64
    const half = officialResolveDaylightDependencyFactor({
      automaticDaylightDimming: true,
      userDaylightDependencyFactor: 1,
      daylightMeanLux: 250,
      maintainedTargetLux: 500,
    });
    expect(half.daylightDependencyFactor).toBeCloseTo(0.64);
  });
});
