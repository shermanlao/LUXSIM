import { describe, expect, it } from "vitest";
import { rectPolygon } from "@luxsim/project-io";
import {
  createSkylightRevealGeometries,
  createWindowShadeGeometries,
} from "@/lib/scene-3d-model";

describe("official 3D exterior shading marks", () => {
  it("builds overhang/fin and skylight reveal meshes when depths are set", () => {
    const poly = rectPolygon(0, 0, 6, 4);
    const shades = createWindowShadeGeometries(poly, 0, 2.8, [
      {
        wallIndex: 0,
        offsetM: 3,
        widthM: 1.2,
        sillHeightM: 0.9,
        heightM: 1.5,
        overhangDepthM: 0.6,
        finDepthM: 0.3,
      },
    ]);
    expect(shades.length).toBeGreaterThan(0);

    const curbs = createSkylightRevealGeometries(
      [{ minX: 2, minY: 1.2, maxX: 4, maxY: 2.4, revealDepthM: 0.5 }],
      0,
      2.8
    );
    expect(curbs.length).toBe(4);

    expect(
      createWindowShadeGeometries(poly, 0, 2.8, [
        {
          wallIndex: 0,
          offsetM: 3,
          widthM: 1.2,
          sillHeightM: 0.9,
          heightM: 1.5,
          overhangDepthM: 0,
          finDepthM: 0,
        },
      ])
    ).toHaveLength(0);
  });
});
