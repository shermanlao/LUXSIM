import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { recommendLibraryBeam } from "@luxsim/photometry";
import { localizeBilingualText } from "./app-lang";
import { officialFormatPlanUploadAt } from "./official-plan-upload-label";
import { PHOTOMETRIC_QUALITY_LABEL_COPY } from "./photometric-preview-fields";

const root = path.resolve(__dirname, "../..");
function read(rel: string) {
  return readFileSync(path.join(root, rel), "utf8");
}

describe("Construction, room properties, beam hints, and colour-quality labels follow the app language", () => {
  it("shows one language at a time for Construction chrome", () => {
    const cases: Array<[string, string, string]> = [
      ["Import plan / 匯入圖則", "Import plan", "匯入圖則"],
      ["Building / 建築", "Building", "建築"],
      ["Underlay opacity / 底圖透明度", "Underlay opacity", "底圖透明度"],
      ["PDF page / PDF 頁", "PDF page", "PDF 頁"],
      ["Page 2 / 第 2 頁", "Page 2", "第 2 頁"],
      ["Elevation (m) / 標高（米）", "Elevation (m)", "標高（米）"],
      ["Storey height (m) / 樓層高度（米）", "Storey height (m)", "樓層高度（米）"],
      ["Room height (mm) / 房間高度（毫米）", "Room height (mm)", "房間高度（毫米）"],
      ["Plan layers / 圖則圖層", "Plan layers", "圖則圖層"],
      ["Select all / 全選", "Select all", "全選"],
      ["Select none / 全不選", "Select none", "全不選"],
      ["Apply / 套用", "Apply", "套用"],
      ["Download / 下載", "Download", "下載"],
      ["Radius (mm) / 半徑（毫米）", "Radius (mm)", "半徑（毫米）"],
      ["Curve radius (mm) / 曲線半徑（毫米）", "Curve radius (mm)", "曲線半徑（毫米）"],
      ["Left / 左", "Left", "左"],
      ["Horizontal / 水平", "Horizontal", "水平"],
    ];
    for (const [pair, en, zh] of cases) {
      expect(localizeBilingualText("en", pair)).toBe(en);
      expect(localizeBilingualText("zh", pair)).toBe(zh);
    }
  });

  it("shows one language at a time for official room-property labels", () => {
    const cases: Array<[string, string, string]> = [
      ["Properties / 屬性", "Properties", "屬性"],
      ["Height (mm) / 高度（毫米）", "Height (mm)", "高度（毫米）"],
      ["Area / 面積", "Area", "面積"],
      ["Origin (first corner) / 原點（第一角點）", "Origin (first corner)", "原點（第一角點）"],
      ["Bounding min / 外接矩形最小點", "Bounding min", "外接矩形最小點"],
      ["ρ floor / ρ 地面", "ρ floor", "ρ 地面"],
      ["ρ ceiling / ρ 天花", "ρ ceiling", "ρ 天花"],
      ["ρ walls / ρ 牆面", "ρ walls", "ρ 牆面"],
      ["Workplane (m) / 工作面（米）", "Workplane (m)", "工作面（米）"],
      ["Show / 顯示", "Show", "顯示"],
      ["Grid spacing (m) / 網格間距（米）", "Grid spacing (m)", "網格間距（米）"],
      ["Maintenance factor (CIE 97) / 維護係數（CIE 97）", "Maintenance factor (CIE 97)", "維護係數（CIE 97）"],
      ["EN 12464-1 assist / EN 12464-1 輔助", "EN 12464-1 assist", "EN 12464-1 輔助"],
      [
        "Circulation / corridor (100 lx) / 通道／走廊（100 lx）",
        "Circulation / corridor (100 lx)",
        "通道／走廊（100 lx）",
      ],
      ["Task Em / 作業面照度", "Task Em", "作業面照度"],
      ["not evaluated / 尚未評核", "not evaluated", "尚未評核"],
    ];
    for (const [pair, en, zh] of cases) {
      expect(localizeBilingualText("en", pair)).toBe(en);
      expect(localizeBilingualText("zh", pair)).toBe(zh);
    }
  });

  it("localizes Generate LDT beam-hint recommendation messages", () => {
    const empty = recommendLibraryBeam("", "linear");
    expect(empty.message).toMatch(/No beam hint — default 120°\./);
    expect(empty.message).toMatch(/沒有光束角提示 — 預設 120°\./);
    expect(localizeBilingualText("en", empty.message)).toBe("No beam hint — default 120°.");
    expect(localizeBilingualText("zh", empty.message)).toBe("沒有光束角提示 — 預設 120°.");

    const exact = recommendLibraryBeam("36°", "circular");
    expect(localizeBilingualText("en", exact.message)).toBe("Recommended: 36°.");
    expect(localizeBilingualText("zh", exact.message)).toBe("建議：36°.");

    const nearest = recommendLibraryBeam("34", "circular");
    expect(localizeBilingualText("en", nearest.message)).toBe("Nearest to 34°: 36°.");
    expect(localizeBilingualText("zh", nearest.message)).toBe("最接近 34°：36°.");

    const dual = recommendLibraryBeam("15/24", "circular");
    expect(localizeBilingualText("en", dual.message)).toBe("Beam hint is 15/24 — suggested 15°.");
    expect(localizeBilingualText("zh", dual.message)).toBe("光束角提示為 15/24 — 建議 15°.");
  });

  it("localizes photometric colour-quality field labels", () => {
    expect(localizeBilingualText("en", PHOTOMETRIC_QUALITY_LABEL_COPY.CCT)).toBe("CCT");
    expect(localizeBilingualText("zh", PHOTOMETRIC_QUALITY_LABEL_COPY.CCT)).toBe("色溫");
    expect(localizeBilingualText("en", PHOTOMETRIC_QUALITY_LABEL_COPY.CRI)).toBe("CRI");
    expect(localizeBilingualText("zh", PHOTOMETRIC_QUALITY_LABEL_COPY.CRI)).toBe("演色性");
  });

  it("formats the Import plan upload time in the selected locale", () => {
    const stamp = "2026-11-19T08:27:03.458Z";
    expect(officialFormatPlanUploadAt(stamp)).toBe("19 Nov 2026, 16:27");
    const zh = officialFormatPlanUploadAt(stamp, "zh-Hant-HK");
    expect(zh.length).toBeGreaterThan(0);
    expect(zh).not.toBe("19 Nov 2026, 16:27");
    expect(zh).toMatch(/2026/);
  });

  it("wires the targeted official chrome through the existing language helper", () => {
    const editor = read("src/components/editor/BuildingEditor.tsx");
    const layers = read("src/components/editor/PlanLayerPanel.tsx");
    const generate = read("src/components/GenerateLdtForm.tsx");
    const quality = read("src/components/PhotometricColorQuality.tsx");
    const library = read("src/components/LibraryClient.tsx");
    const guide = read("docs/USER_GUIDE.md");

    expect(editor).toContain('tx("Import plan / 匯入圖則")');
    expect(editor).toContain('tx("Building / 建築")');
    expect(editor).toContain('tx("Underlay opacity / 底圖透明度")');
    expect(editor).toContain('tx("Elevation (m) / 標高（米）")');
    expect(editor).toContain("tx(UNCALIBRATED_DRAW_ROOM_STATUS)");
    expect(editor).toContain('tx("Height (mm) / 高度（毫米）")');
    expect(editor).toContain('tx("Workplane (m) / 工作面（米）")');
    expect(layers).toContain('tx("Plan layers / 圖則圖層")');
    expect(layers).toContain('tx("Select all / 全選")');
    expect(generate).toContain("{tx(recommendation.message)}");
    expect(quality).toContain("PHOTOMETRIC_QUALITY_LABEL_COPY");
    expect(quality).toContain("tx(PHOTOMETRIC_QUALITY_LABEL_COPY[field.label])");
    expect(library).toContain("tx(PHOTOMETRIC_QUALITY_LABEL_COPY[field.label])");
    expect(guide).toMatch(/施工模式的圖則匯入與建築／標高控制、房間屬性/);
    expect(guide).toMatch(/Construction-mode plan import and Building \/ Elevation controls, room properties/);
    expect(guide).toMatch(/Generate LDT shape and beam-hint recommendations/);
    expect(guide).toMatch(/colour-quality field labels/);
  });
});
