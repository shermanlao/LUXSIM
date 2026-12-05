import { describe, expect, it } from "vitest";
import { rectPolygon } from "./geometry";
import { defaultSceneV2, normalizeScene, normalizeResults } from "./migrate";
import {
  calculateOfficialRoomDaylight,
  officialDaylightIncluded,
  officialNormalizeDaylightSettings,
  officialWindowTau,
  projectHasOfficialDaylightSources,
  projectHasOfficialDaylightWindows,
  roomHasOfficialDaylightSources,
} from "./official-daylight";
import { officialAddSkylightAt } from "./official-skylights";
import { officialAddWindowAt, officialWindowsOf } from "./official-windows";
import type { ProjectSceneV2 } from "./types";

function roomScene(): ProjectSceneV2 {
  const scene = defaultSceneV2();
  const storeyId = scene.storeys[0]!.id;
  return {
    ...scene,
    rooms: [
      {
        id: "room_a",
        storeyId,
        name: "Room A",
        polygon: rectPolygon(0, 0, 5, 4),
        heightM: 3,
        workplaneHeightM: 0.8,
        reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
        calc: {
          gridSpacing: 0.5,
          interreflection: true,
          bounces: 2,
          computeUgr: true,
        },
      },
    ],
    ui: { ...scene.ui, activeStoreyId: storeyId, activeRoomId: "room_a" },
  };
}

describe("official daylight settings and room calc", () => {
  it("normalizes clear and intermediate sky types and site defaults", () => {
    const clear = officialNormalizeDaylightSettings({
      include: true,
      skyType: "cie_clear",
    });
    expect(clear.skyType).toBe("cie_clear");
    expect(clear.latitudeDeg).toBeCloseTo(22.3193, 3);
    expect(clear.timeZone).toBe("Asia/Hong_Kong");
    const mid = officialNormalizeDaylightSettings({
      include: true,
      skyType: "cie_intermediate",
      dateLocal: "2026-03-20",
      timeLocal: "15:30",
    });
    expect(mid.skyType).toBe("cie_intermediate");
    expect(mid.dateLocal).toBe("2026-03-20");
    expect(mid.timeLocal).toBe("15:30");
  });

  it("defaults daylight off and clear-glass τ 0.75", () => {
    const settings = officialNormalizeDaylightSettings(undefined);
    expect(settings.include).toBe(false);
    expect(settings.skyType).toBe("cie_overcast");
    expect(officialDaylightIncluded(defaultSceneV2())).toBe(false);
    expect(officialWindowTau({})).toBe(0.75);
    const normalized = normalizeScene({ ...roomScene(), daylight: undefined });
    expect(normalized.daylight?.include).toBe(false);
  });

  it("preserves daylightByRoomId on results normalize", () => {
    const stub = {
      version: 1 as const,
      skyType: "cie_overcast" as const,
      designOutdoorHorizontalLux: 10000,
      grid: {
        originX: 0.25,
        originY: 0.25,
        spacing: 0.5,
        nx: 1,
        ny: 1,
        z: 0.8,
        lux: [100],
        df: [0.01],
      },
      summary: {
        eave: 100,
        emin: 100,
        emax: 100,
        uo: 1,
        dfAve: 0.01,
        dfMin: 0.01,
        dfMax: 0.01,
      },
      meta: {
        method: "direct_sky_cie_overcast" as const,
        calculatedAt: "2026-12-05T00:00:00.000Z",
        disclaimer: "test",
      },
    };
    const next = normalizeResults({
      version: 2,
      byRoomId: {},
      daylightByRoomId: { room_a: stub },
    });
    expect(next.daylightByRoomId?.room_a?.summary.dfAve).toBe(0.01);
  });

  it("calculates DF for a rectangular room with one official window", () => {
    let scene = roomScene();
    const added = officialAddWindowAt(scene, {
      id: "win_1",
      storeyId: scene.ui.activeStoreyId,
      point: { x: 2.5, y: 0 },
      maxDistanceM: 0.3,
      preferHostId: "room_a",
      widthM: 2,
      heightM: 1.5,
      sillHeightM: 0.9,
    });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    scene = {
      ...added.scene,
      daylight: { include: true, skyType: "cie_overcast", designOutdoorHorizontalLux: 10000 },
    };
    expect(projectHasOfficialDaylightWindows(scene)).toBe(true);
    expect(officialWindowsOf(scene)[0]!.visibleLightTransmittance).toBe(0.75);
    const room = scene.rooms[0]!;
    const dl = calculateOfficialRoomDaylight(scene, room);
    expect(dl).not.toBeNull();
    if (!dl) return;
    expect(dl.summary.dfAve).toBeGreaterThan(0.005);
    expect(dl.summary.dfAve).toBeLessThan(0.25);
    expect(dl.summary.eave).toBeCloseTo(dl.summary.dfAve * 10000, 2);
    expect(dl.meta.method).toBe("direct_sky_irc_erc_cie_overcast");
    expect(dl.meta.includesIrc).toBe(true);
    expect(dl.meta.ircBoostLux!).toBeGreaterThan(0);
    expect(dl.meta.includesErc).toBe(true);
    expect(dl.meta.ercBoostLux!).toBeGreaterThan(0);
    expect(dl.meta.groundReflectance).toBeCloseTo(0.2, 6);
  });

  it("normalizes ground reflectance into daylight settings (default 0.2)", () => {
    const def = officialNormalizeDaylightSettings({ include: true, skyType: "cie_overcast" });
    expect(def.groundReflectance).toBeCloseTo(0.2, 6);
    const custom = officialNormalizeDaylightSettings({
      include: true,
      skyType: "cie_overcast",
      groundReflectance: 0.35,
    });
    expect(custom.groundReflectance).toBeCloseTo(0.35, 6);
    const clamped = officialNormalizeDaylightSettings({
      include: true,
      skyType: "cie_overcast",
      groundReflectance: 2,
    });
    expect(clamped.groundReflectance).toBe(1);
  });

  it("calculates daylight from a skylight-only room (no windows)", () => {
    let scene = roomScene();
    const added = officialAddSkylightAt(scene, {
      id: "sky_1",
      storeyId: scene.ui.activeStoreyId,
      point: { x: 2.5, y: 2 },
      preferRoomId: "room_a",
      widthM: 1.5,
      depthM: 1.2,
    });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    scene = {
      ...added.scene,
      daylight: { include: true, skyType: "cie_overcast", designOutdoorHorizontalLux: 10000 },
    };
    expect(roomHasOfficialDaylightSources(scene, "room_a")).toBe(true);
    expect(projectHasOfficialDaylightSources(scene)).toBe(true);
    expect(projectHasOfficialDaylightWindows(scene)).toBe(false);
    const dl = calculateOfficialRoomDaylight(scene, scene.rooms[0]!);
    expect(dl).not.toBeNull();
    if (!dl) return;
    expect(dl.summary.dfAve).toBeGreaterThan(0.01);
    expect(dl.summary.eave).toBeCloseTo(dl.summary.dfAve * 10000, 2);
    expect(dl.meta.includesIrc).toBe(true);
  });
});
