import { roomWorkplaneGridOffsets } from "./official-grid-offset";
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
import type {
  DaylightCalcOptions,
  DaylightResults,
  DaylightSkylightSpec,
  DaylightWindowSpec,
  OfficialSkyType,
} from "../../solver/src/types";
import { pointInPolygon, roomBounds } from "./geometry";
import { officialFurnitureSolverContribution } from "./official-furniture";
import { clampOfficialShadeDepthM } from "./official-shade-depth";
import {
  officialSkylightPlanRect,
  officialSkylightTau,
  officialSkylightsForRoom,
} from "./official-skylights";
import {
  officialWindowHostPolygon,
  officialWindowPlanEnds,
  officialWindowsForHost,
} from "./official-windows";
import type {
  OfficialDaylightSettings,
  OfficialSkylight,
  OfficialWindow,
  ProjectSceneV2,
  RoomV2,
} from "./types";
import {
  solveDaylightDoorCoupledIrcByRoom,
  type RoomDaylightIrcBundle,
} from "./daylight-door-exchange";
import { officialAutomaticDaylightDimming } from "./official-energy";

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
  "Daylight skipped — no official room windows or skylights. / 採光已略過 — 沒有官方房間窗戶或天窗。";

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

export function officialRoomDaylightSkylights(
  scene: ProjectSceneV2,
  roomId: string
): OfficialSkylight[] {
  return officialSkylightsForRoom(scene, roomId);
}

export function roomHasOfficialDaylightSkylights(scene: ProjectSceneV2, roomId: string): boolean {
  return officialRoomDaylightSkylights(scene, roomId).length > 0;
}

/** Room has at least one official daylight opening (room window and/or skylight). */
export function roomHasOfficialDaylightSources(scene: ProjectSceneV2, roomId: string): boolean {
  return (
    roomHasOfficialDaylightWindows(scene, roomId) || roomHasOfficialDaylightSkylights(scene, roomId)
  );
}

export function projectHasOfficialDaylightWindows(scene: ProjectSceneV2): boolean {
  return scene.rooms.some((r) => roomHasOfficialDaylightWindows(scene, r.id));
}

export function projectHasOfficialDaylightSources(scene: ProjectSceneV2): boolean {
  return scene.rooms.some((r) => roomHasOfficialDaylightSources(scene, r.id));
}

export function officialDaylightSkylightSpec(
  scene: ProjectSceneV2,
  skylight: OfficialSkylight,
  origin: { minX: number; minY: number },
  ceilingZM: number
): DaylightSkylightSpec | null {
  if (!(ceilingZM > 0)) return null;
  const rect = officialSkylightPlanRect(skylight);
  if (!(rect.maxX > rect.minX + 1e-9 && rect.maxY > rect.minY + 1e-9)) return null;
  return {
    minX: rect.minX - origin.minX,
    minY: rect.minY - origin.minY,
    maxX: rect.maxX - origin.minX,
    maxY: rect.maxY - origin.minY,
    zM: ceilingZM,
    visibleLightTransmittance: officialSkylightTau(skylight),
    revealDepthM: clampOfficialShadeDepthM(skylight.revealDepthM),
  };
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
    overhangDepthM: clampOfficialShadeDepthM(window.overhangDepthM),
    finDepthM: clampOfficialShadeDepthM(window.finDepthM),
  };
}

/**
 * Official daylight options for one room (AABB-local frame), whether or not the
 * room has its own windows / skylights. Returns null only when the room's
 * windows / skylights exist but none can be turned into a solver spec.
 * `hasSources` is false when the room has no official daylight openings.
 */
