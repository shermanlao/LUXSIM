import { defaultMaintenanceFactor, normalizeMfBreakdown } from "./maintenance-factor";
import { normalizeWorkflowMode } from "./editor-workflow";
import { isolineSettingsFromUi, isolineSettingsToUi } from "./isoline-presets";
import { falseColorScaleMemoryToUi } from "./isolux-map";
import { officialGridSnapUiFields } from "./official-grid-snap-ui";
import { officialPolarTrackingUiFields } from "./official-polar-tracking-ui";
import { officialPerpendicularSnapUiFields } from "./official-perpendicular-snap-ui";
import type {
  FixtureCodeMapRule,
  ProjectSceneV2,
  SceneJson,
  AnyScene,
  ResultsV2,
  RoomV2,
} from "./types";
import { officialNormalizeWindows } from "./official-windows";
import { officialNormalizeDoors } from "./official-doors";
import { officialNormalizeSkylights } from "./official-skylights";
import { officialNormalizeFurniture } from "./official-furniture";
import { officialNormalizeDisplayModels } from "./official-display-models";
import { officialNormalizeReportImages } from "./official-report-images";
import { normalizeOfficialContextModifierSteps } from "./official-context-modifier";
import {
  normalizeOfficial3dBackground,
  normalizeOfficial3dBackgroundImage,
} from "./official-3d-background";
import {
  normalizeOfficialReportCompanyName,
  normalizeOfficialReportLogo,
  normalizedOfficialReportLayoutFields,
} from "./official-report-identity";
import { normalizeOfficialMeasuringGridSpacingM } from "./official-measuring-grid";
import { officialNormalizeTaskAreas } from "./official-task-areas";
import { officialNormalizeOutdoorAreas } from "./official-outdoor-areas";
import { officialNormalizeRoads } from "./official-roads";
import { officialNormalizeEscapeRoutes } from "./official-escape-routes";
import { officialNormalizeAntiPanicAreas } from "./official-anti-panic-areas";
import { officialClampAimTiltDeg } from "./official-aim-tilt";
import { officialNormalizeObtrusiveObservers } from "./official-obtrusive";
import { officialNormalizeLightingScenes } from "./official-lighting-scenes";
import { officialNormalizeLightingSensors } from "./official-lighting-sensors";
import { officialNormalizeSportsAreas } from "./official-sports-areas";
import { officialNormalizeEmergencyMode, officialClampEmergencyFluxFactor } from "./emergency-fixtures";
import { officialNormalizeCalcSurfaces } from "./official-calc-surfaces";
import { officialNormalizeVerticalCalcSurfaces } from "./official-vertical-calc-surfaces";
import { officialNormalizeTiltedCalcSurfaces } from "./official-tilted-calc-surfaces";
import { officialNormalizeUgrUserObservers } from "./official-ugr-user-observers";
import { officialNormalizeDaylightSettings } from "./official-daylight";
import { officialNormalizeEnergySettings } from "./official-energy";
import type { CalcResults } from "../../solver/src/types";
import { rectPolygon } from "./geometry";

