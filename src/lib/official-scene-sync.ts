/** Official live scene sync and conflict resolution for persistable project data. */

import type {
  FixtureCodeMapRule,
  FixtureInstance,
  OfficialDoor,
  OfficialSkylight,
  OfficialFurniture,
  OfficialTaskArea,
  OfficialOutdoorArea,
  OutdoorAreaResult,
  OfficialRoad,
  RoadResult,
  OfficialEscapeRoute,
  EscapeRouteResult,
  OfficialAntiPanicArea,
  AntiPanicAreaResult,
  OfficialSportsArea,
  OfficialDisplayModel,
  OfficialReportImage,
  OfficialLightingSensor,
  OfficialLightingScene,
  OfficialObtrusiveObserver,
  ObtrusiveObserverResult,
  SportsAreaResult,
  OfficialCalcSurface,
  OfficialVerticalCalcSurface,
  OfficialTiltedCalcSurface,
  CalcSurfaceResult,
  VerticalCalcSurfaceResult,
  TiltedCalcSurfaceResult,
  OfficialWindow,
  ProjectSceneV2,
  RcpDetectionProposal,
  ResultsV2,
  RoomV2,
  Storey,
  TaskAreaResult,
  Underlay,
  WallSurfaceResult,
} from "@luxsim/project-io";
import { persistableScene } from "@/lib/project-autosave";
import { normalizeRotationDeg } from "@/lib/fixture-rotation";
import type { OfficialEditorAssetRow } from "@/lib/official-project-editor-state";

export const OFFICIAL_SYNC_THROTTLE_MS = 300;
export const OFFICIAL_SYNC_SSE_GRACE_MS = 8_000;

export const OFFICIAL_SYNC_COLLECTIONS = [
  "storeys",
  "rooms",
  "instances",
  "windows",
  "doors",
  "skylights",
  "furniture",
  "displayModels",
  "reportImages",
  "taskAreas",
  "outdoorAreas",
  "roads",
  "escapeRoutes",
  "antiPanicAreas",
  "sportsAreas",
  "lightingSensors",
  "lightingScenes",
  "obtrusiveObservers",
  "calcSurfaces",
  "verticalCalcSurfaces",
  "tiltedCalcSurfaces",
  "underlays",
  "fixtureCodeMap",
  "rcpProposals",
  "results",
  "wallResults",
  "taskAreaResults",
  "outdoorAreaResults",
  "roadResults",
  "escapeRouteResults",
  "antiPanicAreaResults",
  "sportsAreaResults",
  "obtrusiveObserverResults",
  "calcSurfaceResults",
  "verticalCalcSurfaceResults",
  "tiltedCalcSurfaceResults",
  "name",
  "fixtureLibraryIds",
  "uiPersist",
  "assets",
] as const;

export type OfficialSyncCollection = (typeof OFFICIAL_SYNC_COLLECTIONS)[number];

export type OfficialSyncDeleted = { __deleted: true };

export type OfficialSyncUiPersist = {
  lightingStandard?: ProjectSceneV2["ui"]["lightingStandard"];
  isolineLevelsMode?: ProjectSceneV2["ui"]["isolineLevelsMode"];
  isolineLevels?: ProjectSceneV2["ui"]["isolineLevels"];
  isolinePresets?: ProjectSceneV2["ui"]["isolinePresets"];
  /** Active named lighting scene (scene-level field, synced as a project setting). */
  activeLightingSceneId?: string | null;
  falseColorScale?: ProjectSceneV2["ui"]["falseColorScale"];
  falseColorScaleTemplateId?: ProjectSceneV2["ui"]["falseColorScaleTemplateId"];
  /** Full PDF company identity (project setting). */
  reportCompanyName?: string;
  reportCompanyLogo?: string;
  /** Full PDF report layout fields (project setting). */
  reportClientName?: string;
  reportProjectReference?: string;
  reportPreparedBy?: string;
  reportCheckedBy?: string;
  reportFooterNote?: string;
};

export type OfficialSyncUnderlay = Omit<Underlay, "dxfEntities">;

export type OfficialSyncDocument = {
  name: string;
  storeys: Storey[];
  rooms: RoomV2[];
  instances: FixtureInstance[];
  windows: OfficialWindow[];
  doors: OfficialDoor[];
  skylights: OfficialSkylight[];
  furniture: OfficialFurniture[];
  /** Optional: documents from older editors may omit display-only imported 3D models. */
  displayModels?: OfficialDisplayModel[];
  /** Optional: documents from older editors may omit user report images. */
  reportImages?: OfficialReportImage[];
  taskAreas: OfficialTaskArea[];
  outdoorAreas: OfficialOutdoorArea[];
  roads: OfficialRoad[];
  escapeRoutes: OfficialEscapeRoute[];
  antiPanicAreas: OfficialAntiPanicArea[];
  /** Optional: documents from older editors may omit these newer collections. */
  sportsAreas?: OfficialSportsArea[];
  lightingSensors?: OfficialLightingSensor[];
  lightingScenes?: OfficialLightingScene[];
  obtrusiveObservers?: OfficialObtrusiveObserver[];
  calcSurfaces: OfficialCalcSurface[];
  verticalCalcSurfaces: OfficialVerticalCalcSurface[];
  tiltedCalcSurfaces: OfficialTiltedCalcSurface[];
  underlays: OfficialSyncUnderlay[];
  fixtureLibraryIds: string[];
  fixtureCodeMap: FixtureCodeMapRule[];
  rcpProposals: RcpDetectionProposal[];
  results: ResultsV2;
  uiPersist: OfficialSyncUiPersist;
  assets: OfficialEditorAssetRow[];
};

export type OfficialSyncOverlap = {
  collection: OfficialSyncCollection;
  id: string;
  current: unknown;
  incoming: unknown;
  /** Shared ancestor when the overlap was detected. Used for a safe field merge. */
  base?: unknown;
  incomingUserId: string;
  incomingLabel: string;
};

export type OfficialSyncResolveChoice = "current" | "incoming" | "merge";

export function officialSyncCanonical(value: unknown): string {
  return JSON.stringify(canonicalize(value));
}

function canonicalize(value: unknown): unknown {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(canonicalize);
  const input = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(input).sort()) {
    const item = input[key];
    if (item === undefined) continue;
    out[key] = canonicalize(item);
  }
  return out;
}

