import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

function read(rel: string) {
  return readFileSync(path.join(process.cwd(), rel), "utf8");
}

describe("official skylights editor chrome", () => {
  it("wires Construction add-skylight tool, panel, and Top view marks", () => {
    const editor = read("src/components/editor/BuildingEditor.tsx");
    expect(editor).toContain('["addSkylight", "Add skylight / 加天窗", "tool.addSkylight", IconAddSkylight]');
    expect(editor).toContain("OfficialSkylightPanel");
    expect(editor).toContain("officialAddSkylightAt");
    expect(editor).toContain("officialDeleteSkylight");
    expect(editor).toContain("showRightSkylight");
    expect(editor).toContain("onDeleteSkylight={deleteSkylightById}");
    expect(editor).toContain("onMoveSkylightCenter={moveSkylightCenter}");
    const top = read("src/components/editor/TopView2D.tsx");
    expect(top).toContain("onAddSkylightAt");
    expect(top).toContain("selectedSkylightId");
    expect(top).toContain("officialSkylightPlanRect");
    expect(top).toContain("data-official-skylight");
    const panel = read("src/components/editor/OfficialSkylightPanel.tsx");
    expect(panel).toContain("Skylight / 天窗");
    expect(panel).toContain("Visible light transmittance");
  });

  it("documents official skylights and does not use a competitor name", () => {
    const guide = read("docs/USER_GUIDE.md");
    expect(guide).toMatch(/## 天窗 \/ Skylights/);
    expect(guide).toContain("![在天花加天窗 / Add a skylight on a ceiling](/docs/guide/add-skylight.svg)");
    expect(guide).toMatch(/Add skylight/);
    expect(guide).not.toMatch(/DIALux/);
    const types = read("packages/project-io/src/types.ts");
    expect(types).toContain("export interface OfficialSkylight");
    expect(types).toContain('"addSkylight"');
    const tips = read("src/lib/ui-tips.ts");
    expect(tips).toContain('helpKey: "tool.addSkylight"');
  });
});
