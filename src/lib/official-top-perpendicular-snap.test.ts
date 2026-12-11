import { describe, expect, it } from "vitest";
import { normalizeScene, resolveDraftPoint, type Vec2 } from "@luxsim/project-io";
import {
  collectPerpendicularSnapSegments,
  officialDraftSnapOwner,
  officialPerpendicularSnapEnabled,
  perpendicularFootOnSegment,
  perpendicularRightAngleMarkerPoints,
  perpendicularSnapLock,
  perpendicularSnapLockByDistance,
  perpendicularSnapRadiusM,
  PERPENDICULAR_SNAP_CSS_PX,
} from "./official-top-perpendicular-snap";

const seg = (ax: number, ay: number, bx: number, by: number) => ({
  a: { x: ax, y: ay },
  b: { x: bx, y: by },
});

describe("perpendicular foot on a segment", () => {
  it("returns the foot of the perpendicular when it lies inside the segment", () => {
    const foot = perpendicularFootOnSegment({ x: 2, y: 5 }, { x: 0, y: 0 }, { x: 10, y: 0 });
    expect(foot).not.toBeNull();
    expect(foot!.x).toBeCloseTo(2, 9);
    expect(foot!.y).toBeCloseTo(0, 9);
  });

  it("keeps a foot exactly at a segment endpoint", () => {
    const foot = perpendicularFootOnSegment({ x: 10, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 });
    expect(foot).not.toBeNull();
    expect(foot!.x).toBeCloseTo(10, 9);
    expect(foot!.y).toBeCloseTo(0, 9);
  });

  it("does not extend beyond segment ends", () => {
    expect(perpendicularFootOnSegment({ x: 12, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBeNull();
    expect(perpendicularFootOnSegment({ x: -1, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBeNull();
  });

  it("skips a foot that is essentially the previous draft point (P already on the line)", () => {
    expect(perpendicularFootOnSegment({ x: 4, y: 0 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBeNull();
    expect(perpendicularFootOnSegment({ x: 4, y: 1e-7 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBeNull();
  });

  it("works on a slanted segment", () => {
    // Line y = x; P = (0, 2) → foot (1, 1).
    const foot = perpendicularFootOnSegment({ x: 0, y: 2 }, { x: 0, y: 0 }, { x: 4, y: 4 });
    expect(foot!.x).toBeCloseTo(1, 9);
    expect(foot!.y).toBeCloseTo(1, 9);
  });

  it("collects displayed segments from DXF entities in source order", () => {
    const segs = collectPerpendicularSnapSegments([
      { type: "LINE", points: [{ x: 0, y: 0 }, { x: 1, y: 0 }] },
      {
        type: "LWPOLYLINE",
        closed: true,
        points: [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 2 }],
      },
    ] as never);
    expect(segs.length).toBe(4);
  });
});

describe("perpendicular snap aperture", () => {
  const segments = [seg(0, 0, 10, 0)];
  const P = { x: 2, y: 5 };
  const mPerPx = 0.01; // 8 CSS px = 0.08 m

  it("locks when the cursor is within 8 CSS px of the foot", () => {
    const radius = perpendicularSnapRadiusM(mPerPx);
    expect(radius).toBeCloseTo(0.08, 12);
    const hit = perpendicularSnapLock(P, { x: 2.05, y: 0.03 }, segments, radius);
    expect(hit).not.toBeNull();
    expect(hit!.point.x).toBeCloseTo(2, 9);
  });

  it("does not lock outside 8 CSS px", () => {
    const hit = perpendicularSnapLock(P, { x: 2.1, y: 0.05 }, segments, perpendicularSnapRadiusM(mPerPx));
    expect(hit).toBeNull();
  });

  it("picks the foot closest to the cursor, then source order on a tie", () => {
    const two = [seg(-5, 1, 5, 1), seg(-5, -1, 5, -1)];
    const origin = { x: 0, y: 0 };
    const near1 = perpendicularSnapLock(origin, { x: 0.1, y: 0.8 }, two, 1);
    expect(near1!.point.y).toBeCloseTo(1, 9);
    const tie = perpendicularSnapLock(origin, { x: 0, y: 0.0 }, two, 2);
    expect(tie!.segmentIndex).toBe(0);
  });
});

describe("draft point priority", () => {
  const base = {
    prefersClose: false,
    objectSnapKind: null,
    perpendicularLocked: true,
    ortho: false,
    polarLocked: false,
    gridLocked: false,
  } as const;

  it("closing on the draft start wins over perpendicular", () => {
    expect(officialDraftSnapOwner({ ...base, prefersClose: true })).toBe("close");
  });

  it("discrete endpoint / midpoint / intersection win over perpendicular", () => {
    for (const kind of ["endpoint", "midpoint", "intersection"] as const) {
      expect(officialDraftSnapOwner({ ...base, objectSnapKind: kind })).toBe("discrete");
    }
  });

  it("perpendicular wins over nearest-on-segment, Shift ortho, polar, and grid", () => {
    expect(officialDraftSnapOwner({ ...base, objectSnapKind: "nearest" })).toBe("perpendicular");
    expect(officialDraftSnapOwner({ ...base, ortho: true })).toBe("perpendicular");
    expect(officialDraftSnapOwner({ ...base, polarLocked: true })).toBe("perpendicular");
    expect(officialDraftSnapOwner({ ...base, gridLocked: true })).toBe("perpendicular");
  });

  it("without a perpendicular lock the existing order is unchanged", () => {
    const off = { ...base, perpendicularLocked: false };
    expect(officialDraftSnapOwner({ ...off, objectSnapKind: "nearest", ortho: true })).toBe("nearest");
    expect(officialDraftSnapOwner({ ...off, ortho: true, polarLocked: true })).toBe("ortho");
    expect(officialDraftSnapOwner({ ...off, polarLocked: true, gridLocked: true })).toBe("polar");
    expect(officialDraftSnapOwner({ ...off, gridLocked: true })).toBe("grid");
    expect(officialDraftSnapOwner(off)).toBe("raw");
  });
});

describe("typed length with a perpendicular lock", () => {
  it("keeps the typed length exact and follows the perpendicular direction", () => {
    const P: Vec2 = { x: 2, y: 5 };
    const hit = perpendicularSnapLock(P, { x: 2.01, y: 0.02 }, [seg(0, 0, 10, 0)], 0.08);
    expect(hit).not.toBeNull();
    const typed = 1.5;
    const next = resolveDraftPoint(P, hit!.point, typed, false);
    expect(Math.hypot(next.x - P.x, next.y - P.y)).toBeCloseTo(typed, 9);
    expect(next.x).toBeCloseTo(2, 9);
    expect(next.y).toBeCloseTo(3.5, 9);
  });
});

describe("perpendicular snap setting", () => {
  it("is off by default and off for older projects", () => {
    expect(officialPerpendicularSnapEnabled(undefined)).toBe(false);
    expect(officialPerpendicularSnapEnabled({})).toBe(false);
    expect(officialPerpendicularSnapEnabled({ perpendicularSnapEnabled: false })).toBe(false);
    expect(officialPerpendicularSnapEnabled({ perpendicularSnapEnabled: true })).toBe(true);
    const scene = normalizeScene({ version: 2, storeys: [] });
    expect(scene.ui.perpendicularSnapEnabled).toBeUndefined();
    expect(officialPerpendicularSnapEnabled(scene.ui)).toBe(false);
  });

  it("is saved with the project when set", () => {
    const scene = normalizeScene({ version: 2, storeys: [], ui: { perpendicularSnapEnabled: true } });
    expect(scene.ui.perpendicularSnapEnabled).toBe(true);
  });
});

describe("perpendicular aperture is at the foot, not its mirror", () => {
  const segments = [seg(0, 0, 10, 0), seg(0, 6, 10, 6)];
  const P = { x: 4, y: 5 }; // 1 m below the top wall
  const topFoot = { x: 4, y: 6 };
  const mirror = { x: 4, y: 4 }; // mirror of top foot through P

  it("locks when the cursor is within 8 CSS px of the real foot", () => {
    const hit = perpendicularSnapLock(P, { x: 4.02, y: 6.01 }, segments, 0.08);
    expect(hit).not.toBeNull();
    expect(hit!.point.y).toBeCloseTo(6, 9);
  });

  it("does not lock at the mirror of the foot through P unless a real foot is there", () => {
    // Mirror is inside the room, not on a wall — must not lock to the top foot.
    expect(perpendicularSnapLock(P, mirror, segments, 0.08)).toBeNull();
    // Screen-space aperture: cursor at the mirror screen point, foot at top.
    // 100 CSS px per world metre (typical plan zoom): mirror is 200 px from the foot.
    const mPerCss = 0.01;
    const hit = perpendicularSnapLockByDistance(
      P,
      segments,
      (foot) => {
        const cursorScreen = { x: mirror.x / mPerCss, y: -mirror.y / mPerCss };
        const footScreen = { x: foot.x / mPerCss, y: -foot.y / mPerCss };
        return Math.hypot(footScreen.x - cursorScreen.x, footScreen.y - cursorScreen.y);
      },
      PERPENDICULAR_SNAP_CSS_PX
    );
    expect(hit).toBeNull();
  });

  it("still locks a real foot on the opposite side of P when the cursor is near that foot", () => {
    const bottomP = { x: 4, y: 1 };
    const hit = perpendicularSnapLock(bottomP, { x: 4.01, y: 0.02 }, segments, 0.08);
    expect(hit).not.toBeNull();
    expect(hit!.point.y).toBeCloseTo(0, 9);
  });
});

describe("perpendicular right-angle marker", () => {
  it("forms a 90° corner at the foot (guide leg + wall leg)", () => {
    const foot = { x: 100, y: 50 };
    const u = { x: 0, y: -1 }; // guide from previous (below) toward foot (up on screen)
    const n = { x: 1, y: 0 }; // along the wall
    const [a, b, c] = perpendicularRightAngleMarkerPoints(foot, u, n, 7);
    expect(b.x).toBeCloseTo(100, 9);
    expect(b.y).toBeCloseTo(50, 9);
    // Back along guide toward previous: down on screen
    expect(a.x).toBeCloseTo(100, 9);
    expect(a.y).toBeCloseTo(57, 9);
    // Along wall
    expect(c.x).toBeCloseTo(107, 9);
    expect(c.y).toBeCloseTo(50, 9);
    const abx = a.x - b.x;
    const aby = a.y - b.y;
    const cbx = c.x - b.x;
    const cby = c.y - b.y;
    expect(abx * cbx + aby * cby).toBeCloseTo(0, 9);
    // Not a colinear dash: the three points are not on one line
    const cross = abx * cby - aby * cbx;
    expect(Math.abs(cross)).toBeGreaterThan(1);
  });
});