export function officialSyncHash(value: unknown): string {
  // A missing optional setting (undefined) hashes as null instead of throwing.
  const text = officialSyncCanonical(value) ?? "null";
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

export function officialStripUnderlayEntities(underlay: Underlay): OfficialSyncUnderlay {
  const { dxfEntities: _dense, ...rest } = underlay;
  void _dense;
  return rest;
}

export function officialUiPersistOf(scene: ProjectSceneV2): OfficialSyncUiPersist {
  const ui = scene.ui ?? ({} as ProjectSceneV2["ui"]);
  const persist: OfficialSyncUiPersist = {};
  if (ui.lightingStandard !== undefined) persist.lightingStandard = ui.lightingStandard;
  if (ui.isolineLevelsMode !== undefined) persist.isolineLevelsMode = ui.isolineLevelsMode;
  if (ui.isolineLevels !== undefined) persist.isolineLevels = ui.isolineLevels;
  if (ui.isolinePresets !== undefined) persist.isolinePresets = ui.isolinePresets;
  if (ui.falseColorScale !== undefined) persist.falseColorScale = ui.falseColorScale;
  if (ui.falseColorScaleTemplateId !== undefined) {
    persist.falseColorScaleTemplateId = ui.falseColorScaleTemplateId;
  }
  if (scene.activeLightingSceneId !== undefined) {
    persist.activeLightingSceneId = scene.activeLightingSceneId;
  }
  if (ui.reportCompanyName !== undefined) persist.reportCompanyName = ui.reportCompanyName;
  if (ui.reportCompanyLogo !== undefined) persist.reportCompanyLogo = ui.reportCompanyLogo;
  if (ui.reportClientName !== undefined) persist.reportClientName = ui.reportClientName;
  if (ui.reportProjectReference !== undefined) persist.reportProjectReference = ui.reportProjectReference;
  if (ui.reportPreparedBy !== undefined) persist.reportPreparedBy = ui.reportPreparedBy;
  if (ui.reportCheckedBy !== undefined) persist.reportCheckedBy = ui.reportCheckedBy;
  if (ui.reportFooterNote !== undefined) persist.reportFooterNote = ui.reportFooterNote;
  return persist;
}

export function officialSyncDocumentFrom(input: {
  name: string;
  scene: ProjectSceneV2;
  results: ResultsV2;
  assets?: OfficialEditorAssetRow[];
}): OfficialSyncDocument {
  const scene = persistableScene(input.scene);
  return {
    name: input.name,
    storeys: scene.storeys,
    rooms: scene.rooms,
    instances: scene.instances,
    windows: scene.windows ?? [],
    doors: scene.doors ?? [],
    skylights: scene.skylights ?? [],
    furniture: scene.furniture ?? [],
    displayModels: scene.displayModels ?? [],
    reportImages: scene.reportImages ?? [],
    taskAreas: scene.taskAreas ?? [],
    outdoorAreas: scene.outdoorAreas ?? [],
    roads: scene.roads ?? [],
    escapeRoutes: scene.escapeRoutes ?? [],
    antiPanicAreas: scene.antiPanicAreas ?? [],
    sportsAreas: scene.sportsAreas ?? [],
    lightingSensors: scene.lightingSensors ?? [],
    lightingScenes: scene.lightingScenes ?? [],
    obtrusiveObservers: scene.obtrusiveObservers ?? [],
    calcSurfaces: scene.calcSurfaces ?? [],
    verticalCalcSurfaces: scene.verticalCalcSurfaces ?? [],
    tiltedCalcSurfaces: scene.tiltedCalcSurfaces ?? [],
    underlays: scene.underlays.map(officialStripUnderlayEntities),
    fixtureLibraryIds: scene.fixtureLibraryIds,
    fixtureCodeMap: scene.fixtureCodeMap ?? [],
    rcpProposals: scene.rcpProposals ?? [],
    results: input.results,
    uiPersist: officialUiPersistOf(scene),
    assets: input.assets ?? [],
  };
}

/** Rebuild a scene from a sync document, keeping this editor's view/tool/camera and local CAD strokes. */
export function officialApplySyncDocumentToScene(
  local: ProjectSceneV2,
  doc: OfficialSyncDocument
): ProjectSceneV2 {
  const dxfById = new Map(
    local.underlays.map((underlay) => [underlay.id, underlay.dxfEntities] as const)
  );
  return {
    ...local,
    version: 2,
    storeys: doc.storeys,
    rooms: doc.rooms,
    instances: doc.instances.map((inst) => {
      const rotationDeg = normalizeRotationDeg(inst.rotationDeg);
      return rotationDeg === inst.rotationDeg ? inst : { ...inst, rotationDeg };
    }),
    windows: doc.windows,
    doors: doc.doors,
    skylights: doc.skylights,
    furniture: doc.furniture,
    displayModels: doc.displayModels ?? local.displayModels,
    reportImages: doc.reportImages ?? local.reportImages,
    taskAreas: doc.taskAreas,
    outdoorAreas: doc.outdoorAreas,
    roads: doc.roads,
    escapeRoutes: doc.escapeRoutes,
    antiPanicAreas: doc.antiPanicAreas,
    // Older sync documents omit these; keep this editor's own data in that case.
    sportsAreas: doc.sportsAreas ?? local.sportsAreas,
    lightingSensors: doc.lightingSensors ?? local.lightingSensors,
    lightingScenes: doc.lightingScenes ?? local.lightingScenes,
    obtrusiveObservers: doc.obtrusiveObservers ?? local.obtrusiveObservers,
    calcSurfaces: doc.calcSurfaces,
    verticalCalcSurfaces: doc.verticalCalcSurfaces,
    tiltedCalcSurfaces: doc.tiltedCalcSurfaces,
    underlays: doc.underlays.map((underlay) => {
      const dxfEntities = dxfById.get(underlay.id);
      return dxfEntities !== undefined ? { ...underlay, dxfEntities } : underlay;
    }),
    fixtureLibraryIds: doc.fixtureLibraryIds,
    fixtureCodeMap: doc.fixtureCodeMap,
    rcpProposals: doc.rcpProposals,
    ui: (() => {
      // Cleared report identity fields are omitted from uiPersist. Drop the
      // local copies first so a remote clear does not keep the old value.
      const ui = { ...local.ui };
      for (const key of [
        "reportCompanyName",
        "reportCompanyLogo",
        "reportClientName",
        "reportProjectReference",
        "reportPreparedBy",
        "reportCheckedBy",
        "reportFooterNote",
      ] as const) {
        delete ui[key];
      }
      return { ...ui, ...officialUiPersistWithoutSceneFields(doc.uiPersist) };
    })(),
    ...(doc.uiPersist.activeLightingSceneId !== undefined
      ? { activeLightingSceneId: doc.uiPersist.activeLightingSceneId }
      : {}),
  };
}

/** uiPersist without keys that belong to the scene root, not scene.ui. */
function officialUiPersistWithoutSceneFields(
  persist: OfficialSyncUiPersist
): Omit<OfficialSyncUiPersist, "activeLightingSceneId"> {
  const { activeLightingSceneId: _active, ...rest } = persist;
  return rest;
}

/** Fill newer collections that an older editor's sync document does not carry. */
function officialSyncDocWithNewerCollections(
  doc: OfficialSyncDocument,
  fallback: OfficialSyncDocument
): OfficialSyncDocument {
  if (
    doc.sportsAreas &&
    doc.displayModels &&
    doc.reportImages &&
    doc.lightingSensors &&
    doc.lightingScenes &&
    doc.obtrusiveObservers
  ) {
    return doc;
  }
  return {
    ...doc,
    sportsAreas: doc.sportsAreas ?? fallback.sportsAreas ?? [],
    displayModels: doc.displayModels ?? fallback.displayModels ?? [],
    reportImages: doc.reportImages ?? fallback.reportImages ?? [],
    lightingSensors: doc.lightingSensors ?? fallback.lightingSensors ?? [],
    lightingScenes: doc.lightingScenes ?? fallback.lightingScenes ?? [],
    obtrusiveObservers: doc.obtrusiveObservers ?? fallback.obtrusiveObservers ?? [],
  };
}

export function officialSyncDocsEqual(a: OfficialSyncDocument, b: OfficialSyncDocument): boolean {
  return officialSyncHash(a) === officialSyncHash(b);
}

type MergeIdListOptions<T> = {
  collection: OfficialSyncCollection;
  idOf: (item: T) => string;
  base: T[];
  current: T[];
  incoming: T[];
};

function indexById<T>(items: T[], idOf: (item: T) => string): Map<string, T> {
  const map = new Map<string, T>();
  for (const item of items) map.set(idOf(item), item);
  return map;
}

/**
 * Conservative 3-way merge. If only one side changed an object, take that side
 * (including a deletion). If both sides changed the same object differently,
 * keep the current/session object in the document and store the incoming
 * version in overlaps — neither side is dropped, and the conflict is not
 * treated as resolved.
 */
export function officialMergeIdList<T>(
  opts: MergeIdListOptions<T>,
  incomingUserId: string,
  incomingLabel: string,
  overlaps: OfficialSyncOverlap[]
): T[] {
  const baseMap = indexById(opts.base, opts.idOf);
  const currentMap = indexById(opts.current, opts.idOf);
  const incomingMap = indexById(opts.incoming, opts.idOf);
  const ids = new Set([...baseMap.keys(), ...currentMap.keys(), ...incomingMap.keys()]);
  const out: T[] = [];
  const currentOrder = opts.current.map(opts.idOf);
  const incomingOrder = opts.incoming.map(opts.idOf);
  const ordered = [...ids].sort((a, b) => {
    const ia = currentOrder.indexOf(a);
    const ib = currentOrder.indexOf(b);
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0) return -1;
    if (ib >= 0) return 1;
    const ja = incomingOrder.indexOf(a);
    const jb = incomingOrder.indexOf(b);
    if (ja >= 0 && jb >= 0) return ja - jb;
    return a.localeCompare(b);
  });

  for (const id of ordered) {
    const base = baseMap.get(id);
    const current = currentMap.get(id);
    const incoming = incomingMap.get(id);
    const baseH = base === undefined ? null : officialSyncHash(base);
    const currentH = current === undefined ? null : officialSyncHash(current);
    const incomingH = incoming === undefined ? null : officialSyncHash(incoming);

    if (currentH === incomingH) {
      if (current !== undefined) out.push(current);
      continue;
    }
    if (incomingH === baseH) {
      if (current !== undefined) out.push(current);
      continue;
    }
    if (currentH === baseH) {
      if (incoming !== undefined) out.push(incoming);
      continue;
    }

    overlaps.push({
      collection: opts.collection,
      id,
      current: current === undefined ? { __deleted: true } : current,
      incoming: incoming === undefined ? { __deleted: true } : incoming,
      base: base === undefined ? { __deleted: true } : base,
      incomingUserId,
      incomingLabel,
    });
    if (current !== undefined) out.push(current);
  }
  return out;
}

