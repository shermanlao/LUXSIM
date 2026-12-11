import { describe, expect, it } from "vitest";
import { wrapOfficialPdfText } from "./official-table-wrap";

describe("wrapOfficialPdfText", () => {
  it("breaks a long catalog string at punctuation so the last token stays in-column", () => {
    const catalog = "L1-PS.TROFFER1200-28W-4000K-120D-R90";
    const lines = wrapOfficialPdfText((text) => text.length, catalog, 18);
    expect(lines.join("")).toBe(catalog);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.some((line) => line.endsWith("R90") || line === "R90")).toBe(true);
    expect(lines.every((line) => line.length <= 18)).toBe(true);
  });

  it("keeps number + W/m² together and does not wrap after the slash or decimal", () => {
    const measure = (text: string) => text.length;
    const line =
      "控制待機功率 Pci／應急照明充電功率 Pem：按房間不同（見各房間結果；專案 Pci 1.00 W/m² · Pem 1.00 W/m²）";
    const lines = wrapOfficialPdfText(measure, line, 48);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.some((l) => /W\/$/.test(l))).toBe(false);
    expect(lines.some((l) => /^m²/.test(l.trim()))).toBe(false);
    expect(lines.some((l) => /Pem\s+1\.$/.test(l))).toBe(false);
    expect(lines.some((l) => /^00/.test(l.trim()))).toBe(false);
    expect(
      lines.some((l) => l.includes("1.00\u00a0W/m²") || l.includes("1.00 W/m²"))
    ).toBe(true);
  });

  it("keeps Pci / Pem together so English does not break after Pci /", () => {
    const measure = (text: string) => text.length;
    const line =
      "Parasitic energy is calculated per room and summed: each room uses its own Pci, Pem and floor area (project Pci / Pem when the room has none) × tp";
    const lines = wrapOfficialPdfText(measure, line, 70);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.some((l) => /Pci\s*\/\s*$/.test(l))).toBe(false);
    expect(lines.some((l) => l.includes("Pci / Pem"))).toBe(true);
  });
});
