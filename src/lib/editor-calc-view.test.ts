import { describe, expect, it } from "vitest";
import { defaultSceneV2, rectPolygon } from "@luxsim/project-io";
import type { ProjectSceneV2, RoomV2 } from "@luxsim/project-io";
import {
  planPointToMirroredThree,
  roomExtrudedAabbIntersectsFrustum,
  roomIntersectsElevationRange,
  roomIntersectsFrustum,
  roomIntersectsPlanAabb,
  visibleElevationRangeFromScreen,
  visibleWorldAabbFromPlanScreen,
  type Persp3dFrustumQuery,
} from "./editor-calc-view";
import {
  formatCalcBusyStatus,
  formatCalcEmptyError,
  planCalcRooms,
} from "./editor-calc-rooms";

function room(id: string, name: string, storeyId: string, x: number, y: number, w = 4, d = 4): RoomV2 {
  return {
    id,
    storeyId,
    name,
    polygon: rectPolygon(x, y, w, d),
    heightM: 2.8,
    workplaneHeightM: 0.75,
    reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
    calc: { gridSpacing: 0.5, interreflection: false, bounces: 0, computeUgr: false },
  };
}

function fixture(id: string, roomId: string, storeyId: string): ProjectSceneV2["instances"][number] {
  return {
    instanceId: id,
    luminaireId: "lum_1",
    storeyId,
    roomId,
    name: "A",
    position: { x: 1, y: 1, z: 2.7 },
    rotationDeg: 0,
  };
}

describe("visibleWorldAabbFromPlanScreen", () => {
  it("inverts the official Top plan screen transform", () => {
    const world = { minX: 0, minY: 0, depth: 10 };
    // Identity-ish: ox=0, oy=0, scale=1 → screen (0,0)..(10,10) maps to x 0..10, y 10..0
    const aabb = visibleWorldAabbFromPlanScreen(world, { scale: 1, ox: 0, oy: 0 }, 10, 10);
    expect(aabb.minX).toBeCloseTo(0);
    expect(aabb.maxX).toBeCloseTo(10);
    expect(aabb.minY).toBeCloseTo(0);
    expect(aabb.maxY).toBeCloseTo(10);
  });
});

describe("roomIntersectsPlanAabb", () => {
  const storey = "s1";
  const r = room("r1", "Office", storey, 0, 0, 4, 4);

  it("counts a room fully inside the view", () => {
    expect(roomIntersectsPlanAabb(r, { minX: -1, maxX: 5, minY: -1, maxY: 5 })).toBe(true);
  });

  it("counts a room that only partly intersects the view", () => {
    expect(roomIntersectsPlanAabb(r, { minX: 3, maxX: 8, minY: 3, maxY: 8 })).toBe(true);
  });

  it("rejects a room fully outside the view", () => {
    expect(roomIntersectsPlanAabb(r, { minX: 10, maxX: 20, minY: 10, maxY: 20 })).toBe(false);
  });
});

describe("roomIntersectsElevationRange", () => {
  const r = room("r1", "Office", "s1", 0, 0, 4, 4);

  it("counts partial overlap on Front", () => {
    expect(
      roomIntersectsElevationRange(r, 0, {
        mode: "front",
        aMin: 3,
        aMax: 6,
        zMin: 1,
        zMax: 3,
      })
    ).toBe(true);
  });

  it("rejects a Front range that misses the room", () => {
    expect(
      roomIntersectsElevationRange(r, 0, {
        mode: "front",
        aMin: 10,
        aMax: 12,
        zMin: 0,
        zMax: 3,
      })
    ).toBe(false);
  });
});

describe("visibleElevationRangeFromScreen", () => {
  it("inverts the official elevation screen transform", () => {
    const range = visibleElevationRangeFromScreen("front", {
      minA: 0,
      elev: 0,
      storeyHeightM: 3,
      padM: 0.5,
      transform: { scale: 1, ox: 0, oy: 0 },
      viewW: 10,
      viewH: 4,
    });
    // a = minA - 1 + (sx - ox) / scale → at 0: -1, at 10: 9
    expect(range.aMin).toBeCloseTo(-1);
    expect(range.aMax).toBeCloseTo(9);
    expect(range.zMax).toBeGreaterThan(range.zMin);
  });
});

