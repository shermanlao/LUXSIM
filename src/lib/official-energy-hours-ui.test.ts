import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  parseOfficialAnnualOperatingHoursInput,
  parseOfficialEnergyFactorInput,
} from "@luxsim/project-io";
import {
  commitOfficialEnergyFactorFromEditorRaw,
  commitOfficialEnergyHoursFromEditorRaw,
  isAllowedOfficialEnergyNumericDraft,
  isOfficialEnergyNumericDraftComplete,
} from "@/lib/official-energy-clamp-input";

function read(rel: string): string {
  return readFileSync(path.join(process.cwd(), rel), "utf8");
}

describe("official energy hours UI clamp", () => {
  it("wires OfficialEnergyClampInput + parseOfficialAnnualOperatingHoursInput", () => {
    const editor = read("src/components/editor/BuildingEditor.tsx");
    const clampInput = read("src/components/editor/OfficialEnergyClampInput.tsx");
    expect(editor).toContain("OfficialEnergyClampInput");
    expect(editor).toContain("parseOfficialAnnualOperatingHoursInput");
    expect(editor).toContain("data-energy-annual-hours");
    expect(editor).toContain("onCommit");
    expect(editor).not.toMatch(
      /annualOperatingHours: Math\.min\(8760, Math\.max\(0, annualOperatingHours\)\)/
    );
    // Must not swallow minus in a way that leaves only the digits (parent bug → 10).
    expect(clampInput).not.toMatch(/e\.key === "-"\s*\|\|/);
    expect(clampInput).not.toMatch(/e\.key === "Minus"/);
    expect(clampInput).toMatch(/e\.key === "e"/);
    expect(clampInput).toContain("setDraft");
    expect(clampInput).toContain("onBlur");
  });

  it("coerces typed negatives to 0 before persist", () => {
    expect(parseOfficialAnnualOperatingHoursInput("-10")).toBe(0);
    expect(parseOfficialAnnualOperatingHoursInput(-1)).toBe(0);
    expect(parseOfficialAnnualOperatingHoursInput("8761")).toBe(8760);
  });

  it("simulated fill/blur of -10 stores 0 not 10 (editor commit path)", () => {
    let stored = 2500;
    const applyRaw = (raw: string) => {
      stored = commitOfficialEnergyHoursFromEditorRaw(raw);
    };
    // Playwright fill / insertText / paste of the whole "-10" string, then blur.
    applyRaw("-10");
    expect(stored).toBe(0);

    // Character-by-character draft: in-progress minus must not become 10.
    stored = 2500;
    const drafts: string[] = [];
    let draft = "";
    for (const ch of ["-", "1", "0"]) {
      draft += ch;
      drafts.push(draft);
      if (isOfficialEnergyNumericDraftComplete(draft)) {
        stored = commitOfficialEnergyHoursFromEditorRaw(draft);
      }
    }
    expect(drafts).toEqual(["-", "-1", "-10"]);
    expect(isOfficialEnergyNumericDraftComplete("-")).toBe(false);
    expect(isOfficialEnergyNumericDraftComplete("-10")).toBe(true);
    expect(stored).toBe(0);

    // Old swallow-minus bug path would store 10 — pin that we do not do that.
    const swallowedDigits = "-10".replace(/^-/, "");
    expect(swallowedDigits).toBe("10");
    expect(commitOfficialEnergyHoursFromEditorRaw(swallowedDigits)).toBe(10);
    expect(commitOfficialEnergyHoursFromEditorRaw("-10")).toBe(0);
  });

  it("keeps upper-bound and zero drafts complete", () => {
    expect(commitOfficialEnergyHoursFromEditorRaw("8761")).toBe(8760);
    expect(commitOfficialEnergyHoursFromEditorRaw("99999")).toBe(8760);
    expect(commitOfficialEnergyHoursFromEditorRaw("0")).toBe(0);
    expect(commitOfficialEnergyHoursFromEditorRaw("2000")).toBe(2000);
    expect(isAllowedOfficialEnergyNumericDraft("-10")).toBe(true);
    expect(isAllowedOfficialEnergyNumericDraft("1e3")).toBe(false);
  });
});

describe("official energy Fo/Fc/Fd UI", () => {
  it("wires occupancy, constant-illuminance, and daylight-dependency factor fields", () => {
    const editor = read("src/components/editor/BuildingEditor.tsx");
    expect(editor).toContain("parseOfficialEnergyFactorInput");
    expect(editor).toContain("data-energy-occupancy-factor");
    expect(editor).toContain("data-energy-constant-illuminance-factor");
    expect(editor).toContain("data-energy-daylight-dependency-factor");
    expect(editor).toContain("data-energy-automatic-daylight-dimming");
    expect(editor).toContain("Occupancy / absence factor Fo / 在室係數 Fo");
    expect(editor).toContain("Constant illuminance factor Fc / 恆照度係數 Fc");
    expect(editor).toContain("Daylight dependency factor Fd / 日光依存係數 Fd");
    expect(editor).toContain("Automatic daylight-linked dimming / 自動日光聯動調光");
    expect(editor).toMatch(/Fo × Fc × Fd/);
    expect(editor).toMatch(/When automatic daylight-linked dimming is on/i);
    expect(editor).toContain("data-energy-fd-effective");
    // Same clamp input for factors — no minus-swallow leaving digits.
    const energyChunkStart = editor.indexOf('data-official-energy-settings=""');
    const energyChunk = editor.slice(
      energyChunkStart,
      editor.indexOf('data-official-daylight-settings=""', energyChunkStart)
    );
    expect(energyChunk).not.toMatch(/e\.key === "-"\s*\|\|/);
    // Project hours, tD, tN, Fo, Fc, Fd, Pci, Pem.
    expect(energyChunk.match(/OfficialEnergyClampInput/g)?.length).toBe(8);
  });

  it("coerces typed negative Fo/Fc/Fd to 0 and clamps above 1", () => {
    expect(parseOfficialEnergyFactorInput("-0.2")).toBe(0);
    expect(parseOfficialEnergyFactorInput("1.5")).toBe(1);
    expect(parseOfficialEnergyFactorInput("0.8")).toBe(0.8);
    expect(commitOfficialEnergyFactorFromEditorRaw("-0.2")).toBe(0);
    expect(commitOfficialEnergyFactorFromEditorRaw("-1")).toBe(0);
  });
});
