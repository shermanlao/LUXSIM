import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import { parseIes } from "../../photometry/src/index";
import { calculate } from "./calculate";
import {
  computeUgr,
  defaultUgrObserverPositions,
  ugrViewDirectionFromHeadingDeg,
} from "./ugr";

const fixture = readFileSync(
  path.join(process.cwd(), "fixtures/sample-downlight.ies"),
  "utf8"
);

/** Golden 4×4 m room — same as calculate.test.ts */
describe("computeUgr CIE 117 assist", () => {
  it("returns finite UGR in a plausible band for downlight room", () => {
    const { data } = parseIes(fixture);
    const results = calculate({
      room: {
        width: 4,
        depth: 4,
        height: 2.8,
        reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
        workplaneHeight: 0.75,
      },
      luminaires: [
        {
          id: "1",
          name: "Demo",
          position: { x: 2, y: 2, z: 2.6 },
          rotationDeg: 0,
          photometry: data,
          watts: 30,
        },
      ],
      grid: { spacing: 0.5 },
      interreflection: false,
      bounces: 0,
      computeUgr: true,
    });

    expect(results.summary.ugr).not.toBeNull();
    expect(results.summary.ugr!).toBeGreaterThan(5);
    expect(results.summary.ugr!).toBeLessThan(40);
    expect(results.ugrObservers?.length).toBe(6);
  });
});

describe("computeUgr viewing direction", () => {
  it("maps heading 0° to +Y and 90° to +X", () => {
    const n = ugrViewDirectionFromHeadingDeg(0);
    expect(n.x).toBeCloseTo(0, 10);
    expect(n.y).toBeCloseTo(1, 10);
    const e = ugrViewDirectionFromHeadingDeg(90);
    expect(e.x).toBeCloseTo(1, 10);
    expect(e.y).toBeCloseTo(0, 10);
  });

  it("heading mode reduces contribution from a fixture behind the observer", () => {
    const { data } = parseIes(fixture);
    const room = {
      width: 4,
      depth: 4,
      height: 2.8,
      reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
      workplaneHeight: 0.75,
    };
    // Fixture at the room centre. South-row observers (y≈0.6) looking toward the
    // centre look north and see it ahead; heading 180° (−Y) looks south so the
    // same fixture is behind them and contributes less.
    const luminaires = [
      {
        id: "centre",
        name: "AheadOrBehind",
        position: { x: 2, y: 2, z: 2.6 },
        rotationDeg: 0,
        photometry: data,
        watts: 30,
      },
    ];
    const lookCentre = computeUgr(room, luminaires, 300);
    const lookSouth = computeUgr(
      room,
      luminaires,
      300,
      defaultUgrObserverPositions(4, 4).map((p) => ({ ...p, viewHeadingDeg: 180 }))
    );
    const southRowCentre = lookCentre.observers.filter((o) => o.y < 2);
    const southRowSouth = lookSouth.observers.filter((o) => o.y < 2);
    expect(southRowCentre.length).toBe(3);
    expect(southRowSouth.length).toBe(3);
    const maxCentre = Math.max(...southRowCentre.map((o) => o.ugr));
    const maxSouth = Math.max(...southRowSouth.map((o) => o.ugr));
    expect(maxCentre).toBeGreaterThan(-50);
    expect(maxSouth).toBeLessThan(maxCentre);
  });
});
