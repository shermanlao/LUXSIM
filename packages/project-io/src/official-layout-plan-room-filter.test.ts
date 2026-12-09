import { describe, expect, it } from "vitest";
import {
  officialFilterFromPlanRoomRings,
  officialFindLayoutRoomsFromPlan,
  officialIsDoorSymbolLayer,
  officialIsLayoutPlanLayer,
  officialIsNonArchitecturalBlockLayer,
  officialIsNonRoomSymbolLayer,
  officialLooksLikeDoorSwingOrWallSlot,
  officialPlanLayerRole,
  officialValidateFromPlanRoomRing,
} from "./official-layout-plan";
import type { DxfEntity, Vec2 } from "./types";

function rect(x0: number, y0: number, w: number, h: number): Vec2[] {
  return [
    { x: x0, y: y0 },
    { x: x0 + w, y: y0 },
    { x: x0 + w, y: y0 + h },
    { x: x0, y: y0 + h },
  ];
}

function closedPoly(layer: string, points: Vec2[]): DxfEntity {
  return {
    type: "LWPOLYLINE",
    layer,
    closed: true,
    points: points.map((p) => ({ x: p.x, y: p.y })),
  } as DxfEntity;
}

describe("Create rooms door/ceiling/finish filters", () => {
  it("does not treat door or wall-finish layers as layout rooms", () => {
    expect(officialPlanLayerRole("DOOR")).toBe("other");
    expect(officialIsDoorSymbolLayer("DOOR")).toBe(true);
    expect(officialIsLayoutPlanLayer("DOOR")).toBe(false);
    expect(officialPlanLayerRole("Wall finishes")).toBe("other");
    expect(officialIsNonRoomSymbolLayer("Wall finishes")).toBe(true);
    expect(officialIsLayoutPlanLayer("WALL")).toBe(true);
    expect(officialIsLayoutPlanLayer("FLOOR")).toBe(true);
    expect(officialIsNonRoomSymbolLayer("Ceiling")).toBe(true);
    expect(officialPlanLayerRole("Ceiling")).toBe("rcp");
  });

  it("treats HWAP / LEGS furniture-like layers as non-architectural", () => {
    expect(officialIsNonArchitecturalBlockLayer("72_HWAP_SPL_D2_LEGS")).toBe(true);
  });

  it("rejects thin wall slots and arc door swings as rooms", () => {
    const leaf = rect(0, 0, 0.2, 6.0);
    expect(officialLooksLikeDoorSwingOrWallSlot(leaf)).toBe(true);
    expect(officialValidateFromPlanRoomRing(leaf)).toBeNull();

    // Thin door-swing stroke: outer quarter-arc then inset return (~1.2 m² band).
    const swing: Vec2[] = [];
    for (let i = 0; i <= 20; i++) {
      const t = (i / 20) * (Math.PI / 2);
      swing.push({ x: Math.cos(t) * 2.0, y: Math.sin(t) * 2.0 });
    }
    for (let i = 20; i >= 0; i--) {
      const t = (i / 20) * (Math.PI / 2);
      swing.push({ x: Math.cos(t) * 1.7, y: Math.sin(t) * 1.7 });
    }
    expect(officialLooksLikeDoorSwingOrWallSlot(swing)).toBe(true);
    expect(officialValidateFromPlanRoomRing(swing)).toBeNull();

    const room = rect(0, 0, 4, 5);
    expect(officialLooksLikeDoorSwingOrWallSlot(room)).toBe(false);
    expect(officialValidateFromPlanRoomRing(room)).not.toBeNull();
  });

  it("keeps floor rooms and drops door / finish / ceiling closed shapes", () => {
    const floor = closedPoly("FLOOR", rect(0, 0, 6, 4));
    const door = closedPoly("DOOR", rect(10, 0, 0.25, 5.0)); // 1.25 m² thin leaf
    const finish = closedPoly("Wall finishes", rect(20, 0, 5, 0.3)); // finish strip
    const ceiling = closedPoly("Ceiling", rect(30, 0, 1.5, 1.5));
    const wallRoom = closedPoly("WALL", rect(40, 0, 3, 3));

    const found = officialFindLayoutRoomsFromPlan([floor, door, finish, ceiling, wallRoom]);
    expect(found.layoutFound).toBe(true);
    const areas = found.rooms.map((ring) => {
      let s = 0;
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i]!;
        const b = ring[(i + 1) % ring.length]!;
        s += a.x * b.y - b.x * a.y;
      }
      return Math.abs(s) / 2;
    });
    expect(areas.some((a) => Math.abs(a - 24) < 1e-6)).toBe(true);
    expect(areas.some((a) => Math.abs(a - 9) < 1e-6)).toBe(true);
    expect(areas.every((a) => a >= 8)).toBe(true);

    const filtered = officialFilterFromPlanRoomRings([
      rect(0, 0, 6, 4),
      rect(0, 0, 0.2, 6.0), // >=1 m² wall slot
    ]);
    expect(filtered).toHaveLength(1);
  });
});