describe("roomIntersectsFrustum", () => {
  it("counts a room volume in front of a south-looking overview camera", () => {
    const r = room("r1", "Office", "s1", 0, 0, 4, 4);
    const frustum: Persp3dFrustumQuery = {
      position: [2, 8, -6],
      target: [2, 0.2, 2],
      fovDeg: 45,
      aspect: 1.5,
      near: 0.05,
      far: 800,
      mirrorPivotX: 2,
    };
    expect(roomIntersectsFrustum(r, 0, frustum)).toBe(true);
  });

  it("rejects a room far beside a narrow frustum", () => {
    const r = room("r1", "Far", "s1", 100, 100, 2, 2);
    const frustum: Persp3dFrustumQuery = {
      position: [0, 4, -4],
      target: [0, 0.2, 0],
      fovDeg: 30,
      aspect: 1,
      near: 0.05,
      far: 20,
      mirrorPivotX: 0,
    };
    expect(roomIntersectsFrustum(r, 0, frustum)).toBe(false);
  });

  it("maps plan points through the official mirrored Three transform", () => {
    expect(planPointToMirroredThree(3, 5, 1.2, 3)).toEqual({ x: 3, y: 1.2, z: 5 });
    expect(planPointToMirroredThree(1, 5, 1.2, 3)).toEqual({ x: 5, y: 1.2, z: 5 });
  });

  it("rejects an L-notch that an extruded AABB would still count", () => {
    // L-shape: 8×8 AABB with the north-east 4×4 cut out.
    const lRoom: RoomV2 = {
      id: "r_l",
      storeyId: "s1",
      name: "L",
      polygon: [
        { x: 0, y: 0 },
        { x: 8, y: 0 },
        { x: 8, y: 4 },
        { x: 4, y: 4 },
        { x: 4, y: 8 },
        { x: 0, y: 8 },
      ],
      heightM: 2.8,
      workplaneHeightM: 0.75,
      reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
      calc: { gridSpacing: 0.5, interreflection: false, bounces: 0, computeUgr: false },
    };
    // Narrow top-down frustum aimed at the missing NE notch centre (6,6).
    const frustum: Persp3dFrustumQuery = {
      position: [6, 10, 6],
      target: [6, 1.2, 6],
      fovDeg: 18,
      aspect: 1,
      near: 0.1,
      far: 20,
      mirrorPivotX: 6,
    };
    expect(roomExtrudedAabbIntersectsFrustum(lRoom, 0, frustum)).toBe(true);
    expect(roomIntersectsFrustum(lRoom, 0, frustum)).toBe(false);
  });

  it("still counts the L arm when the frustum looks at solid volume", () => {
    const lRoom: RoomV2 = {
      id: "r_l",
      storeyId: "s1",
      name: "L",
      polygon: [
        { x: 0, y: 0 },
        { x: 8, y: 0 },
        { x: 8, y: 4 },
        { x: 4, y: 4 },
        { x: 4, y: 8 },
        { x: 0, y: 8 },
      ],
      heightM: 2.8,
      workplaneHeightM: 0.75,
      reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
      calc: { gridSpacing: 0.5, interreflection: false, bounces: 0, computeUgr: false },
    };
    const frustum: Persp3dFrustumQuery = {
      position: [2, 10, 2],
      target: [2, 1.2, 2],
      fovDeg: 25,
      aspect: 1,
      near: 0.1,
      far: 20,
      mirrorPivotX: 2,
    };
    expect(roomIntersectsFrustum(lRoom, 0, frustum)).toBe(true);
    expect(roomExtrudedAabbIntersectsFrustum(lRoom, 0, frustum)).toBe(true);
  });
});

