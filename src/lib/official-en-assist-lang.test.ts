import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { pairOfficialEnAssistStatus } from "./official-en-assist-lang";

function read(rel: string): string {
  return readFileSync(path.join(process.cwd(), rel), "utf8");
}

describe("official EN assist PassRow language", () => {
  it("already switches PassRow labels with the app language helper", () => {
    const editor = read("src/components/editor/BuildingEditor.tsx");
    expect(editor).toContain('tx(PASS_ROW_LABEL_COPY[label] ?? label)');
    expect(editor).toContain('"Task Em": "Task Em / 作業面照度"');
    expect(editor).toContain('"Task Uo": "Task Uo / 作業面均勻度"');
    expect(editor).toContain('"Surr. Em": "Surr. Em / 周圍照度"');
    expect(editor).toContain('"Background Em": "Background Em / 背景照度"');
  });

  it("pairs known official pending status and leaves unknown wording unchanged", () => {
    expect(pairOfficialEnAssistStatus("not evaluated")).toBe("not evaluated / 尚未評核");
    expect(pairOfficialEnAssistStatus("No UGR limit for template")).toBe(
      "No UGR limit for template / 此範本沒有 UGR 上限"
    );
    expect(pairOfficialEnAssistStatus("UGR not calculated")).toBe("UGR not calculated / 尚未計算 UGR");
    expect(pairOfficialEnAssistStatus("No surrounding-area target for template")).toBe(
      "No surrounding-area target for template / 此範本沒有周圍區域目標"
    );
    expect(pairOfficialEnAssistStatus("No background target for template")).toBe(
      "No background target for template / 此範本沒有背景目標"
    );
    expect(pairOfficialEnAssistStatus("No target in this template")).toBe(
      "No target in this template / 此範本沒有目標"
    );
    expect(pairOfficialEnAssistStatus("not evaluated / 尚未評核")).toBe("not evaluated / 尚未評核");
    expect(pairOfficialEnAssistStatus("Surrounding target defined; supply surroundingResults to evaluate")).toBe(
      "Surrounding target defined; supply surroundingResults to evaluate"
    );
  });

  it("switches official PassRow pending status at display without rewriting package constants", () => {
    const editor = read("src/components/editor/BuildingEditor.tsx");
    const src = read("packages/project-io/src/en12464.ts");
    expect(editor).toContain("tx(pairOfficialEnAssistStatus(pending.label))");
    expect(editor).toContain("tx(pairOfficialEnAssistStatus(check.note))");
    expect(src).toContain('label: "not evaluated"');
    expect(src).toContain('note: "No surrounding-area target for template"');
    expect(src).not.toMatch(/DIALux/i);
  });
});
