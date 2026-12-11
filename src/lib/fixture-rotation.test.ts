import { describe, expect, it } from "vitest";
import {
  formatRotationDegDisplay,
  normalizeRotationDeg,
  rotationDegFromPlanDelta,
} from "./fixture-rotation";

describe("normalizeRotationDeg", () => {
  it("keeps values already in [0, 360)", () => {
    expect(normalizeRotationDeg(0)).toBe(0);
    expect(normalizeRotationDeg(74.97126317)).toBeCloseTo(74.97126317, 10);
    expect(normalizeRotationDeg(359.999)).toBeCloseTo(359.999, 10);
  });

  it("wraps 360 and full turns to 0", () => {
    expect(normalizeRotationDeg(360)).toBe(0);
    expect(normalizeRotationDeg(720)).toBe(0);
    expect(normalizeRotationDeg(-360)).toBe(0);
  });

  it("wraps negatives into [0, 360)", () => {
    expect(normalizeRotationDeg(-90)).toBe(270);
    expect(normalizeRotationDeg(-0.5)).toBeCloseTo(359.5, 10);
  });

  it("wraps the screenshot 794.97126317 heading to the same photometric angle", () => {
    expect(normalizeRotationDeg(794.97126317)).toBeCloseTo(74.97126317, 10);
    expect(normalizeRotationDeg(74.97126317 + 8 * 90)).toBeCloseTo(74.97126317, 10);
  });

  it("returns 0 for non-finite input", () => {
    expect(normalizeRotationDeg(Number.NaN)).toBe(0);
    expect(normalizeRotationDeg(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe("formatRotationDegDisplay", () => {
  it("wraps then rounds float noise for the Properties field", () => {
    expect(formatRotationDegDisplay(794.97126317)).toBeCloseTo(74.971263, 6);
    expect(formatRotationDegDisplay(360)).toBe(0);
    expect(formatRotationDegDisplay(-90)).toBe(270);
  });
});

describe("rotationDegFromPlanDelta", () => {
  it("aims the C0 arrow at the plan delta (+X at 0°, +Y at 90°, −X at 180°, −Y at 270°)", () => {
    expect(rotationDegFromPlanDelta(1, 0)).toBe(0);
    expect(rotationDegFromPlanDelta(0, 1)).toBe(90);
    expect(rotationDegFromPlanDelta(-1, 0)).toBe(180);
    expect(rotationDegFromPlanDelta(0, -1)).toBe(270);
  });

  it("plan +Y (positive dy) gives 90°, so a drag toward screen-up aims the arrow at the cursor", () => {
    expect(rotationDegFromPlanDelta(0, 5)).toBe(90);
    // Diagonals: screen-up-right → 45°, screen-up-left → 135°, screen-down → 270°.
    expect(rotationDegFromPlanDelta(1, 1)).toBeCloseTo(45, 10);
    expect(rotationDegFromPlanDelta(-1, 1)).toBeCloseTo(135, 10);
    expect(rotationDegFromPlanDelta(1, -1)).toBeCloseTo(315, 10);
  });

  it("a counter-clockwise cursor orbit increases the heading (same sense, not mirrored)", () => {
    const orbit = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((a) => {
      const r = (a * Math.PI) / 180;
      return rotationDegFromPlanDelta(Math.cos(r), Math.sin(r));
    });
    orbit.forEach((h, i) => expect(h).toBeCloseTo(i * 30, 8));
  });

  it("returns 0 for a zero-length delta", () => {
    expect(rotationDegFromPlanDelta(0, 0)).toBe(0);
  });
});
