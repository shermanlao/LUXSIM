/** Official live scene sync: persistable project data only. Not save/conflict resolution. */

import type {
  FixtureCodeMapRule,
  FixtureInstance,
  OfficialDoor,
  OfficialWindow,
  ProjectSceneV2,
  RcpDetectionProposal,
  ResultsV2,
  RoomV2,
  Storey,
  Underlay,
  WallSurfaceResult,
} from "@luxsim/project-io";
import { persistableScene } from "@/lib/project-autosave";
import type { OfficialEditorAssetRow } from "@/lib/official-project-editor-state";

export const OFFICIAL_SYNC_THROTTLE_MS = 300;
export const OFFICIAL_SYNC_SSE_GRACE_MS = 8_000;

export const OFFICIAL_SYNC_COLLECTIONS = [
  "storeys",
  "rooms",
  "instances",
  "windows",
  "doors",
  "underlays",
  "fixtureCodeMap",
  "rcpProposals",
  "results",
  "wallResults",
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
  falseColorScale?: ProjectSceneV2["ui"]["falseColorScale"];
  falseColorScaleTemplateId?: ProjectSceneV2["ui"]["falseColorScaleTemplateId"];
};

export type OfficialSyncUnderlay = Omit<Underlay, "dxfEntities">;

export type OfficialSyncDocument = {
  name: string;
  storeys: Storey[];
  rooms: RoomV2[];
  instances: FixtureInstance[];
  windows: OfficialWindow[];
  doors: OfficialDoor[];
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
  incomingUserId: string;
  incomingLabel: string;
};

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
  const text = officialSyncCanonical(value);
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
    instances: doc.instances,
    windows: doc.windows,
    doors: doc.doors,
    underlays: doc.underlays.map((underlay) => {
      const dxfEntities = dxfById.get(underlay.id);
      return dxfEntities !== undefined ? { ...underlay, dxfEntities } : underlay;
    }),
    fixtureLibraryIds: doc.fixtureLibraryIds,
    fixtureCodeMap: doc.fixtureCodeMap,
    rcpProposals: doc.rcpProposals,
    ui: {
      ...local.ui,
      ...doc.uiPersist,
    },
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

  const doc: OfficialSyncDocument = {
    name,
    storeys: mergeList("storeys", (row: Storey) => row.id, "storeys"),
    rooms: mergeList("rooms", (row: RoomV2) => row.id, "rooms"),
    instances: mergeList("instances", (row: FixtureInstance) => row.instanceId, "instances"),
    windows: mergeList("windows", (row: OfficialWindow) => row.id, "windows"),
    doors: mergeList("doors", (row: OfficialDoor) => row.id, "doors"),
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
    },
    uiPersist,
  };
  if (!wallRows.length && !args.current.results.wallsByRoomId && !args.incoming.results.wallsByRoomId) {
    delete doc.results.wallsByRoomId;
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
    base: args.base,
    current: args.local,
    incoming: args.remote,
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

/** Hook for the following save/conflict increment. Intentionally does not resolve overlaps. */
export type OfficialSyncConflictHook = {
  overlaps: OfficialSyncOverlap[];
  document: OfficialSyncDocument;
};

export const OFFICIAL_SYNC_CONFLICT_HOOK = "official-save-conflict-next";
