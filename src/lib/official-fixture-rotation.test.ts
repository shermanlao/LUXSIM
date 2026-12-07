import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { formatRotationDegDisplay, normalizeRotationDeg } from "./fixture-rotation";

const root = path.resolve(__dirname, "../..");

function read(rel: string) {
  return readFileSync(path.join(root, rel), "utf8");
}

describe("official fixture rotation wrap and write paths", () => {
  const helper = read("src/lib/fixture-rotation.ts");
  const editor = read("src/components/editor/BuildingEditor.tsx");
  const top = read("src/components/editor/TopView2D.tsx");
  const writeInstances = read("src/lib/write-instances.ts");
  const schedule = read("src/lib/schedule-csv.ts");
  const planCode = read("src/lib/plan-code-place.ts");
  const guide = read("docs/USER_GUIDE.md");

  it("exposes half-open [0, 360) wrap used by Properties and plan writes", () => {
    expect(helper).toContain("export function normalizeRotationDeg");
    expect(helper).toContain("export function formatRotationDegDisplay");
    expect(helper).toContain("export function rotationDegFromPlanDelta");
    expect(normalizeRotationDeg(794.97126317)).toBeCloseTo(74.97126317, 10);
    expect(formatRotationDegDisplay(360)).toBe(0);
  });

  it("wraps every Properties / ±90 / continuous rotate write", () => {
    expect(editor).toContain('from "@/lib/fixture-rotation"');
    expect(editor).toContain("normalizeRotationDeg(rotationDeg)");
    expect(editor).toContain("formatRotationDegDisplay(selected.rotationDeg)");
    expect(editor).toContain("function rotateInstance");
    expect(editor).toContain("function beginRotateInstance");
    expect(editor).toContain("requestFixtureWrite");
    expect(editor).toMatch(/formatRotationDegDisplay\(selected\.rotationDeg\) - 90/);
    expect(editor).toMatch(/formatRotationDegDisplay\(selected\.rotationDeg\) \+ 90/);
  });

  it("adds a Top-view C0 arrow drag-rotate that does not steal body move", () => {
    expect(top).toContain("onRotateInstance");
    expect(top).toContain("onBeginRotateInstance");
    expect(top).toContain("rotationDegFromPlanDelta");
    expect(top).toContain("normalizeRotationDeg(inst.rotationDeg)");
    expect(top).toContain("setRotatingId");
    expect(top).toMatch(/Hit only the outer shaft \+ tip so the fixture body still starts a move/);
    expect(editor).toContain("onRotateInstance={(id, deg) => rotateInstance(id, deg)}");
    expect(editor).toContain("onBeginRotateInstance={beginRotateInstance}");
  });

  it("rotates the Top-view fixture body with the C0 heading (not arrow-only)", () => {
    expect(top).toContain("symbolRotate");
    expect(top).toMatch(/transform=\{`rotate\(\$\{symbolRotate\}\)`\}/);
    expect(top).toContain("const symbolRotate = -headingDeg");
    expect(guide).toMatch(/燈具符號.*一起旋轉|fixture symbol.*rotates together/s);
  });

  it("normalizes rotation on place / import write paths", () => {
    expect(writeInstances).toContain("normalizeRotationDeg(d.rotationDeg)");
    expect(schedule).toContain("normalizeRotationDeg(rotationDeg)");
    expect(planCode).toContain("normalizeRotationDeg(");
  });

  it("normalizes rotationDeg on persistableScene / sync apply so −105 and 254.97 match", () => {
    const autosave = read("src/lib/project-autosave.ts");
    const sync = read("src/lib/official-scene-sync.ts");
    expect(autosave).toContain("normalizeRotationDeg(inst.rotationDeg)");
    expect(autosave).toContain("persistableScene(scene).instances");
    expect(sync).toContain("normalizeRotationDeg(inst.rotationDeg)");
  });

  it("documents wrap and Top-view arrow rotate in the user guide (EN+ZH)", () => {
    expect(guide).toMatch(/## 燈具旋轉 \/ Fixture rotation/);
    expect(guide).toMatch(/\[0, 360\)/);
    expect(guide).toMatch(/C0 箭頭/);
    expect(guide).toMatch(/C0 arrow/);
    expect(guide).toMatch(/−90°/);
    expect(guide).toMatch(/\+90°/);
    expect(guide).not.toMatch(/DIALux/);
    expect(guide).not.toMatch(/DIALux Draftman/);
  });
});

describe("mergeInstanceDrafts rotation wrap", () => {
  it("stores wrapped headings when drafts are outside [0, 360)", async () => {
    const { defaultSceneV2, rectPolygon } = await import("@luxsim/project-io");
    const { mergeInstanceDrafts } = await import("./write-instances");
    let scene = defaultSceneV2();
    const roomId = "room_rot_wrap";
    scene = {
      ...scene,
      rooms: [
        {
          id: roomId,
          storeyId: scene.ui.activeStoreyId,
          name: "Wrap",
          polygon: rectPolygon(0, 0, 4, 4),
          heightM: 2.8,
          workplaneHeightM: 0.75,
          reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
          calc: { gridSpacing: 0.5, maintenanceFactor: 0.8, en12464TemplateId: "" },
        },
      ],
      instances: [],
    };
    const { scene: next } = mergeInstanceDrafts(
      scene,
      [
        {
          luminaireId: "lum_1",
          storeyId: scene.ui.activeStoreyId,
          roomId,
          name: "R",
          position: { x: 1, y: 1, z: 2.5 },
          rotationDeg: 794.97126317,
        },
        {
          luminaireId: "lum_1",
          storeyId: scene.ui.activeStoreyId,
          roomId,
          name: "N",
          position: { x: 2, y: 1, z: 2.5 },
          rotationDeg: -90,
        },
      ],
      {}
    );
    expect(next.instances).toHaveLength(2);
    expect(next.instances[0]?.rotationDeg).toBeCloseTo(74.97126317, 10);
    expect(next.instances[1]?.rotationDeg).toBe(270);
  });
});
