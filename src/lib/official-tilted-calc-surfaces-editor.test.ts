import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import type { ResultsV2, TiltedCalcSurfaceResult } from "@luxsim/project-io";
import { clearResultsForRooms } from "@/lib/write-instances";
import { allRoomIdsWithResults, roomIdsWithResults } from "@/lib/discard-results-confirm";

function stubTilted(roomId: string, eave: number): TiltedCalcSurfaceResult {
  return {
    id: `${roomId}-ts`,
    roomId,
    tiltedCalcSurfaceId: "t1",
    name: "Tilted calculation surface 1 / 傾斜計算面 1",
    polygon: [],
    heightM: 1.0,
    tiltDeg: 30,
    headingDeg: 0,
    normal: { x: 0, y: 0.5, z: 0.866 },
    grid: { originX: 0, originY: 0, spacing: 0.5, nx: 1, ny: 1, z: [1], lux: [eave] },
    summary: { eave, emin: eave, emax: eave, uo: 1, areaM2: 4 },
  };
}

describe("tilted calc surface discard / clear", () => {
  it("clearResultsForRooms drops tiltedCalcSurfacesByRoomId for listed rooms only", () => {
    const original: ResultsV2 = {
      version: 2,
      byRoomId: {},
      tiltedCalcSurfacesByRoomId: {
        a: [stubTilted("a", 40)],
        b: [stubTilted("b", 50)],
      },
    };
    const next = clearResultsForRooms(original, ["a"]);
    expect(next.tiltedCalcSurfacesByRoomId?.a).toBeUndefined();
    expect(next.tiltedCalcSurfacesByRoomId?.b?.[0]?.summary.eave).toBe(50);
    expect(original.tiltedCalcSurfacesByRoomId?.a).toBeDefined();
  });

  it("roomIdsWithResults and allRoomIdsWithResults see tilted-only rooms", () => {
    const results: ResultsV2 = {
      version: 2,
      byRoomId: {},
      tiltedCalcSurfacesByRoomId: { only: [stubTilted("only", 12)] },
    };
    expect(roomIdsWithResults(results, ["only"])).toEqual(["only"]);
    expect(allRoomIdsWithResults(results)).toEqual(["only"]);
  });
});

describe("editor and guide mention tilted calculation surfaces", () => {
  it("BuildingEditor, TopView, USER_GUIDE, and DIALUX_GAP include tilted surfaces", () => {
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
    const strip = readFileSync(
      path.join(process.cwd(), "src/components/editor/EditorResultsStrip.tsx"),
      "utf8"
    );
    expect(editor).toContain("drawTiltedCalcSurface");
    expect(editor).toContain("Draw tilted calculation surface / 繪製傾斜計算面");
    expect(editor).toContain("onDrawTiltedCalcSurfacePolygon");
    expect(editor).toMatch(/readOnly/);
    expect(top).toContain("drawTiltedCalcSurface");
    expect(top).toContain("onDrawTiltedCalcSurfacePolygon");
    expect(strip).toContain("tiltedCalcSurfaceResults");
    expect(strip).toContain("Tilted calculation surface / 傾斜計算面");
    expect(guide).toMatch(/Draw tilted calculation surface/);
    expect(guide).toMatch(/傾斜計算面/);
    expect(guide).not.toMatch(/tilted surfaces are still not available/);
    expect(gap).toMatch(/Official user-drawn tilted/);
    expect(gap).not.toMatch(/Tilted \/ arbitrary-plane surfaces are not yet available/);
    const fig = path.join(process.cwd(), "public/docs/guide/draw-tilted-calc-surface.svg");
    expect(readFileSync(fig, "utf8")).toMatch(/tilted calculation surface/i);
  });

  it("view-only cannot edit: OfficialMaybeInput and TopView honour readOnly for tilted tool path", () => {
    const editor = readFileSync(
      path.join(process.cwd(), "src/components/editor/BuildingEditor.tsx"),
      "utf8"
    );
    expect(editor).toContain("function drawTiltedCalcSurfacePolygon");
    expect(editor).toMatch(/function drawTiltedCalcSurfacePolygon[\s\S]*?if \(readOnly\) return/);
    expect(editor).toMatch(/function renameSelectedTiltedCalcSurface[\s\S]*?if \(readOnly/);
    expect(editor).toMatch(/function deleteTiltedCalcSurfaceById[\s\S]*?if \(readOnly\) return/);
  });
});
