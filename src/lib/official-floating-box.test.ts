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
    // Fits: maxHeight is remaining space below, not a shortened content height.
    expect(placed.maxHeight).toBe(768 - margin - (40 + 24 + gap));
    expect(placed.maxHeight).toBeGreaterThanOrEqual(120);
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
    expect(placed.maxHeight).toBe(700 - gap - margin);
    expect(placed.maxHeight).toBeGreaterThanOrEqual(160);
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

  it("flips to left-align when right-align would overflow the left edge", () => {
    // Calc-storey HelpTip: ? button near the left of the calc toolbar.
    const placed = officialPlaceFloatingBox(
      anchor(90, 48, 28, 24),
      { width: 224, height: 140 },
      { width: 1400, height: 900 },
    );
    expect(placed.placed).toBe("below");
    expect(placed.left).toBe(90);
    expect(placed.left).toBeGreaterThanOrEqual(margin);
    expect(placed.left + 224).toBeLessThanOrEqual(1400 - margin);
  });

  it("clamps a left-edge tip into the margin when neither alignment fits cleanly", () => {
    const placed = officialPlaceFloatingBox(
      anchor(4, 40, 20, 24),
      { width: 224, height: 80 },
      { width: 240, height: 768 },
    );
    expect(placed.left).toBe(margin);
  });

  it("limits a menu taller than the remaining space below and leaves it scrollable via maxHeight", () => {
    const a = anchor(800, 40, 40, 24);
    const belowTop = a.bottom + gap;
    const spaceBelow = 768 - margin - belowTop;
    const placed = officialPlaceFloatingBox(
      a,
      { width: 280, height: spaceBelow + 200 },
      { width: 1024, height: 768 },
    );
    expect(placed.placed).toBe("below");
    expect(placed.top).toBe(belowTop);
    expect(placed.maxHeight).toBe(spaceBelow);
    expect(placed.maxHeight).toBeLessThan(spaceBelow + 200);
    expect(placed.top + placed.maxHeight).toBeLessThanOrEqual(768 - margin);
  });

  it("does not unnecessarily shorten a menu that already fits below", () => {
    const placed = officialPlaceFloatingBox(
      anchor(800, 40, 40, 24),
      { width: 280, height: 200 },
      { width: 1024, height: 768 },
    );
    expect(placed.placed).toBe("below");
    expect(placed.maxHeight).toBeGreaterThanOrEqual(200);
    // Natural content height is unchanged by maxHeight (cap only).
    expect(placed.top + 200).toBeLessThanOrEqual(768 - margin);
  });

  it("when flipping above, uses the remaining space above as maxHeight", () => {
    const a = anchor(800, 500, 40, 24);
    const spaceAbove = a.top - gap - margin;
    const spaceBelow = 768 - margin - (a.bottom + gap);
    expect(spaceAbove).toBeGreaterThan(spaceBelow);
    const contentHeight = spaceAbove + 120;
    const placed = officialPlaceFloatingBox(
      a,
      { width: 280, height: contentHeight },
      { width: 1024, height: 768 },
    );
    expect(placed.placed).toBe("above");
    expect(placed.maxHeight).toBe(spaceAbove);
    expect(placed.top).toBe(a.top - gap - spaceAbove);
    expect(placed.top).toBeGreaterThanOrEqual(margin);
    expect(placed.top + placed.maxHeight).toBeLessThanOrEqual(a.top - gap);
  });

  it("prefers the side with more room and caps to that remaining space when neither side fits", () => {
    const placed = officialPlaceFloatingBox(
      anchor(100, 300, 40, 24),
      { width: 224, height: 700 },
      { width: 1024, height: 768 },
    );
    const spaceBelow = 768 - margin - (300 + 24 + gap);
    const spaceAbove = 300 - gap - margin;
    expect(spaceBelow).toBeGreaterThan(spaceAbove);
    expect(placed.placed).toBe("below");
    expect(placed.maxHeight).toBe(spaceBelow);
    expect(placed.top).toBe(300 + 24 + gap);
    expect(placed.top + placed.maxHeight).toBeLessThanOrEqual(768 - margin);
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
