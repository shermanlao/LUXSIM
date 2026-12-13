import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function read(rel: string): string {
  return readFileSync(path.join(process.cwd(), rel), "utf8");
}

describe("official Full PDF follows the app language", () => {
  it("passes the editor language into the Full PDF builder and documents the switch", () => {
    const editor = read("src/components/editor/BuildingEditor.tsx");
    const exportPath = read("src/lib/official-full-pdf-export.ts");
    const guide = read("docs/USER_GUIDE.md");
    const report = read("packages/project-io/src/report.ts");
    expect(editor).toContain("runOfficialFullPdfExport");
    expect(editor).toMatch(/runOfficialFullPdfExport\(\{[\s\S]*?lang,/);
    expect(exportPath).toMatch(/lang:\s*input\.lang/);
    expect(exportPath).toContain('lang: "en" | "zh"');
    expect(report).toContain("lang?: ReportLang");
    expect(report).toContain("reportChrome(this.reportLang()");
    expect(guide).toMatch(/官方完整 PDF 報告（章節標題、頁眉頁腳、圖例與表格欄位標題）/);
    expect(guide).toMatch(/official Full PDF report \(section titles, page headers and footers, legends, and table column headers\)/);
    expect(guide).toMatch(/完整 PDF 跟從同一個語言開關，不會另外再設報告語言/);
    expect(guide).toMatch(/The Full PDF follows this same language switch; there is no separate report-language setting/);
  });
});