export function officialRoomDaylightOptions(
  scene: ProjectSceneV2,
  room: RoomV2
): { options: DaylightCalcOptions; hasSources: boolean } | null {
  const settings = officialDaylightOf(scene);
  const windows = officialRoomDaylightWindows(scene, room.id);
  const skylights = officialRoomDaylightSkylights(scene, room.id);
  const b = roomBounds(room);
  const specs: DaylightWindowSpec[] = [];
  for (const w of windows) {
    const spec = officialDaylightWindowSpec(scene, w, b);
    if (spec) specs.push(spec);
  }
  const skySpecs: DaylightSkylightSpec[] = [];
  for (const s of skylights) {
    const spec = officialDaylightSkylightSpec(scene, s, b, room.heightM);
    if (spec) skySpecs.push(spec);
  }
  if ((windows.length || skylights.length) && !specs.length && !skySpecs.length) return null;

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

  const options: DaylightCalcOptions = {
    room: {
      width: b.width,
      depth: b.depth,
      height: room.heightM,
      reflectance: room.reflectance ?? { floor: 0.2, ceiling: 0.7, walls: 0.5 },
      workplaneHeight: room.workplaneHeightM,
    },
    windows: specs,
    skylights: skySpecs,
    grid: {
      spacing: room.calc.gridSpacing,
      ...(roomWorkplaneGridOffsets(room) ?? {}),
    },
    designOutdoorHorizontalLux:
      settings.designOutdoorHorizontalLux ?? DEFAULT_DESIGN_OUTDOOR_HORIZONTAL_LUX,
    skyType: settings.skyType,
    solar,
    northDegCwFromPosY: settings.northDegCwFromPosY ?? DEFAULT_NORTH_DEG_CW_FROM_POS_Y,
    // Official daylight always includes simplified IRC (not gated by electric interreflection).
    includeInternallyReflected: true,
    bounces: room.calc?.bounces ?? 2,
    // Official daylight always includes simplified ERC from site ground reflectance.
    // ERC remains vertical-window-only (ground into walls); skylights add direct sky/sun only.
    includeExternallyReflected: true,
    groundReflectance: settings.groundReflectance ?? DEFAULT_GROUND_REFLECTANCE,
    pointInside: (lx, ly) => pointInPolygon({ x: b.minX + lx, y: b.minY + ly }, room.polygon),
    // Same AABB-local frame as the windows and as room-adapter's electric polygon.
    // Daylight IRC enclosure radiosity follows this polygon (L-shaped rooms etc.).
    polygon: room.polygon.map((p) => ({ x: p.x - b.minX, y: p.y - b.minY })),
  };
  // Furniture boxes of this room block indirect daylight (IRC), same AABB-local
  // frame and same boxes as the electric calculation. No furniture: field omitted.
  const furnitureOccluders = officialFurnitureSolverContribution(
    Array.isArray(scene.furniture) ? scene.furniture : [],
    room.id,
    b.minX,
    b.minY
  ).occluders;
  if (furnitureOccluders.length) options.ircOccluders = furnitureOccluders;
  return { options, hasSources: specs.length > 0 || skySpecs.length > 0 };
}

/** Daylight door-exchange bundles for every room on a storey (only receivers appear). */
export function officialDaylightDoorBundlesForStorey(
  scene: ProjectSceneV2,
  storeyId: string
): Map<string, RoomDaylightIrcBundle> {
  return solveDaylightDoorCoupledIrcByRoom({
    scene,
    storeyId,
    optionsForRoom: (r) =>
      officialRoomDaylightOptions(scene, r)?.options ?? fallbackDaylightOptions(r),
    hasDaylightSources: (r) => roomHasOfficialDaylightSources(scene, r.id),
  });
}

function fallbackDaylightOptions(room: RoomV2): DaylightCalcOptions {
  const b = roomBounds(room);
  return {
    room: {
      width: b.width,
      depth: b.depth,
      height: room.heightM,
      reflectance: room.reflectance ?? { floor: 0.2, ceiling: 0.7, walls: 0.5 },
      workplaneHeight: room.workplaneHeightM,
    },
    windows: [],
    skylights: [],
    grid: {
      spacing: room.calc.gridSpacing,
      ...(roomWorkplaneGridOffsets(room) ?? {}),
    },
    designOutdoorHorizontalLux: DEFAULT_DESIGN_OUTDOOR_HORIZONTAL_LUX,
    bounces: room.calc?.bounces ?? 2,
  };
}

/**
 * Official daylight for one room (same sky-specific calculation as before).
 * For clear / intermediate skies, when automatic daylight-linked dimming is
 * on, the result additionally carries the energy-only overcast average
 * daylight factor (`energyOvercastDfAve`), used only by the annual energy
 * daylight-linked Fd. When automatic dimming is off, that extra overcast
 * pass is skipped. Displayed daylight values and the DF display are unchanged.
 */
