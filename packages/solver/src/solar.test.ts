import { describe, expect, it } from "vitest";
import { solarPosition, sunDirectionScene } from "./solar";

describe("solarPosition", () => {
  it("places the sun high near noon at Hong Kong on June 21", () => {
    const s = solarPosition({
      latitudeDeg: 22.3193,
      longitudeDeg: 114.1694,
      dateLocal: "2026-06-21",
      timeLocal: "12:00",
      utcOffsetHours: 8,
    });
    // Summer noon near Tropic of Cancer: elevation should be high
    expect(s.elevationDeg).toBeGreaterThan(70);
    expect(s.elevationDeg).toBeLessThan(95);
  });

  it("is below the horizon at Hong Kong midnight", () => {
    const s = solarPosition({
      latitudeDeg: 22.3193,
      longitudeDeg: 114.1694,
      dateLocal: "2026-06-21",
      timeLocal: "00:30",
      utcOffsetHours: 8,
    });
    expect(s.elevationDeg).toBeLessThan(0);
    expect(sunDirectionScene(s, 0)).toBeNull();
  });

  it("returns a unit sun direction when above the horizon", () => {
    const s = solarPosition({
      latitudeDeg: 22.3193,
      longitudeDeg: 114.1694,
      dateLocal: "2026-06-21",
      timeLocal: "12:00",
      utcOffsetHours: 8,
    });
    const d = sunDirectionScene(s, 0);
    expect(d).not.toBeNull();
    if (!d) return;
    const len = Math.hypot(d.x, d.y, d.z);
    expect(len).toBeCloseTo(1, 6);
    expect(d.z).toBeGreaterThan(0);
  });
});