describe("planCalcRooms — Calc current view", () => {
  it("selects only rooms intersecting the plan view AABB", () => {
    const base = defaultSceneV2();
    const storey = base.ui.activeStoreyId;
    const scene: ProjectSceneV2 = {
      ...base,
      rooms: [
        room("r_in", "Inside", storey, 0, 0),
        room("r_out", "Outside", storey, 50, 50),
        room("r_partial", "Partial", storey, 3, 3),
      ],
      instances: [
        fixture("i1", "r_in", storey),
        fixture("i2", "r_out", storey),
        fixture("i3", "r_partial", storey),
      ],
      ui: { ...base.ui, activeRoomId: "r_out", activeStoreyId: storey },
    };
    const plan = planCalcRooms(scene, "view", {
      kind: "plan",
      storeyId: storey,
      aabb: { minX: -1, maxX: 5, minY: -1, maxY: 5 },
    });
    expect(plan.ok).toBe(true);
    expect(plan.roomIds.sort()).toEqual(["r_in", "r_partial"].sort());
    expect(plan.roomIds).not.toContain("r_out");
  });

  it("keeps Calc room / storey / all selection unchanged when viewQuery is ignored", () => {
    const base = defaultSceneV2();
    const storey = base.ui.activeStoreyId;
    const scene: ProjectSceneV2 = {
      ...base,
      rooms: [room("r1", "A", storey, 0, 0), room("r2", "B", storey, 20, 20)],
      instances: [fixture("i1", "r1", storey), fixture("i2", "r2", storey)],
      ui: { ...base.ui, activeRoomId: "r1", activeStoreyId: storey },
    };
    const viewQ = {
      kind: "plan" as const,
      storeyId: storey,
      aabb: { minX: 19, maxX: 30, minY: 19, maxY: 30 },
    };
    expect(planCalcRooms(scene, "room", viewQ).roomIds).toEqual(["r1"]);
    expect(planCalcRooms(scene, "storey", viewQ).roomIds.sort()).toEqual(["r1", "r2"].sort());
    expect(planCalcRooms(scene, "all", viewQ).roomIds.sort()).toEqual(["r1", "r2"].sort());
  });

  it("refuses when no rooms intersect the view", () => {
    const base = defaultSceneV2();
    const storey = base.ui.activeStoreyId;
    const scene: ProjectSceneV2 = {
      ...base,
      rooms: [room("r1", "A", storey, 0, 0)],
      instances: [fixture("i1", "r1", storey)],
      ui: { ...base.ui, activeRoomId: "r1", activeStoreyId: storey },
    };
    const plan = planCalcRooms(scene, "view", {
      kind: "plan",
      storeyId: storey,
      aabb: { minX: 100, maxX: 110, minY: 100, maxY: 110 },
    });
    expect(plan.ok).toBe(false);
    if (!plan.ok) {
      expect(plan.reason).toBe("no-room");
      expect(formatCalcEmptyError(plan)).toBe("No rooms in the current view / 目前視圖沒有房間");
    }
  });

  it("skips empty rooms in the view but calculates the rest", () => {
    const base = defaultSceneV2();
    const storey = base.ui.activeStoreyId;
    const scene: ProjectSceneV2 = {
      ...base,
      rooms: [room("r_empty", "Empty", storey, 0, 0), room("r_lit", "Lit", storey, 1, 1)],
      instances: [fixture("i1", "r_lit", storey)],
      ui: { ...base.ui, activeRoomId: "r_empty", activeStoreyId: storey },
    };
    const plan = planCalcRooms(scene, "view", {
      kind: "plan",
      storeyId: storey,
      aabb: { minX: -1, maxX: 10, minY: -1, maxY: 10 },
    });
    expect(plan.ok).toBe(true);
    expect(plan.roomIds).toEqual(["r_lit"]);
    expect(plan.skippedEmpty.map((s) => s.name)).toEqual(["Empty"]);
  });

  it("includes a daylight-only room when official daylight is on", () => {
    const base = defaultSceneV2();
    const storey = base.ui.activeStoreyId;
    const scene: ProjectSceneV2 = {
      ...base,
      rooms: [room("r_day", "Daylit", storey, 0, 0)],
      instances: [],
      windows: [
        {
          id: "w1",
          storeyId: storey,
          hostKind: "room",
          hostId: "r_day",
          wallIndex: 0,
          offsetM: 2,
          widthM: 1.2,
          heightM: 1.5,
          sillHeightM: 0.9,
        },
      ],
      daylight: { include: true, skyType: "cie_overcast", designOutdoorHorizontalLux: 10000 },
      ui: { ...base.ui, activeRoomId: "r_day", activeStoreyId: storey },
    };
    const plan = planCalcRooms(scene, "view", {
      kind: "plan",
      storeyId: storey,
      aabb: { minX: -1, maxX: 10, minY: -1, maxY: 10 },
    });
    expect(plan.ok).toBe(true);
    expect(plan.roomIds).toEqual(["r_day"]);
  });

  it("uses bilingual busy and empty status for Calc current view", () => {
    expect(formatCalcBusyStatus("view")).toBe("Calculating current view… / 正在計算目前視圖…");
    expect(
      formatCalcEmptyError({
        ok: false,
        reason: "no-room",
        scope: "view",
        roomIds: [],
        skippedEmpty: [],
      })
    ).toBe("No rooms in the current view / 目前視圖沒有房間");
  });

  it("only considers rooms on the queried storey for plan view", () => {
    const base = defaultSceneV2();
    const s1 = base.ui.activeStoreyId;
    const s2 = "storey_other";
    const scene: ProjectSceneV2 = {
      ...base,
      storeys: [...base.storeys, { id: s2, name: "1F", elevationM: 3, heightM: 3 }],
      rooms: [room("r1", "GF", s1, 0, 0), room("r2", "1F", s2, 0, 0)],
      instances: [fixture("i1", "r1", s1), fixture("i2", "r2", s2)],
      ui: { ...base.ui, activeStoreyId: s1, activeRoomId: "r1" },
    };
    const plan = planCalcRooms(scene, "view", {
      kind: "plan",
      storeyId: s1,
      aabb: { minX: -1, maxX: 10, minY: -1, maxY: 10 },
    });
    expect(plan.ok).toBe(true);
    expect(plan.roomIds).toEqual(["r1"]);
  });
});
