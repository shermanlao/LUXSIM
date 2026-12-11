import { describe, expect, it } from "vitest";
import {
  OFFICIAL_CAD_DISPLAY_MAX_ENTITIES,
  officialCadDefaultHiddenLayerNames,
  officialCadDisplayEntities,
} from "./official-cad-display";
import type { DxfEntity } from "./types";

function line(
  layer: string,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): DxfEntity {
  return {
    type: "line",
    layer,
    points: [
      { x: x0, y: y0 },
      { x: x1, y: y1 },
    ],
  };
}

describe("officialCadDefaultHiddenLayerNames", () => {
  it("hides furniture-like layers and extreme-density layers", () => {
    const entities: DxfEntity[] = [
      ...Array.from({ length: 20 }, (_, i) => line("WALL", i, 0, i + 1, 0)),
      ...Array.from({ length: 20 }, (_, i) => line("F-FUR", i, 1, i + 1, 1)),
      ...Array.from({ length: 120_000 }, (_, i) => line("DENSE", i, 2, i + 1, 2)),
    ];
    const hidden = officialCadDefaultHiddenLayerNames(entities);
    expect(hidden).toEqual(expect.arrayContaining(["F-FUR", "DENSE"]));
    expect(hidden).not.toContain("WALL");
  });
});

describe("officialCadDisplayEntities", () => {
  it("prefers walls over furniture and respects the entity budget", () => {
    const entities: DxfEntity[] = [
      ...Array.from({ length: 40 }, (_, i) => line("F-FUR", i, 0, i + 1, 0)),
      ...Array.from({ length: 10 }, (_, i) =>
        line("WALL", i, 10, i + 5, 10)
      ),
      line("JUNK", 1e9, 1e9, 1e9 + 1, 1e9),
    ];
    const display = officialCadDisplayEntities(entities, {
      maxEntities: 15,
      hiddenLayers: ["F-FUR"],
    });
    expect(display.length).toBeGreaterThan(0);
    expect(display.length).toBeLessThanOrEqual(15);
    expect(display.every((e) => (e.layer || "0") !== "F-FUR")).toBe(true);
    expect(display.some((e) => e.layer === "WALL")).toBe(true);
    expect(display.every((e) => Math.abs(e.points[0]!.x) < 1e6)).toBe(true);
  });

  it("exports a positive display budget constant", () => {
    expect(OFFICIAL_CAD_DISPLAY_MAX_ENTITIES).toBeGreaterThan(1000);
  });
});