export function calculateOfficialRoomDaylight(
  scene: ProjectSceneV2,
  room: RoomV2,
  doorBundles?: Map<string, RoomDaylightIrcBundle> | null
): DaylightResults | null {
  return calculateOfficialRoomDaylightForSky(scene, room, doorBundles);
}

/**
 * Official daylight on the same workplane grid frame as electric calc.
 * Overcast / clear / intermediate per scene.daylight settings.
 * Always includes simplified IRC (room ρ) and simplified ERC (site ground ρ).
 *
 * Daylight IRC door exchange: when an official door on a shared wall couples
 * this room to a neighbouring room on the same storey, the door apertures that
 * carry daylight IRC into this room are passed to `calculateDaylight`. A room
 * with no windows / skylights of its own still gets a daylight result (direct
 * daylight and ERC 0) when it receives daylight IRC through such a door.
 * Rooms that receive no door daylight are computed exactly as before.
 * Not gated by the electric Interreflection flag.
 */
function calculateOfficialRoomDaylightForSky(
  scene: ProjectSceneV2,
  room: RoomV2,
  doorBundles?: Map<string, RoomDaylightIrcBundle> | null
): DaylightResults | null {
  const built = officialRoomDaylightOptions(scene, room);
  if (!built) return null;
  const bundles = doorBundles ?? officialDaylightDoorBundlesForStorey(scene, room.storeyId);
  const bundle = bundles.get(room.id);
  const apertures = bundle?.apertures.length ? bundle.apertures : undefined;
  if (!built.hasSources && !apertures) return null;
  const result = !apertures
    ? calculateDaylight(built.options)
    : calculateDaylight({ ...built.options, ircDoorApertures: apertures });
  return withEnergyOvercastDaylightFactor(scene, room, result);
}

/**
 * Clear / intermediate sky daylight results carry no daylight factor (DF is
 * overcast-only). When automatic daylight-linked dimming is on, for the annual
 * energy daylight-linked Fd only, compute the same room's CIE overcast
 * daylight factor — same windows, skylights, reflectances, shading, grid,
 * ERC / IRC and daylight door exchange, under the CIE overcast sky with the
 * project's design outdoor horizontal illuminance — and store its average as
 * `energyOvercastDfAve`. When automatic dimming is off, skip that extra
 * overcast pass so clear / intermediate daylight calculation is not doubled.
 *
 * The displayed / stored daylight illuminance, DF display (summary.dfAve
 * stays null), grid, IRC, ERC and radiosity values of `result` are not
 * changed; only the two energy-only fields are added when the pass runs.
 * Overcast results are returned unchanged (their own dfAve is the DF basis).
 * Turning automatic dimming on after a clear / intermediate result was
 * calculated without this energy DF does not invent a DF here — energy keeps
 * the daylight-mean basis until daylight is calculated again.
 */
function withEnergyOvercastDaylightFactor(
  scene: ProjectSceneV2,
  room: RoomV2,
  result: DaylightResults
): DaylightResults {
  if (result.skyType === "cie_overcast") return result;
  // Extra overcast DF is only for annual energy Fd under automatic dimming.
  if (!officialAutomaticDaylightDimming(scene)) return result;
  try {
    const overcastScene: ProjectSceneV2 = {
      ...scene,
      daylight: { ...officialDaylightOf(scene), skyType: "cie_overcast" },
    };
    const overcast = calculateOfficialRoomDaylightForSky(overcastScene, room);
    const dfAve = overcast?.summary?.dfAve;
    if (typeof dfAve !== "number" || !Number.isFinite(dfAve) || dfAve < 0) return result;
    const designOutdoor = overcast!.designOutdoorHorizontalLux;
    return {
      ...result,
      energyOvercastDfAve: dfAve,
      ...(typeof designOutdoor === "number" && Number.isFinite(designOutdoor) && designOutdoor > 0
        ? { energyOvercastDesignOutdoorLux: designOutdoor }
        : {}),
    };
  } catch {
    // No true overcast DF obtainable: keep the result as before (no invented DF).
    return result;
  }
}

