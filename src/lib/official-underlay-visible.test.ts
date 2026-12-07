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

  it("hides the 3D raster plan underlay when the plan is off", () => {
    const scene3d = read("src/components/editor/BuildingScene3D.tsx");
    expect(scene3d).toContain("officialUnderlayDisplayVisible(underlay)");
    expect(scene3d).toContain(
      "{underlay && underlayUrl && officialUnderlayDisplayVisible(underlay) && ("
    );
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
