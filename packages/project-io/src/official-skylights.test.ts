import { describe, expect, it } from "vitest";
import { rectPolygon } from "./geometry";
import { defaultSceneV2, normalizeScene } from "./migrate";
import {
  officialAddSkylightAt,
  officialDeleteSkylight,
  officialSkylightsOf,
  officialUpdateSkylight,
  OFFICIAL_DEFAULT_SKYLIGHT_TAU,
} from "./official-skylights";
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

describe("official skylights", () => {
  it("places a ceiling skylight inside a room with default τ 0.75", () => {
    const scene = roomScene();
    const added = officialAddSkylightAt(scene, {
      id: "sky_1",
      storeyId: scene.ui.activeStoreyId,
      point: { x: 2.5, y: 2 },
      preferRoomId: "room_a",
      widthM: 1.2,
      depthM: 1.2,
    });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(added.skylight.roomId).toBe("room_a");
    expect(added.skylight.visibleLightTransmittance).toBe(OFFICIAL_DEFAULT_SKYLIGHT_TAU);
    expect(officialSkylightsOf(added.scene)).toHaveLength(1);
  });

  it("refuses a skylight that does not fit inside the room", () => {
    const scene = roomScene();
    const added = officialAddSkylightAt(scene, {
      id: "sky_1",
      storeyId: scene.ui.activeStoreyId,
      point: { x: 0.2, y: 0.2 },
      widthM: 1.2,
      depthM: 1.2,
    });
    expect(added.ok).toBe(false);
    if (added.ok) return;
    expect(added.reason).toBe("fit");
  });

  it("refuses overlapping skylights in the same room and can delete", () => {
    let scene = roomScene();
    const a = officialAddSkylightAt(scene, {
      id: "sky_1",
      storeyId: scene.ui.activeStoreyId,
      point: { x: 2.5, y: 2 },
      widthM: 1.2,
      depthM: 1.2,
    });
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    scene = a.scene;
    const b = officialAddSkylightAt(scene, {
      id: "sky_2",
      storeyId: scene.ui.activeStoreyId,
      point: { x: 2.7, y: 2.1 },
      widthM: 1.2,
      depthM: 1.2,
    });
    expect(b.ok).toBe(false);
    if (b.ok) return;
    expect(b.reason).toBe("overlap");
    const deleted = officialDeleteSkylight(scene, "sky_1");
    expect(deleted.deleted).toBe(true);
    expect(officialSkylightsOf(deleted.scene)).toHaveLength(0);
  });

  it("normalizes skylights on scene load and updates τ", () => {
    let scene = roomScene();
    const a = officialAddSkylightAt(scene, {
      id: "sky_1",
      storeyId: scene.ui.activeStoreyId,
      point: { x: 2.5, y: 2 },
    });
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    scene = a.scene;
    const updated = officialUpdateSkylight(scene, "sky_1", { visibleLightTransmittance: 0.5 });
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    const normalized = normalizeScene(updated.scene);
    expect(officialSkylightsOf(normalized)[0]!.visibleLightTransmittance).toBe(0.5);
  });
});
