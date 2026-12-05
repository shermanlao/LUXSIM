import { describe, expect, it } from "vitest";
import { rectPolygon } from "./geometry";
import { defaultSceneV2 } from "./migrate";
import { calculateOfficialRoomDaylight } from "./official-daylight";
import { officialAddSkylightAt, officialUpdateSkylight } from "./official-skylights";
import {
  officialAddWindowAt,
  officialNormalizeWindows,
  officialUpdateWindow,
} from "./official-windows";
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
        polygon: rectPolygon(0, 0, 6, 4),
        heightM: 2.8,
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
    daylight: {
      include: true,
      skyType: "cie_overcast",
      designOutdoorHorizontalLux: 10_000,
      groundReflectance: 0.2,
    },
    ui: { ...scene.ui, activeStoreyId: storeyId, activeRoomId: "room_a" },
  };
}

describe("official opening shading persistence", () => {
  it("stores window overhang/fins and skylight reveal; shade reduces daylight", () => {
    let scene = roomScene();
    const storeyId = scene.ui.activeStoreyId;
    const added = officialAddWindowAt(scene, {
      id: "win_1",
      storeyId,
      point: { x: 3, y: 0 },
      maxDistanceM: 0.5,
      preferHostId: "room_a",
    });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    scene = added.scene;
    expect(added.window.overhangDepthM ?? 0).toBe(0);

    const shaded = officialUpdateWindow(scene, "win_1", {
      overhangDepthM: 0.8,
      finDepthM: 0.25,
    });
    expect(shaded.ok).toBe(true);
    if (!shaded.ok) return;
    scene = shaded.scene;
    expect(scene.windows![0]!.overhangDepthM).toBeCloseTo(0.8, 6);
    expect(scene.windows![0]!.finDepthM).toBeCloseTo(0.25, 6);

    const normalized = officialNormalizeWindows(scene.windows, scene);
    expect(normalized[0]!.overhangDepthM).toBeCloseTo(0.8, 6);

    const room = scene.rooms[0]!;
    const open = calculateOfficialRoomDaylight(
      {
        ...scene,
        windows: scene.windows!.map((w) => ({
          ...w,
          overhangDepthM: 0,
          finDepthM: 0,
        })),
      },
      room
    )!;
    const withShade = calculateOfficialRoomDaylight(scene, room)!;
    expect(withShade.summary.eave).toBeLessThan(open.summary.eave);

    const skyAdd = officialAddSkylightAt(scene, {
      id: "sky_1",
      storeyId,
      point: { x: 3, y: 2 },
      preferRoomId: "room_a",
    });
    expect(skyAdd.ok).toBe(true);
    if (!skyAdd.ok) return;
    scene = skyAdd.scene;
    const skyUp = officialUpdateSkylight(scene, "sky_1", { revealDepthM: 1.0 });
    expect(skyUp.ok).toBe(true);
    if (!skyUp.ok) return;
    expect(skyUp.skylight.revealDepthM).toBeCloseTo(1.0, 6);
  });
});
