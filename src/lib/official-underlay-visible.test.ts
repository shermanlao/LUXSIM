import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { officialImportedUnderlay, officialUnderlayDisplayVisible } from "@luxsim/project-io";

const root = path.resolve(__dirname, "../..");
function read(rel: string) {
  return readFileSync(path.join(root, rel), "utf8");
}

describe("official Show plan control", () => {
  it("wires a bilingual master toggle on the Import plan panel and persists visible on the underlay", () => {
    const editor = read("src/components/editor/BuildingEditor.tsx");
    expect(editor).toContain("function renderShowPlanToggle()");
    expect(editor).toContain('tx("Show plan / 顯示圖則")');
    expect(editor).toContain("{renderShowPlanToggle()}");
    expect(editor).toContain("officialUnderlayDisplayVisible(underlay)");
    expect(editor).toContain("setActiveUnderlayVisible");
    expect(editor).toContain("u.id === underlay.id ? { ...u, visible } : u");
    expect(editor).toContain("setActiveUnderlayVisible(event.target.checked)");
    expect(editor.indexOf("{renderCurrentPlanFile()}")).toBeLessThan(editor.indexOf("{renderShowPlanToggle()}"));
    expect(editor).toContain("officialImportedUnderlay({");
    expect(editor).not.toMatch(/officialImportedUnderlay\(\{[\s\S]*visible:\s*false/);
  });

  it("hides Top-view raster, CAD strokes, and the static plan image without disabling snap", () => {
    const top = read("src/components/editor/TopView2D.tsx");
    expect(top).toContain("officialUnderlayDisplayVisible");
    expect(top).toContain("const showPlan = officialUnderlayDisplayVisible(underlay)");
    expect(top).toContain("polylines: showPlan ? dxfStrokePolylines : []");
    expect(top).toContain("officialDxfSnapEntities(underlay, dxfWorldEntities)");
    expect(top.indexOf("officialDxfSnapEntities(underlay, dxfWorldEntities)")).toBeGreaterThan(-1);
    expect(top).not.toMatch(/officialDxfSnapEntities\([^)]*showPlan/);
  });

  it("shows the 3D plan underlay for raster or CAD when Show plan is on, including while a room is isolated", () => {
    const scene3d = read("src/components/editor/BuildingScene3D.tsx");
    expect(scene3d).toContain("officialUnderlayDisplayVisible(underlay)");
    expect(scene3d).toContain(
      "officialUnderlayDisplayVisible(underlay) &&\n          (Boolean(underlayUrl) || dxfEntities.length > 0) && ("
    );
    // Show plan wins over room isolate — do not strip the storey underlay solely for isolateId.
    expect(scene3d).not.toContain("isolateId ? undefined : scene.underlays.find");
    expect(scene3d).toContain("const underlay = scene.underlays.find((u) => u.storeyId === storeyId);");
  });

  it("keeps 3D plan above floors, batches CAD lines, follows opacity, and ignores pointer hits", () => {
    const underlay3d = read("src/components/editor/PlanUnderlay3D.tsx");
    expect(underlay3d).toContain("PLAN_RASTER_Y_OFFSET_M = 0.004");
    expect(underlay3d).toContain("PLAN_CAD_Y_OFFSET_M = 0.005");
    expect(underlay3d).toContain("<lineSegments");
    expect(underlay3d).toContain("Float32BufferAttribute");
    expect(underlay3d).not.toContain('from "@react-three/drei"');
    expect(underlay3d).not.toMatch(/Math\.min\(1,\s*underlay\.opacity\s*\+\s*0\.1\)/);
    expect(underlay3d).toContain("opacity={planOpacity}");
    expect(underlay3d).toContain("raycast={noRaycast}");
    expect(underlay3d).toContain("underlayUrl?: string | null");
    expect(underlay3d).toContain("if (!underlayUrl || !isDisplayableRasterUnderlay(underlay))");
  });

  it("documents Show plan for Top and 3D in CN and EN", () => {
    const guide = read("docs/USER_GUIDE.md");
    expect(guide).toContain("在俯視與 3D 視圖顯示或隱藏目前樓層已匯入的整張圖則");
    expect(guide).toContain("俯視與 3D 視圖中的圖則底圖與 CAD 描線");
    expect(guide).toContain("shows or hides the active storey’s uploaded plan as a whole in Top and 3D");
    expect(guide).toContain("the Top and 3D plan underlays are hidden");
    expect(guide).not.toContain("3D 中如有顯示的光柵底圖");
    expect(guide).not.toContain("any 3D raster plan underlay");
  });

  it("defaults a new import to shown", () => {
    const imported = officialImportedUnderlay({
      id: "u1",
      storeyId: "s1",
      assetId: "a1",
      assetKind: "image",
      sourceWidthPx: 800,
      sourceHeightPx: 600,
    });
    expect(officialUnderlayDisplayVisible(imported)).toBe(true);
    expect(imported.visible).toBeUndefined();
  });
});

describe("official Underlay opacity on Top-view CAD", () => {
  it("fades raster and DWG/DXF polylines with the same underlay opacity", () => {
    const paint = read("src/lib/plan-static-raster.ts");
    const top = read("src/components/editor/TopView2D.tsx");
    expect(paint).toContain("function resolveUnderlayOpacity");
    expect(paint).toContain("underlayOpacity?: number");
    expect(paint).toContain("const planOpacity = resolveUnderlayOpacity(input)");
    expect(paint).toContain("ctx.globalAlpha *= planOpacity");
    expect(paint).toContain("ctx.stroke(path)");
    // Opacity wraps the CAD stroke; room fills and false colour stay independent.
    const strokeSave = paint.indexOf("if (any) {\n    ctx.save();");
    const strokeRestore = paint.indexOf("ctx.restore();", strokeSave);
    const strokePath = paint.indexOf("ctx.stroke(path)", strokeSave);
    expect(strokeSave).toBeGreaterThan(-1);
    expect(strokePath).toBeGreaterThan(strokeSave);
    expect(strokeRestore).toBeGreaterThan(strokePath);
    const strokeBlock = paint.slice(strokeSave, strokeRestore);
    expect(strokeBlock).toContain("resolveUnderlayOpacity(input)");
    expect(strokeBlock).toContain("ctx.globalAlpha *= planOpacity");
    const roomsIdx = paint.indexOf("const rooms = input.roomFills");
    expect(roomsIdx).toBeGreaterThan(strokeRestore);
    expect(paint.indexOf("input.falseColorOpacity", roomsIdx)).toBeGreaterThan(roomsIdx);
    expect(top).toContain("underlayOpacity: showPlan && underlay ? underlay.opacity : undefined");
    expect(top).toContain("opacity: underlay.opacity");
  });
});
