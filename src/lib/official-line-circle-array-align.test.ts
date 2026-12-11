import { describe, expect, it } from "vitest";
import { rectPolygon, type RoomV2 } from "@luxsim/project-io";
import { planFixtureArray, pointsRoughlyEqual, roomAabbCentre } from "./arrange-array";
import { prepareFixtureArrayApply } from "./array-occupied";
import { ARRAY_PATH_ALIGNMENT_LABEL, ARRAY_PATH_ALIGNMENT_OFF, ARRAY_PATH_ALIGNMENT_TANGENT } from "./array-path-alignment";
import { LINE_ARRAY_ROTATION_REASON } from "./line-array-pick";
import { CIRCLE_ARRAY_ROTATION_REASON } from "./circle-array-pick";
import { readFileSync } from "node:fs";
import path from "node:path";

function readSrc(...parts: string[]): string {
  return readFileSync(path.join(process.cwd(), ...parts), "utf8");
}

function testRoom(): RoomV2 {
  return {
    id: "room_a",
    storeyId: "gf",
    name: "Office",
    polygon: rectPolygon(0, 0, 5, 4),
    heightM: 2.8,
    workplaneHeightM: 0.75,
    reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
    calc: {
      gridSpacing: 0.5,
      maintenanceFactor: 0.8,
      en12464TemplateId: "",
    },
  };
}