export function officialMergeIdSet(
  base: string[],
  current: string[],
  incoming: string[]
): string[] {
  const baseSet = new Set(base);
  const currentSet = new Set(current);
  const incomingSet = new Set(incoming);
  const all = new Set([...base, ...current, ...incoming]);
  const out: string[] = [];
  for (const id of all) {
    const inBase = baseSet.has(id);
    const inCurrent = currentSet.has(id);
    const inIncoming = incomingSet.has(id);
    if (inCurrent === inIncoming) {
      if (inCurrent) out.push(id);
      continue;
    }
    if (inIncoming === inBase) {
      if (inCurrent) out.push(id);
      continue;
    }
    if (inCurrent === inBase) {
      if (inIncoming) out.push(id);
      continue;
    }
    // Both sides changed membership differently — keep the id rather than drop it.
    out.push(id);
  }
  const order = [...current, ...incoming];
  return out.sort((a, b) => {
    const ia = order.indexOf(a);
    const ib = order.indexOf(b);
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0) return -1;
    if (ib >= 0) return 1;
    return a.localeCompare(b);
  });
}

function recordByRoom<T>(record: Record<string, T> | undefined): Array<{ id: string; value: T }> {
  return Object.keys(record ?? {})
    .sort()
    .map((id) => ({ id, value: (record as Record<string, T>)[id]! }));
}

function toRecord<T>(rows: Array<{ id: string; value: T }>): Record<string, T> {
  const out: Record<string, T> = {};
  for (const row of rows) out[row.id] = row.value;
  return out;
}

