import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { showFixturesFromUi } from "./fixtures-display";

function readSrc(rel: string) {
  return readFileSync(resolve(process.cwd(), rel), "utf8");
}

describe("showFixturesFromUi", () => {
  it("defaults to shown when omitted, including legacy and empty ui", () => {
    expect(showFixturesFromUi(undefined)).toBe(true);
    expect(showFixturesFromUi(null)).toBe(true);
    expect(showFixturesFromUi({})).toBe(true);
    expect(showFixturesFromUi({ showFixtures: true })).toBe(true);
    expect(showFixturesFromUi({ showFixtures: false })).toBe(false);
  });
});

describe("fixture display is persisted on scene.ui and wired through the editor", () => {
  it("stores showFixtures on scene.ui and restores it like other view flags", () => {
    const types = readSrc("packages/project-io/src/types.ts");
    const migrate = readSrc("packages/project-io/src/migrate.ts");
    expect(types).toContain("showFixtures?: boolean");
    expect(migrate).toContain("showFixtures: scene.ui?.showFixtures");
    expect(migrate).toContain("showWorkplane: scene.ui?.showWorkplane");
  });

  it("puts a Fixtures / 燈具 toggle in the Top view cluster, always enabled", () => {
    const toggle = readSrc("src/components/editor/PlanIsoluxToggle.tsx");
    expect(toggle).toContain('tx("Fixtures / 燈具")');
    expect(toggle).toContain("data-plan-show-fixtures");
    expect(toggle).toContain("onShowFixturesChange");
    expect(toggle).toContain("overlayButtonClass(showFixtures, true)");
    expect(toggle).toContain("False colour");
    expect(toggle).toContain("Isolines");
    expect(toggle).toContain("Value labels");
    expect(toggle).toContain("disabled={!enabled}");
    // The fixtures button must not inherit the isolux results gate.
    const fixturesBtn = toggle.slice(
      toggle.indexOf("data-plan-show-fixtures"),
      toggle.indexOf("False colour")
    );
    expect(fixturesBtn).not.toContain("disabled={!enabled}");
    expect(fixturesBtn).not.toContain("disabled={!enabled &&");
  });

  it("uses the same setting on the 3D display cluster", () => {
    const toggle = readSrc("src/components/editor/Display3dToggle.tsx");
    expect(toggle).toContain('tx("Fixtures / 燈具")');
    expect(toggle).toContain("onShowFixturesChange");
    expect(toggle).toContain("overlayBtn(showFixtures, tx(\"Fixtures / 燈具\"), true, onShowFixturesChange)");
  });

  it("wires the flag through BuildingEditor, including view-only-safe scene.ui patches", () => {
    const editor = readSrc("src/components/editor/BuildingEditor.tsx");
    expect(editor).toContain("showFixturesFromUi");
    expect(editor).toContain("const showFixtures = showFixturesFromUi(scene.ui)");
    expect(editor).toContain("showFixtures={showFixtures}");
    expect(editor).toContain("onShowFixturesChange");
    expect(editor).toContain("ui: { ...s.ui, showFixtures: show }");
    expect(editor).toContain("<PlanIsoluxToggle");
    expect(editor).toContain("<Display3dToggle");
    expect(editor).toContain("<TopView2D");
    expect(editor).toContain("<ElevationView2D");
    expect(editor).toContain("<BuildingScene3D");
    const patch = editor.slice(editor.indexOf("function patchSceneUi"), editor.indexOf("function patchSceneUi") + 1600);
    expect(patch).toContain("viewOnlySafe: true");
  });
});

describe("Top-view static scene keeps live fixtures above the baked plan", () => {
  it("renders fixture symbols in the live Top SVG when the toggle is on, and omits them when off", () => {
    const top = readSrc("src/components/editor/TopView2D.tsx");
    expect(top).toContain("showFixtures?: boolean");
    expect(top).toContain("showFixtures = true");
    expect(top).toContain("showFixtures && instances.map(");
    expect(top).not.toMatch(/showFixtures\s*\?\s*instances\.map/);
  });

  it("stacks the live SVG above the static plan raster so fixtures stay visible when idle", () => {
    const top = readSrc("src/components/editor/TopView2D.tsx");
    expect(top).toContain('data-plan-static-raster=""');
    expect(top).toContain("pointer-events-none absolute inset-0 z-0");
    expect(top).toContain('data-plan-nav-snapshot=""');
    expect(top).toContain("pointer-events-none absolute inset-0 z-[2]");
    expect(top).toContain('data-plan-live-svg=""');
    expect(top).toContain("relative z-[1] w-full h-full");
  });

  it("does not bake fixture symbols into the static plan image; they stay in the live SVG", () => {
    const paint = readSrc("src/lib/plan-static-raster.ts");
    const top = readSrc("src/components/editor/TopView2D.tsx");
    const nav = readSrc("src/lib/plan-nav-snapshot.ts");
    expect(paint).toContain("export function paintStaticPlanLayer");
    expect(paint).not.toMatch(/instances/);
    expect(paint).not.toMatch(/fixture/i);
    expect(paint).not.toMatch(/planSymbolGeom/);
    expect(top).toContain("paintStaticPlanLayer");
    expect(top).toContain("showFixtures && instances.map(");
    expect(nav).toContain("compositeThinSvgOverCanvas");
    expect(nav).toContain("showPlanNavSnapshot");
    expect(nav).toContain("hidePlanNavSnapshot");
    // Interaction snapshot composites the live SVG (fixtures, handles) over the static raster;
    // idle restore must show that same SVG, not leave fixtures only on the snapshot.
    expect(nav).toContain('svg.style.display = "none"');
    expect(nav).toContain('svg.style.display = ""');
  });

  it("hides fixtures on Front, Side, and 3D with the same flag so they cannot take hits", () => {
    const elev = readSrc("src/components/editor/ElevationView2D.tsx");
    const scene3d = readSrc("src/components/editor/BuildingScene3D.tsx");
    expect(elev).toContain("showFixtures?: boolean");
    expect(elev).toContain("showFixtures = true");
    expect(elev).toContain("showFixtures && instances.map(");
    expect(scene3d).toContain("showFixtures?: boolean");
    expect(scene3d).toContain("showFixtures = true");
    expect(scene3d).toContain("showFixtures && instances.map(");
  });
});

describe("USER_GUIDE documents fixture visibility and the show/hide control", () => {
  it("covers the idle Top bug fix, default on, persistence, and pan/zoom in ZH and EN", () => {
    const guide = readSrc("docs/USER_GUIDE.md");
    expect(guide).toContain("## 平面圖視野 / Plan view");
    expect(guide).toContain("**Fixtures**／**燈具**");
    expect(guide).toContain("預設為顯示");
    expect(guide).toContain("隨專案儲存");
    expect(guide).toContain("靜止的 Top 圖面也會顯示");
    expect(guide).toContain("不只在平移或縮放途中才出現");
    expect(guide).toContain("只影響顯示");
    expect(guide).toContain("**Fixtures** / **燈具**");
    expect(guide).toContain("on by default");
    expect(guide).toContain("saved with the project");
    expect(guide).toContain("idle Top view");
    expect(guide).toContain("not only while you pan or zoom");
    expect(guide).toContain("display-only");
    expect(guide).toMatch(/False colour/);
  });
});
