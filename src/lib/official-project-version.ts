/**
 * Official project version history (durable snapshots on Save).
 * Not the open-project /revision ETag cache, and not session undo/redo.
 * Live co-edit sync must not create versions.
 */

import { normalizeResults, normalizeScene, type ProjectSceneV2, type ResultsV2 } from "@luxsim/project-io";
import { officialPresenceLabel } from "@/lib/official-presence";
import { persistableScene } from "@/lib/project-autosave";
import { officialStripUnderlayEntities } from "@/lib/official-scene-sync";

export const OFFICIAL_VERSION_LABEL_MAX = 80;
export const OFFICIAL_VERSION_TIME_ZONE = "Asia/Hong_Kong";

export type OfficialVersionSavedBy = {
  userId: string | null;
  name: string | null;
  email: string | null;
  label: string;
  usedEmailFallback: boolean;
};

export type OfficialVersionListItem = {
  id: string;
  versionNumber: number;
  label: string | null;
  name: string;
  createdAt: string;
  savedBy: OfficialVersionSavedBy;
};

export type OfficialVersionSnapshot = {
  id: string;
  versionNumber: number;
  label: string | null;
  name: string;
  scene: ProjectSceneV2;
  results: ResultsV2;
  createdAt: string;
  savedBy: OfficialVersionSavedBy;
};

/** Optional short label on a saved version. Empty becomes null. */
export function normalizeOfficialVersionLabel(value: unknown): string | null {
  if (value == null) return null;
  if (typeof value !== "string") return null;
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (!trimmed) return null;
  return trimmed.slice(0, OFFICIAL_VERSION_LABEL_MAX);
}

/**
 * Persistable scene for a history row: same as official Save UI cleanup,
 * with dense CAD dxfEntities omitted (assets remain the CAD source; restore
 * reattaches this editor's local entities like live sync).
 */
export function officialVersionPersistableScene(scene: ProjectSceneV2): ProjectSceneV2 {
  const persistable = persistableScene(scene);
  return {
    ...persistable,
    underlays: (persistable.underlays ?? []).map((underlay) =>
      officialStripUnderlayEntities(underlay)
    ),
  };
}

export function officialVersionSceneJson(scene: ProjectSceneV2): string {
  return JSON.stringify(officialVersionPersistableScene(scene));
}

export function officialVersionResultsJson(results: ResultsV2 | null | undefined): string {
  return JSON.stringify(results ?? { version: 2 as const, byRoomId: {} });
}

/** True when the next saved snapshot differs from the previous history row. */
export function officialVersionContentChanged(args: {
  nextName: string;
  nextSceneJson: string;
  nextResultsJson: string;
  previous: { name: string; sceneJson: string; resultsJson: string | null } | null | undefined;
}): boolean {
  if (!args.previous) return true;
  const prevResults = args.previous.resultsJson ?? JSON.stringify({ version: 2, byRoomId: {} });
  return (
    args.nextName !== args.previous.name ||
    args.nextSceneJson !== args.previous.sceneJson ||
    args.nextResultsJson !== prevResults
  );
}

export function officialVersionSavedByFrom(person: {
  id?: string | null;
  name?: string | null;
  email?: string | null;
} | null | undefined): OfficialVersionSavedBy {
  if (!person || (!person.email && !person.name && !person.id)) {
    return {
      userId: null,
      name: null,
      email: null,
      label: "",
      usedEmailFallback: false,
    };
  }
  const email = typeof person.email === "string" ? person.email.trim() : "";
  const named = officialPresenceLabel({ name: person.name, email: email || "—" });
  return {
    userId: person.id ?? null,
    name: typeof person.name === "string" && person.name.trim() ? person.name.trim() : null,
    email: email || null,
    label: email ? named.label : named.label === "—" ? "" : named.label,
    usedEmailFallback: email ? named.usedEmailFallback : false,
  };
}