describe("official Line array path alignment", () => {
  it("keeps absolute heading and positions when alignment is off (picked endpoints)", () => {
    const off = planFixtureArray(testRoom(), {
      mode: "line",
      rows: 1,
      cols: 1,
      count: 3,
      spacingX: 9,
      spacingY: 9,
      wallOffset: 0,
      rotationDeg: 25,
      lineStart: { x: 1, y: 1 },
      lineEnd: { x: 4, y: 1 },
    });
    const explicit = planFixtureArray(testRoom(), {
      mode: "line",
      rows: 1,
      cols: 1,
      count: 3,
      spacingX: 9,
      spacingY: 9,
      wallOffset: 0,
      rotationDeg: 25,
      lineStart: { x: 1, y: 1 },
      lineEnd: { x: 4, y: 1 },
      lineAlignment: "off",
    });
    expect(off.inside.map((p) => [p.x, p.y, p.rotationDeg])).toEqual(
      explicit.inside.map((p) => [p.x, p.y, p.rotationDeg])
    );
    expect(off.inside.every((p) => p.rotationDeg === 25)).toBe(true);
    expect(pointsRoughlyEqual(off.inside[0]!, { x: 1, y: 1 })).toBe(true);
    expect(pointsRoughlyEqual(off.inside[2]!, { x: 4, y: 1 })).toBe(true);
  });

  it("orients heading along start→end when Align to path is on, without moving points", () => {
    const abs = planFixtureArray(testRoom(), {
      mode: "line",
      rows: 1,
      cols: 1,
      count: 3,
      spacingX: 1.5,
      spacingY: 1.5,
      wallOffset: 0,
      rotationDeg: 10,
      lineStart: { x: 1, y: 2 },
      lineEnd: { x: 4, y: 2 },
      lineAlignment: "off",
    });
    const tangent = planFixtureArray(testRoom(), {
      mode: "line",
      rows: 1,
      cols: 1,
      count: 3,
      spacingX: 1.5,
      spacingY: 1.5,
      wallOffset: 0,
      rotationDeg: 10,
      lineStart: { x: 1, y: 2 },
      lineEnd: { x: 4, y: 2 },
      lineAlignment: "tangent",
    });
    expect(tangent.inside).toHaveLength(3);
    expect(tangent.inside.map((p) => [p.x, p.y])).toEqual(abs.inside.map((p) => [p.x, p.y]));
    // +X tangent (0°) + 10° offset
    expect(tangent.inside.every((p) => Math.abs(p.rotationDeg - 10) < 1e-9)).toBe(true);

    const vertical = planFixtureArray(testRoom(), {
      mode: "line",
      rows: 1,
      cols: 1,
      count: 2,
      spacingX: 1.5,
      spacingY: 1.5,
      wallOffset: 0,
      rotationDeg: 5,
      lineStart: { x: 2, y: 0.5 },
      lineEnd: { x: 2, y: 3.5 },
      lineAlignment: "tangent",
    });
    expect(vertical.inside.every((p) => Math.abs(p.rotationDeg - 95) < 1e-9)).toBe(true);
    expect(pointsRoughlyEqual(vertical.inside[0]!, { x: 2, y: 0.5 })).toBe(true);
    expect(pointsRoughlyEqual(vertical.inside[1]!, { x: 2, y: 3.5 })).toBe(true);
  });

  it("falls back inward to tangent on a picked line without inventing a heading", () => {
    const tangent = planFixtureArray(testRoom(), {
      mode: "line",
      rows: 1,
      cols: 1,
      count: 2,
      spacingX: 1.5,
      spacingY: 1.5,
      wallOffset: 0,
      rotationDeg: 0,
      lineStart: { x: 1, y: 1 },
      lineEnd: { x: 4, y: 1 },
      lineAlignment: "tangent",
    });
    const inward = planFixtureArray(testRoom(), {
      mode: "line",
      rows: 1,
      cols: 1,
      count: 2,
      spacingX: 1.5,
      spacingY: 1.5,
      wallOffset: 0,
      rotationDeg: 0,
      lineStart: { x: 1, y: 1 },
      lineEnd: { x: 4, y: 1 },
      lineAlignment: "inward",
    });
    expect(inward.inside.map((p) => [p.x, p.y, p.rotationDeg])).toEqual(
      tangent.inside.map((p) => [p.x, p.y, p.rotationDeg])
    );
  });

  it("keeps numeric fallback placement; Align to path follows the line without a second Rotation turn", () => {
    const abs = planFixtureArray(testRoom(), {
      mode: "line",
      rows: 1,
      cols: 1,
      count: 3,
      spacingX: 1,
      spacingY: 9,
      wallOffset: 0,
      rotationDeg: 0,
    });
    const tangent = planFixtureArray(testRoom(), {
      mode: "line",
      rows: 1,
      cols: 1,
      count: 3,
      spacingX: 1,
      spacingY: 9,
      wallOffset: 0,
      rotationDeg: 0,
      lineAlignment: "tangent",
    });
    expect(tangent.inside.map((p) => [p.x, p.y])).toEqual(abs.inside.map((p) => [p.x, p.y]));
    expect(abs.inside.every((p) => p.rotationDeg === 0)).toBe(true);
    expect(tangent.inside.every((p) => p.rotationDeg === 0)).toBe(true);

    const rotated = planFixtureArray(testRoom(), {
      mode: "line",
      rows: 1,
      cols: 1,
      count: 3,
      spacingX: 1,
      spacingY: 9,
      wallOffset: 0,
      rotationDeg: 90,
      lineAlignment: "tangent",
    });
    const absRot = planFixtureArray(testRoom(), {
      mode: "line",
      rows: 1,
      cols: 1,
      count: 3,
      spacingX: 1,
      spacingY: 9,
      wallOffset: 0,
      rotationDeg: 90,
      lineAlignment: "off",
    });
    // Positions still use Rotation as the line direction.
    expect(rotated.inside.map((p) => [p.x, p.y])).toEqual(absRot.inside.map((p) => [p.x, p.y]));
    // Heading follows +Y (90°), not 90+90.
    expect(rotated.inside.every((p) => Math.abs(p.rotationDeg - 90) < 1e-9)).toBe(true);
    expect(absRot.inside.every((p) => p.rotationDeg === 90)).toBe(true);
  });

  it("still drops outside-room points and skips 1 mm occupied on a picked line", () => {
    const room = testRoom();
    const plan = planFixtureArray(room, {
      mode: "line",
      rows: 1,
      cols: 1,
      count: 3,
      spacingX: 1.5,
      spacingY: 1.5,
      wallOffset: 0,
      rotationDeg: 0,
      lineStart: { x: 1, y: 1 },
      lineEnd: { x: 4, y: 1 },
      lineAlignment: "tangent",
    });
    const decision = prepareFixtureArrayApply(
      plan,
      [{ roomId: room.id, position: { x: 1, y: 1, z: 2.7 } }],
      room.id
    );
    expect(decision.skippedOccupied).toHaveLength(1);
    expect(decision.placeable).toHaveLength(2);
  });
});

