import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { localizeBilingualText } from "./app-lang";
import { resolveOfficialTip, UI_TIPS } from "./ui-tips";

const root = path.resolve(__dirname, "../..");
function read(rel: string) {
  return readFileSync(path.join(root, rel), "utf8");
}

describe("official help tips follow the app language", () => {
  it("has Traditional Chinese titles and bodies for every official seed tip", () => {
    expect(UI_TIPS.length).toBeGreaterThan(0);
    for (const tip of UI_TIPS) {
      expect(tip.titleZh.length).toBeGreaterThan(0);
      expect(tip.titleZh).not.toBe(tip.title);
      const zh = resolveOfficialTip(tip.helpKey, "zh");
      const en = resolveOfficialTip(tip.helpKey, "en");
      expect(zh?.title).toBe(tip.titleZh);
      expect(en?.title).toBe(tip.title);
      expect(zh?.body).toBeTruthy();
      expect(en?.body).toBeTruthy();
      expect(zh?.body).not.toEqual(en?.body);
      // One language at a time: Chinese body should not keep a trailing English pair.
      expect(zh?.title).not.toMatch(/ \/ /);
    }
  });

  it("shows English for Discard results and Chinese for 捨棄結果", () => {
    expect(resolveOfficialTip("calc.discardResults", "en")?.title).toBe("Discard results");
    expect(resolveOfficialTip("calc.discardResults", "zh")?.title).toBe("捨棄結果");
    expect(resolveOfficialTip("calc.discardResults", "en")?.body).toMatch(/Clears calculation results/);
    expect(resolveOfficialTip("calc.discardResults", "zh")?.body).toMatch(/清除目前房間或整個專案的計算結果/);
  });

  it("localizes composed array-hint tips without mixing both languages", () => {
    const zh = resolveOfficialTip("tool.lineArray", "zh");
    const en = resolveOfficialTip("tool.lineArray", "en");
    expect(en?.body).toMatch(/Click two points on the Top plan/);
    expect(en?.body).not.toMatch(/在俯視圖上點兩點/);
    expect(zh?.body).toMatch(/在俯視圖上點兩點/);
    expect(zh?.body).not.toMatch(/Click two points on the Top plan/);
  });

  it("uses a custom admin override as stored when it differs from the seed", () => {
    const override = { title: "Custom title", body: "Custom body only." };
    expect(resolveOfficialTip("tool.drawRoom", "zh", override)).toEqual({
      helpKey: "tool.drawRoom",
      title: "Custom title",
      body: "Custom body only.",
    });
  });
});

describe("library and documentation chrome follow the app language", () => {
  it("wires library, documentation, and tip UI through the shared language helper", () => {
    const help = read("src/components/HelpTip.tsx");
    const library = read("src/components/LibraryClient.tsx");
    const form = read("src/components/GenerateLdtForm.tsx");
    const dialog = read("src/components/editor/GenerateLdtDialog.tsx");
    const share = read("src/components/editor/ProjectSharePanel.tsx");
    const editor = read("src/components/editor/BuildingEditor.tsx");
    const guide = read("docs/USER_GUIDE.md");

    expect(help).toContain("resolveOfficialTip");
    expect(help).toContain("useAppLang");
    expect(library).toContain('tx("Import / 匯入")');
    expect(library).toContain("tx(LIBRARY_INTRO_DISCLAIMER)");
    expect(form).toContain("tx(GENERATE_LDT_FORM_DISCLAIMER)");
    expect(form).toContain('tx("Generate and save into library / 產生並儲入燈具庫")');
    expect(dialog).toContain('tx("Generate LDT / 產生 LDT")');
    expect(share).toContain('tx("View-only link / 唯讀連結")');
    expect(editor).toContain('tx("Full PDF report / 完整 PDF 報告")');
    expect(editor).toContain('tx("Save .lxm / 儲存 .lxm")');
    expect(editor).toContain('tx("Verification pack (zip) / 核對包（zip）")');
    expect(editor).toContain('tx("Fixture library / 燈具庫")');
    expect(guide).toMatch(/工具旁的「？」說明/);
    expect(guide).toMatch(/help tips beside tools/);
    expect(guide).toMatch(/Fixture library in Light mode|fixture library in Light mode/);
    expect(guide).toMatch(/Documentation & export chrome|文件與匯出列/);
  });

  it("shows only one language for official library disclaimer pairs", () => {
    const disclaimer =
      "Build a calculated library cone when you do not have a measured IES or LDT. This is not a laboratory file. / 若沒有實測 IES 或 LDT，可建立計算所得的資料庫配光錐。這不是實驗室檔。";
    expect(localizeBilingualText("en", disclaimer)).toMatch(/This is not a laboratory file/);
    expect(localizeBilingualText("en", disclaimer)).not.toMatch(/這不是實驗室檔/);
    expect(localizeBilingualText("zh", disclaimer)).toMatch(/這不是實驗室檔/);
    expect(localizeBilingualText("zh", disclaimer)).not.toMatch(/This is not a laboratory file/);
  });
});
