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
    skylights: restored.skylights ?? [],
    furniture: restored.furniture ?? [],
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

export const OFFICIAL_VERSION_COMPARE_POS_EPS_M = 1e-4;
export const OFFICIAL_VERSION_COMPARE_ROT_EPS_DEG = 1e-3;
export const OFFICIAL_VERSION_COMPARE_LUX_EPS = 0.05;
export const OFFICIAL_VERSION_COMPARE_UO_EPS = 1e-4;

export type OfficialVersionCompareFixture = {
  instanceId: string;
  luminaireId: string;
  name: string;
  roomId: string | null;
  storeyId: string;
  position: { x: number; y: number; z: number };
  rotationDeg: number;
};

export type OfficialVersionCompareRoom = {
  id: string;
  name: string;
  storeyId: string;
};

export type OfficialVersionCompareRoomResult = {
  roomId: string;
  roomName: string;
  eave: number;
  emin: number;
  emax: number;
  uo: number;
};

/** Structured read-only payload for comparing two saved versions. */
export type OfficialVersionComparePayload = {
  name: string;
  roomCount: number;
  instanceCount: number;
  roomIds: string[];
  instanceIds: string[];
  resultRoomIds: string[];
  rooms: OfficialVersionCompareRoom[];
  fixtures: OfficialVersionCompareFixture[];
  roomResults: OfficialVersionCompareRoomResult[];
  hasResults: boolean;
  sceneJson: string;
  resultsJson: string;
};

export type OfficialVersionFixtureChange = {
  instanceId: string;
  left: OfficialVersionCompareFixture;
  right: OfficialVersionCompareFixture;
  fields: Array<"luminaireId" | "name" | "roomId" | "storeyId" | "position" | "rotationDeg">;
};

export type OfficialVersionIlluminanceRoomDiff = {
  roomId: string;
  roomName: string;
  status: "both_changed" | "both_unchanged" | "left_only" | "right_only";
  left: OfficialVersionCompareRoomResult | null;
  right: OfficialVersionCompareRoomResult | null;
  deltas: { eave: number; emin: number; emax: number; uo: number } | null;
};

export type OfficialVersionComparison = {
  projectName: { left: string; right: string; changed: boolean };
  fixtures: {
    added: OfficialVersionCompareFixture[];
    removed: OfficialVersionCompareFixture[];
    changed: OfficialVersionFixtureChange[];
    unchangedCount: number;
  };
  illuminance: {
    availability: "both" | "neither" | "left_only" | "right_only";
    rooms: OfficialVersionIlluminanceRoomDiff[];
  };
};

function nearlyEqual(a: number, b: number, eps: number): boolean {
  return Math.abs(a - b) <= eps;
}

function fixtureFieldsDiffer(
  left: OfficialVersionCompareFixture,
  right: OfficialVersionCompareFixture
): OfficialVersionFixtureChange["fields"] {
  const fields: OfficialVersionFixtureChange["fields"] = [];
  if (left.luminaireId !== right.luminaireId) fields.push("luminaireId");
  if (left.name !== right.name) fields.push("name");
  if ((left.roomId ?? null) !== (right.roomId ?? null)) fields.push("roomId");
  if (left.storeyId !== right.storeyId) fields.push("storeyId");
  if (
    !nearlyEqual(left.position.x, right.position.x, OFFICIAL_VERSION_COMPARE_POS_EPS_M) ||
    !nearlyEqual(left.position.y, right.position.y, OFFICIAL_VERSION_COMPARE_POS_EPS_M) ||
    !nearlyEqual(left.position.z, right.position.z, OFFICIAL_VERSION_COMPARE_POS_EPS_M)
  ) {
    fields.push("position");
  }
  if (!nearlyEqual(left.rotationDeg, right.rotationDeg, OFFICIAL_VERSION_COMPARE_ROT_EPS_DEG)) {
    fields.push("rotationDeg");
  }
  return fields;
}

/**
 * Stable structured payload for version compare (fixture / illuminance diffs).
 * Built from the same persistable scene used for history rows.
 */
export function officialVersionComparePayload(snapshot: {
  name: string;
  scene: ProjectSceneV2;
  results: ResultsV2;
}): OfficialVersionComparePayload {
  const scene = officialVersionPersistableScene(snapshot.scene);
  const results = snapshot.results ?? { version: 2 as const, byRoomId: {} };
  const rooms: OfficialVersionCompareRoom[] = (scene.rooms ?? []).map((room) => ({
    id: room.id,
    name: room.name,
    storeyId: room.storeyId,
  }));
  rooms.sort((a, b) => a.id.localeCompare(b.id));
  const roomNameById = new Map(rooms.map((room) => [room.id, room.name] as const));
  const fixtures: OfficialVersionCompareFixture[] = (scene.instances ?? [])
    .map((inst) => ({
      instanceId: inst.instanceId,
      luminaireId: inst.luminaireId,
      name: inst.name,
      roomId: inst.roomId ?? null,
      storeyId: inst.storeyId,
      position: {
        x: inst.position.x,
        y: inst.position.y,
        z: inst.position.z,
      },
      rotationDeg: inst.rotationDeg,
    }))
    .sort((a, b) => a.instanceId.localeCompare(b.instanceId));
  const roomResults: OfficialVersionCompareRoomResult[] = [];
  for (const roomId of Object.keys(results.byRoomId ?? {}).sort()) {
    const calc = results.byRoomId[roomId];
    const summary = calc?.summary;
    if (!summary) continue;
    if (
      ![summary.eave, summary.emin, summary.emax, summary.uo].every((value) =>
        Number.isFinite(value)
      )
    ) {
      continue;
    }
    roomResults.push({
      roomId,
      roomName: roomNameById.get(roomId) ?? roomId,
      eave: summary.eave,
      emin: summary.emin,
      emax: summary.emax,
      uo: summary.uo,
    });
  }
  return {
    name: snapshot.name,
    roomCount: rooms.length,
    instanceCount: fixtures.length,
    roomIds: rooms.map((room) => room.id),
    instanceIds: fixtures.map((fixture) => fixture.instanceId),
    resultRoomIds: roomResults.map((row) => row.roomId),
    rooms,
    fixtures,
    roomResults,
    hasResults: roomResults.length > 0,
    sceneJson: JSON.stringify(scene),
    resultsJson: JSON.stringify(results),
  };
}

