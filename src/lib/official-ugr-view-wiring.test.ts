import { readFileSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";

const editor = readFileSync(
  path.join(process.cwd(), "src/components/editor/BuildingEditor.tsx"),
  "utf8"
);
const tips = readFileSync(path.join(process.cwd(), "src/lib/ui-tips.ts"), "utf8");

describe("official UGR viewing wiring", () => {
  it("exposes UGR viewing mode on the Calculation rail with view-only locking", () => {
    expect(editor).toContain('data-official-ugr-view-settings=""');
    expect(editor).toContain("UGR viewing / UGR 視向");
    expect(editor).toContain("Toward room centre / 望向房間中心");
    expect(editor).toContain("Plan heading / 平面方位");
    expect(editor).toContain("Heading (°) / 方位角（°）");
    expect(editor).toContain("normalizeUgrViewHeadingDeg");
    expect(editor).toContain("officialUgrViewMode");
    expect(editor).toContain('helpKey="room.ugrViewing"');
    expect(tips).toContain('helpKey: "room.ugrViewing"');
    // Same OfficialMaybe* pattern as other Calculation fields — view-only cannot edit.
    const blockStart = editor.indexOf('data-official-ugr-view-settings=""');
    const block = editor.slice(blockStart, blockStart + 4500);
    expect(block).toContain("OfficialMaybeSelect");
    expect(block).toContain("OfficialMaybeInput");
    expect(block).toContain("readOnly={readOnly}");
  });
});
