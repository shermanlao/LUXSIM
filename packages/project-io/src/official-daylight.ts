import {
  calculateDaylight,
  DEFAULT_DESIGN_OUTDOOR_HORIZONTAL_LUX,
} from "../../solver/src/daylight";
import type { DaylightResults, DaylightWindowSpec } from "../../solver/src/types";
import { pointInPolygon, roomBounds } from "./geometry";
import {
  officialWindowHostPolygon,
  officialWindowPlanEnds,
  officialWindowsForHost,
} from "./official-windows";
import type {
  OfficialDaylightSettings,
  OfficialSkyType,
  OfficialWindow,
  ProjectSceneV2,
  RoomV2,
} from "./types";

export { DEFAULT_DESIGN_OUTDOOR_HORIZONTAL_LUX };
export const OFFICIAL_DEFAULT_WINDOW_TAU = 0.75;
export const OFFICIAL_MIN_WINDOW_TAU = 0.05;
export const OFFICIAL_MAX_WINDOW_TAU = 1;

export const DAYLIGHT_NO_WINDOWS_STATUS =
  "Daylight skipped — no official room windows. / 採光已略過 — 沒有官方房間窗戶。";

export function clampWindowVisibleLightTransmittance(raw: unknown): number {
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n)) return OFFICIAL_DEFAULT_WINDOW_TAU;
  return Math.min(OFFICIAL_MAX_WINDOW_TAU, Math.max(OFFICIAL_MIN_WINDOW_TAU, n));
}

export function officialWindowTau(window: Pick<OfficialWindow, "visibleLightTransmittance">): number {
  return clampWindowVisibleLightTransmittance(
    window.visibleLightTransmittance ?? OFFICIAL_DEFAULT_WINDOW_TAU
  );
}

export function defaultOfficialDaylightSettings(): OfficialDaylightSettings {
  return {
    include: false,
    skyType: "cie_overcast",
    designOutdoorHorizontalLux: DEFAULT_DESIGN_OUTDOOR_HORIZONTAL_LUX,
  };
}

export function officialNormalizeDaylightSettings(raw: unknown): OfficialDaylightSettings {
  const base = defaultOfficialDaylightSettings();
  if (!raw || typeof raw !== "object") return base;
  const rec = raw as Partial<OfficialDaylightSettings>;
  const skyType: OfficialSkyType =
    rec.skyType === "cie_overcast" ? "cie_overcast" : "cie_overcast";
  const design =
    typeof rec.designOutdoorHorizontalLux === "number" &&
    Number.isFinite(rec.designOutdoorHorizontalLux) &&
    rec.designOutdoorHorizontalLux > 0
      ? rec.designOutdoorHorizontalLux
      : DEFAULT_DESIGN_OUTDOOR_HORIZONTAL_LUX;
  return {
    include: Boolean(rec.include),
    skyType,
    designOutdoorHorizontalLux: design,
  };
}

export function officialDaylightOf(scene: ProjectSceneV2): OfficialDaylightSettings {
  return officialNormalizeDaylightSettings(scene.daylight);
}

export function officialDaylightIncluded(scene: ProjectSceneV2): boolean {
  return officialDaylightOf(scene).include;
}

/** Room-hosted official windows only (storey-contour openings are not indoor DF sources in this slice). */
export function officialRoomDaylightWindows(
  scene: ProjectSceneV2,
  roomId: string
): OfficialWindow[] {
  return officialWindowsForHost(scene, "room", roomId);
}

export function roomHasOfficialDaylightWindows(scene: ProjectSceneV2, roomId: string): boolean {
  return officialRoomDaylightWindows(scene, roomId).length > 0;
}

export function projectHasOfficialDaylightWindows(scene: ProjectSceneV2): boolean {
  return scene.rooms.some((r) => roomHasOfficialDaylightWindows(scene, r.id));
}

/**
 * Resolve plan ends and a verified inward normal (into the room polygon).
 */
export function officialDaylightWindowSpec(
  scene: ProjectSceneV2,
  window: OfficialWindow,
  origin: { minX: number; minY: number }
): DaylightWindowSpec | null {
  if (window.hostKind !== "room") return null;
  const polygon = officialWindowHostPolygon(scene, window);
  if (!polygon) return null;
  const ends = officialWindowPlanEnds(polygon, window);
  if (!ends) return null;
  let inward = { ...ends.inward };
  const len = Math.hypot(inward.x, inward.y) || 1;
  inward = { x: inward.x / len, y: inward.y / len };
  const mid = {
    x: (ends.a.x + ends.b.x) / 2,
    y: (ends.a.y + ends.b.y) / 2,
  };
  const probe = { x: mid.x + inward.x * 0.05, y: mid.y + inward.y * 0.05 };
  if (!pointInPolygon(probe, polygon)) {
    inward = { x: -inward.x, y: -inward.y };
  }
  return {
    a: { x: ends.a.x - origin.minX, y: ends.a.y - origin.minY },
    b: { x: ends.b.x - origin.minX, y: ends.b.y - origin.minY },
    sillHeightM: window.sillHeightM,
    heightM: window.heightM,
    inward,
    visibleLightTransmittance: officialWindowTau(window),
  };
}

/**
 * Direct CIE overcast daylight on the same workplane grid frame as electric calc.
 * Returns null when the room has no room-hosted official windows.
 */
export function calculateOfficialRoomDaylight(
  scene: ProjectSceneV2,
  room: RoomV2
): DaylightResults | null {
  const settings = officialDaylightOf(scene);
  const windows = officialRoomDaylightWindows(scene, room.id);
  if (!windows.length) return null;
  const b = roomBounds(room);
  const specs: DaylightWindowSpec[] = [];
  for (const w of windows) {
    const spec = officialDaylightWindowSpec(scene, w, b);
    if (spec) specs.push(spec);
  }
  if (!specs.length) return null;

  // First slice: CIE overcast only (settings.skyType reserved for later skies).
  void settings.skyType;

  return calculateDaylight({
    room: {
      width: b.width,
      depth: b.depth,
      height: room.heightM,
      reflectance: room.reflectance,
      workplaneHeight: room.workplaneHeightM,
    },
    windows: specs,
    grid: { spacing: room.calc.gridSpacing },
    designOutdoorHorizontalLux:
      settings.designOutdoorHorizontalLux ?? DEFAULT_DESIGN_OUTDOOR_HORIZONTAL_LUX,
    pointInside: (lx, ly) => pointInPolygon({ x: b.minX + lx, y: b.minY + ly }, room.polygon),
  });
}
