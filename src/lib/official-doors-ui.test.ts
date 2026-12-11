import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import path from "path";

const root = process.cwd();
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");

describe("official doors editor chrome", () => {
  it("wires add, edit, delete, Top-view marks, and rebind in Construction", () => {
    const editor = read("src/components/editor/BuildingEditor.tsx");
    expect(editor).toContain('["addDoor", "Add door / 加門", "tool.addDoor", IconAddDoor]');
    expect(editor).toContain("OfficialDoorPanel");
    expect(editor).toContain("officialAddDoorAt");
    expect(editor).toContain("officialDeleteDoor");
    expect(editor).toContain("officialRebindOpeningsOnHost");
    expect(editor).toContain("officialSetRoomPolygon(s, roomId, polygon)");
    expect(editor).toContain("showConstructionTools &&");
    expect(editor).toContain("showRightDoor");
    expect(editor).toContain("onDeleteDoor={deleteDoorById}");
    expect(editor).toContain("onMoveDoorOffset={moveDoorOffset}");
    expect(editor).toContain('tx("Threshold (mm) / 門檻高度（毫米）")');
    expect(editor).not.toMatch(/DIALux|Relux/);
    expect(editor).not.toMatch(/\d+\.\d+\.\d+\.\d+/);

    const top = read("src/components/editor/TopView2D.tsx");
    expect(top).toContain("data-official-door");
    expect(top).toContain("onAddDoorAt");
    expect(top).toContain("selectedDoorId");
    expect(top).toContain("officialDoorPlanEnds");
    expect(top).toContain("#c48a4a");
    expect(top).toContain("#5cb8e6");

    const panel = read("src/components/editor/OfficialDoorPanel.tsx");
    expect(panel).toContain('tx("Delete door / 刪除門")');
    expect(panel).toContain('tx("Threshold (mm) / 門檻高度（毫米）")');

    const windowPanel = read("src/components/editor/OfficialWindowPanel.tsx");
    expect(windowPanel).not.toMatch(/door/i);
  });

  it("documents official doors and does not use a competitor name", () => {
    const guide = read("docs/USER_GUIDE.md");
    expect(guide).toMatch(/## 門 \/ Doors/);
    expect(guide).toContain("Add door／加門");
    expect(guide).toContain("choose **Add door**");
    expect(guide).not.toContain("Doors are not included in this step");
    expect(guide).not.toContain("本段不包含門");
    expect(guide).toContain("not a hole cut into the room polygon");
    expect(guide).toContain("不會在房間多邊形上挖洞");
    expect(guide).toContain("/docs/guide/add-door.svg");
    expect(guide).toContain("900 mm");
    expect(guide).toContain("2100 mm");
    expect(guide).toContain("0 mm");
    expect(guide).not.toMatch(/DIALux|Relux/);
    expect(guide).not.toMatch(/\d+\.\d+\.\d+\.\d+/);

    const types = read("packages/project-io/src/types.ts");
    expect(types).toContain("export interface OfficialDoor");
    expect(types).toContain("doors?: OfficialDoor[]");
    expect(types).toContain("Not a door object");

    const tips = read("src/lib/ui-tips.ts");
    expect(tips).toContain('helpKey: "tool.addDoor"');
    expect(tips).not.toContain("Doors are not included yet.");
  });
});