function id(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

/** Saved code-map rows may omit `id`. Assign one so list rows stay keyed and editable. */
export function ensureFixtureCodeMapIds(rules: FixtureCodeMapRule[]): FixtureCodeMapRule[] {
  if (!rules.length) return rules;
  const seen = new Set<string>();
  let changed = false;
  const next = rules.map((rule) => {
    const raw = typeof rule?.id === "string" ? rule.id.trim() : "";
    if (raw && !seen.has(raw)) {
      seen.add(raw);
      if (rule.id === raw) return rule;
      changed = true;
      return { ...rule, id: raw };
    }
    changed = true;
    const assigned = id("codemap");
    seen.add(assigned);
    return { ...rule, id: assigned };
  });
  return changed ? next : rules;
}

export function isSceneV2(scene: unknown): scene is ProjectSceneV2 {
  return Boolean(
    scene &&
      typeof scene === "object" &&
      (scene as ProjectSceneV2).version === 2 &&
      Array.isArray((scene as ProjectSceneV2).storeys)
  );
}

export function isSceneV1(scene: unknown): scene is SceneJson {
  return Boolean(
    scene &&
      typeof scene === "object" &&
      (scene as SceneJson).version === 1 &&
      (scene as SceneJson).room
  );
}

export function defaultSceneV2(): ProjectSceneV2 {
  const storeyId = id("storey");
  return {
    version: 2,
    storeys: [{ id: storeyId, name: "GF", elevationM: 0, heightM: 3.0 }],
    rooms: [],
    underlays: [],
    fixtureLibraryIds: [],
    instances: [],
    windows: [],
    daylight: officialNormalizeDaylightSettings(undefined),
    energy: officialNormalizeEnergySettings(undefined),
    doors: [],
    skylights: [],
    taskAreas: [],
    outdoorAreas: [],
    roads: [],
    escapeRoutes: [],
    antiPanicAreas: [],
    obtrusiveObservers: [],
    lightingScenes: [],
    lightingSensors: [],
    sportsAreas: [],
    calcSurfaces: [],
    verticalCalcSurfaces: [],
    tiltedCalcSurfaces: [],
    ui: {
      activeStoreyId: storeyId,
      activeRoomId: null,
      viewMode: "top",
      tool: "select",
      workflowMode: "construction",
      camera3d: null,
      display3d: "greyscale",
      planIsoluxMode: "falsecolor",
      planValueLabels: false,
    },
  };
}

/** Wrap v1 single-room scene into v2 building model. */
export function migrateSceneV1toV2(scene: SceneJson): ProjectSceneV2 {
  const storeyId = id("storey");
  const roomId = id("room");
  const room = scene.room;
  const libraryIds = [...new Set(scene.luminaires.map((l) => l.luminaireId))];

  return {
    version: 2,
    storeys: [
      {
        id: storeyId,
        name: "GF",
        elevationM: 0,
        heightM: room.height,
      },
    ],
    rooms: [
      {
        id: roomId,
        storeyId,
        name: "Room 1",
        polygon: rectPolygon(0, 0, room.width, room.depth),
        heightM: room.height,
        workplaneHeightM: room.workplaneHeight,
        reflectance: { ...room.reflectance },
        calc: {
          gridSpacing: scene.gridSpacing,
          interreflection: scene.calcOptions.interreflection,
          bounces: scene.calcOptions.bounces,
          computeUgr: scene.calcOptions.computeUgr,
          maintenanceFactor: defaultMaintenanceFactor(),
          en12464TemplateId: "",
        },
      },
    ],
    underlays: [],
    fixtureLibraryIds: libraryIds,
    windows: [],
    doors: [],
    skylights: [],
    taskAreas: [],
    outdoorAreas: [],
    roads: [],
    escapeRoutes: [],
    antiPanicAreas: [],
    obtrusiveObservers: [],
    lightingScenes: [],
    lightingSensors: [],
    sportsAreas: [],
    calcSurfaces: [],
    verticalCalcSurfaces: [],
    tiltedCalcSurfaces: [],
    daylight: officialNormalizeDaylightSettings(undefined),
    energy: officialNormalizeEnergySettings(undefined),
    instances: scene.luminaires.map((l) => ({
      instanceId: l.instanceId,
      luminaireId: l.luminaireId,
      storeyId,
      roomId,
      name: l.name,
      position: { ...l.position },
      rotationDeg: l.rotationDeg,
    })),
    ui: {
      activeStoreyId: storeyId,
      activeRoomId: roomId,
      viewMode: "top",
      tool: "select",
      workflowMode: "construction",
      camera3d: null,
      display3d: "greyscale",
      planIsoluxMode: "falsecolor",
      planValueLabels: false,
    },
  };
}

const VIEW_MODES = new Set(["top", "bottom", "front", "side", "persp3d"]);

function normalizeViewMode(raw: unknown): ProjectSceneV2["ui"]["viewMode"] {
  if (typeof raw === "string" && VIEW_MODES.has(raw)) {
    return raw as ProjectSceneV2["ui"]["viewMode"];
  }
  return "top";
}

function normalizeDisplay3d(raw: unknown): ProjectSceneV2["ui"]["display3d"] {
  if (raw === "greyscale" || raw === "falsecolor" || raw === "isolines") return raw;
  return "greyscale";
}

function normalizePlanIsoluxMode(raw: unknown): ProjectSceneV2["ui"]["planIsoluxMode"] {
  if (raw === "falsecolor" || raw === "isolines") return raw;
  return "falsecolor";
}

function normalizePlanValueLabels(raw: unknown): boolean {
  return raw === true;
}

function normalizeCamera3d(
  raw: unknown
): ProjectSceneV2["ui"]["camera3d"] {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as { position?: unknown; target?: unknown };
  if (
    !Array.isArray(c.position) ||
    !Array.isArray(c.target) ||
    c.position.length !== 3 ||
    c.target.length !== 3 ||
    !c.position.every((n) => typeof n === "number") ||
    !c.target.every((n) => typeof n === "number")
  ) {
    return null;
  }
  const upRaw = (raw as { up?: unknown }).up;
  const up =
    Array.isArray(upRaw) &&
    upRaw.length === 3 &&
    upRaw.every((n) => typeof n === "number")
      ? ([upRaw[0], upRaw[1], upRaw[2]] as [number, number, number])
      : undefined;
  return {
    position: [c.position[0], c.position[1], c.position[2]],
    target: [c.target[0], c.target[1], c.target[2]],
    ...(up ? { up } : {}),
  };
}

function normalizeRoomCalc(calc: RoomV2["calc"] | undefined): RoomV2["calc"] {
  const next: RoomV2["calc"] = {
    gridSpacing: calc?.gridSpacing ?? 0.5,
    ...(typeof calc?.gridOffsetXM === "number" && Number.isFinite(calc.gridOffsetXM) && calc.gridOffsetXM !== 0
      ? { gridOffsetXM: calc.gridOffsetXM }
      : {}),
    ...(typeof calc?.gridOffsetYM === "number" && Number.isFinite(calc.gridOffsetYM) && calc.gridOffsetYM !== 0
      ? { gridOffsetYM: calc.gridOffsetYM }
      : {}),
    interreflection: calc?.interreflection ?? true,
    bounces: calc?.bounces ?? 2,
    computeUgr: calc?.computeUgr ?? true,
    maintenanceFactor: calc?.maintenanceFactor ?? defaultMaintenanceFactor(),
    en12464TemplateId: calc?.en12464TemplateId ?? "",
    ...(normalizeOfficialContextModifierSteps(calc?.contextModifierSteps) !== 0
      ? { contextModifierSteps: normalizeOfficialContextModifierSteps(calc?.contextModifierSteps) }
      : {}),
    mfBreakdown: calc?.mfBreakdown ? normalizeMfBreakdown(calc.mfBreakdown) : undefined,
  };
  if (calc?.ugrViewMode === "heading") {
    next.ugrViewMode = "heading";
    const raw = calc.ugrViewHeadingDeg;
    const n = typeof raw === "number" ? raw : Number(raw);
    next.ugrViewHeadingDeg = Number.isFinite(n) ? ((n % 360) + 360) % 360 : 0;
  }
  return next;
}

function normalizeRoom(room: RoomV2): RoomV2 {
  const calc = normalizeRoomCalc(room.calc);
  const observers = officialNormalizeUgrUserObservers(room.calc?.ugrUserObservers, {
    ...room,
    calc,
  });
  if (observers.length) calc.ugrUserObservers = observers;
  else delete calc.ugrUserObservers;
  return {
    ...room,
    calc,
  };
}

const EDITOR_TOOLS = new Set(["select", "drawRoom", "drawStoreyContour", "calibrate", "addWindow", "addDoor", "addSkylight", "addFurniture", "placeDisplayModel"]);

function normalizeEditorTool(raw: unknown): ProjectSceneV2["ui"]["tool"] {
  if (typeof raw === "string" && EDITOR_TOOLS.has(raw)) {
    return raw as ProjectSceneV2["ui"]["tool"];
  }
  return "select";
}

function normalizeSectionBox3d(
  box: unknown
): ProjectSceneV2["ui"]["sectionBox3d"] {
  if (!box || typeof box !== "object") return undefined;
  const b = box as Record<string, unknown>;
  const nums = [b.minX, b.maxX, b.minY, b.maxY, b.minZ, b.maxZ].map(Number);
  if (nums.some((n) => !Number.isFinite(n))) return undefined;
  const [minX, maxX, minY, maxY, minZ, maxZ] = nums;
  if (!(maxX > minX) || !(maxY > minY) || !(maxZ > minZ)) return undefined;
  return { minX, maxX, minY, maxY, minZ, maxZ };
}

export function normalizeScene(scene: unknown): ProjectSceneV2 {
  if (isSceneV2(scene)) {
    const next: ProjectSceneV2 = {
      ...scene,
      underlays: scene.underlays ?? [],
      fixtureLibraryIds: scene.fixtureLibraryIds ?? [],
      instances: scene.instances ?? [],
      fixtureCodeMap: ensureFixtureCodeMapIds(scene.fixtureCodeMap ?? []),
      rcpProposals: scene.rcpProposals ?? [],
      rooms: (scene.rooms ?? []).map(normalizeRoom),
      storeys: scene.storeys?.length ? scene.storeys : defaultSceneV2().storeys,
      ui: {
        activeStoreyId:
          scene.ui?.activeStoreyId ?? scene.storeys[0]?.id ?? defaultSceneV2().storeys[0]!.id,
        activeRoomId: scene.ui?.activeRoomId ?? null,
        viewMode: normalizeViewMode(scene.ui?.viewMode),
        tool: normalizeEditorTool(scene.ui?.tool),
        workflowMode: normalizeWorkflowMode(scene.ui?.workflowMode),
        camera3d: normalizeCamera3d(scene.ui?.camera3d),
        display3d: normalizeDisplay3d(scene.ui?.display3d),
        planIsoluxMode: normalizePlanIsoluxMode(scene.ui?.planIsoluxMode),
        planShowFalseColor: scene.ui?.planShowFalseColor,
        planShowIsolines: scene.ui?.planShowIsolines,
        planValueLabels: normalizePlanValueLabels(scene.ui?.planValueLabels),
        showWorkplane: scene.ui?.showWorkplane,
        showFixtures: scene.ui?.showFixtures,
        ...(normalizeOfficialReportCompanyName(scene.ui?.reportCompanyName) !== undefined
          ? { reportCompanyName: normalizeOfficialReportCompanyName(scene.ui?.reportCompanyName) }
          : {}),
        ...(normalizeOfficialReportLogo(scene.ui?.reportCompanyLogo) !== undefined
          ? { reportCompanyLogo: normalizeOfficialReportLogo(scene.ui?.reportCompanyLogo) }
          : {}),
        ...normalizedOfficialReportLayoutFields(scene.ui),
        ...(normalizeOfficial3dBackground(scene.ui?.view3dBackground) !== undefined
          ? { view3dBackground: normalizeOfficial3dBackground(scene.ui?.view3dBackground) }
          : {}),
        ...(normalizeOfficial3dBackgroundImage(scene.ui?.view3dBackgroundImage) !== undefined
          ? { view3dBackgroundImage: normalizeOfficial3dBackgroundImage(scene.ui?.view3dBackgroundImage) }
          : {}),
        ...(scene.ui?.reportMeasuringGrid === true ? { reportMeasuringGrid: true } : {}),
        ...(normalizeOfficialMeasuringGridSpacingM(scene.ui?.reportMeasuringGridSpacingM) !== undefined
          ? { reportMeasuringGridSpacingM: normalizeOfficialMeasuringGridSpacingM(scene.ui?.reportMeasuringGridSpacingM) }
          : {}),
        ...(scene.ui?.orthographic3d === true ? { orthographic3d: true } : {}),
        ...(scene.ui?.sectionBox3dEnabled === true ? { sectionBox3dEnabled: true } : {}),
        ...(normalizeSectionBox3d(scene.ui?.sectionBox3d)
          ? { sectionBox3d: normalizeSectionBox3d(scene.ui?.sectionBox3d) }
          : {}),
        ...(typeof scene.ui?.showFurniture === "boolean" ? { showFurniture: scene.ui.showFurniture } : {}),
        ...(typeof scene.ui?.showOpenings === "boolean" ? { showOpenings: scene.ui.showOpenings } : {}),
        ...(typeof scene.ui?.showCalcObjects === "boolean" ? { showCalcObjects: scene.ui.showCalcObjects } : {}),
        ...(typeof scene.ui?.showSensorsObservers === "boolean" ? { showSensorsObservers: scene.ui.showSensorsObservers } : {}),
        lightingStandard: scene.ui?.lightingStandard,
        ...isolineSettingsToUi(isolineSettingsFromUi(scene.ui)),
        ...falseColorScaleMemoryToUi(scene.ui ?? {}),
        ...officialGridSnapUiFields(scene.ui),
        ...officialPolarTrackingUiFields(scene.ui),
        ...officialPerpendicularSnapUiFields(scene.ui),
      },
    };
    next.windows = officialNormalizeWindows(scene.windows, next);
    next.doors = officialNormalizeDoors(scene.doors, next);
    next.skylights = officialNormalizeSkylights(scene.skylights, next);
    next.furniture = officialNormalizeFurniture(scene.furniture, next);
    next.displayModels = officialNormalizeDisplayModels(scene.displayModels, next);
    next.reportImages = officialNormalizeReportImages(scene.reportImages);
    next.taskAreas = officialNormalizeTaskAreas(scene.taskAreas, next);
    next.outdoorAreas = officialNormalizeOutdoorAreas(scene.outdoorAreas, next);
    next.roads = officialNormalizeRoads(scene.roads, next);
    next.escapeRoutes = officialNormalizeEscapeRoutes(scene.escapeRoutes, next);
    next.antiPanicAreas = officialNormalizeAntiPanicAreas(scene.antiPanicAreas, next);
    next.obtrusiveObservers = officialNormalizeObtrusiveObservers(scene.obtrusiveObservers, next);
    next.lightingScenes = officialNormalizeLightingScenes(scene.lightingScenes);
    next.activeLightingSceneId =
      typeof scene.activeLightingSceneId === "string" &&
      next.lightingScenes.some((s) => s.id === scene.activeLightingSceneId)
        ? scene.activeLightingSceneId
        : scene.activeLightingSceneId === null
          ? null
          : next.lightingScenes[0]?.id ?? null;
    next.lightingSensors = officialNormalizeLightingSensors(scene.lightingSensors);
    next.sportsAreas = officialNormalizeSportsAreas(scene.sportsAreas, next);
    next.instances = next.instances.map((inst) => {
      const mode = officialNormalizeEmergencyMode(inst.emergencyMode);
      let nextInst = inst;
      if (mode === "emergency" || mode === "both") {
        nextInst = { ...nextInst, emergencyMode: mode };
      }
      if (
        inst.emergencyFluxFactor != null &&
        Number.isFinite(inst.emergencyFluxFactor) &&
        Math.abs(officialClampEmergencyFluxFactor(inst.emergencyFluxFactor) - 1) > 1e-12
      ) {
        nextInst = {
          ...nextInst,
          emergencyFluxFactor: officialClampEmergencyFluxFactor(inst.emergencyFluxFactor),
        };
      }
      if (
        inst.aimTiltDeg != null &&
        Number.isFinite(inst.aimTiltDeg) &&
        Math.abs(officialClampAimTiltDeg(inst.aimTiltDeg)) > 1e-12
      ) {
        nextInst = {
          ...nextInst,
          aimTiltDeg: officialClampAimTiltDeg(inst.aimTiltDeg),
        };
      }
      return nextInst;
    });
    next.calcSurfaces = officialNormalizeCalcSurfaces(scene.calcSurfaces, next);
    next.verticalCalcSurfaces = officialNormalizeVerticalCalcSurfaces(scene.verticalCalcSurfaces, next);
    next.tiltedCalcSurfaces = officialNormalizeTiltedCalcSurfaces(scene.tiltedCalcSurfaces, next);
    next.daylight = officialNormalizeDaylightSettings(scene.daylight);
    next.energy = officialNormalizeEnergySettings(scene.energy);
    return next;
  }
  if (isSceneV1(scene)) return migrateSceneV1toV2(scene);
  return defaultSceneV2();
}

export function normalizeResults(
  results: unknown,
  scene?: ProjectSceneV2
): ResultsV2 {
  if (
    results &&
    typeof results === "object" &&
    (results as ResultsV2).version === 2 &&
    (results as ResultsV2).byRoomId
  ) {
    const r = results as ResultsV2;
    return {
      version: 2,
      byRoomId: r.byRoomId,
      ...(r.wallsByRoomId ? { wallsByRoomId: r.wallsByRoomId } : {}),
      ...(r.taskAreasByRoomId ? { taskAreasByRoomId: r.taskAreasByRoomId } : {}),
      ...(r.outdoorAreasByStoreyId ? { outdoorAreasByStoreyId: r.outdoorAreasByStoreyId } : {}),
      ...(r.roadsByStoreyId ? { roadsByStoreyId: r.roadsByStoreyId } : {}),
      ...(r.escapeRoutesByStoreyId ? { escapeRoutesByStoreyId: r.escapeRoutesByStoreyId } : {}),
      ...(r.antiPanicAreasByStoreyId ? { antiPanicAreasByStoreyId: r.antiPanicAreasByStoreyId } : {}),
      ...(r.obtrusiveObserversByStoreyId ? { obtrusiveObserversByStoreyId: r.obtrusiveObserversByStoreyId } : {}),
      ...(r.sportsAreasByStoreyId ? { sportsAreasByStoreyId: r.sportsAreasByStoreyId } : {}),
      ...(r.calcSurfacesByRoomId ? { calcSurfacesByRoomId: r.calcSurfacesByRoomId } : {}),
      ...(r.verticalCalcSurfacesByRoomId ? { verticalCalcSurfacesByRoomId: r.verticalCalcSurfacesByRoomId } : {}),
      ...(r.tiltedCalcSurfacesByRoomId ? { tiltedCalcSurfacesByRoomId: r.tiltedCalcSurfacesByRoomId } : {}),
      ...(r.ceilingsByRoomId ? { ceilingsByRoomId: r.ceilingsByRoomId } : {}),
      ...(r.daylightByRoomId ? { daylightByRoomId: r.daylightByRoomId } : {}),
      ...(r.combinedByRoomId ? { combinedByRoomId: r.combinedByRoomId } : {}),
    };
  }
  // v1 single CalcResults → attach to first room if present
  if (results && typeof results === "object" && (results as CalcResults).grid) {
    const roomId = scene?.rooms[0]?.id;
    if (roomId) {
      return { version: 2, byRoomId: { [roomId]: results as CalcResults } };
    }
  }
  return { version: 2, byRoomId: {} };
}

export function ensureAnyScene(scene: AnyScene): ProjectSceneV2 {
  return normalizeScene(scene);
}
