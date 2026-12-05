import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  parseOfficialAnnualOperatingHoursInput,
  parseOfficialEnergyFactorInput,
} from "@luxsim/project-io";

function read(rel: string): string {
  return readFileSync(path.join(process.cwd(), rel), "utf8");
}

describe("official energy hours UI clamp", () => {
  it("wires parseOfficialAnnualOperatingHoursInput on change and blur", () => {
    const editor = read("src/components/editor/BuildingEditor.tsx");
    expect(editor).toContain("parseOfficialAnnualOperatingHoursInput");
    expect(editor).toContain("data-energy-annual-hours");
    expect(editor).toContain("onBlur");
    expect(editor).toMatch(/e\.key === "-" /);
    expect(editor).not.toMatch(
      /annualOperatingHours: Math\.min\(8760, Math\.max\(0, annualOperatingHours\)\)/
    );
  });

  it("coerces typed negatives to 0 before persist", () => {
    expect(parseOfficialAnnualOperatingHoursInput("-10")).toBe(0);
    expect(parseOfficialAnnualOperatingHoursInput(-1)).toBe(0);
    expect(parseOfficialAnnualOperatingHoursInput("8761")).toBe(8760);
  });
});

describe("official energy Fo/Fc/Fd UI", () => {
  it("wires occupancy, constant-illuminance, and daylight-dependency factor fields", () => {
    const editor = read("src/components/editor/BuildingEditor.tsx");
    expect(editor).toContain("parseOfficialEnergyFactorInput");
    expect(editor).toContain("data-energy-occupancy-factor");
    expect(editor).toContain("data-energy-constant-illuminance-factor");
    expect(editor).toContain("data-energy-daylight-dependency-factor");
    expect(editor).toContain("Occupancy / absence factor Fo / 在室係數 Fo");
    expect(editor).toContain("Constant illuminance factor Fc / 恆照度係數 Fc");
    expect(editor).toContain("Daylight dependency factor Fd / 日光依存係數 Fd");
    expect(editor).toMatch(/Fo × Fc × Fd/);
    expect(editor).toMatch(/automatic daylight-linked dimming is not computed/i);
  });

  it("coerces typed negative Fo/Fc/Fd to 0 and clamps above 1", () => {
    expect(parseOfficialEnergyFactorInput("-0.2")).toBe(0);
    expect(parseOfficialEnergyFactorInput("1.5")).toBe(1);
    expect(parseOfficialEnergyFactorInput("0.8")).toBe(0.8);
  });
});