describe("official Circle array path alignment", () => {
  it("keeps Absolute positions and headings identical to today when alignment is off", () => {
    const off = planFixtureArray(testRoom(), {
      mode: "circle",
      rows: 1,
      cols: 1,
      count: 4,
      spacingX: 9,
      spacingY: 9,
      wallOffset: 0,
      rotationDeg: 90,
      radius: 1,
    });
    const explicit = planFixtureArray(testRoom(), {
      mode: "circle",
      rows: 1,
      cols: 1,
      count: 4,
      spacingX: 9,
      spacingY: 9,
      wallOffset: 0,
      rotationDeg: 90,
      radius: 1,
      circleAlignment: "off",
    });
    expect(off.inside.map((p) => [p.x, p.y, p.rotationDeg])).toEqual(
      explicit.inside.map((p) => [p.x, p.y, p.rotationDeg])
    );
    expect(pointsRoughlyEqual(off.inside[0]!, { x: 2.5, y: 3 })).toBe(true);
    expect(off.inside.every((p) => p.rotationDeg === 90)).toBe(true);
  });

  it("Align to path uses CCW tangent without moving positions or changing the start angle", () => {
    const abs = planFixtureArray(testRoom(), {
      mode: "circle",
      rows: 1,
      cols: 1,
      count: 4,
      spacingX: 1.5,
      spacingY: 1.5,
      wallOffset: 0,
      rotationDeg: 0,
      radius: 1,
      circleAlignment: "off",
    });
    const tangent = planFixtureArray(testRoom(), {
      mode: "circle",
      rows: 1,
      cols: 1,
      count: 4,
      spacingX: 1.5,
      spacingY: 1.5,
      wallOffset: 0,
      rotationDeg: 0,
      radius: 1,
      circleAlignment: "tangent",
    });
    expect(tangent.inside.map((p) => [p.x, p.y])).toEqual(abs.inside.map((p) => [p.x, p.y]));
    // θ=0,+90,+180,+270 → tangents 90, 180, -90? wait 180+90=270→-90? atan2:
    // 0° point: tangent 90; 90°: 180; 180°: -90 or 270; 270°: 0
    expect(tangent.inside[0]!.rotationDeg).toBeCloseTo(90, 5);
    expect(tangent.inside[1]!.rotationDeg).toBeCloseTo(180, 5);
    expect(tangent.inside[2]!.rotationDeg).toBeCloseTo(-90, 5);
    expect(tangent.inside[3]!.rotationDeg).toBeCloseTo(0, 5);

    // Start angle still from Rotation: first point at 90° when rotationDeg=90
    const start90 = planFixtureArray(testRoom(), {
      mode: "circle",
      rows: 1,
      cols: 1,
      count: 4,
      spacingX: 1.5,
      spacingY: 1.5,
      wallOffset: 0,
      rotationDeg: 90,
      radius: 1,
      circleAlignment: "tangent",
    });
    expect(pointsRoughlyEqual(start90.inside[0]!, { x: 2.5, y: 3 })).toBe(true);
    expect(start90.inside[0]!.rotationDeg).toBeCloseTo(180, 5);
  });

  it("Aim inward points toward the centre without moving positions", () => {
    const abs = planFixtureArray(testRoom(), {
      mode: "circle",
      rows: 1,
      cols: 1,
      count: 4,
      spacingX: 1.5,
      spacingY: 1.5,
      wallOffset: 0,
      rotationDeg: 0,
      radius: 1,
      circleAlignment: "off",
    });
    const inward = planFixtureArray(testRoom(), {
      mode: "circle",
      rows: 1,
      cols: 1,
      count: 4,
      spacingX: 1.5,
      spacingY: 1.5,
      wallOffset: 0,
      rotationDeg: 0,
      radius: 1,
      circleAlignment: "inward",
    });
    expect(inward.inside.map((p) => [p.x, p.y])).toEqual(abs.inside.map((p) => [p.x, p.y]));
    // Toward centre from +X, +Y, -X, -Y (atan2 may yield ±180 for left).
    const headingRad = (deg: number) => (deg * Math.PI) / 180;
    const sameHeading = (a: number, b: number) =>
      Math.abs(Math.cos(headingRad(a)) - Math.cos(headingRad(b))) < 1e-9 &&
      Math.abs(Math.sin(headingRad(a)) - Math.sin(headingRad(b))) < 1e-9;
    expect(sameHeading(inward.inside[0]!.rotationDeg, 180)).toBe(true);
    expect(sameHeading(inward.inside[1]!.rotationDeg, -90)).toBe(true);
    expect(sameHeading(inward.inside[2]!.rotationDeg, 0)).toBe(true);
    expect(sameHeading(inward.inside[3]!.rotationDeg, 90)).toBe(true);
  });

  it("Count = 1 stays on the radius at the start angle for every alignment", () => {
    for (const alignment of ["off", "tangent", "inward"] as const) {
      const plan = planFixtureArray(testRoom(), {
        mode: "circle",
        rows: 1,
        cols: 1,
        count: 1,
        spacingX: 1.5,
        spacingY: 1.5,
        wallOffset: 0,
        rotationDeg: 90,
        radius: 1,
        circleAlignment: alignment,
      });
      expect(plan.inside).toHaveLength(1);
      expect(pointsRoughlyEqual(plan.inside[0]!, { x: 2.5, y: 3 })).toBe(true);
      expect(pointsRoughlyEqual(plan.inside[0]!, roomAabbCentre(testRoom()))).toBe(false);
    }
  });

  it("still skips 1 mm occupied points with alignment on", () => {
    const room = testRoom();
    const plan = planFixtureArray(room, {
      mode: "circle",
      rows: 1,
      cols: 1,
      count: 4,
      spacingX: 1.5,
      spacingY: 1.5,
      wallOffset: 0,
      rotationDeg: 0,
      radius: 1,
      circleAlignment: "inward",
    });
    const decision = prepareFixtureArrayApply(
      plan,
      [{ roomId: room.id, position: { x: 3.5, y: 2, z: 2.7 } }],
      room.id
    );
    expect(decision.skippedOccupied).toHaveLength(1);
    expect(decision.placeable).toHaveLength(3);
  });
});

