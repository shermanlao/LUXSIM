import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import path from "path";

const root = process.cwd();
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");

describe("official windows editor chrome", () => {
  it("wires add, edit, delete, Top-view marks, and rebind in Construction", () => {
    const editor = read("src/components/editor/BuildingEditor.tsx");
    expect(editor).toContain('["addWindow", "Add window / 加窗", "tool.addWindow", IconAddWindow]');
    expect(editor).toContain("OfficialWindowPanel");
    expect(editor).toContain("officialAddWindowAt");
    expect(editor).toContain("officialDeleteWindow");
    expect(editor).toContain("officialRebindWindowsOnHost");
    expect(editor).toContain("officialSetRoomPolygon(s, roomId, polygon)");
    expect(editor).toContain("showConstructionTools &&");
    expect(editor).toContain("showRightWindow");
    expect(editor).toContain("onDeleteWindow={deleteWindowById}");
    expect(editor).toContain("onMoveWindowOffset={moveWindowOffset}");

    const top = read("src/components/editor/TopView2D.tsx");
    expect(top).toContain("data-official-window");
    expect(top).toContain("onAddWindowAt");
    expect(top).toContain("selectedWindowId");
    expect(top).toContain("officialWindowPlanEnds");
    expect(top).toContain('e.key === "Delete" || e.key === "Backspace"');

    const panel = read("src/components/editor/OfficialWindowPanel.tsx");
    expect(panel).toContain('tx("Delete window / 刪除窗戶")');
    expect(panel).toContain('tx("Sill height (mm) / 窗台高度（毫米）")');
    expect(panel).not.toMatch(/door/i);
  });

  it("documents official windows and does not introduce doors or a competitor name", () => {
    const guide = read("docs/USER_GUIDE.md");
    expect(guide).toMatch(/## 窗戶 \/ Windows/);
    expect(guide).toContain("Add window／加窗");
    expect(guide).toContain("choose **Add window**");
    expect(guide).toContain("not a hole cut into the room polygon");
    expect(guide).toContain("不會在房間多邊形上挖洞");
    expect(guide).toContain("Doors are not included in this step");
    expect(guide).toContain("本段不包含門");
    expect(guide).toContain("/docs/guide/add-window.svg");
    expect(guide).not.toMatch(/DIALux|Relux/);
    expect(guide).not.toMatch(/\d+\.\d+\.\d+\.\d+/);

    const types = read("packages/project-io/src/types.ts");
    expect(types).toContain("export interface OfficialWindow");
    expect(types).not.toMatch(/export interface OfficialDoor/);
    expect(types).not.toMatch(/\bdoors\s*\?:/);

    const tips = read("src/lib/ui-tips.ts");
    expect(tips).toContain('helpKey: "tool.addWindow"');
    expect(tips).toContain("Doors are not included yet.");
  });
});
