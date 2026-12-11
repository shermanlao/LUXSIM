import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import type { CalcSurfaceResult, ResultsV2 } from "@luxsim/project-io";
import { clearResultsForRooms } from "@/lib/write-instances";
import { allRoomIdsWithResults, roomIdsWithResults } from "@/lib/discard-results-confirm";

function stubSurface(roomId: string, eave: number): CalcSurfaceResult {
  return {
    id: `${roomId}-cs`,
    roomId,
    calcSurfaceId: "c1",
    name: "Calculation surface 1 / 計算面 1",
    polygon: [],
    heightM: 1.2,
    normal: { x: 0, y: 0, z: 1 },
    grid: { originX: 0, originY: 0, spacing: 0.5, nx: 1, ny: 1, z: 1.2, lux: [eave] },
    summary: { eave, emin: eave, emax: eave, uo: 1, areaM2: 4 },
  };
}

describe("calc surface discard / clear", () => {
  it("clearResultsForRooms drops calcSurfacesByRoomId for listed rooms only", () => {
    const original: ResultsV2 = {
      version: 2,
      byRoomId: {},
      calcSurfacesByRoomId: {
        a: [stubSurface("a", 40)],
        b: [stubSurface("b", 50)],
      },
    };
    const next = clearResultsForRooms(original, ["a"]);
    expect(next.calcSurfacesByRoomId?.a).toBeUndefined();
    expect(next.calcSurfacesByRoomId?.b?.[0]?.summary.eave).toBe(50);
    expect(original.calcSurfacesByRoomId?.a).toBeDefined();
  });

  it("roomIdsWithResults and allRoomIdsWithResults see calc-surface-only rooms", () => {
    const results: ResultsV2 = {
      version: 2,
      byRoomId: {},
      calcSurfacesByRoomId: { only: [stubSurface("only", 12)] },
    };
    expect(roomIdsWithResults(results, ["only"])).toEqual(["only"]);
    expect(allRoomIdsWithResults(results)).toEqual(["only"]);
  });
});

describe("editor and guide mention calculation surfaces", () => {
  it("BuildingEditor and USER_GUIDE include Draw calculation surface", () => {
    const editor = readFileSync(
      path.join(process.cwd(), "src/components/editor/BuildingEditor.tsx"),
      "utf8"
    );
    const guide = readFileSync(path.join(process.cwd(), "docs/USER_GUIDE.md"), "utf8");
    const gap = readFileSync(path.join(process.cwd(), "docs/DIALUX_GAP.md"), "utf8");
    expect(editor).toContain("drawCalcSurface");
    expect(editor).toContain("Draw calculation surface / 畫計算面");
    expect(editor).toContain("onDrawCalcSurfacePolygon");
    expect(guide).toMatch(/Draw calculation surface/);
    expect(guide).toMatch(/計算面/);
    expect(gap).toMatch(/Official user-drawn horizontal calculation surfaces/);
    expect(gap).toMatch(/Official user-drawn vertical calculation surfaces/);
    expect(gap).not.toMatch(/Custom vertical surfaces are not yet available/);
  });

  it("EditorResultsStrip accepts calcSurfaceResults", () => {
    const strip = readFileSync(
      path.join(process.cwd(), "src/components/editor/EditorResultsStrip.tsx"),
      "utf8"
    );
    expect(strip).toContain("calcSurfaceResults");
    expect(strip).toContain("Calculation surface / 計算面");
    expect(strip).toContain("verticalCalcSurfaceResults");
    expect(strip).toContain("Vertical calculation surface / 垂直計算面");
    expect(strip).toContain("taskAreaResults");
    expect(strip).toContain("ceilingResult");
  });
});
