import {
  calculateDaylight,
  DEFAULT_DESIGN_OUTDOOR_HORIZONTAL_LUX,
} from "../../solver/src/daylight";
import { DEFAULT_GROUND_REFLECTANCE } from "../../solver/src/interreflect";
import {
  DEFAULT_DAYLIGHT_DATE_LOCAL,
  DEFAULT_DAYLIGHT_TIME_LOCAL,
  DEFAULT_DAYLIGHT_TIME_ZONE,
  DEFAULT_NORTH_DEG_CW_FROM_POS_Y,
  DEFAULT_SITE_LATITUDE_DEG,
  DEFAULT_SITE_LONGITUDE_DEG,
  solarPosition,
} from "../../solver/src/solar";
import type { DaylightResults, DaylightWindowSpec, OfficialSkyType } from "../../solver/src/types";
import { pointInPolygon, roomBounds } from "./geometry";
import {
  officialWindowHostPolygon,
  officialWindowPlanEnds,
  officialWindowsForHost,
} from "./official-windows";
import type {
  OfficialDaylightSettings,
  OfficialWindow,
  ProjectSceneV2,
  RoomV2,
} from "./types";

export { DEFAULT_DESIGN_OUTDOOR_HORIZONTAL_LUX };
export { DEFAULT_GROUND_REFLECTANCE };
export {
  DEFAULT_DAYLIGHT_DATE_LOCAL,
  DEFAULT_DAYLIGHT_TIME_LOCAL,
  DEFAULT_DAYLIGHT_TIME_ZONE,
  DEFAULT_NORTH_DEG_CW_FROM_POS_Y,
  DEFAULT_SITE_LATITUDE_DEG,
  DEFAULT_SITE_LONGITUDE_DEG,
};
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