export function officialMergeSyncDocuments(args: {
  base: OfficialSyncDocument;
  current: OfficialSyncDocument;
  incoming: OfficialSyncDocument;
  incomingUserId: string;
  incomingLabel: string;
}): { doc: OfficialSyncDocument; overlaps: OfficialSyncOverlap[] } {
  // Documents from older editors omit the newer collections; treat them as unchanged.
  {
    const fill = (doc: OfficialSyncDocument): OfficialSyncDocument => ({
      ...doc,
      sportsAreas: doc.sportsAreas ?? args.current.sportsAreas ?? [],
      displayModels: doc.displayModels ?? args.current.displayModels ?? [],
      reportImages: doc.reportImages ?? args.current.reportImages ?? [],
      lightingSensors: doc.lightingSensors ?? args.current.lightingSensors ?? [],
      lightingScenes: doc.lightingScenes ?? args.current.lightingScenes ?? [],
      obtrusiveObservers: doc.obtrusiveObservers ?? args.current.obtrusiveObservers ?? [],
    });
    args = { ...args, base: fill(args.base), current: fill(args.current), incoming: fill(args.incoming) };
  }
  const overlaps: OfficialSyncOverlap[] = [];
  const user = args.incomingUserId;
  const label = args.incomingLabel;
  const mergeList = <T>(
    collection: OfficialSyncCollection,
    idOf: (item: T) => string,
    key: keyof OfficialSyncDocument
  ) =>
    officialMergeIdList(
      {
        collection,
        idOf,
        base: args.base[key] as T[],
        current: args.current[key] as T[],
        incoming: args.incoming[key] as T[],
      },
      user,
      label,
      overlaps
    );

  const nameChangedLocal = args.current.name !== args.base.name;
  const nameChangedIncoming = args.incoming.name !== args.base.name;
  let name = args.current.name;
  if (nameChangedIncoming && !nameChangedLocal) name = args.incoming.name;
  else if (nameChangedIncoming && nameChangedLocal && args.current.name !== args.incoming.name) {
    overlaps.push({
      collection: "name",
      id: "name",
      current: args.current.name,
      incoming: args.incoming.name,
      base: args.base.name,
      incomingUserId: user,
      incomingLabel: label,
    });
  }

  const uiKeys = new Set([
    ...Object.keys(args.base.uiPersist),
    ...Object.keys(args.current.uiPersist),
    ...Object.keys(args.incoming.uiPersist),
  ]) as Set<keyof OfficialSyncUiPersist>;
  const uiPersist: OfficialSyncUiPersist = { ...args.current.uiPersist };
  for (const key of uiKeys) {
    const baseH = officialSyncHash(args.base.uiPersist[key]);
    const currentH = officialSyncHash(args.current.uiPersist[key]);
    const incomingH = officialSyncHash(args.incoming.uiPersist[key]);
    if (currentH === incomingH) {
      if (args.current.uiPersist[key] !== undefined) uiPersist[key] = args.current.uiPersist[key] as never;
      else delete uiPersist[key];
      continue;
    }
    if (incomingH === baseH) continue;
    if (currentH === baseH) {
      if (args.incoming.uiPersist[key] !== undefined) uiPersist[key] = args.incoming.uiPersist[key] as never;
      else delete uiPersist[key];
      continue;
    }
    overlaps.push({
      collection: "uiPersist",
      id: String(key),
      current: args.current.uiPersist[key] ?? { __deleted: true },
      incoming: args.incoming.uiPersist[key] ?? { __deleted: true },
      base: args.base.uiPersist[key] ?? { __deleted: true },
      incomingUserId: user,
      incomingLabel: label,
    });
  }

  const resultRows = officialMergeIdList(
    {
      collection: "results",
      idOf: (row) => row.id,
      base: recordByRoom(args.base.results.byRoomId),
      current: recordByRoom(args.current.results.byRoomId),
      incoming: recordByRoom(args.incoming.results.byRoomId),
    },
    user,
    label,
    overlaps
  );
  const wallRows = officialMergeIdList(
    {
      collection: "wallResults",
      idOf: (row) => row.id,
      base: recordByRoom(args.base.results.wallsByRoomId),
      current: recordByRoom(args.current.results.wallsByRoomId),
      incoming: recordByRoom(args.incoming.results.wallsByRoomId),
    },
    user,
    label,
    overlaps
  );
  const taskAreaRows = officialMergeIdList(
    {
      collection: "taskAreaResults",
      idOf: (row) => row.id,
      base: recordByRoom(args.base.results.taskAreasByRoomId),
      current: recordByRoom(args.current.results.taskAreasByRoomId),
      incoming: recordByRoom(args.incoming.results.taskAreasByRoomId),
    },
    user,
    label,
    overlaps
  );
  const outdoorAreaRows = officialMergeIdList(
    {
      collection: "outdoorAreaResults",
      idOf: (row) => row.id,
      base: recordByRoom(args.base.results.outdoorAreasByStoreyId),
      current: recordByRoom(args.current.results.outdoorAreasByStoreyId),
      incoming: recordByRoom(args.incoming.results.outdoorAreasByStoreyId),
    },
    user,
    label,
    overlaps
  );
  const roadRows = officialMergeIdList(
    {
      collection: "roadResults",
      idOf: (row) => row.id,
      base: recordByRoom(args.base.results.roadsByStoreyId),
      current: recordByRoom(args.current.results.roadsByStoreyId),
      incoming: recordByRoom(args.incoming.results.roadsByStoreyId),
    },
    user,
    label,
    overlaps
  );
  const escapeRouteRows = officialMergeIdList(
    {
      collection: "escapeRouteResults",
      idOf: (row) => row.id,
      base: recordByRoom(args.base.results.escapeRoutesByStoreyId),
      current: recordByRoom(args.current.results.escapeRoutesByStoreyId),
      incoming: recordByRoom(args.incoming.results.escapeRoutesByStoreyId),
    },
    user,
    label,
    overlaps
  );
  const antiPanicAreaRows = officialMergeIdList(
    {
      collection: "antiPanicAreaResults",
      idOf: (row) => row.id,
      base: recordByRoom(args.base.results.antiPanicAreasByStoreyId),
      current: recordByRoom(args.current.results.antiPanicAreasByStoreyId),
      incoming: recordByRoom(args.incoming.results.antiPanicAreasByStoreyId),
    },
    user,
    label,
    overlaps
  );
  const sportsAreaRows = officialMergeIdList(
    {
      collection: "sportsAreaResults",
      idOf: (row) => row.id,
      base: recordByRoom(args.base.results.sportsAreasByStoreyId),
      current: recordByRoom(args.current.results.sportsAreasByStoreyId),
      incoming: recordByRoom(args.incoming.results.sportsAreasByStoreyId),
    },
    user,
    label,
    overlaps
  );
  const obtrusiveObserverRows = officialMergeIdList(
    {
      collection: "obtrusiveObserverResults",
      idOf: (row) => row.id,
      base: recordByRoom(args.base.results.obtrusiveObserversByStoreyId),
      current: recordByRoom(args.current.results.obtrusiveObserversByStoreyId),
      incoming: recordByRoom(args.incoming.results.obtrusiveObserversByStoreyId),
    },
    user,
    label,
    overlaps
  );
  const calcSurfaceRows = officialMergeIdList(
    {
      collection: "calcSurfaceResults",
      idOf: (row) => row.id,
      base: recordByRoom(args.base.results.calcSurfacesByRoomId),
      current: recordByRoom(args.current.results.calcSurfacesByRoomId),
      incoming: recordByRoom(args.incoming.results.calcSurfacesByRoomId),
    },
    user,
    label,
    overlaps
  );
  const verticalCalcSurfaceRows = officialMergeIdList(
    {
      collection: "verticalCalcSurfaceResults",
      idOf: (row) => row.id,
      base: recordByRoom(args.base.results.verticalCalcSurfacesByRoomId),
      current: recordByRoom(args.current.results.verticalCalcSurfacesByRoomId),
      incoming: recordByRoom(args.incoming.results.verticalCalcSurfacesByRoomId),
    },
    user,
    label,
    overlaps
  );
  const tiltedCalcSurfaceRows = officialMergeIdList(
    {
      collection: "tiltedCalcSurfaceResults",
      idOf: (row) => row.id,
      base: recordByRoom(args.base.results.tiltedCalcSurfacesByRoomId),
      current: recordByRoom(args.current.results.tiltedCalcSurfacesByRoomId),
      incoming: recordByRoom(args.incoming.results.tiltedCalcSurfacesByRoomId),
    },
    user,
    label,
    overlaps
  );

  const doc: OfficialSyncDocument = {
    name,
    storeys: mergeList("storeys", (row: Storey) => row.id, "storeys"),
    rooms: mergeList("rooms", (row: RoomV2) => row.id, "rooms"),
    instances: mergeList("instances", (row: FixtureInstance) => row.instanceId, "instances"),
    windows: mergeList("windows", (row: OfficialWindow) => row.id, "windows"),
    doors: mergeList("doors", (row: OfficialDoor) => row.id, "doors"),
    skylights: mergeList("skylights", (row: OfficialSkylight) => row.id, "skylights"),
    furniture: mergeList("furniture", (row: OfficialFurniture) => row.id, "furniture"),
    displayModels: mergeList("displayModels", (row: OfficialDisplayModel) => row.id, "displayModels"),
    reportImages: mergeList("reportImages", (row: OfficialReportImage) => row.id, "reportImages"),
    taskAreas: mergeList("taskAreas", (row: OfficialTaskArea) => row.id, "taskAreas"),
    outdoorAreas: mergeList("outdoorAreas", (row: OfficialOutdoorArea) => row.id, "outdoorAreas"),
    roads: mergeList("roads", (row: OfficialRoad) => row.id, "roads"),
    escapeRoutes: mergeList("escapeRoutes", (row: OfficialEscapeRoute) => row.id, "escapeRoutes"),
    antiPanicAreas: mergeList("antiPanicAreas", (row: OfficialAntiPanicArea) => row.id, "antiPanicAreas"),
    sportsAreas: mergeList("sportsAreas", (row: OfficialSportsArea) => row.id, "sportsAreas"),
    lightingSensors: mergeList("lightingSensors", (row: OfficialLightingSensor) => row.id, "lightingSensors"),
    lightingScenes: mergeList("lightingScenes", (row: OfficialLightingScene) => row.id, "lightingScenes"),
    obtrusiveObservers: mergeList("obtrusiveObservers", (row: OfficialObtrusiveObserver) => row.id, "obtrusiveObservers"),
    calcSurfaces: mergeList("calcSurfaces", (row: OfficialCalcSurface) => row.id, "calcSurfaces"),
    verticalCalcSurfaces: mergeList(
      "verticalCalcSurfaces",
      (row: OfficialVerticalCalcSurface) => row.id,
      "verticalCalcSurfaces"
    ),
    tiltedCalcSurfaces: mergeList(
      "tiltedCalcSurfaces",
      (row: OfficialTiltedCalcSurface) => row.id,
      "tiltedCalcSurfaces"
    ),
    underlays: mergeList("underlays", (row: OfficialSyncUnderlay) => row.id, "underlays"),
    fixtureCodeMap: mergeList("fixtureCodeMap", (row: FixtureCodeMapRule) => row.id, "fixtureCodeMap"),
    rcpProposals: mergeList("rcpProposals", (row: RcpDetectionProposal) => row.id, "rcpProposals"),
    assets: mergeList("assets", (row: OfficialEditorAssetRow) => row.id, "assets"),
    fixtureLibraryIds: officialMergeIdSet(
      args.base.fixtureLibraryIds,
      args.current.fixtureLibraryIds,
      args.incoming.fixtureLibraryIds
    ),
    results: {
      version: 2,
      byRoomId: toRecord(resultRows),
      wallsByRoomId: wallRows.length ? toRecord(wallRows as Array<{ id: string; value: WallSurfaceResult[] }>) : args.current.results.wallsByRoomId,
      taskAreasByRoomId: taskAreaRows.length
        ? toRecord(taskAreaRows as Array<{ id: string; value: TaskAreaResult[] }>)
        : args.current.results.taskAreasByRoomId,
      outdoorAreasByStoreyId: outdoorAreaRows.length
        ? toRecord(outdoorAreaRows as Array<{ id: string; value: OutdoorAreaResult[] }>)
        : args.current.results.outdoorAreasByStoreyId,
      roadsByStoreyId: roadRows.length
        ? toRecord(roadRows as Array<{ id: string; value: RoadResult[] }>)
        : args.current.results.roadsByStoreyId,
      escapeRoutesByStoreyId: escapeRouteRows.length
        ? toRecord(escapeRouteRows as Array<{ id: string; value: EscapeRouteResult[] }>)
        : args.current.results.escapeRoutesByStoreyId,
      antiPanicAreasByStoreyId: antiPanicAreaRows.length
        ? toRecord(antiPanicAreaRows as Array<{ id: string; value: AntiPanicAreaResult[] }>)
        : args.current.results.antiPanicAreasByStoreyId,
      sportsAreasByStoreyId: sportsAreaRows.length
        ? toRecord(sportsAreaRows as Array<{ id: string; value: SportsAreaResult[] }>)
        : args.current.results.sportsAreasByStoreyId,
      obtrusiveObserversByStoreyId: obtrusiveObserverRows.length
        ? toRecord(
            obtrusiveObserverRows as Array<{ id: string; value: ObtrusiveObserverResult[] }>
          )
        : args.current.results.obtrusiveObserversByStoreyId,
      calcSurfacesByRoomId: calcSurfaceRows.length
        ? toRecord(calcSurfaceRows as Array<{ id: string; value: CalcSurfaceResult[] }>)
        : args.current.results.calcSurfacesByRoomId,
      verticalCalcSurfacesByRoomId: verticalCalcSurfaceRows.length
        ? toRecord(
            verticalCalcSurfaceRows as Array<{ id: string; value: VerticalCalcSurfaceResult[] }>
          )
        : args.current.results.verticalCalcSurfacesByRoomId,
      tiltedCalcSurfacesByRoomId: tiltedCalcSurfaceRows.length
        ? toRecord(
            tiltedCalcSurfaceRows as Array<{ id: string; value: TiltedCalcSurfaceResult[] }>
          )
        : args.current.results.tiltedCalcSurfacesByRoomId,
    },
    uiPersist,
  };
  if (!wallRows.length && !args.current.results.wallsByRoomId && !args.incoming.results.wallsByRoomId) {
    delete doc.results.wallsByRoomId;
  }
  if (
    !taskAreaRows.length &&
    !args.current.results.taskAreasByRoomId &&
    !args.incoming.results.taskAreasByRoomId
  ) {
    delete doc.results.taskAreasByRoomId;
  }
  if (
    !outdoorAreaRows.length &&
    !args.current.results.outdoorAreasByStoreyId &&
    !args.incoming.results.outdoorAreasByStoreyId
  ) {
    delete doc.results.outdoorAreasByStoreyId;
  }
  if (
    !roadRows.length &&
    !args.current.results.roadsByStoreyId &&
    !args.incoming.results.roadsByStoreyId
  ) {
    delete doc.results.roadsByStoreyId;
  }
  if (
    !escapeRouteRows.length &&
    !args.current.results.escapeRoutesByStoreyId &&
    !args.incoming.results.escapeRoutesByStoreyId
  ) {
    delete doc.results.escapeRoutesByStoreyId;
  }
  if (
    !args.current.results.antiPanicAreasByStoreyId &&
    !args.incoming.results.antiPanicAreasByStoreyId
  ) {
    delete doc.results.antiPanicAreasByStoreyId;
  }
  if (
    !sportsAreaRows.length &&
    !args.current.results.sportsAreasByStoreyId &&
    !args.incoming.results.sportsAreasByStoreyId
  ) {
    delete doc.results.sportsAreasByStoreyId;
  }
  if (
    !obtrusiveObserverRows.length &&
    !args.current.results.obtrusiveObserversByStoreyId &&
    !args.incoming.results.obtrusiveObserversByStoreyId
  ) {
    delete doc.results.obtrusiveObserversByStoreyId;
  }
  if (
    !calcSurfaceRows.length &&
    !args.current.results.calcSurfacesByRoomId &&
    !args.incoming.results.calcSurfacesByRoomId
  ) {
    delete doc.results.calcSurfacesByRoomId;
  }
  if (
    !verticalCalcSurfaceRows.length &&
    !args.current.results.verticalCalcSurfacesByRoomId &&
    !args.incoming.results.verticalCalcSurfacesByRoomId
  ) {
    delete doc.results.verticalCalcSurfacesByRoomId;
  }
  if (
    !tiltedCalcSurfaceRows.length &&
    !args.current.results.tiltedCalcSurfacesByRoomId &&
    !args.incoming.results.tiltedCalcSurfacesByRoomId
  ) {
    delete doc.results.tiltedCalcSurfacesByRoomId;
  }
  return { doc, overlaps: officialPruneResolvedOverlaps(doc, overlaps) };
}

