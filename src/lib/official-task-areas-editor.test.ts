import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import type { ResultsV2 } from "@luxsim/project-io";
import { clearResultsForRooms } from "@/lib/write-instances";
import { allRoomIdsWithResults, roomIdsWithResults } from "@/lib/discard-results-confirm";

describe("task area discard / clear", () => {
  it("clearResultsForRooms drops taskAreasByRoomId for listed rooms only", () => {
    const original: ResultsV2 = {
      version: 2,
      byRoomId: {
        a: { version: 1, grid: { originX: 0, originY: 0, spacing: 0.5, nx: 1, ny: 1, z: 0.75, lux: [100] }, summary: { eave: 100, emin: 100, emax: 100, uo: 1, ugr: null, lpd: null, totalWatts: 0, areaM2: 1, annualEnergyKwh: null, leni: null }, meta: { interreflection: false, bounces: 0, calculatedAt: "", disclaimer: "" } },
        b: { version: 1, grid: { originX: 0, originY: 0, spacing: 0.5, nx: 1, ny: 1, z: 0.75, lux: [200] }, summary: { eave: 200, emin: 200, emax: 200, uo: 1, ugr: null, lpd: null, totalWatts: 0, areaM2: 1, annualEnergyKwh: null, leni: null }, meta: { interreflection: false, bounces: 0, calculatedAt: "", disclaimer: "" } },
      },
      taskAreasByRoomId: {
        a: [{ id: "a-t", roomId: "a", taskAreaId: "t1", name: "Task area 1 / 作業區 1", polygon: [], workplaneHeightM: 0.75, grid: { originX: 0, originY: 0, spacing: 0.5, nx: 1, ny: 1, z: 0.75, lux: [90] }, summary: { eave: 90, emin: 90, emax: 90, uo: 1, areaM2: 1 } }],
        b: [{ id: "b-t", roomId: "b", taskAreaId: "t2", name: "Task area 1 / 作業區 1", polygon: [], workplaneHeightM: 0.75, grid: { originX: 0, originY: 0, spacing: 0.5, nx: 1, ny: 1, z: 0.75, lux: [80] }, summary: { eave: 80, emin: 80, emax: 80, uo: 1, areaM2: 1 } }],
      },
    };
    const next = clearResultsForRooms(original, ["a"]);
    expect(next.byRoomId.a).toBeUndefined();
    expect(next.byRoomId.b?.summary.eave).toBe(200);
    expect(next.taskAreasByRoomId?.a).toBeUndefined();
    expect(next.taskAreasByRoomId?.b?.[0]?.summary.eave).toBe(80);
    expect(original.taskAreasByRoomId?.a).toBeDefined();
  });

  it("roomIdsWithResults and allRoomIdsWithResults see task-area-only rooms", () => {
    const results: ResultsV2 = {
      version: 2,
      byRoomId: {},
      taskAreasByRoomId: {
        only: [{ id: "x", roomId: "only", taskAreaId: "t", name: "T", polygon: [], workplaneHeightM: 0.75, grid: { originX: 0, originY: 0, spacing: 0.5, nx: 1, ny: 1, z: 0.75, lux: [1] }, summary: { eave: 1, emin: 1, emax: 1, uo: 1, areaM2: 1 } }],
      },
    };
    expect(roomIdsWithResults(results, ["only"])).toEqual(["only"]);
    expect(allRoomIdsWithResults(results)).toEqual(["only"]);
  });
});

describe("editor and guide mention task areas", () => {
  it("BuildingEditor and USER_GUIDE include Draw task area", () => {
    const editor = readFileSync(
      path.join(process.cwd(), "src/components/editor/BuildingEditor.tsx"),
      "utf8"
    );
    const guide = readFileSync(path.join(process.cwd(), "docs/USER_GUIDE.md"), "utf8");
    const gap = readFileSync(path.join(process.cwd(), "docs/DIALUX_GAP.md"), "utf8");
    expect(editor).toContain("drawTaskArea");
    expect(editor).toContain("Draw task area / 畫作業區");
    expect(editor).toContain("onDrawTaskAreaPolygon");
    expect(guide).toMatch(/Draw task area/);
    expect(guide).toMatch(/作業區/);
    expect(gap).toMatch(/user-drawn task areas/);
    expect(gap).not.toMatch(/no extra task areas/);
  });

  it("EditorResultsStrip accepts taskAreaResults", () => {
    const strip = readFileSync(
      path.join(process.cwd(), "src/components/editor/EditorResultsStrip.tsx"),
      "utf8"
    );
    expect(strip).toContain("taskAreaResults");
    expect(strip).toContain("Task area / 作業區");
    expect(strip).toContain("wallResults");
  });
});