/** Diff two compare payloads. Left → right: added = only in right, removed = only in left. */
export function officialCompareVersionPayloads(
  left: OfficialVersionComparePayload,
  right: OfficialVersionComparePayload
): OfficialVersionComparison {
  const leftFixtures = new Map(left.fixtures.map((fixture) => [fixture.instanceId, fixture] as const));
  const rightFixtures = new Map(right.fixtures.map((fixture) => [fixture.instanceId, fixture] as const));
  const added: OfficialVersionCompareFixture[] = [];
  const removed: OfficialVersionCompareFixture[] = [];
  const changed: OfficialVersionFixtureChange[] = [];
  let unchangedCount = 0;

  for (const [id, fixture] of rightFixtures) {
    const prev = leftFixtures.get(id);
    if (!prev) {
      added.push(fixture);
      continue;
    }
    const fields = fixtureFieldsDiffer(prev, fixture);
    if (fields.length) changed.push({ instanceId: id, left: prev, right: fixture, fields });
    else unchangedCount += 1;
  }
  for (const [id, fixture] of leftFixtures) {
    if (!rightFixtures.has(id)) removed.push(fixture);
  }

  const availability: OfficialVersionComparison["illuminance"]["availability"] = left.hasResults
    ? right.hasResults
      ? "both"
      : "left_only"
    : right.hasResults
      ? "right_only"
      : "neither";

  const leftResults = new Map(left.roomResults.map((row) => [row.roomId, row] as const));
  const rightResults = new Map(right.roomResults.map((row) => [row.roomId, row] as const));
  const roomIds = new Set([...leftResults.keys(), ...rightResults.keys()]);
  const roomNameById = new Map<string, string>();
  for (const room of [...left.rooms, ...right.rooms]) roomNameById.set(room.id, room.name);
  for (const row of [...left.roomResults, ...right.roomResults]) {
    roomNameById.set(row.roomId, row.roomName);
  }

  const rooms: OfficialVersionIlluminanceRoomDiff[] = [];
  for (const roomId of [...roomIds].sort()) {
    const leftRow = leftResults.get(roomId) ?? null;
    const rightRow = rightResults.get(roomId) ?? null;
    if (leftRow && rightRow) {
      const deltas = {
        eave: rightRow.eave - leftRow.eave,
        emin: rightRow.emin - leftRow.emin,
        emax: rightRow.emax - leftRow.emax,
        uo: rightRow.uo - leftRow.uo,
      };
      const changedLux =
        !nearlyEqual(deltas.eave, 0, OFFICIAL_VERSION_COMPARE_LUX_EPS) ||
        !nearlyEqual(deltas.emin, 0, OFFICIAL_VERSION_COMPARE_LUX_EPS) ||
        !nearlyEqual(deltas.emax, 0, OFFICIAL_VERSION_COMPARE_LUX_EPS) ||
        !nearlyEqual(deltas.uo, 0, OFFICIAL_VERSION_COMPARE_UO_EPS);
      rooms.push({
        roomId,
        roomName: rightRow.roomName || leftRow.roomName || roomNameById.get(roomId) || roomId,
        status: changedLux ? "both_changed" : "both_unchanged",
        left: leftRow,
        right: rightRow,
        deltas: changedLux ? deltas : { eave: 0, emin: 0, emax: 0, uo: 0 },
      });
    } else if (leftRow) {
      rooms.push({
        roomId,
        roomName: leftRow.roomName || roomNameById.get(roomId) || roomId,
        status: "left_only",
        left: leftRow,
        right: null,
        deltas: null,
      });
    } else if (rightRow) {
      rooms.push({
        roomId,
        roomName: rightRow.roomName || roomNameById.get(roomId) || roomId,
        status: "right_only",
        left: null,
        right: rightRow,
        deltas: null,
      });
    }
  }

  return {
    projectName: {
      left: left.name,
      right: right.name,
      changed: left.name !== right.name,
    },
    fixtures: { added, removed, changed, unchangedCount },
    illuminance: { availability, rooms },
  };
}

export function officialFormatVersionCompareLux(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${value.toFixed(0)} lx`;
}

export function officialFormatVersionCompareUo(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return value.toFixed(2);
}

export function officialFormatVersionCompareDeltaLux(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const rounded = Math.round(value);
  if (rounded === 0) return "0 lx";
  return `${rounded > 0 ? "+" : ""}${rounded} lx`;
}

export function officialFormatVersionCompareDeltaUo(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  if (Math.abs(value) < OFFICIAL_VERSION_COMPARE_UO_EPS) return "0.00";
  return `${value > 0 ? "+" : ""}${value.toFixed(2)}`;
}

export function officialVersionCompareOptionLabel(row: {
  versionNumber: number;
  label: string | null;
}): string {
  return row.label ? `v${row.versionNumber} · ${row.label}` : `v${row.versionNumber}`;
}

/** View-only / embed surfaces must not expose version history chrome. */
export function officialVersionHistoryAllowedInEditor(args: {
  readOnly?: boolean;
  holdServerPersist?: boolean;
}): boolean {
  return !args.readOnly && !args.holdServerPersist;
}
