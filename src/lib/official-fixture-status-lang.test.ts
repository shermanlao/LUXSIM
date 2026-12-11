import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { localizeBilingualText } from "./app-lang";

const root = path.resolve(__dirname, "../..");
function read(rel: string) {
  return readFileSync(path.join(root, rel), "utf8");
}

describe("fixture table, selected-fixture properties, and Construction status follow the app language", () => {
  it("shows one language at a time for fixture table headers and selected-fixture labels", () => {
    const cases: Array<[string, string, string]> = [
      ["Name / 名稱", "Name", "名稱"],
      ["Room / 房間", "Room", "房間"],
      ["Pos / 位置", "Pos", "位置"],
      ["Selected fixture / 所選燈具", "Selected fixture", "所選燈具"],
      ["X (m) / X（米）", "X (m)", "X（米）"],
      ["Y (m) / Y（米）", "Y (m)", "Y（米）"],
      ["Z (m) / Z（米）", "Z (m)", "Z（米）"],
      ["Rotation (°) / 旋轉（°）", "Rotation (°)", "旋轉（°）"],
      [
        "Arrow on Top view shows photometric rotation (IES C0 = +X at 0°). / 俯視圖上的箭頭表示配光旋轉（IES C0 = 0° 時為 +X）。",
        "Arrow on Top view shows photometric rotation (IES C0 = +X at 0°).",
        "俯視圖上的箭頭表示配光旋轉（IES C0 = 0° 時為 +X）。",
      ],
    ];
    for (const [pair, en, zh] of cases) {
      expect(localizeBilingualText("en", pair)).toBe(en);
      expect(localizeBilingualText("zh", pair)).toBe(zh);
    }
  });

  it("shows one language at a time for Construction plan and layer status messages", () => {
    const cases: Array<[string, string, string]> = [
      ["Import failed / 匯入失敗", "Import failed", "匯入失敗"],
      ["Plan layers updated / 已更新圖則圖層", "Plan layers updated", "已更新圖則圖層"],
      ["PDF page raster failed / 無法產生 PDF 頁光柵", "PDF page raster failed", "無法產生 PDF 頁光柵"],
      [
        "Could not update plan layers / 無法更新圖則圖層",
        "Could not update plan layers",
        "無法更新圖則圖層",
      ],
      ["Plan imported from DWG. / 已從 DWG 匯入圖則。", "Plan imported from DWG.", "已從 DWG 匯入圖則。"],
      [
        "PDF page 2 rasterized for display / PDF 第 2 頁已光柵化以供顯示",
        "PDF page 2 rasterized for display",
        "PDF 第 2 頁已光柵化以供顯示",
      ],
      [
        "Calibrated: 10 m across selection / 已校正：選取範圍為 10 米",
        "Calibrated: 10 m across selection",
        "已校正：選取範圍為 10 米",
      ],
    ];
    for (const [pair, en, zh] of cases) {
      expect(localizeBilingualText("en", pair)).toBe(en);
      expect(localizeBilingualText("zh", pair)).toBe(zh);
    }
  });

  it("wires the targeted official chrome through the existing language helper", () => {
    const editor = read("src/components/editor/BuildingEditor.tsx");
    const generate = read("src/components/GenerateLdtForm.tsx");
    const guide = read("docs/USER_GUIDE.md");

    expect(editor).toContain('tx("Name / 名稱")');
    expect(editor).toContain('tx("Room / 房間")');
    expect(editor).toContain('tx("Pos / 位置")');
    expect(editor).toContain('tx("Selected fixture / 所選燈具")');
    expect(editor).toContain('tx(`${axis.toUpperCase()} (m) / ${axis.toUpperCase()}（米）`)');
    expect(editor).toContain('tx("Rotation (°) / 旋轉（°）")');
    expect(editor).toContain("{tx(pairOfficialEditorStatus(status))}");
    expect(editor).toContain("Import failed / 匯入失敗");
    expect(editor).toContain("Plan layers updated / 已更新圖則圖層");
    expect(editor).toContain("PDF page raster failed / 無法產生 PDF 頁光柵");
    expect(editor).toContain("Could not update plan layers / 無法更新圖則圖層");
    expect(editor).toContain("${OFFICIAL_DWG_IMPORTED_STATUS} / 已從 DWG 匯入圖則。");
    expect(generate).toContain("{tx(familyHint.message)}");
    expect(guide).toMatch(/專案燈具表與所選燈具屬性/);
    expect(guide).toMatch(/編輯器狀態列訊息/);
    expect(guide).toMatch(/Fixtures in project table and selected-fixture properties/);
    expect(guide).toMatch(/editor status-bar messages/);
  });
});