function asFiniteNumber(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function normalizeSkyType(raw: unknown): OfficialSkyType {
  if (raw === "cie_clear" || raw === "cie_intermediate" || raw === "cie_overcast") return raw;
  return "cie_overcast";
}

function normalizeDateLocal(raw: unknown): string {
  if (typeof raw === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) return raw.trim();
  return DEFAULT_DAYLIGHT_DATE_LOCAL;
}

function normalizeTimeLocal(raw: unknown): string {
  if (typeof raw === "string" && /^\d{1,2}:\d{2}(:\d{2})?$/.test(raw.trim())) {
    const parts = raw.trim().split(":");
    const h = String(Math.min(23, Math.max(0, Number(parts[0])))).padStart(2, "0");
    const m = String(Math.min(59, Math.max(0, Number(parts[1])))).padStart(2, "0");
    return `${h}:${m}`;
  }
  return DEFAULT_DAYLIGHT_TIME_LOCAL;
}

export function defaultOfficialDaylightSettings(): OfficialDaylightSettings {
  return {
    include: false,
    skyType: "cie_overcast",
    designOutdoorHorizontalLux: DEFAULT_DESIGN_OUTDOOR_HORIZONTAL_LUX,
    latitudeDeg: DEFAULT_SITE_LATITUDE_DEG,
    longitudeDeg: DEFAULT_SITE_LONGITUDE_DEG,
    northDegCwFromPosY: DEFAULT_NORTH_DEG_CW_FROM_POS_Y,
    dateLocal: DEFAULT_DAYLIGHT_DATE_LOCAL,
    timeLocal: DEFAULT_DAYLIGHT_TIME_LOCAL,
    timeZone: DEFAULT_DAYLIGHT_TIME_ZONE,
    groundReflectance: DEFAULT_GROUND_REFLECTANCE,
  };
}

export function officialNormalizeDaylightSettings(raw: unknown): OfficialDaylightSettings {
  const base = defaultOfficialDaylightSettings();
  if (!raw || typeof raw !== "object") return base;
  const rec = raw as Partial<OfficialDaylightSettings>;
  const design = asFiniteNumber(rec.designOutdoorHorizontalLux);
  const lat = asFiniteNumber(rec.latitudeDeg);
  const lon = asFiniteNumber(rec.longitudeDeg);
  const north = asFiniteNumber(rec.northDegCwFromPosY);
  const ground = asFiniteNumber(rec.groundReflectance);
  return {
    include: Boolean(rec.include),
    skyType: normalizeSkyType(rec.skyType),
    designOutdoorHorizontalLux:
      design != null && design > 0 ? design : DEFAULT_DESIGN_OUTDOOR_HORIZONTAL_LUX,
    latitudeDeg:
      lat != null ? Math.min(90, Math.max(-90, lat)) : DEFAULT_SITE_LATITUDE_DEG,
    longitudeDeg:
      lon != null ? Math.min(180, Math.max(-180, lon)) : DEFAULT_SITE_LONGITUDE_DEG,
    northDegCwFromPosY:
      north != null ? ((north % 360) + 360) % 360 : DEFAULT_NORTH_DEG_CW_FROM_POS_Y,
    dateLocal: normalizeDateLocal(rec.dateLocal),
    timeLocal: normalizeTimeLocal(rec.timeLocal),
    timeZone:
      typeof rec.timeZone === "string" && rec.timeZone.trim()
        ? rec.timeZone.trim()
        : DEFAULT_DAYLIGHT_TIME_ZONE,
    groundReflectance:
      ground != null ? Math.min(1, Math.max(0, ground)) : DEFAULT_GROUND_REFLECTANCE,
  };
}

export function officialDaylightOf(scene: ProjectSceneV2): OfficialDaylightSettings {
  return officialNormalizeDaylightSettings(scene.daylight);
}

export function officialDaylightIncluded(scene: ProjectSceneV2): boolean {
  return officialDaylightOf(scene).include;
}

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
 * Official daylight on the same workplane grid frame as electric calc.
 * Overcast / clear / intermediate per scene.daylight settings.
 * Always includes simplified IRC (room ρ) and simplified ERC (site ground ρ).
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

  const solar =
    settings.skyType === "cie_overcast"
      ? null
      : solarPosition({
          latitudeDeg: settings.latitudeDeg ?? DEFAULT_SITE_LATITUDE_DEG,
          longitudeDeg: settings.longitudeDeg ?? DEFAULT_SITE_LONGITUDE_DEG,
          dateLocal: settings.dateLocal ?? DEFAULT_DAYLIGHT_DATE_LOCAL,
          timeLocal: settings.timeLocal ?? DEFAULT_DAYLIGHT_TIME_LOCAL,
          utcOffsetHours: 8,
        });

  return calculateDaylight({
    room: {
      width: b.width,
      depth: b.depth,
      height: room.heightM,
      reflectance: room.reflectance ?? { floor: 0.2, ceiling: 0.7, walls: 0.5 },
      workplaneHeight: room.workplaneHeightM,
    },
    windows: specs,
    grid: { spacing: room.calc.gridSpacing },
    designOutdoorHorizontalLux:
      settings.designOutdoorHorizontalLux ?? DEFAULT_DESIGN_OUTDOOR_HORIZONTAL_LUX,
    skyType: settings.skyType,
    solar,
    northDegCwFromPosY: settings.northDegCwFromPosY ?? DEFAULT_NORTH_DEG_CW_FROM_POS_Y,
    // Official daylight always includes simplified IRC (not gated by electric interreflection).
    includeInternallyReflected: true,
    bounces: room.calc?.bounces ?? 2,
    // Official daylight always includes simplified ERC from site ground reflectance.
    includeExternallyReflected: true,
    groundReflectance: settings.groundReflectance ?? DEFAULT_GROUND_REFLECTANCE,
    pointInside: (lx, ly) => pointInPolygon({ x: b.minX + lx, y: b.minY + ly }, room.polygon),
  });
}
