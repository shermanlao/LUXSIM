import { describe, expect, it } from "vitest";
import { DXF_CURVE_SEGMENTS_PER_TURN } from "./dxf";
import {
  buildChordRadiusArcSegment,
  DRAW_CURVE_WALL_RADIUS_TOO_SMALL_STATUS,
  expandDraftCornersWithArcs,
  previewArcIntermediates,
  previewCurveWallRefusalStatus,
} from "./official-draw-arc-segment";
import {
  findOfficialCircularArcRuns,
  isOfficialCircularArcChordEdge,
  officialArcInteriorVertexIndices,
} from "./official-arc-vertex-handles";

describe("buildChordRadiusArcSegment", () => {
  it("refuses a radius smaller than half the chord", () => {
    const a = { x: 0, y: 0 };
    const b = { x: 4, y: 0 };
    const r = buildChordRadiusArcSegment(a, b, 1.9, { x: 2, y: 1 });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reason).toBe("too-small");
      expect(r.status).toBe(DRAW_CURVE_WALL_RADIUS_TOO_SMALL_STATUS);
    }
  });

  it("builds a minor semicircle when R equals half chord", () => {
    const a = { x: 0, y: 0 };
    const b = { x: 4, y: 0 };
    const r = buildChordRadiusArcSegment(a, b, 2, { x: 2, y: 1 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.side).toBe(1);
    expect(r.center.x).toBeCloseTo(2, 6);
    expect(r.center.y).toBeCloseTo(0, 6);
    expect(Math.abs(r.sweepRad)).toBeCloseTo(Math.PI, 5);
    // Mid sample should bulge upward (same side as hint).
    const mid = r.intermediates[Math.floor(r.intermediates.length / 2)]!;
    expect(mid.y).toBeGreaterThan(0.5);
  });

  it("bulges to the pointer side of the chord", () => {
    const a = { x: 0, y: 0 };
    const b = { x: 4, y: 0 };
    const up = buildChordRadiusArcSegment(a, b, 5, { x: 2, y: 2 });
    const down = buildChordRadiusArcSegment(a, b, 5, { x: 2, y: -2 });
    expect(up.ok && down.ok).toBe(true);
    if (!up.ok || !down.ok) return;
    expect(up.side).toBe(1);
    expect(down.side).toBe(-1);
    const upMid = up.intermediates[Math.floor(up.intermediates.length / 2)]!;
    const downMid = down.intermediates[Math.floor(down.intermediates.length / 2)]!;
    expect(upMid.y).toBeGreaterThan(0);
    expect(downMid.y).toBeLessThan(0);
  });

  it("uses the official 48-per-turn density", () => {
    const a = { x: 0, y: 0 };
    const b = { x: 2, y: 0 };
    const r = buildChordRadiusArcSegment(a, b, 10, { x: 1, y: 1 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const expectedSegs = Math.max(
      2,
      Math.min(
        DXF_CURVE_SEGMENTS_PER_TURN,
        Math.round((DXF_CURVE_SEGMENTS_PER_TURN * Math.abs(r.sweepRad)) / (Math.PI * 2))
      )
    );
    // tessellateCircularArc includes endpoints; intermediates omit them → n-1? 
    // n segments ⇒ n+1 points including ends ⇒ n-1 interiors when n>=2.
    // dxfCurveSegmentCount returns segment count; points = n+1; interiors = n-1.
    expect(r.intermediates.length).toBe(expectedSegs - 1);
  });
});

describe("expandDraftCornersWithArcs", () => {
  it("keeps a straight draft unchanged when meta is null", () => {
    const corners = [
      { x: 0, y: 0 },
      { x: 3, y: 0 },
      { x: 3, y: 2 },
    ];
    const out = expandDraftCornersWithArcs(corners, [null, null]);
    expect(out).toEqual(corners);
  });

  it("inserts tessellation samples for a curved open segment", () => {
    const corners = [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 4, y: 3 },
    ];
    const out = expandDraftCornersWithArcs(corners, [{ radiusM: 2, side: 1 }, null]);
    expect(out.length).toBeGreaterThan(3);
    expect(out[0]).toEqual(corners[0]);
    expect(out[out.length - 1]).toEqual(corners[2]);
  });
});

describe("previewArcIntermediates", () => {
  it("returns empty when radius is unused", () => {
    expect(previewArcIntermediates({ x: 0, y: 0 }, { x: 2, y: 0 }, null, { x: 1, y: 1 })).toEqual(
      []
    );
    expect(previewArcIntermediates({ x: 0, y: 0 }, { x: 2, y: 0 }, 0, { x: 1, y: 1 })).toEqual([]);
  });
});

describe("officialArcInteriorVertexIndices", () => {
  it("hides interiors of a tessellated quarter-circle between two corners", () => {
    const a = { x: 1, y: 0 };
    const b = { x: 0, y: 1 };
    const built = buildChordRadiusArcSegment(a, b, 1, { x: 1, y: 1 });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const polygon = [
      { x: 0, y: 0 },
      a,
      ...built.intermediates,
      b,
      { x: 0, y: 0 },
    ];
    const interiors = officialArcInteriorVertexIndices(polygon);
    expect(interiors.size).toBe(built.intermediates.length);
    const runs = findOfficialCircularArcRuns(polygon);
    expect(runs.length).toBeGreaterThanOrEqual(1);
    // Ends of the arc stay editable; the two square corners too.
    const ringLen = polygon.length - 1; // closing dup dropped by ring helper? 
    void ringLen;
    expect(interiors.has(0)).toBe(false);
  });

  it("marks tessellation chords as arc edges", () => {
    const a = { x: 2, y: 0 };
    const b = { x: 0, y: 2 };
    const built = buildChordRadiusArcSegment(a, b, 2, { x: 2, y: 2 });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const polygon = [{ x: 0, y: 0 }, a, ...built.intermediates, b];
    // Edge from a (index 1) to first intermediate (index 2) is an arc chord.
    expect(isOfficialCircularArcChordEdge(polygon, 1)).toBe(true);
    // Edge from origin to a is a straight wall.
    expect(isOfficialCircularArcChordEdge(polygon, 0)).toBe(false);
  });
});

describe("previewCurveWallRefusalStatus", () => {
  it("returns the too-small status while the live preview cannot be an arc", () => {
    const a = { x: 0, y: 0 };
    const b = { x: 2.873, y: 0 }; // half-chord ~1.4365 m; R=0.2 m too small
    expect(previewCurveWallRefusalStatus(a, b, 0.2, a, 1)).toBe(
      DRAW_CURVE_WALL_RADIUS_TOO_SMALL_STATUS
    );
    expect(previewArcIntermediates(a, b, 0.2, a, 1)).toEqual([]);
  });

  it("clears when the radius is blank or becomes valid again", () => {
    const a = { x: 0, y: 0 };
    const b = { x: 2, y: 0 };
    expect(previewCurveWallRefusalStatus(a, b, null, a, 1)).toBeNull();
    expect(previewCurveWallRefusalStatus(a, b, 0, a, 1)).toBeNull();
    expect(previewCurveWallRefusalStatus(a, b, 2, a, 1)).toBeNull();
  });
});
