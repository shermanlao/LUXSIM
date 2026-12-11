import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { pairOfficialAdminStatus } from "./official-admin-lang";
import { localizeBilingualText } from "./app-lang";

function read(rel: string): string {
  return readFileSync(path.join(process.cwd(), rel), "utf8");
}

describe("leftover official chrome language", () => {
  it("switches the workspace-owner Members page with the app language helper", () => {
    const ui = read("src/components/WorkspaceMembersClient.tsx");
    const guide = read("docs/USER_GUIDE.md");

    expect(ui).toContain("useLocalizedText");
    expect(ui).toContain('tx("Workspace members / 工作區成員")');
    expect(ui).toContain('tx("Add by existing email / 以已有電郵加入")');
    expect(ui).toContain('tx("Add member / 加入成員")');
    expect(ui).toContain("tx(pairOfficialAdminStatus(error))");
    expect(ui).toContain("officialAdminRolePair");
    expect(ui).toContain("officialAdminStatusPair");
    expect(ui).toContain("Failed to load members");
    expect(ui).toContain("Failed to rename workspace");
    expect(ui).toContain("要將 ${member.email} 移出此工作區嗎？");
    expect(ui).not.toMatch(/DIALux/i);
    expect(guide).toMatch(/工作區擁有者的成員頁/);
    expect(guide).toMatch(/workspace-owner Members page/);
    expect(guide).toMatch(/此頁的按鈕、表格標題與提示會跟從同一個語言開關/);
  });

  it("pairs known Members and workspace-name status and leaves unknown wording unchanged", () => {
    expect(pairOfficialAdminStatus("Failed to add member")).toBe("Failed to add member / 無法加入成員");
    expect(pairOfficialAdminStatus("No account with that email")).toBe(
      "No account with that email / 沒有使用該電子郵件的帳戶"
    );
    expect(pairOfficialAdminStatus("User is already a member of this workspace")).toBe(
      "User is already a member of this workspace / 此使用者已是此工作區的成員"
    );
    expect(pairOfficialAdminStatus("Unexpected members API failure xyz")).toBe(
      "Unexpected members API failure xyz"
    );
  });

  it("switches the Calculation results strip and scale-template dialogs to one language", () => {
    const strip = read("src/components/editor/EditorResultsStrip.tsx");
    const templates = read("src/components/editor/FalseColorScaleTemplateDialogs.tsx");
    const guide = read("docs/USER_GUIDE.md");

    expect(strip).toContain("useLocalizedText");
    expect(strip).toContain('tx("Calculation results / 計算結果")');
    expect(strip).toContain('tx("Active room / 目前房間")');
    expect(strip).toContain('tx("Active storey / 目前樓層")');
    expect(strip).toContain('tx("Maint. Ēm / 維持 Ēm")');
    expect(strip).toContain('tx("EN assist / EN 輔助")');
    expect(strip).toContain('tx("Pass / 通過")');
    expect(strip).toContain('tx("Fail / 不合格")');
    expect(templates).toContain("useLocalizedText");
    expect(templates).not.toContain("falsecolor-template-zh");
    expect(guide).toMatch(/計算結果列/);
    expect(guide).toMatch(/Calculation results strip/);
    expect(guide).toMatch(/比例尺範本對話框/);
    expect(guide).toMatch(/scale-template dialogs/);
  });

  it("localizes official fullscreen and false-colour scale chrome", () => {
    const editor = read("src/components/editor/BuildingEditor.tsx");
    const legend = read("src/components/editor/FalseColorLegend.tsx");
    expect(editor).toContain('tx("Fullscreen / 全螢幕")');
    expect(editor).toContain('tx("Exit fullscreen / 退出全螢幕")');
    expect(legend).toContain('tx("False-colour scale / 偽彩比例尺")');
    expect(legend).toContain('tx("Greyscale scale / 灰階比例尺")');
    expect(legend).toContain('tx("Reset / 重設")');
    expect(legend).not.toMatch(/DIALux/i);
    expect(editor).toContain('tx("View and fullscreen / 視圖與全螢幕")');
  });

  it("localizes leftover official design-assist and plan/elevation chrome hints", () => {
    const editor = read("src/components/editor/BuildingEditor.tsx");
    const top = read("src/components/editor/TopView2D.tsx");
    const elev = read("src/components/editor/ElevationView2D.tsx");
    const toolPair = read("src/lib/official-plan-chrome-lang.ts");
    expect(editor).toContain('tx("Design assist · not tender-certified / 設計輔助 · 非標書認證")');
    expect(editor).not.toMatch(/^\s*Design assist · not tender-certified\s*$/m);
    expect(top).toContain("useLocalizedText");
    expect(top).toContain('tx("Top view · scroll to zoom / 俯視圖 · 滾輪縮放")');
    expect(top).toContain('tx("Bottom view · scroll to zoom / 底視圖 · 滾輪縮放")');
    expect(top).toContain('tx("· drop fixtures into rooms / · 把燈具放入房間")');
    expect(top).toContain("officialPlanToolPair");
    expect(top).not.toMatch(/tool: \{scene\.ui\.tool\}/);
    expect(elev).toContain("useLocalizedText");
    expect(elev).toContain('tx("Front (X-Z) · drag fixtures vertically / 前視 (X-Z) · 垂直拖移燈具")');
    expect(elev).toContain('tx(" · scroll to zoom · hold middle button to pan /  · 滾輪縮放 · 按住中鍵平移")');
    expect(elev).toContain(" · 滾輪縮放");
    expect(
      localizeBilingualText(
        "zh",
        " · scroll to zoom · hold middle button to pan /  · 滾輪縮放 · 按住中鍵平移"
      )
    ).toBe(" · 滾輪縮放 · 按住中鍵平移");
    expect(
      localizeBilingualText("zh", "前視 (X-Z) · 垂直拖移燈具") +
        localizeBilingualText(
          "zh",
          " · scroll to zoom · hold middle button to pan /  · 滾輪縮放 · 按住中鍵平移"
        )
    ).toBe("前視 (X-Z) · 垂直拖移燈具 · 滾輪縮放 · 按住中鍵平移");
    expect(toolPair).toContain('case "select":');
    expect(toolPair).toContain("select / 選取");
    expect(top).not.toMatch(/DIALux/i);
    expect(elev).not.toMatch(/DIALux/i);
    expect(toolPair).not.toMatch(/DIALux/i);
  });

  it("hides official Import plan and schedule file inputs behind localized chrome", () => {
    const editor = read("src/components/editor/BuildingEditor.tsx");
    const schedule = read("src/components/editor/ScheduleImportPanel.tsx");
    const importTitle = editor.indexOf('tx("Import plan / 匯入圖則")');
    const importWindow = editor.slice(importTitle, importTitle + 1200);
    expect(importWindow).toContain('className="sr-only"');
    expect(importWindow).toContain('type="file"');
    expect(importWindow).toContain('tx("Choose file / 選擇檔案")');
    expect(importWindow).toContain('tx("No file chosen / 未選擇檔案")');
    expect(importWindow).toContain('tx("Image / PDF / DXF / DWG / IFC / 影像／PDF／DXF／DWG／IFC")');
    expect(importWindow).not.toContain('className="input text-xs"');
    expect(schedule).toContain('className="sr-only"');
    expect(schedule).toContain('tx("Choose file / 選擇檔案")');
    expect(schedule).toContain('tx("No file chosen / 未選擇檔案")');
    expect(schedule).not.toMatch(/DIALux/i);
  });

  it("keeps the Calculation ribbon helper on tx() with an official ZH pair", () => {
    const editor = read("src/components/editor/BuildingEditor.tsx");
    const hintAt = editor.indexOf('className="cad-ribbon__hint"');
    expect(hintAt).toBeGreaterThan(-1);
    const hintWindow = editor.slice(hintAt, hintAt + 900);
    expect(hintWindow).toContain("{tx(");
    expect(hintWindow).toContain(
      "Run client calc, review lux · UGR, maintenance factor and EN assist. / 執行客戶端計算，檢視照度・UGR、維護係數與 EN 輔助。"
    );
    expect(hintWindow).toContain("執行客戶端計算，檢視照度・UGR、維護係數與 EN 輔助。");
    expect(hintWindow).not.toContain("review lux / UGR");
  });
});