export function officialFormatVersionSavedAt(
  createdAt: string | Date,
  lang: "en" | "zh" = "en"
): string {
  const date = createdAt instanceof Date ? createdAt : new Date(createdAt);
  if (!Number.isFinite(date.getTime())) return "";
  return new Intl.DateTimeFormat(lang === "zh" ? "zh-Hant-HK" : "en-HK", {
    timeZone: OFFICIAL_VERSION_TIME_ZONE,
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function officialVersionListItemFrom(row: {
  id: string;
  versionNumber: number;
  label: string | null;
  name: string;
  createdAt: Date | string;
  savedBy?: { id: string; name: string | null; email: string } | null;
}): OfficialVersionListItem {
  const createdAt =
    row.createdAt instanceof Date ? row.createdAt.toISOString() : new Date(row.createdAt).toISOString();
  return {
    id: row.id,
    versionNumber: row.versionNumber,
    label: row.label,
    name: row.name,
    createdAt,
    savedBy: officialVersionSavedByFrom(row.savedBy ?? null),
  };
}

export function parseOfficialVersionSnapshot(row: {
  id: string;
  versionNumber: number;
  label: string | null;
  name: string;
  sceneJson: string;
  resultsJson: string | null;
  createdAt: Date | string;
  savedBy?: { id: string; name: string | null; email: string } | null;
}): OfficialVersionSnapshot {
  const scene = normalizeScene(JSON.parse(row.sceneJson));
  const results = normalizeResults(
    row.resultsJson ? JSON.parse(row.resultsJson) : null,
    scene
  );
  const createdAt =
    row.createdAt instanceof Date ? row.createdAt.toISOString() : new Date(row.createdAt).toISOString();
  return {
    id: row.id,
    versionNumber: row.versionNumber,
    label: row.label,
    name: row.name,
    scene: officialVersionPersistableScene(scene),
    results,
    createdAt,
    savedBy: officialVersionSavedByFrom(row.savedBy ?? null),
  };
}

/**
 * Load a history snapshot into this editor: keep local view/tool/camera and
 * local CAD dxfEntities (same idea as live sync apply).
 */
export function officialApplyVersionSceneToEditor(
  local: ProjectSceneV2,
  versionScene: ProjectSceneV2
): ProjectSceneV2 {
  const dxfById = new Map(
    (local.underlays ?? []).map((underlay) => [underlay.id, underlay.dxfEntities] as const)
  );
  const restored = officialVersionPersistableScene(versionScene);
  return {
    ...local,
    version: 2,
    storeys: restored.storeys,
    rooms: restored.rooms,
    instances: restored.instances,
    windows: restored.windows ?? [],
    doors: restored.doors ?? [],
    underlays: (restored.underlays ?? []).map((underlay) => {
      const dxfEntities = dxfById.get(underlay.id);
      return dxfEntities !== undefined ? { ...underlay, dxfEntities } : underlay;
    }),
    fixtureLibraryIds: restored.fixtureLibraryIds,
    fixtureCodeMap: restored.fixtureCodeMap ?? [],
    rcpProposals: restored.rcpProposals ?? [],
    ui: {
      ...local.ui,
      lightingStandard: restored.ui?.lightingStandard ?? local.ui?.lightingStandard,
      isolineLevelsMode: restored.ui?.isolineLevelsMode ?? local.ui?.isolineLevelsMode,
      isolineLevels: restored.ui?.isolineLevels ?? local.ui?.isolineLevels,
      isolinePresets: restored.ui?.isolinePresets ?? local.ui?.isolinePresets,
      falseColorScale: restored.ui?.falseColorScale ?? local.ui?.falseColorScale,
      falseColorScaleTemplateId:
        restored.ui?.falseColorScaleTemplateId ?? local.ui?.falseColorScaleTemplateId,
    },
  };
}

/**
 * Stable payload hook for a later compare-two-versions increment
 * (fixture / illuminance diffs). Not a UI.
 */
export function officialVersionComparePayload(snapshot: {
  name: string;
  scene: ProjectSceneV2;
  results: ResultsV2;
}): {
  name: string;
  roomCount: number;
  instanceCount: number;
  roomIds: string[];
  instanceIds: string[];
  resultRoomIds: string[];
  sceneJson: string;
  resultsJson: string;
} {
  const scene = officialVersionPersistableScene(snapshot.scene);
  const results = snapshot.results ?? { version: 2 as const, byRoomId: {} };
  return {
    name: snapshot.name,
    roomCount: scene.rooms?.length ?? 0,
    instanceCount: scene.instances?.length ?? 0,
    roomIds: (scene.rooms ?? []).map((room) => room.id).slice().sort(),
    instanceIds: (scene.instances ?? []).map((inst) => inst.instanceId).slice().sort(),
    resultRoomIds: Object.keys(results.byRoomId ?? {}).slice().sort(),
    sceneJson: JSON.stringify(scene),
    resultsJson: JSON.stringify(results),
  };
}

/** View-only / embed surfaces must not expose version history chrome. */
export function officialVersionHistoryAllowedInEditor(args: {
  readOnly?: boolean;
  holdServerPersist?: boolean;
}): boolean {
  return !args.readOnly && !args.holdServerPersist;
}
