import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import { parseIes } from "../../photometry/src/index";
import { calculate } from "../../solver/src/calculate";
import { computeUgr } from "../../solver/src/ugr";
import { defaultSceneV2, normalizeScene } from "./migrate";
import { rectPolygon } from "./geometry";
import { clipResultsToPolygon, roomSpecFromV2, roomToCalcOptions } from "./room-adapter";
import {
  normalizeUgrViewHeadingDeg,
  officialUgrViewHeadingDeg,
  officialUgrViewMode,
  ugrObserverPositionsInRoom,
} from "./ugr-observers";
import type { ProjectSceneV2, RoomV2 } from "./types";

const fixture = readFileSync(
  path.join(process.cwd(), "fixtures/sample-downlight.ies"),
  "utf8"
);

function room(extras?: Partial<RoomV2["calc"]>): RoomV2 {
  return {
    id: "r1",
    storeyId: "s1",
    name: "Office",
    polygon: rectPolygon(0, 0, 4, 4),
    heightM: 2.8,
    workplaneHeightM: 0.75,
    reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
    calc: {
      gridSpacing: 0.5,
      interreflection: false,
      bounces: 0,
      computeUgr: true,
      ...extras,
    },
  };
}

describe("official UGR viewing settings", () => {
  it("defaults to toward room centre when settings are omitted", () => {
    const r = room();
    expect(officialUgrViewMode(r)).toBe("towardRoomCentre");
    expect(officialUgrViewHeadingDeg(r)).toBeNull();
    const placed = ugrObserverPositionsInRoom(r);
    expect(placed.every((p) => p.viewHeadingDeg == null)).toBe(true);
  });

  it("attaches the same heading to every default observer in heading mode", () => {
    const r = room({ ugrViewMode: "heading", ugrViewHeadingDeg: 90 });
    expect(officialUgrViewMode(r)).toBe("heading");
    expect(officialUgrViewHeadingDeg(r)).toBe(90);
    const placed = ugrObserverPositionsInRoom(r);
    expect(placed).toHaveLength(6);
    expect(placed.every((p) => p.viewHeadingDeg === 90)).toBe(true);
  });

  it("normalises heading degrees into [0, 360)", () => {
    expect(normalizeUgrViewHeadingDeg(0)).toBe(0);
    expect(normalizeUgrViewHeadingDeg(360)).toBe(0);
    expect(normalizeUgrViewHeadingDeg(-90)).toBe(270);
    expect(normalizeUgrViewHeadingDeg(450)).toBe(90);
  });

  it("round-trips heading settings through normalizeScene", () => {
    const base = defaultSceneV2();
    const scene: ProjectSceneV2 = {
      ...base,
      rooms: [room({ ugrViewMode: "heading", ugrViewHeadingDeg: 135 })],
    };
    const n = normalizeScene(scene);
    expect(n.rooms[0]!.calc.ugrViewMode).toBe("heading");
    expect(n.rooms[0]!.calc.ugrViewHeadingDeg).toBe(135);
    const legacy = normalizeScene({
      ...base,
      rooms: [room()],
    });
    expect(legacy.rooms[0]!.calc.ugrViewMode).toBeUndefined();
    expect(legacy.rooms[0]!.calc.ugrViewHeadingDeg).toBeUndefined();
  });

  it("clipResultsToPolygon uses heading mode when recalculating UGR", () => {
    const { data } = parseIes(fixture);
    const r = room({ ugrViewMode: "heading", ugrViewHeadingDeg: 180 });
    const inst = {
      instanceId: "i1",
      luminaireId: "lum",
      storeyId: r.storeyId,
      roomId: r.id,
      name: "DL",
      position: { x: 2, y: 3.9, z: 2.6 },
      rotationDeg: 0,
    };
    const opts = roomToCalcOptions(r, [inst], { lum: data }, { lum: 30 });
    const raw = calculate(opts);
    const clipped = clipResultsToPolygon(r, raw, opts.luminaires);
    expect(clipped.ugrObservers?.length).toBe(6);
    const direct = computeUgr(
      roomSpecFromV2(r),
      opts.luminaires,
      clipped.summary.eave,
      ugrObserverPositionsInRoom(r)
    );
    expect(clipped.summary.ugr).toBeCloseTo(direct.ugr, 8);
  });
});
