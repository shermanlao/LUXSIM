import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { localizeBilingualText } from "./app-lang";
import {
  officialReviewStatusLabel,
  pairOfficialEditorStatus,
} from "./official-editor-status-lang";

const root = path.resolve(__dirname, "../..");
function read(rel: string) {
  return readFileSync(path.join(root, rel), "utf8");
}

function both(pair: string, en: string, zh: string) {
  expect(localizeBilingualText("en", pair)).toBe(en);
  expect(localizeBilingualText("zh", pair)).toBe(zh);
}

describe("Light-tab side-panel chrome follows the app language", () => {
  it("shows one language at a time for plan-code, detect, schedule, and code-map copy", () => {
    both("Code / 燈碼", "Code", "燈碼");
    both("Map / 對應", "Map", "對應");
    both("Room / 房間", "Room", "房間");
    both("Accept selected / 接受所選", "Accept selected", "接受所選");
    both("Reject selected / 拒絕所選", "Reject selected", "拒絕所選");
    both("Show markers on Top / 在俯視圖顯示標記", "Show markers on Top", "在俯視圖顯示標記");
    both("Import schedule / 匯入燈具表", "Import schedule", "匯入燈具表");
    both(
      "CSV columns: code, x, y [, z, rotationDeg] — coordinates in metres / CSV 欄位：code, x, y [, z, rotationDeg] — 座標單位為米",
      "CSV columns: code, x, y [, z, rotationDeg] — coordinates in metres",
      "CSV 欄位：code, x, y [, z, rotationDeg] — 座標單位為米",
    );
    both("Code map / 代碼對應表", "Code map", "代碼對應表");
    both("Import CSV / 匯入 CSV", "Import CSV", "匯入 CSV");
    both("Add rule / 新增規則", "Add rule", "新增規則");
    both("Test lookup / 測試對應", "Test lookup", "測試對應");
    both("exact / 精確", "exact", "精確");
    both(officialReviewStatusLabel("accepted"), "accepted", "已接受");
    both(officialReviewStatusLabel("mapped"), "mapped", "已對應");
    both(pairOfficialEditorStatus("Line 3: missing code"), "Line 3: missing code", "第 3 行：缺少燈碼");
    both(
      pairOfficialEditorStatus("Line 4: expected code,luminaireId"),
      "Line 4: expected code,luminaireId",
      "第 4 行：須為 code,luminaireId",
    );
    both(
      pairOfficialEditorStatus("Line 2: invalid x/y (metres required)"),
      "Line 2: invalid x/y (metres required)",
      "第 2 行：x/y 無效（須為米）",
    );
  });

  it("wires the four official Light-tab side panels through the existing language helper", () => {
    const plan = read("src/components/editor/PlanCodePlacePanel.tsx");
    const rcp = read("src/components/editor/RcpDetectPanel.tsx");
    const schedule = read("src/components/editor/ScheduleImportPanel.tsx");
    const map = read("src/components/editor/FixtureCodeMapPanel.tsx");
    const guide = read("docs/USER_GUIDE.md");

    expect(plan).toContain('tx("Code / 燈碼")');
    expect(plan).toContain("tx(pairOfficialEditorStatus(blockedReason))");
    expect(plan).toContain("reject before commit.");
    expect(rcp).toContain('tx("Accept selected / 接受所選")');
    expect(rcp).toContain('tx("Show markers on Top / 在俯視圖顯示標記")');
    expect(rcp).toContain("tx(map.label)");
    expect(rcp).toContain("tx(officialReviewStatusLabel(p.status))");
    expect(rcp).toContain("tx(pairOfficialEditorStatus(w))");
    expect(schedule).toContain('tx("Import schedule / 匯入燈具表")');
    expect(schedule).toContain('tx("Choose file / 選擇檔案")');
    expect(schedule).toContain('tx("No file chosen / 未選擇檔案")');
    expect(schedule).toContain('className="sr-only"');
    expect(schedule).toContain("tx(pairOfficialEditorStatus(e))");
    expect(map).toContain('tx("Code map / 代碼對應表")');
    expect(map).toContain('tx("Import CSV / 匯入 CSV")');
    expect(map).toContain('tx("Add rule / 新增規則")');
    expect(map).toContain("tx(officialReviewStatusLabel(probe.status))");
    expect(guide).toMatch(/按圖則燈碼佈燈、從圖則偵測、匯入燈具表與代碼對應表/);
    expect(guide).toMatch(/Place from plan codes, Detect from plan, Import schedule, and Code map side panels/);
  });
});