/** Drop overlap records that no longer differ from the applied document. */
export function officialPruneResolvedOverlaps(
  doc: OfficialSyncDocument,
  overlaps: OfficialSyncOverlap[]
): OfficialSyncOverlap[] {
  return overlaps.filter((overlap) => officialOverlapStillOpen(doc, overlap));
}

export function officialOverlapStillOpen(doc: OfficialSyncDocument, overlap: OfficialSyncOverlap): boolean {
  const applied = officialSyncValueAt(doc, overlap.collection, overlap.id);
  const currentH = officialSyncHash(overlap.current);
  const incomingH = officialSyncHash(overlap.incoming);
  if (currentH === incomingH) return false;
  const appliedH = officialSyncHash(applied);
  // Still open while the document has not incorporated one side *and* discarded the other
  // in an official resolution step. If both sides still differ from each other, keep the hook.
  if (appliedH === currentH && incomingH !== currentH) return true;
  if (appliedH === incomingH && incomingH !== currentH) return true;
  return currentH !== incomingH;
}

export function officialSyncValueAt(
  doc: OfficialSyncDocument,
  collection: OfficialSyncCollection,
  id: string
): unknown {
  switch (collection) {
    case "name":
      return doc.name;
    case "fixtureLibraryIds":
      return doc.fixtureLibraryIds;
    case "uiPersist":
      return doc.uiPersist[id as keyof OfficialSyncUiPersist] ?? { __deleted: true };
    case "results":
      return doc.results.byRoomId[id] ?? { __deleted: true };
    case "wallResults":
      return doc.results.wallsByRoomId?.[id] ?? { __deleted: true };
    case "taskAreaResults":
      return doc.results.taskAreasByRoomId?.[id] ?? { __deleted: true };
    case "outdoorAreaResults":
      return doc.results.outdoorAreasByStoreyId?.[id] ?? { __deleted: true };
    case "roadResults":
      return doc.results.roadsByStoreyId?.[id] ?? { __deleted: true };
    case "escapeRouteResults":
      return doc.results.escapeRoutesByStoreyId?.[id] ?? { __deleted: true };
    case "antiPanicAreaResults":
      return doc.results.antiPanicAreasByStoreyId?.[id] ?? { __deleted: true };
    case "sportsAreaResults":
      return doc.results.sportsAreasByStoreyId?.[id] ?? { __deleted: true };
    case "obtrusiveObserverResults":
      return doc.results.obtrusiveObserversByStoreyId?.[id] ?? { __deleted: true };
    case "calcSurfaceResults":
      return doc.results.calcSurfacesByRoomId?.[id] ?? { __deleted: true };
    case "verticalCalcSurfaceResults":
      return doc.results.verticalCalcSurfacesByRoomId?.[id] ?? { __deleted: true };
    case "tiltedCalcSurfaceResults":
      return doc.results.tiltedCalcSurfacesByRoomId?.[id] ?? { __deleted: true };
    case "storeys":
      return doc.storeys.find((row) => row.id === id) ?? { __deleted: true };
    case "rooms":
      return doc.rooms.find((row) => row.id === id) ?? { __deleted: true };
    case "instances":
      return doc.instances.find((row) => row.instanceId === id) ?? { __deleted: true };
    case "windows":
      return doc.windows.find((row) => row.id === id) ?? { __deleted: true };
    case "doors":
      return doc.doors.find((row) => row.id === id) ?? { __deleted: true };
    case "skylights":
      return doc.skylights.find((row) => row.id === id) ?? { __deleted: true };
    case "furniture":
      return doc.furniture.find((row) => row.id === id) ?? { __deleted: true };
    case "displayModels":
      return (doc.displayModels ?? []).find((row) => row.id === id) ?? { __deleted: true };
    case "reportImages":
      return (doc.reportImages ?? []).find((row) => row.id === id) ?? { __deleted: true };
    case "taskAreas":
      return doc.taskAreas.find((row) => row.id === id) ?? { __deleted: true };
    case "outdoorAreas":
      return doc.outdoorAreas.find((row) => row.id === id) ?? { __deleted: true };
    case "roads":
      return doc.roads.find((row) => row.id === id) ?? { __deleted: true };
    case "escapeRoutes":
      return doc.escapeRoutes.find((row) => row.id === id) ?? { __deleted: true };
    case "antiPanicAreas":
      return doc.antiPanicAreas.find((row) => row.id === id) ?? { __deleted: true };
    case "sportsAreas":
      return (doc.sportsAreas ?? []).find((row) => row.id === id) ?? { __deleted: true };
    case "lightingSensors":
      return (doc.lightingSensors ?? []).find((row) => row.id === id) ?? { __deleted: true };
    case "lightingScenes":
      return (doc.lightingScenes ?? []).find((row) => row.id === id) ?? { __deleted: true };
    case "obtrusiveObservers":
      return (doc.obtrusiveObservers ?? []).find((row) => row.id === id) ?? { __deleted: true };
    case "calcSurfaces":
      return doc.calcSurfaces.find((row) => row.id === id) ?? { __deleted: true };
    case "verticalCalcSurfaces":
      return doc.verticalCalcSurfaces.find((row) => row.id === id) ?? { __deleted: true };
    case "tiltedCalcSurfaces":
      return doc.tiltedCalcSurfaces.find((row) => row.id === id) ?? { __deleted: true };
    case "underlays":
      return doc.underlays.find((row) => row.id === id) ?? { __deleted: true };
    case "fixtureCodeMap":
      return doc.fixtureCodeMap.find((row) => row.id === id) ?? { __deleted: true };
    case "rcpProposals":
      return doc.rcpProposals.find((row) => row.id === id) ?? { __deleted: true };
    case "assets":
      return doc.assets.find((row) => row.id === id) ?? { __deleted: true };
    default:
      return { __deleted: true };
  }
}

