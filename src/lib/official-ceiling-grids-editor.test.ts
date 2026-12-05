import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import type { CeilingSurfaceResult, ResultsV2 } from "@luxsim/project-io";
import { clearResultsForRooms } from "@/lib/write-instances";
import { allRoomIdsWithResults, roomIdsWithResults } from "@/lib/discard-results-confirm";

function stubCeiling(roomId: string, eave: number): CeilingSurfaceResult {
  return {
    id: `${roomId}-ceiling`,
    roomId,
    name: `Ceiling (${roomId})`,
    heightM: 2.8,
    insetM: 0.25,
    normal: { x: 0, y: 0, z: -1 },
    grid: { originX: 0.25, originY: 0.25, spacing: 0.5, nx: 1, ny: 1, z: 2.795, lux: [eave] },
    summary: { eave, emin: eave, emax: eave, uo: 1, areaM2: 30 },
  };
}

describe("ceiling grid discard / clear", () => {
  it("clearResultsForRooms drops ceilingsByRoomId for listed rooms only", () => {
    const original: ResultsV2 = {
      version: 2,
      byRoomId: {},
      ceilingsByRoomId: {
        a: stubCeiling("a", 40),
        b: stubCeiling("b", 50),
      },
    };
    const next = clearResultsForRooms(original, ["a"]);
    expect(next.ceilingsByRoomId?.a).toBeUndefined();
    expect(next.ceilingsByRoomId?.b?.summary.eave).toBe(50);
    expect(original.ceilingsByRoomId?.a).toBeDefined();
  });

  it("roomIdsWithResults and allRoomIdsWithResults see ceiling-only rooms", () => {
    const results: ResultsV2 = {
      version: 2,
      byRoomId: {},
      ceilingsByRoomId: { only: stubCeiling("only", 12) },
    };
    expect(roomIdsWithResults(results, ["only"])).toEqual(["only"]);
    expect(allRoomIdsWithResults(results)).toEqual(["only"]);
  });
});

describe("editor and guide mention ceiling grids", () => {
  it("USER_GUIDE and DIALUX_GAP describe automatic ceiling grids", () => {
    const guide = readFileSync(path.join(process.cwd(), "docs/USER_GUIDE.md"), "utf8");
    const gap = readFileSync(path.join(process.cwd(), "docs/DIALUX_GAP.md"), "utf8");
    expect(guide).toMatch(/Ceiling calculation grids/);
    expect(guide).toMatch(/天花計算網格/);
    expect(gap).toMatch(/Automatic horizontal ceiling calculation grids/);
    expect(gap).toMatch(/Official user-drawn horizontal calculation surfaces/);
    expect(gap).toMatch(/Official user-drawn vertical calculation surfaces/);
    expect(gap).not.toMatch(/Other user-drawn surfaces \(extra heights/);
  });

  it("EditorResultsStrip and BuildingEditor show ceilingResult", () => {
    const strip = readFileSync(
      path.join(process.cwd(), "src/components/editor/EditorResultsStrip.tsx"),
      "utf8"
    );
    const editor = readFileSync(
      path.join(process.cwd(), "src/components/editor/BuildingEditor.tsx"),
      "utf8"
    );
    expect(strip).toContain("ceilingResult");
    expect(strip).toContain("Ceiling / 天花");
    expect(editor).toContain("ceilingResult=");
    expect(editor).toContain("ceilingsByRoomId");
  });
});
