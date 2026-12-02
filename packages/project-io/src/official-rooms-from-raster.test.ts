import { describe, expect, it } from "vitest";
import {
  officialApplyFromPlanGeometry,
  officialImportedUnderlay,
  officialStoreyAndRoomsFromLuma,
  officialValidateSimplePolygon,
  UNCALIBRATED_STOREY_CONTOUR_FROM_PLAN_STATUS,
  type ProjectSceneV2,
  type Underlay,
} from "./index";
import { officialValidateFromPlanRoomRing, DXF_FROM_PLAN_ROOM_MIN_AREA_M2 } from "./official-layout-plan";
import { officialInkMaskFromLuma } from "./official-storey-contour-from-raster";

function calibrated(over: Partial<Underlay> = {}): Underlay {
  const raw = officialImportedUnderlay({
    id: "u1",
    storeyId: "s1",
    assetId: "a1",
    assetKind: "image",
    sourceWidthPx: 200,
    sourceHeightPx: 150,
  });
  return {
    ...raw,
    metersPerUnit: 0.1,
    offsetX: 0,
    offsetY: 0,
    scaleCalibrated: true,
    ...over,
    scaleCalibrated: over.scaleCalibrated ?? true,
  };
}

function uncalibrated(): Underlay {
  return officialImportedUnderlay({
    id: "u1",
    storeyId: "s1",
    assetId: "a1",
    assetKind: "image",
    sourceWidthPx: 200,
    sourceHeightPx: 150,
  });
}

/** Light paper (250) with dark ink walls (10). */
function planLuma(draw: (set: (x: number, y: number) => void) => void): Uint8Array {
  const luma = new Uint8Array(200 * 150);
  luma.fill(250);
  const set = (x: number, y: number) => {
    if (x >= 0 && y >= 0 && x < 200 && y < 150) luma[y * 200 + x] = 10;
  };
  draw(set);
  return luma;
}

function strokeRect(
  set: (x: number, y: number) => void,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  t = 3
) {
  for (let x = x0; x <= x1; x++) {
    for (let k = 0; k < t; k++) {
      set(x, y0 + k);
      set(x, y1 - k);
    }
  }
  for (let y = y0; y <= y1; y++) {
    for (let k = 0; k < t; k++) {
      set(x0 + k, y);
      set(x1 - k, y);
    }
  }
}

function emptyScene(underlay: Underlay): ProjectSceneV2 {
  return {
    version: 2,
    buildings: [{ id: "b1", name: "Building", storeyIds: ["s1"] }],
    storeys: [{ id: "s1", name: "GF", buildingId: "b1", elevationM: 0, heightM: 3, outline: null }],
    rooms: [],
    fixtures: [],
    underlays: [underlay],
    ui: { activeStoreyId: "s1", activeRoomId: null },
  } as unknown as ProjectSceneV2;
}

