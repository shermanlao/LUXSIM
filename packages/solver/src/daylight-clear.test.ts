import { describe, expect, it } from "vitest";
import { calculateDaylight, sunRayHitsWindow } from "./daylight";
import { solarPosition } from "./solar";
import type { DaylightWindowSpec } from "./types";

function roomOpts(windows: DaylightWindowSpec[], skyType: "cie_overcast" | "cie_clear" | "cie_intermediate") {
  const solar =
    skyType === "cie_overcast"
      ? null
      : solarPosition({
          latitudeDeg: 22.3193,
          longitudeDeg: 114.1694,
          dateLocal: "2026-06-21",
          timeLocal: "12:00",
          utcOffsetHours: 8,
        });
  return {
    room: {
      width: 5,
      depth: 4,
      height: 3,
      reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
      workplaneHeight: 0.8,
    },
    windows,
    grid: { spacing: 0.5 },
    designOutdoorHorizontalLux: 10_000,
    skyType,
    solar,
    northDegCwFromPosY: 0,
  } as const;
}

describe("CIE clear / intermediate daylight", () => {
  it("keeps overcast DF and does not invent DF for clear sky", () => {
    const south: DaylightWindowSpec = {
      a: { x: 1.5, y: 0 },
      b: { x: 3.5, y: 0 },
      sillHeightM: 0.9,
      heightM: 1.5,
      inward: { x: 0, y: 1 },
      visibleLightTransmittance: 0.75,
    };
    const overcast = calculateDaylight(roomOpts([south], "cie_overcast"));
    expect(overcast.summary.dfAve).not.toBeNull();
    expect(overcast.summary.dfAve!).toBeGreaterThan(0.005);
    expect(overcast.designOutdoorHorizontalLux).toBe(10_000);

    const clear = calculateDaylight(roomOpts([south], "cie_clear"));
    expect(clear.summary.dfAve).toBeNull();
    expect(clear.summary.eave).toBeGreaterThan(0);
    expect(clear.meta.method).toBe("direct_sky_sun_irc_erc_cie_clear");
    expect(clear.meta.includesErc).toBe(true);
    expect(clear.meta.includesIrc).toBe(true);
    expect(clear.outdoorHorizontalLux).toBeGreaterThan(0);
    expect(clear.outdoorHorizontalLux).not.toBe(10_000);
  });

  it("gives more daylight to a sun-facing window than one facing away", () => {
    // With northDeg=0, scene +Y is north. At HK winter noon the sun is in the south,
    // so a south-wall window (y=0, exterior faces south) receives more than a north wall.
    const southFacing: DaylightWindowSpec = {
      a: { x: 1.5, y: 0 },
      b: { x: 3.5, y: 0 },
      sillHeightM: 0.9,
      heightM: 1.5,
      inward: { x: 0, y: 1 },
      visibleLightTransmittance: 0.75,
    };
    const northFacing: DaylightWindowSpec = {
      a: { x: 1.5, y: 4 },
      b: { x: 3.5, y: 4 },
      sillHeightM: 0.9,
      heightM: 1.5,
      inward: { x: 0, y: -1 },
      visibleLightTransmittance: 0.75,
    };
    const winterSolar = solarPosition({
      latitudeDeg: 22.3193,
      longitudeDeg: 114.1694,
      dateLocal: "2026-12-21",
      timeLocal: "12:00",
      utcOffsetHours: 8,
    });
    expect(winterSolar.elevationDeg).toBeGreaterThan(10);
    const base = {
      room: {
        width: 5,
        depth: 4,
        height: 3,
        reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
        workplaneHeight: 0.8,
      },
      grid: { spacing: 0.5 },
      designOutdoorHorizontalLux: 10_000,
      skyType: "cie_clear" as const,
      solar: winterSolar,
      northDegCwFromPosY: 0,
    };
    const southRoom = calculateDaylight({ ...base, windows: [southFacing] });
    const northRoom = calculateDaylight({ ...base, windows: [northFacing] });
    expect(southRoom.summary.eave).toBeGreaterThan(northRoom.summary.eave);
  });

  it("reports no direct sun contribution path when the sun is below the horizon", () => {
    const south: DaylightWindowSpec = {
      a: { x: 1.5, y: 0 },
      b: { x: 3.5, y: 0 },
      sillHeightM: 0.9,
      heightM: 1.5,
      inward: { x: 0, y: 1 },
      visibleLightTransmittance: 0.75,
    };
    const nightSolar = solarPosition({
      latitudeDeg: 22.3193,
      longitudeDeg: 114.1694,
      dateLocal: "2026-06-21",
      timeLocal: "00:30",
      utcOffsetHours: 8,
    });
    expect(nightSolar.elevationDeg).toBeLessThan(0);
    const night = calculateDaylight({
      ...roomOpts([south], "cie_clear"),
      solar: nightSolar,
    });
    expect(night.meta.sunElevationDeg!).toBeLessThan(0);
    expect(night.summary.eave).toBe(0);
  });

  it("detects sun rays through a facing window and rejects the opposite wall", () => {
    const south: DaylightWindowSpec = {
      a: { x: 1.5, y: 0 },
      b: { x: 3.5, y: 0 },
      sillHeightM: 0.9,
      heightM: 1.5,
      inward: { x: 0, y: 1 },
      visibleLightTransmittance: 0.75,
    };
    const north: DaylightWindowSpec = {
      a: { x: 1.5, y: 4 },
      b: { x: 3.5, y: 4 },
      sillHeightM: 0.9,
      heightM: 1.5,
      inward: { x: 0, y: -1 },
      visibleLightTransmittance: 0.75,
    };
    const p = { x: 2.5, y: 2, z: 0.8 };
    const towardSouth = { x: 0, y: -1, z: 0.2 };
    const len = Math.hypot(towardSouth.x, towardSouth.y, towardSouth.z);
    const dir = {
      x: towardSouth.x / len,
      y: towardSouth.y / len,
      z: towardSouth.z / len,
    };
    expect(sunRayHitsWindow(p, dir, south)).toBe(true);
    expect(sunRayHitsWindow(p, dir, north)).toBe(false);
  });
});
