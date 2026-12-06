/**
 * Official Top-view display rules when rooms on the same storey share or
 * overlap a plan footprint: clip false colour to each room polygon, paint the
 * active room last, and avoid stacking task-area / calc-surface outlines from
 * non-active rooms that share that footprint.
 */
import {
  officialSegmentsIntersect,
  pointInOrOnPolygon,
  pointInPolygon,
  type Vec2,
} from "@luxsim/project-io";

export type OfficialPlanFootprintRoom = {
  id: string;
  polygon: Vec2[];
};

function polygonCentroid(polygon: Vec2[]): Vec2 {
  let sx = 0;
  let sy = 0;
  const n = polygon.length || 1;
  for (const p of polygon) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / n, y: sy / n };
}

/** True when two plan polygons share area (identical or overlapping), not mere edge touch. */
export function officialPlanPolygonsShareFootprint(a: Vec2[], b: Vec2[]): boolean {
  if (a.length < 3 || b.length < 3) return false;
  const boundsA = {
    minX: Math.min(...a.map((p) => p.x)),
    minY: Math.min(...a.map((p) => p.y)),
    maxX: Math.max(...a.map((p) => p.x)),
    maxY: Math.max(...a.map((p) => p.y)),
  };
  const boundsB = {
    minX: Math.min(...b.map((p) => p.x)),
    minY: Math.min(...b.map((p) => p.y)),
    maxX: Math.max(...b.map((p) => p.x)),
    maxY: Math.max(...b.map((p) => p.y)),
  };
  if (
    boundsA.maxX < boundsB.minX ||
    boundsB.maxX < boundsA.minX ||
    boundsA.maxY < boundsB.minY ||
    boundsB.maxY < boundsA.minY
  ) {
    return false;
  }

  const ca = polygonCentroid(a);
  const cb = polygonCentroid(b);
  if (pointInPolygon(ca, b) && pointInPolygon(cb, a)) return true;

  for (const p of a) {
    if (pointInPolygon(p, b)) return true;
  }
  for (const p of b) {
    if (pointInPolygon(p, a)) return true;
  }

  for (let i = 0; i < a.length; i += 1) {
    const a0 = a[i]!;
    const a1 = a[(i + 1) % a.length]!;
    for (let j = 0; j < b.length; j += 1) {
      const b0 = b[j]!;
      const b1 = b[(j + 1) % b.length]!;
      if (officialSegmentsIntersect(a0, a1, b0, b1)) {
        // Edge-only touch can still intersect; require a probe slightly inside.
        const mid = { x: (a0.x + a1.x) / 2, y: (a0.y + a1.y) / 2 };
        if (pointInPolygon(mid, b) || pointInOrOnPolygon(cb, a)) return true;
      }
    }
  }

  // Near-identical footprints: every vertex of each lies on/in the other.
  const aOnB = a.every((p) => pointInOrOnPolygon(p, b));
  const bOnA = b.every((p) => pointInOrOnPolygon(p, a));
  return aOnB && bOnA;
}

/** Room ids that share plan footprint with the given room on the same storey list. */
export function officialPlanRoomIdsSharingFootprintWith(
  rooms: OfficialPlanFootprintRoom[],
  roomId: string
): string[] {
  const self = rooms.find((r) => r.id === roomId);
  if (!self) return [];
  return rooms
    .filter((r) => r.id !== roomId && officialPlanPolygonsShareFootprint(self.polygon, r.polygon))
    .map((r) => r.id);
}

/**
 * Room ids whose task-area / user-drawn calc-surface outlines should be drawn
 * in full on Top. Non-active rooms that share a footprint with the active room
 * (or with an earlier room when none is active) are omitted so outlines do not
 * double-print.
 */
export function officialPlanSurfaceOutlineVisibleRoomIds(input: {
  rooms: OfficialPlanFootprintRoom[];
  activeRoomId: string | null | undefined;
}): Set<string> {
  const { rooms, activeRoomId } = input;
  const visible = new Set<string>();
  if (!rooms.length) return visible;

  if (activeRoomId && rooms.some((r) => r.id === activeRoomId)) {
    for (const room of rooms) {
      if (room.id === activeRoomId) {
        visible.add(room.id);
        continue;
      }
      const shares = officialPlanPolygonsShareFootprint(
        room.polygon,
        rooms.find((r) => r.id === activeRoomId)!.polygon
      );
      if (!shares) visible.add(room.id);
    }
    return visible;
  }

  // No active room: for each overlap cluster, keep only the first room (stable by list order).
  const claimed = new Set<string>();
  for (const room of rooms) {
    if (claimed.has(room.id)) continue;
    visible.add(room.id);
    claimed.add(room.id);
    for (const other of rooms) {
      if (other.id === room.id || claimed.has(other.id)) continue;
      if (officialPlanPolygonsShareFootprint(room.polygon, other.polygon)) {
        claimed.add(other.id);
      }
    }
  }
  return visible;
}

/**
 * Stable paint order for false-colour / isolux fields: non-active rooms first,
 * active room last so it reads clearly when footprints overlap.
 */
export function officialPlanIsoluxPaintOrder<T extends { roomId: string }>(
  entries: T[],
  activeRoomId: string | null | undefined
): T[] {
  if (!activeRoomId) return entries.slice();
  const rest: T[] = [];
  const active: T[] = [];
  for (const e of entries) {
    if (e.roomId === activeRoomId) active.push(e);
    else rest.push(e);
  }
  return [...rest, ...active];
}

/** Room-fill paint order: active room last when present. */
export function officialPlanRoomFillPaintOrder<T extends { id: string }>(
  rooms: T[],
  activeRoomId: string | null | undefined
): T[] {
  return officialPlanIsoluxPaintOrder(
    rooms.map((r) => ({ ...r, roomId: r.id })),
    activeRoomId
  );
}