describe("official Line/Circle alignment chrome", () => {
  it("wires Alignment into the Arrange panel and documents it in the guide and tips", () => {
    const panel = readSrc("src/components/editor/FixtureArrayPanel.tsx");
    const guide = readSrc("docs/USER_GUIDE.md");
    const tips = readSrc("src/lib/ui-tips.ts");
    expect(panel).toContain("lineAlignment");
    expect(panel).toContain("circleAlignment");
    expect(panel).toContain("ARRAY_PATH_ALIGNMENT_LABEL");
    expect(panel).toContain("LINE_ARRAY_ROTATION_REASON");
    expect(ARRAY_PATH_ALIGNMENT_LABEL).toMatch(/Alignment/);
    expect(ARRAY_PATH_ALIGNMENT_OFF).toMatch(/Absolute rotation/);
    expect(ARRAY_PATH_ALIGNMENT_TANGENT).toMatch(/Align to path/);
    expect(LINE_ARRAY_ROTATION_REASON).toMatch(/Align to path/);
    expect(CIRCLE_ARRAY_ROTATION_REASON).toMatch(/not aimed at the centre/);
    expect(CIRCLE_ARRAY_ROTATION_REASON).toMatch(/Aim inward/);
    expect(guide).toMatch(/Align to path/);
    expect(guide).toMatch(/沿路徑切線/);
    expect(guide).toMatch(/Aim inward/);
    expect(guide).toMatch(/朝內/);
    expect(guide).toMatch(/not aimed at the centre/);
    expect(guide).toMatch(/不會自動指向圓心/);
    expect(guide).toMatch(/A line is an open path/);
    expect(guide).toMatch(/直線是開放路徑/);
    expect(tips).toContain("LINE_ARRAY_ROTATION_REASON");
    expect(tips).toContain("ARRAY_PATH_ALIGNMENT_LABEL");
  });
});
