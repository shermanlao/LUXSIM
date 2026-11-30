import { describe, expect, it } from "vitest";
import {
  OFFICIAL_FLOATING_GAP_PX,
  OFFICIAL_FLOATING_MARGIN_PX,
  officialAnchorIntersectsViewport,
  officialPlaceFloatingBox,
  officialRectFromDom,
} from "./official-floating-box";

const gap = OFFICIAL_FLOATING_GAP_PX;
const margin = OFFICIAL_FLOATING_MARGIN_PX;

function anchor(x: number, y: number, width: number, height: number) {
  return officialRectFromDom({
    top: y,
    left: x,
    right: x + width,
    bottom: y + height,
    width,
    height,
  });
}

describe("official floating box placement", () => {
  it("places below the anchor and right-aligns when there is room", () => {
    const placed = officialPlaceFloatingBox(
      anchor(800, 40, 40, 24),
      { width: 224, height: 120 },
      { width: 1024, height: 768 },
    );
    expect(placed.placed).toBe("below");
    expect(placed.top).toBe(40 + 24 + gap);
    expect(placed.left).toBe(840 - 224);
  });

  it("flips above when the box would overflow the viewport bottom", () => {
    const placed = officialPlaceFloatingBox(
      anchor(800, 700, 40, 24),
      { width: 224, height: 160 },
      { width: 1024, height: 768 },
    );
    expect(placed.placed).toBe("above");
    expect(placed.top).toBe(700 - gap - 160);
    expect(placed.left).toBe(840 - 224);
  });

  it("clamps horizontally so a right-edge anchor does not overflow", () => {
    const placed = officialPlaceFloatingBox(
      anchor(1000, 40, 20, 24),
      { width: 224, height: 80 },
      { width: 1024, height: 768 },
    );
    expect(placed.placed).toBe("below");
    expect(placed.left).toBe(1024 - margin - 224);
  });

  it("clamps vertically into the viewport when the box fits but neither side has room", () => {
    const placed = officialPlaceFloatingBox(
      anchor(100, 300, 40, 24),
      { width: 224, height: 700 },
      { width: 1024, height: 768 },
    );
    // 768 - 8 - 700: keep the box fully in view rather than pinned to the top.
    expect(placed.top).toBe(768 - margin - 700);
    expect(placed.top + 700).toBeLessThanOrEqual(768 - margin);
  });

  it("pins to the top margin when the box is taller than the viewport, without shrinking", () => {
    const placed = officialPlaceFloatingBox(
      anchor(800, 40, 40, 24),
      { width: 224, height: 900 },
      { width: 1024, height: 500 },
    );
    expect(placed.top).toBe(margin);
    expect(placed.top + 900).toBeGreaterThan(500);
  });

  it("reports when an anchor has scrolled fully out of the viewport", () => {
    expect(
      officialAnchorIntersectsViewport(anchor(10, 10, 40, 24), { width: 1024, height: 768 }),
    ).toBe(true);
    expect(
      officialAnchorIntersectsViewport(anchor(10, -80, 40, 24), { width: 1024, height: 768 }),
    ).toBe(false);
    expect(
      officialAnchorIntersectsViewport(anchor(10, 800, 40, 24), { width: 1024, height: 768 }),
    ).toBe(false);
  });
});
