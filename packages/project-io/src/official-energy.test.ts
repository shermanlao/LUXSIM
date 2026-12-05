import { describe, expect, it } from "vitest";
import {
  DEFAULT_ANNUAL_OPERATING_HOURS,
  clampAnnualOperatingHours,
  parseOfficialAnnualOperatingHoursInput,
  formatAnnualEnergyKwh,
  formatInstalledPowerW,
  formatLeni,
  officialLightingEnergyMetrics,
  officialNormalizeEnergySettings,
  resultsStripEnergyMetrics,
} from "./official-energy";

describe("official lighting energy", () => {
  it("defaults annual operating hours to 2500 h/a", () => {
    expect(DEFAULT_ANNUAL_OPERATING_HOURS).toBe(2500);
    expect(officialNormalizeEnergySettings(undefined).annualOperatingHours).toBe(2500);
    expect(officialNormalizeEnergySettings({}).annualOperatingHours).toBe(2500);
  });

  it("clamps hours to 0–8760", () => {
    expect(clampAnnualOperatingHours(-10)).toBe(0);
    expect(clampAnnualOperatingHours(9000)).toBe(8760);
    expect(clampAnnualOperatingHours("3000")).toBe(3000);
    expect(clampAnnualOperatingHours("nope")).toBe(2500);
  });


  it("parses typed negative hours to 0 (not a positive value)", () => {
    expect(parseOfficialAnnualOperatingHoursInput("-10")).toBe(0);
    expect(parseOfficialAnnualOperatingHoursInput(-10)).toBe(0);
    expect(parseOfficialAnnualOperatingHoursInput("-")).toBe(0);
    expect(parseOfficialAnnualOperatingHoursInput("8761")).toBe(8760);
    expect(parseOfficialAnnualOperatingHoursInput("2000")).toBe(2000);
    expect(parseOfficialAnnualOperatingHoursInput("010")).toBe(10);
  });

  it("computes energy = watts × hours / 1000 and LENI = energy / area", () => {
    // 480 W × 2500 h / 1000 = 1200 kWh/a; area 100 m² → LENI 12; LPD 4.8
    const m = officialLightingEnergyMetrics(480, 100, 2500);
    expect(m.installedPowerW).toBe(480);
    expect(m.lpd).toBeCloseTo(4.8);
    expect(m.annualEnergyKwh).toBeCloseTo(1200);
    expect(m.leni).toBeCloseTo(12);
    expect(m.annualOperatingHours).toBe(2500);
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
    const m = officialLightingEnergyMetrics(0, 80, 2500);
    expect(m.installedPowerW).toBe(0);
    expect(m.lpd).toBeNull();
    expect(m.annualEnergyKwh).toBeNull();
    expect(m.leni).toBeNull();
    expect(formatInstalledPowerW(0)).toBe("—");
    expect(formatAnnualEnergyKwh(null)).toBe("—");
    expect(formatLeni(null)).toBe("—");
    const strip = resultsStripEnergyMetrics(0, 80, 2500);
    expect(strip.power).toBe("—");
    expect(strip.energy).toBe("—");
    expect(strip.leni).toBe("—");
    expect(strip.hoursSub).toBe("2500 h/a");
  });

  it("unusable area keeps energy from watts×hours but null LPD/LENI", () => {
    const m = officialLightingEnergyMetrics(100, 0, 2500);
    expect(m.annualEnergyKwh).toBeCloseTo(250);
    expect(m.lpd).toBeNull();
    expect(m.leni).toBeNull();
  });
});