/**
 * Client apply of a session document: take remote changes the local editor did
 * not also make; keep local unsaved work on overlapping objects.
 */
export function officialClientApplySyncDocument(args: {
  base: OfficialSyncDocument;
  local: OfficialSyncDocument;
  remote: OfficialSyncDocument;
  remoteUserId: string;
  remoteLabel: string;
}): { doc: OfficialSyncDocument; overlaps: OfficialSyncOverlap[]; changed: boolean } {
  const merged = officialMergeSyncDocuments({
    base: officialSyncDocWithNewerCollections(args.base, args.local),
    current: officialSyncDocWithNewerCollections(args.local, args.local),
    incoming: officialSyncDocWithNewerCollections(args.remote, args.local),
    incomingUserId: args.remoteUserId,
    incomingLabel: args.remoteLabel,
  });
  return {
    doc: merged.doc,
    overlaps: merged.overlaps,
    changed: !officialSyncDocsEqual(merged.doc, args.local),
  };
}

export function officialMergeOverlapLists(
  existing: OfficialSyncOverlap[],
  incoming: OfficialSyncOverlap[]
): OfficialSyncOverlap[] {
  const map = new Map<string, OfficialSyncOverlap>();
  for (const row of [...existing, ...incoming]) {
    map.set(`${row.collection}:${row.id}`, row);
  }
  return [...map.values()];
}


export function officialIsSyncDeleted(value: unknown): value is OfficialSyncDeleted {
  return Boolean(value && typeof value === "object" && (value as OfficialSyncDeleted).__deleted === true);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value) && !officialIsSyncDeleted(value);
}

/**
 * Safe official merge of one overlapping object. Only when every field can be
 * taken from one side without both sides changing the same field differently.
 * Arrays (including room polygons) are atomic. A delete versus an edit is not
 * auto-merged — the person must choose.
 */
export function officialSafeMergeValues(
  base: unknown,
  current: unknown,
  incoming: unknown
): { ok: true; value: unknown } | { ok: false } {
  if (officialSyncHash(current) === officialSyncHash(incoming)) return { ok: true, value: current };
  if (officialSyncHash(incoming) === officialSyncHash(base)) return { ok: true, value: current };
  if (officialSyncHash(current) === officialSyncHash(base)) return { ok: true, value: incoming };
  if (officialIsSyncDeleted(current) || officialIsSyncDeleted(incoming) || officialIsSyncDeleted(base)) {
    return { ok: false };
  }
  if (isPlainObject(current) && isPlainObject(incoming) && isPlainObject(base)) {
    const keys = new Set([...Object.keys(base), ...Object.keys(current), ...Object.keys(incoming)]);
    const out: Record<string, unknown> = {};
    for (const key of keys) {
      const merged = officialSafeMergeValues(base[key], current[key], incoming[key]);
      if (!merged.ok) return { ok: false };
      if (merged.value !== undefined) out[key] = merged.value;
    }
    return { ok: true, value: out };
  }
  return { ok: false };
}

export function officialSafeMergeOverlap(
  overlap: OfficialSyncOverlap
): { ok: true; value: unknown } | { ok: false } {
  if (overlap.base === undefined) return { ok: false };
  return officialSafeMergeValues(overlap.base, overlap.current, overlap.incoming);
}

export function officialResolvedOverlapValue(
  overlap: OfficialSyncOverlap,
  choice: OfficialSyncResolveChoice
): { ok: true; value: unknown } | { ok: false } {
  if (choice === "current") return { ok: true, value: overlap.current };
  if (choice === "incoming") return { ok: true, value: overlap.incoming };
  return officialSafeMergeOverlap(overlap);
}

