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
});
