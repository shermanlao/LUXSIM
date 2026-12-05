import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { localizeBilingualText } from "./app-lang";
import { DEFAULT_UTILANCE } from "./arrange-by-em";

const root = path.resolve(__dirname, "../..");
function read(rel: string) {
  return readFileSync(path.join(root, rel), "utf8");
}

function both(pair: string, en: string, zh: string) {
  expect(localizeBilingualText("en", pair)).toBe(en);
  expect(localizeBilingualText("zh", pair)).toBe(zh);
}

describe("official Arrange status and Cancel/Remove chrome language", () => {
  it("builds Arrange status values in JS before tx() and does not leave brace placeholders", () => {
    const panel = read("src/components/editor/FixtureArrayPanel.tsx");
    const editor = read("src/components/editor/BuildingEditor.tsx");

    expect(panel).toContain("maintenanceFactor.toFixed(2)");
    expect(panel).toContain("`n ≈ ceil((Ēm×A)/(Φ×η×MF)) · MF ${maintenanceFactor.toFixed(2)} from room settings / n ≈ ceil((Ēm×A)/(Φ×η×MF)) · MF ${maintenanceFactor.toFixed(2)} 來自房間設定`");
    expect(panel).not.toContain("MF {maintenanceFactor.toFixed(2)}");

    expect(panel).toContain("`Default η=${DEFAULT_UTILANCE} — adjust for room finishes / 預設利用系數 η=${DEFAULT_UTILANCE}，請按實際修正。`");
    expect(panel).not.toContain("Default η={DEFAULT_UTILANCE}");

    expect(panel).toContain("circlePick.centre.x.toFixed(2)");
    expect(panel).toContain("`Centre at (${circlePick.centre.x.toFixed(2)}, ${circlePick.centre.y.toFixed(2)}) m / 圓心 (${circlePick.centre.x.toFixed(2)}, ${circlePick.centre.y.toFixed(2)}) m · 已設定`");
    expect(panel).not.toContain('tx("Centre at ({circlePick.centre.x.toFixed(2)}');

    expect(panel).toContain("`Closed path with ${polygonPick.vertices.length} vertices / 已設定封閉路徑（${polygonPick.vertices.length} 個頂點）`");
    expect(panel).toContain("`Open path with ${polygonPick.vertices.length} vertices / 已設定開放路徑（${polygonPick.vertices.length} 個頂點）`");
    expect(panel).not.toContain('tx("Closed path with {polygonPick.vertices.length}');
    expect(panel).not.toContain('tx("Open path with {polygonPick.vertices.length}');

    expect(panel).toContain("`Line from (${linePick.start.x.toFixed(2)}, ${linePick.start.y.toFixed(2)}) to (${linePick.end.x.toFixed(2)}, ${linePick.end.y.toFixed(2)}) m / 線段 (${linePick.start.x.toFixed(2)}, ${linePick.start.y.toFixed(2)}) → (${linePick.end.x.toFixed(2)}, ${linePick.end.y.toFixed(2)}) m · 已設定`");
    expect(panel).not.toMatch(/Line from \(\{linePick\.start/);
    expect(panel).not.toContain('tx(" {linePick.end.x.toFixed(2)}');

    expect(panel).toContain('tx("Cancel / 取消")');
    expect(panel).not.toMatch(/^\s*Cancel\s*$/m);

    expect(editor).toContain('tx("Remove / 移除")');
    expect(editor).not.toMatch(/^\s*Remove\s*$/m);

    // No raw brace-expression placeholders left inside official Arrange tx string literals.
    expect(panel).not.toMatch(/tx\("([^"`]|\\")*\{[a-zA-Z_][^}]*\}/);
    expect(panel).not.toMatch(/DIALux/i);
    const removeAt = editor.indexOf('tx("Remove / 移除")');
    expect(removeAt).toBeGreaterThan(-1);
    expect(editor.slice(Math.max(0, removeAt - 400), removeAt + 200)).not.toMatch(/DIALux/i);
  });

  it("shows interpolated Arrange values and Cancel/Remove in one UI language at a time", () => {
    const mf = 0.8;
    both(
      `n ≈ ceil((Ēm×A)/(Φ×η×MF)) · MF ${mf.toFixed(2)} from room settings / n ≈ ceil((Ēm×A)/(Φ×η×MF)) · MF ${mf.toFixed(2)} 來自房間設定`,
      `n ≈ ceil((Ēm×A)/(Φ×η×MF)) · MF 0.80 from room settings`,
      `n ≈ ceil((Ēm×A)/(Φ×η×MF)) · MF 0.80 來自房間設定`
    );
    both(
      `Default η=${DEFAULT_UTILANCE} — adjust for room finishes / 預設利用系數 η=${DEFAULT_UTILANCE}，請按實際修正。`,
      `Default η=${DEFAULT_UTILANCE} — adjust for room finishes`,
      `預設利用系數 η=${DEFAULT_UTILANCE}，請按實際修正。`
    );
    both(
      "Centre at (4.00, 3.00) m / 圓心 (4.00, 3.00) m · 已設定",
      "Centre at (4.00, 3.00) m",
      "圓心 (4.00, 3.00) m · 已設定"
    );
    both(
      "Closed path with 4 vertices / 已設定封閉路徑（4 個頂點）",
      "Closed path with 4 vertices",
      "已設定封閉路徑（4 個頂點）"
    );
    both(
      "Open path with 3 vertices / 已設定開放路徑（3 個頂點）",
      "Open path with 3 vertices",
      "已設定開放路徑（3 個頂點）"
    );
    both(
      "Line from (1.00, 2.00) to (7.00, 2.00) m / 線段 (1.00, 2.00) → (7.00, 2.00) m · 已設定",
      "Line from (1.00, 2.00) to (7.00, 2.00) m",
      "線段 (1.00, 2.00) → (7.00, 2.00) m · 已設定"
    );
    both(
      "n=6 (lumen method 8) · rows 2 · spacing 1.50×2.00 m · S/Hm 1.20 (max 1.50) / n=6（光通量法 8） · 列 2 · 間距 1.50×2.00 m · S/Hm 1.20（最大 1.50）",
      "n=6 (lumen method 8) · rows 2 · spacing 1.50×2.00 m · S/Hm 1.20 (max 1.50)",
      "n=6（光通量法 8） · 列 2 · 間距 1.50×2.00 m · S/Hm 1.20（最大 1.50）"
    );
    both("Cancel / 取消", "Cancel", "取消");
    both("Remove / 移除", "Remove", "移除");

    expect("Closed path with {polygonPick.vertices.length} vertices").toContain("{polygonPick.vertices.length}");
    expect(localizeBilingualText("zh", "Closed path with 4 vertices / 已設定封閉路徑（4 個頂點）")).not.toContain(
      "{polygonPick.vertices.length}"
    );
    expect(localizeBilingualText("en", "Centre at (4.00, 3.00) m / 圓心 (4.00, 3.00) m · 已設定")).not.toMatch(
      /\{\s*[a-zA-Z_][^}]*\.toFixed\(/
    );
  });
});