export function officialPutSyncValue(
  doc: OfficialSyncDocument,
  collection: OfficialSyncCollection,
  id: string,
  value: unknown
): OfficialSyncDocument {
  const next: OfficialSyncDocument = {
    ...doc,
    storeys: doc.storeys.slice(),
    rooms: doc.rooms.slice(),
    instances: doc.instances.slice(),
    windows: doc.windows.slice(),
    doors: doc.doors.slice(),
    skylights: doc.skylights.slice(),
    furniture: doc.furniture.slice(),
    taskAreas: doc.taskAreas.slice(),
    outdoorAreas: doc.outdoorAreas.slice(),
    roads: doc.roads.slice(),
    escapeRoutes: doc.escapeRoutes.slice(),
    antiPanicAreas: doc.antiPanicAreas.slice(),
    sportsAreas: doc.sportsAreas ? doc.sportsAreas.slice() : undefined,
    displayModels: doc.displayModels ? doc.displayModels.slice() : undefined,
    reportImages: doc.reportImages ? doc.reportImages.slice() : undefined,
    lightingSensors: doc.lightingSensors ? doc.lightingSensors.slice() : undefined,
    lightingScenes: doc.lightingScenes ? doc.lightingScenes.slice() : undefined,
    obtrusiveObservers: doc.obtrusiveObservers ? doc.obtrusiveObservers.slice() : undefined,
    calcSurfaces: doc.calcSurfaces.slice(),
    verticalCalcSurfaces: doc.verticalCalcSurfaces.slice(),
    tiltedCalcSurfaces: doc.tiltedCalcSurfaces.slice(),
    underlays: doc.underlays.slice(),
    fixtureLibraryIds: doc.fixtureLibraryIds.slice(),
    fixtureCodeMap: doc.fixtureCodeMap.slice(),
    rcpProposals: doc.rcpProposals.slice(),
    assets: doc.assets.slice(),
    results: {
      version: 2,
      byRoomId: { ...doc.results.byRoomId },
      wallsByRoomId: doc.results.wallsByRoomId ? { ...doc.results.wallsByRoomId } : undefined,
      taskAreasByRoomId: doc.results.taskAreasByRoomId
        ? { ...doc.results.taskAreasByRoomId }
        : undefined,
      outdoorAreasByStoreyId: doc.results.outdoorAreasByStoreyId
        ? { ...doc.results.outdoorAreasByStoreyId }
        : undefined,
      roadsByStoreyId: doc.results.roadsByStoreyId
        ? { ...doc.results.roadsByStoreyId }
        : undefined,
      escapeRoutesByStoreyId: doc.results.escapeRoutesByStoreyId
        ? { ...doc.results.escapeRoutesByStoreyId }
        : undefined,
      antiPanicAreasByStoreyId: doc.results.antiPanicAreasByStoreyId
        ? { ...doc.results.antiPanicAreasByStoreyId }
        : undefined,
      sportsAreasByStoreyId: doc.results.sportsAreasByStoreyId
        ? { ...doc.results.sportsAreasByStoreyId }
        : undefined,
      obtrusiveObserversByStoreyId: doc.results.obtrusiveObserversByStoreyId
        ? { ...doc.results.obtrusiveObserversByStoreyId }
        : undefined,
      calcSurfacesByRoomId: doc.results.calcSurfacesByRoomId
        ? { ...doc.results.calcSurfacesByRoomId }
        : undefined,
      verticalCalcSurfacesByRoomId: doc.results.verticalCalcSurfacesByRoomId
        ? { ...doc.results.verticalCalcSurfacesByRoomId }
        : undefined,
      tiltedCalcSurfacesByRoomId: doc.results.tiltedCalcSurfacesByRoomId
        ? { ...doc.results.tiltedCalcSurfacesByRoomId }
        : undefined,
    },
    uiPersist: { ...doc.uiPersist },
  };
  const deleted = officialIsSyncDeleted(value);
  const replace = <T,>(list: T[], idOf: (item: T) => string): T[] => {
    if (deleted) return list.filter((row) => idOf(row) !== id);
    const item = value as T;
    const index = list.findIndex((row) => idOf(row) === id);
    if (index < 0) return [...list, item];
    const copy = list.slice();
    copy[index] = item;
    return copy;
  };
  switch (collection) {
    case "name":
      if (!deleted && typeof value === "string") next.name = value;
      return next;
    case "fixtureLibraryIds":
      if (Array.isArray(value) && value.every((item) => typeof item === "string")) {
        next.fixtureLibraryIds = value as string[];
      }
      return next;
    case "uiPersist": {
      const key = id as keyof OfficialSyncUiPersist;
      if (deleted) delete next.uiPersist[key];
      else next.uiPersist[key] = value as never;
      return next;
    }
    case "results":
      if (deleted) delete next.results.byRoomId[id];
      else next.results.byRoomId[id] = value as OfficialSyncDocument["results"]["byRoomId"][string];
      return next;
    case "wallResults":
      if (!next.results.wallsByRoomId) next.results.wallsByRoomId = {};
      if (deleted) delete next.results.wallsByRoomId[id];
      else next.results.wallsByRoomId[id] = value as NonNullable<ResultsV2["wallsByRoomId"]>[string];
      if (next.results.wallsByRoomId && Object.keys(next.results.wallsByRoomId).length === 0) {
        delete next.results.wallsByRoomId;
      }
      return next;
    case "taskAreaResults":
      if (!next.results.taskAreasByRoomId) next.results.taskAreasByRoomId = {};
      if (deleted) delete next.results.taskAreasByRoomId[id];
      else
        next.results.taskAreasByRoomId[id] = value as NonNullable<
          ResultsV2["taskAreasByRoomId"]
        >[string];
      if (next.results.taskAreasByRoomId && Object.keys(next.results.taskAreasByRoomId).length === 0) {
        delete next.results.taskAreasByRoomId;
      }
      return next;
    case "outdoorAreaResults":
      if (!next.results.outdoorAreasByStoreyId) next.results.outdoorAreasByStoreyId = {};
      if (deleted) delete next.results.outdoorAreasByStoreyId[id];
      else
        next.results.outdoorAreasByStoreyId[id] = value as NonNullable<
          ResultsV2["outdoorAreasByStoreyId"]
        >[string];
      if (
        next.results.outdoorAreasByStoreyId &&
        Object.keys(next.results.outdoorAreasByStoreyId).length === 0
      ) {
        delete next.results.outdoorAreasByStoreyId;
      }
      return next;
    case "roadResults":
      if (!next.results.roadsByStoreyId) next.results.roadsByStoreyId = {};
      if (deleted) delete next.results.roadsByStoreyId[id];
      else
        next.results.roadsByStoreyId[id] = value as NonNullable<ResultsV2["roadsByStoreyId"]>[string];
      if (next.results.roadsByStoreyId && Object.keys(next.results.roadsByStoreyId).length === 0) {
        delete next.results.roadsByStoreyId;
      }
      return next;
    case "escapeRouteResults":
      if (!next.results.escapeRoutesByStoreyId) next.results.escapeRoutesByStoreyId = {};
      if (deleted) delete next.results.escapeRoutesByStoreyId[id];
      else
        next.results.escapeRoutesByStoreyId[id] = value as NonNullable<
          ResultsV2["escapeRoutesByStoreyId"]
        >[string];
      if (
        next.results.escapeRoutesByStoreyId &&
        Object.keys(next.results.escapeRoutesByStoreyId).length === 0
      ) {
        delete next.results.escapeRoutesByStoreyId;
      }
      return next;
case "antiPanicAreaResults":
      if (!next.results.antiPanicAreasByStoreyId) next.results.antiPanicAreasByStoreyId = {};
      if (deleted) delete next.results.antiPanicAreasByStoreyId[id];
      else
        next.results.antiPanicAreasByStoreyId[id] = value as NonNullable<
          ResultsV2["antiPanicAreasByStoreyId"]
        >[string];
      if (
        next.results.antiPanicAreasByStoreyId &&
        Object.keys(next.results.antiPanicAreasByStoreyId).length === 0
      ) {
        delete next.results.antiPanicAreasByStoreyId;
      }
      return next;
    case "sportsAreaResults":
      if (!next.results.sportsAreasByStoreyId) next.results.sportsAreasByStoreyId = {};
      if (deleted) delete next.results.sportsAreasByStoreyId[id];
      else
        next.results.sportsAreasByStoreyId[id] = value as NonNullable<
          ResultsV2["sportsAreasByStoreyId"]
        >[string];
      if (
        next.results.sportsAreasByStoreyId &&
        Object.keys(next.results.sportsAreasByStoreyId).length === 0
      ) {
        delete next.results.sportsAreasByStoreyId;
      }
      return next;
    case "obtrusiveObserverResults":
      if (!next.results.obtrusiveObserversByStoreyId) next.results.obtrusiveObserversByStoreyId = {};
      if (deleted) delete next.results.obtrusiveObserversByStoreyId[id];
      else
        next.results.obtrusiveObserversByStoreyId[id] = value as NonNullable<
          ResultsV2["obtrusiveObserversByStoreyId"]
        >[string];
      if (
        next.results.obtrusiveObserversByStoreyId &&
        Object.keys(next.results.obtrusiveObserversByStoreyId).length === 0
      ) {
        delete next.results.obtrusiveObserversByStoreyId;
      }
      return next;
    case "calcSurfaceResults":
      if (!next.results.calcSurfacesByRoomId) next.results.calcSurfacesByRoomId = {};
      if (deleted) delete next.results.calcSurfacesByRoomId[id];
      else
        next.results.calcSurfacesByRoomId[id] = value as NonNullable<
          ResultsV2["calcSurfacesByRoomId"]
        >[string];
      if (
        next.results.calcSurfacesByRoomId &&
        Object.keys(next.results.calcSurfacesByRoomId).length === 0
      ) {
        delete next.results.calcSurfacesByRoomId;
      }
      return next;
    case "verticalCalcSurfaceResults":
      if (!next.results.verticalCalcSurfacesByRoomId) next.results.verticalCalcSurfacesByRoomId = {};
      if (deleted) delete next.results.verticalCalcSurfacesByRoomId[id];
      else
        next.results.verticalCalcSurfacesByRoomId[id] = value as NonNullable<
          ResultsV2["verticalCalcSurfacesByRoomId"]
        >[string];
      if (
        next.results.verticalCalcSurfacesByRoomId &&
        Object.keys(next.results.verticalCalcSurfacesByRoomId).length === 0
      ) {
        delete next.results.verticalCalcSurfacesByRoomId;
      }
      return next;
    case "tiltedCalcSurfaceResults":
      if (!next.results.tiltedCalcSurfacesByRoomId) next.results.tiltedCalcSurfacesByRoomId = {};
      if (deleted) delete next.results.tiltedCalcSurfacesByRoomId[id];
      else
        next.results.tiltedCalcSurfacesByRoomId[id] = value as NonNullable<
          ResultsV2["tiltedCalcSurfacesByRoomId"]
        >[string];
      if (
        next.results.tiltedCalcSurfacesByRoomId &&
        Object.keys(next.results.tiltedCalcSurfacesByRoomId).length === 0
      ) {
        delete next.results.tiltedCalcSurfacesByRoomId;
      }
      return next;
    case "storeys":
      next.storeys = replace(next.storeys, (row) => row.id);
      return next;
    case "rooms":
      next.rooms = replace(next.rooms, (row) => row.id);
      return next;
    case "instances":
      next.instances = replace(next.instances, (row) => row.instanceId);
      return next;
    case "windows":
      next.windows = replace(next.windows, (row) => row.id);
      return next;
    case "doors":
      next.doors = replace(next.doors, (row) => row.id);
      return next;
    case "skylights":
      next.skylights = replace(next.skylights, (row) => row.id);
      return next;
    case "furniture":
      next.furniture = replace(next.furniture, (row) => row.id);
      return next;
    case "displayModels":
      next.displayModels = replace(next.displayModels ?? [], (row) => row.id);
      return next;
    case "reportImages":
      next.reportImages = replace(next.reportImages ?? [], (row) => row.id);
      return next;
    case "taskAreas":
      next.taskAreas = replace(next.taskAreas, (row) => row.id);
      return next;
    case "outdoorAreas":
      next.outdoorAreas = replace(next.outdoorAreas, (row) => row.id);
      return next;
    case "roads":
      next.roads = replace(next.roads, (row) => row.id);
      return next;
    case "escapeRoutes":
      next.escapeRoutes = replace(next.escapeRoutes, (row) => row.id);
      return next;
    case "antiPanicAreas":
      next.antiPanicAreas = replace(next.antiPanicAreas, (row) => row.id);
      return next;
    case "sportsAreas":
      next.sportsAreas = replace(next.sportsAreas ?? [], (row) => row.id);
      return next;
    case "lightingSensors":
      next.lightingSensors = replace(next.lightingSensors ?? [], (row) => row.id);
      return next;
    case "lightingScenes":
      next.lightingScenes = replace(next.lightingScenes ?? [], (row) => row.id);
      return next;
    case "obtrusiveObservers":
      next.obtrusiveObservers = replace(next.obtrusiveObservers ?? [], (row) => row.id);
      return next;
    case "calcSurfaces":
      next.calcSurfaces = replace(next.calcSurfaces, (row) => row.id);
      return next;
    case "verticalCalcSurfaces":
      next.verticalCalcSurfaces = replace(next.verticalCalcSurfaces, (row) => row.id);
      return next;
    case "tiltedCalcSurfaces":
      next.tiltedCalcSurfaces = replace(next.tiltedCalcSurfaces, (row) => row.id);
      return next;
    case "underlays":
      next.underlays = replace(next.underlays, (row) => row.id);
      return next;
    case "fixtureCodeMap":
      next.fixtureCodeMap = replace(next.fixtureCodeMap, (row) => row.id);
      return next;
    case "rcpProposals":
      next.rcpProposals = replace(next.rcpProposals, (row) => row.id);
      return next;
    case "assets":
      next.assets = replace(next.assets, (row) => row.id);
      return next;
    default:
      return next;
  }
}

