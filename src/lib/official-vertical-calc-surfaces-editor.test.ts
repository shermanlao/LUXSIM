import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import type { ResultsV2, VerticalCalcSurfaceResult } from "@luxsim/project-io";
import { clearResultsForRooms } from "@/lib/write-instances";
import { allRoomIdsWithResults, roomIdsWithResults } from "@/lib/discard-results-confirm";

function stubVertical(roomId: string, eave: number): VerticalCalcSurfaceResult {
  return {
    id: `${roomId}-vcs`,
    roomId,
    verticalCalcSurfaceId: "v1",
    name: "Vertical calculation surface 1 / 垂直計算面 1",
    polyline: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ],
    normals: [{ x: 0, y: 1 }],
    bottomM: 0,
    topM: 2.8,
    insetM: 0.25,
    normal: { x: 0, y: 1 },
    widthM: 1,
    grid: { originU: 0.25, originV: 0.25, spacing: 0.5, nu: 1, nv: 1, lux: [eave] },
    summary: { eave, emin: eave, emax: eave, uo: 1, areaM2: 2 },
  };
}

describe("vertical calc surface discard / clear", () => {
  it("clearResultsForRooms drops verticalCalcSurfacesByRoomId for listed rooms only", () => {
    const original: ResultsV2 = {
      version: 2,
      byRoomId: {},
      verticalCalcSurfacesByRoomId: {
        a: [stubVertical("a", 40)],
        b: [stubVertical("b", 50)],
      },
    };
    const next = clearResultsForRooms(original, ["a"]);
    expect(next.verticalCalcSurfacesByRoomId?.a).toBeUndefined();
    expect(next.verticalCalcSurfacesByRoomId?.b?.[0]?.summary.eave).toBe(50);
    expect(original.verticalCalcSurfacesByRoomId?.a).toBeDefined();
  });

  it("roomIdsWithResults and allRoomIdsWithResults see vertical-only rooms", () => {
    const results: ResultsV2 = {
      version: 2,
      byRoomId: {},
      verticalCalcSurfacesByRoomId: { only: [stubVertical("only", 12)] },
    };
    expect(roomIdsWithResults(results, ["only"])).toEqual(["only"]);
    expect(allRoomIdsWithResults(results)).toEqual(["only"]);
  });
});

describe("editor and guide mention vertical calculation surfaces", () => {
  it("BuildingEditor and USER_GUIDE include Draw vertical calculation surface", () => {
    const editor = readFileSync(
      path.join(process.cwd(), "src/components/editor/BuildingEditor.tsx"),
      "utf8"
    );
    const top = readFileSync(
      path.join(process.cwd(), "src/components/editor/TopView2D.tsx"),
      "utf8"
    );
    const guide = readFileSync(path.join(process.cwd(), "docs/USER_GUIDE.md"), "utf8");
    const gap = readFileSync(path.join(process.cwd(), "docs/DIALUX_GAP.md"), "utf8");
    const reportLang = readFileSync(
      path.join(process.cwd(), "packages/project-io/src/report-lang.ts"),
      "utf8"
    );
    expect(editor).toContain("drawVerticalCalcSurface");
    expect(editor).toContain("Draw vertical calculation surface / 繪製垂直計算面");
    expect(editor).toContain("onDrawVerticalCalcSurfacePolyline");
    expect(top).toContain("drawingVerticalCalcSurface");
    expect(top).toContain("onDrawVerticalCalcSurfacePolyline");
    expect(guide).toMatch(/Draw vertical calculation surface/);
    expect(guide).toMatch(/垂直計算面/);
    expect(gap).toMatch(/Official user-drawn vertical calculation surfaces/);
    expect(gap).not.toMatch(/Custom vertical surfaces are not yet available/);
    expect(reportLang).toContain("verticalCalcSurfaces");
    expect(reportLang).toMatch(/垂直計算面/);
  });
});
