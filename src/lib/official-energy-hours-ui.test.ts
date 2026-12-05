import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  parseOfficialAnnualOperatingHoursInput,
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