export function officialApplyOverlapResolution(
  doc: OfficialSyncDocument,
  overlaps: OfficialSyncOverlap[],
  overlap: OfficialSyncOverlap,
  value: unknown
): { doc: OfficialSyncDocument; overlaps: OfficialSyncOverlap[] } {
  const nextDoc = officialPutSyncValue(doc, overlap.collection, overlap.id, value);
  const nextOverlaps = officialPruneResolvedOverlaps(
    nextDoc,
    overlaps.filter((row) => !(row.collection === overlap.collection && row.id === overlap.id))
  );
  return { doc: nextDoc, overlaps: nextOverlaps };
}

export function officialSyncCollectionLabel(collection: OfficialSyncCollection): string {
  const labels: Record<OfficialSyncCollection, string> = {
    storeys: "Storey / 樓層",
    rooms: "Room / 房間",
    instances: "Fixture / 燈具",
    windows: "Window / 窗",
    doors: "Door / 門",
    skylights: "Skylight / 天窗",
    furniture: "Furniture / 家具",
    displayModels: "Imported 3D model / 匯入的 3D 模型",
    reportImages: "Report image / 報告圖片",
    taskAreas: "Task area / 作業區",
    outdoorAreas: "Outdoor area / 室外區域",
    outdoorAreaResults: "Outdoor area results / 室外區域結果",
    roads: "Road / 道路",
    roadResults: "Road results / 道路結果",
    escapeRoutes: "Escape route / 逃生路線",
    antiPanicAreas: "Anti-panic area / 防恐慌區域",
    antiPanicAreaResults: "Anti-panic area results / 防恐慌區域結果",
    sportsAreas: "Sports area / 運動場區",
    sportsAreaResults: "Sports area results / 運動場區結果",
    lightingSensors: "Lighting sensor / 照明感測點",
    lightingScenes: "Lighting scene / 照明情境",
    obtrusiveObservers: "Obtrusive-light observer / 干擾光觀察點",
    obtrusiveObserverResults: "Obtrusive-light observer results / 干擾光觀察點結果",
    escapeRouteResults: "Escape route results / 逃生路線結果",
    calcSurfaces: "Calculation surface / 計算面",
    verticalCalcSurfaces: "Vertical calculation surface / 垂直計算面",
    tiltedCalcSurfaces: "Tilted calculation surface / 傾斜計算面",
    tiltedCalcSurfaceResults: "Tilted calculation surface results / 傾斜計算面結果",
    underlays: "Plan / 圖則",
    fixtureCodeMap: "Fixture code map / 燈具代碼對照",
    rcpProposals: "Plan detection / 圖則偵測",
    results: "Calculation results / 計算結果",
    wallResults: "Wall results / 牆面結果",
    taskAreaResults: "Task area results / 作業區結果",
    calcSurfaceResults: "Calculation surface results / 計算面結果",
    verticalCalcSurfaceResults: "Vertical calculation surface results / 垂直計算面結果",
    name: "Project name / 專案名稱",
    fixtureLibraryIds: "Fixture library / 燈具庫",
    uiPersist: "Project setting / 專案設定",
    assets: "Asset / 資產",
  };
  return labels[collection];
}

export function officialSyncOverlapSubject(overlap: OfficialSyncOverlap): string {
  const source = officialIsSyncDeleted(overlap.current) ? overlap.incoming : overlap.current;
  if (source && typeof source === "object" && "name" in source && typeof (source as { name: unknown }).name === "string") {
    const objectName = (source as { name: string }).name.trim();
    if (objectName) return `${officialSyncCollectionLabel(overlap.collection)} · ${objectName}`;
  }
  if (overlap.collection === "name") {
    return officialSyncCollectionLabel("name");
  }
  return `${officialSyncCollectionLabel(overlap.collection)} · ${overlap.id}`;
}

export const OFFICIAL_SYNC_SAVE_BLOCKED_EN =
  "Resolve overlapping edits before saving. Save will not pick a side for you.";
export const OFFICIAL_SYNC_SAVE_BLOCKED_ZH = "請先解決重疊的編輯再儲存。儲存不會代你選擇其中一方。";
export const OFFICIAL_SYNC_SAVE_BLOCKED = `${OFFICIAL_SYNC_SAVE_BLOCKED_EN} / ${OFFICIAL_SYNC_SAVE_BLOCKED_ZH}`;

export const OFFICIAL_SYNC_LAST_EDITOR_LEAVE_EN =
  "You are the last person editing this project. The live shared work has not been saved to the project file. If you leave without saving, that live work will be lost.";
export const OFFICIAL_SYNC_LAST_EDITOR_LEAVE_ZH =
  "你是最後一位正在編輯此專案的人。即時共用的工作尚未儲存到專案檔。若不儲存就離開，這些即時工作將會消失。";