describe("officialStoreyAndRoomsFromLuma", () => {
  it("refuses an uncalibrated plan and does not invent a scale or rooms", () => {
    const luma = planLuma((set) => {
      strokeRect(set, 10, 10, 190, 140);
      for (let y = 10; y <= 140; y++) {
        set(100, y);
        set(101, y);
        set(102, y);
      }
    });
    const result = officialStoreyAndRoomsFromLuma(uncalibrated(), luma, 200, 150);
    expect(result.ok).toBe(false);
    expect(result.rooms).toEqual([]);
    expect(result.outline).toBeNull();
    if (!result.ok) {
      expect(result.reason).toBe("uncalibrated");
      expect(result.status).toBe(UNCALIBRATED_STOREY_CONTOUR_FROM_PLAN_STATUS);
    }
  });

  it("creates official rooms and a storey contour from a calibrated two-room plan", () => {
    const underlay = calibrated();
    const luma = planLuma((set) => {
      strokeRect(set, 10, 15, 190, 135, 3);
      for (let y = 15; y <= 135; y++) {
        set(99, y);
        set(100, y);
        set(101, y);
      }
    });
    const result = officialStoreyAndRoomsFromLuma(underlay, luma, 200, 150);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(officialValidateSimplePolygon(result.outline).ok).toBe(true);
    expect(result.layoutFound).toBe(true);
    expect(result.rooms.length).toBe(2);
    for (const ring of result.rooms) {
      expect(officialValidateFromPlanRoomRing(ring)).not.toBeNull();
    }
    expect("windows" in result).toBe(false);
    expect("doors" in result).toBe(false);

    const applied = officialApplyFromPlanGeometry(emptyScene(underlay), {
      outline: result.outline,
      rooms: result.rooms,
      heightM: 2.8,
      nextRoomId: () => `r${Math.random()}`,
      keepExistingOutline: false,
    });
    expect(applied.created).toBe(2);
    expect(applied.scene.rooms).toHaveLength(2);
    expect(applied.scene.rooms.every((room) => room.storeyId === "s1")).toBe(true);
    expect(applied.scene.storeys[0]?.outline?.length).toBeGreaterThanOrEqual(3);
    expect(applied.scene.rooms.some((room) => "windows" in room && (room as { windows?: unknown }).windows)).toBe(false);
  });

  it("keeps the contour and invents no rooms when the plate has no interior layout", () => {
    const underlay = calibrated();
    const luma = planLuma((set) => strokeRect(set, 20, 30, 160, 120, 3));
    const result = officialStoreyAndRoomsFromLuma(underlay, luma, 200, 150);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(officialValidateSimplePolygon(result.outline).ok).toBe(true);
    expect(result.rooms).toEqual([]);
    expect(result.layoutFound).toBe(false);
    expect(result.shouldAnalyseLeftover).toBe(true);
  });

  it("rejects invalid rooms below the official from-plan area", () => {
    const underlay = calibrated();
    // Tiny 4×4 px box (~0.16 m² at 0.1 m/px) plus a usable room.
    const luma = planLuma((set) => {
      strokeRect(set, 10, 15, 190, 135, 3);
      for (let y = 15; y <= 135; y++) {
        set(40, y);
        set(41, y);
        set(42, y);
      }
      strokeRect(set, 12, 17, 38, 25, 2);
    });
    const result = officialStoreyAndRoomsFromLuma(underlay, luma, 200, 150);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    for (const ring of result.rooms) {
      const ok = officialValidateFromPlanRoomRing(ring);
      expect(ok).not.toBeNull();
    }
    expect(DXF_FROM_PLAN_ROOM_MIN_AREA_M2).toBe(1);
  });

  it("does not invent rooms when the outer contour cannot be found", () => {
    const underlay = calibrated();
    const luma = new Uint8Array(200 * 150);
    luma.fill(250);
    const result = officialStoreyAndRoomsFromLuma(underlay, luma, 200, 150);
    expect(result.ok).toBe(false);
    expect(result.rooms).toEqual([]);
    expect(result.outline).toBeNull();
  });

  it("leaves existing official rooms unchanged when applying from-plan geometry", () => {
    const underlay = calibrated();
    const luma = planLuma((set) => {
      strokeRect(set, 10, 15, 190, 135, 3);
      for (let y = 15; y <= 135; y++) {
        set(99, y);
        set(100, y);
        set(101, y);
      }
    });
    const result = officialStoreyAndRoomsFromLuma(underlay, luma, 200, 150);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const existing = {
      id: "keep",
      storeyId: "s1",
      name: "Existing",
      polygon: [
        { x: -5, y: -5 },
        { x: -1, y: -5 },
        { x: -1, y: -1 },
        { x: -5, y: -1 },
      ],
      heightM: 2.8,
    };
    const scene = emptyScene(underlay);
    scene.rooms = [existing as never];
    let n = 0;
    const applied = officialApplyFromPlanGeometry(scene, {
      outline: result.outline,
      rooms: result.rooms,
      heightM: 2.8,
      nextRoomId: () => `n${++n}`,
      keepExistingOutline: false,
    });
    expect(applied.scene.rooms.some((room) => room.id === "keep")).toBe(true);
    expect(applied.created).toBe(result.rooms.length);
    expect(officialInkMaskFromLuma(luma, 200, 150).length).toBe(200 * 150);
  });
});
