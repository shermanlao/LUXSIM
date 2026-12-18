import {
  findRoomAt,
  officialAddFurnitureAt,
  officialAntiPanicAreasOf,
  officialCalcSurfacesOf,
  officialDoorsOf,
  officialEscapeRoutesOf,
  officialFurnitureKindOf,
  officialFurnitureOf,
  officialDisplayModelsOf,
  officialPlaceDisplayModelAt,
  officialUpdateDisplayModel,
  officialValidDisplayModelMesh,
  officialDisplayModelUnitOf,
  officialDisplayModelUpAxisOf,
  officialNormalizeDisplayModelRotationDeg,
  officialLightingSensorsForRoom,
  officialSkylightsOf,
  officialTaskAreasOf,
  officialTiltedCalcSurfacesOf,
  officialVerticalCalcSurfacesOf,
  officialWindowsOf,
  validateStretchedRoomPolygon,
  type FixtureInstance,
  type OfficialAntiPanicArea,
  type OfficialCalcSurface,
  type OfficialDoor,
  type OfficialEscapeRoute,
  type OfficialFurniture,
  type OfficialFurnitureKind,
  type OfficialDisplayModel,
  type OfficialLightingSensor,
  type OfficialSkylight,
  type OfficialTaskArea,
  type OfficialTiltedCalcSurface,
  type OfficialUgrUserObserver,
  type OfficialVerticalCalcSurface,
  type OfficialWindow,
  type ProjectSceneV2,
  type ResultsV2,
  type RoomV2,
  type Vec2,
} from "@luxsim/project-io";
import { clearResultsForRooms, newInstanceId } from "@/lib/write-instances";
import { normalizeRotationDeg } from "@/lib/fixture-rotation";
import { prefixedId } from "@/lib/random-id";

export const CROSS_PROJECT_CLIPBOARD_KEY = "luxsim.crossProjectClipboard.v1";

export type CrossProjectFixtureClip = {
  luminaireId: string;
  name: string;
  position: { x: number; y: number; z: number };
  rotationDeg: number;
  emergencyMode?: FixtureInstance["emergencyMode"];
  emergencyFluxFactor?: number;
  aimTiltDeg?: number;
  controlRole?: FixtureInstance["controlRole"];
};

export type CrossProjectFurnitureClip = {
  name: string;
  kind: OfficialFurnitureKind;
  center: { x: number; y: number };
  widthM: number;
  depthM: number;
  heightM: number;
  rotationDeg: number;
  reflectance: number;
};

/** Display-only imported 3D model. The mesh travels with the clip; display only, not calculated. */
export type CrossProjectDisplayModelClip = {
  name: string;
  fileName: string;
  center: { x: number; y: number };
  baseHeightM: number;
  rotationDeg: number;
  scale: number;
  upAxis: OfficialDisplayModel["upAxis"];
  unit: OfficialDisplayModel["unit"];
  mesh: OfficialDisplayModel["mesh"];
};

export type CrossProjectRoomClip = {
  name: string;
  polygon: Vec2[];
  heightM: number;
  workplaneHeightM: number;
  reflectance: RoomV2["reflectance"];
  calc: RoomV2["calc"];
  energy?: RoomV2["energy"];
  fixtures: CrossProjectFixtureClip[];
  furniture: CrossProjectFurnitureClip[];
  displayModels?: CrossProjectDisplayModelClip[];
  windows: OfficialWindow[];
  doors: OfficialDoor[];
  skylights: OfficialSkylight[];
  taskAreas: OfficialTaskArea[];
  calcSurfaces: OfficialCalcSurface[];
  verticalCalcSurfaces: OfficialVerticalCalcSurface[];
  tiltedCalcSurfaces: OfficialTiltedCalcSurface[];
  escapeRoutes: OfficialEscapeRoute[];
  antiPanicAreas: OfficialAntiPanicArea[];
  lightingSensors: OfficialLightingSensor[];
};

export type CrossProjectClipboard = {
  version: 1 | 2;
  kind: "luxsim-cross-project-objects";
  fixtures: CrossProjectFixtureClip[];
  furniture: CrossProjectFurnitureClip[];
  rooms: CrossProjectRoomClip[];
  displayModels?: CrossProjectDisplayModelClip[];
};

export function emptyCrossProjectClipboard(): CrossProjectClipboard {
  return {
    version: 2,
    kind: "luxsim-cross-project-objects",
    fixtures: [],
    furniture: [],
    rooms: [],
    displayModels: [],
  };
}

export function crossProjectClipboardCount(clip: CrossProjectClipboard | null): number {
  if (!clip) return 0;
  return (
    clip.fixtures.length +
    clip.furniture.length +
    clip.rooms.length +
    (clip.displayModels?.length ?? 0)
  );
}

export function displayModelToCrossProjectClip(m: OfficialDisplayModel): CrossProjectDisplayModelClip {
  return {
    name: m.name,
    fileName: m.fileName,
    center: { ...m.center },
    baseHeightM: m.baseHeightM,
    rotationDeg: m.rotationDeg,
    scale: m.scale,
    upAxis: m.upAxis,
    unit: m.unit,
    mesh: { positions: m.mesh.positions.slice(), indices: m.mesh.indices.slice() },
  };
}

function parseDisplayModelClip(row: unknown): CrossProjectDisplayModelClip | null {
  if (!row || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  const mesh = officialValidDisplayModelMesh(r.mesh);
  if (!mesh) return null;
  const c = r.center as Record<string, unknown> | undefined;
  const cx = asFiniteNumber(c?.x);
  const cy = asFiniteNumber(c?.y);
  if (cx == null || cy == null) return null;
  const base = asFiniteNumber(r.baseHeightM);
  const scale = asFiniteNumber(r.scale);
  return {
    name: typeof r.name === "string" ? r.name : "",
    fileName: typeof r.fileName === "string" ? r.fileName : "",
    center: { x: cx, y: cy },
    baseHeightM: base != null && base >= 0 ? base : 0,
    rotationDeg: officialNormalizeDisplayModelRotationDeg(r.rotationDeg),
    scale: scale != null && scale > 0 ? scale : 1,
    upAxis: officialDisplayModelUpAxisOf(r.upAxis),
    unit: officialDisplayModelUnitOf(r.unit),
    mesh,
  };
}

function asFiniteNumber(v: unknown): number | null {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

function cloneVec2(p: Vec2): Vec2 {
  return { x: p.x, y: p.y };
}

function parseFixtureClip(row: unknown): CrossProjectFixtureClip | null {
  if (!row || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  if (typeof r.luminaireId !== "string" || !r.luminaireId) return null;
  if (typeof r.name !== "string") return null;
  const pos = r.position as Record<string, unknown> | undefined;
  const x = asFiniteNumber(pos?.x);
  const y = asFiniteNumber(pos?.y);
  const z = asFiniteNumber(pos?.z);
  if (x == null || y == null || z == null) return null;
  const rotationDeg = asFiniteNumber(r.rotationDeg) ?? 0;
  const clip: CrossProjectFixtureClip = {
    luminaireId: r.luminaireId,
    name: r.name,
    position: { x, y, z },
    rotationDeg: normalizeRotationDeg(rotationDeg),
  };
  if (r.emergencyMode === "normal" || r.emergencyMode === "emergency" || r.emergencyMode === "both") {
    clip.emergencyMode = r.emergencyMode;
  }
  const eff = asFiniteNumber(r.emergencyFluxFactor);
  if (eff != null) clip.emergencyFluxFactor = eff;
  const tilt = asFiniteNumber(r.aimTiltDeg);
  if (tilt != null) clip.aimTiltDeg = tilt;
  if (
    r.controlRole === "normal" ||
    r.controlRole === "daylightControlled" ||
    r.controlRole === "alwaysOn" ||
    r.controlRole === "alwaysOff"
  ) {
    clip.controlRole = r.controlRole;
  }
  return clip;
}

function parseFurnitureClip(row: unknown): CrossProjectFurnitureClip | null {
  if (!row || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  if (typeof r.name !== "string") return null;
  const center = r.center as Record<string, unknown> | undefined;
  const cx = asFiniteNumber(center?.x);
  const cy = asFiniteNumber(center?.y);
  const widthM = asFiniteNumber(r.widthM);
  const depthM = asFiniteNumber(r.depthM);
  const heightM = asFiniteNumber(r.heightM);
  if (cx == null || cy == null || widthM == null || depthM == null || heightM == null) return null;
  return {
    name: r.name,
    kind: officialFurnitureKindOf(r.kind),
    center: { x: cx, y: cy },
    widthM,
    depthM,
    heightM,
    rotationDeg: asFiniteNumber(r.rotationDeg) ?? 0,
    reflectance: asFiniteNumber(r.reflectance) ?? 0.5,
  };
}

function parsePolygon(raw: unknown): Vec2[] | null {
  if (!Array.isArray(raw) || raw.length < 3) return null;
  const out: Vec2[] = [];
  for (const p of raw) {
    if (!p || typeof p !== "object") return null;
    const x = asFiniteNumber((p as Record<string, unknown>).x);
    const y = asFiniteNumber((p as Record<string, unknown>).y);
    if (x == null || y == null) return null;
    out.push({ x, y });
  }
  return out;
}

function parseRoomClip(row: unknown): CrossProjectRoomClip | null {
  if (!row || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  if (typeof r.name !== "string") return null;
  const polygon = parsePolygon(r.polygon);
  if (!polygon) return null;
  const heightM = asFiniteNumber(r.heightM);
  const workplaneHeightM = asFiniteNumber(r.workplaneHeightM);
  if (heightM == null || workplaneHeightM == null) return null;
  const refl = r.reflectance as Record<string, unknown> | undefined;
  const floor = asFiniteNumber(refl?.floor);
  const ceiling = asFiniteNumber(refl?.ceiling);
  const walls = asFiniteNumber(refl?.walls);
  if (floor == null || ceiling == null || walls == null) return null;
  if (!r.calc || typeof r.calc !== "object") return null;
  const fixtures = (Array.isArray(r.fixtures) ? r.fixtures : [])
    .map(parseFixtureClip)
    .filter((x): x is CrossProjectFixtureClip => !!x);
  const furniture = (Array.isArray(r.furniture) ? r.furniture : [])
    .map(parseFurnitureClip)
    .filter((x): x is CrossProjectFurnitureClip => !!x);
  return {
    name: r.name,
    polygon,
    heightM,
    workplaneHeightM,
    reflectance: { floor, ceiling, walls },
    calc: structuredClone(r.calc) as RoomV2["calc"],
    ...(r.energy && typeof r.energy === "object"
      ? { energy: structuredClone(r.energy) as RoomV2["energy"] }
      : {}),
    fixtures,
    furniture,
    displayModels: (Array.isArray(r.displayModels) ? r.displayModels : [])
      .map(parseDisplayModelClip)
      .filter((x): x is CrossProjectDisplayModelClip => !!x),
    windows: Array.isArray(r.windows) ? (structuredClone(r.windows) as OfficialWindow[]) : [],
    doors: Array.isArray(r.doors) ? (structuredClone(r.doors) as OfficialDoor[]) : [],
    skylights: Array.isArray(r.skylights) ? (structuredClone(r.skylights) as OfficialSkylight[]) : [],
    taskAreas: Array.isArray(r.taskAreas) ? (structuredClone(r.taskAreas) as OfficialTaskArea[]) : [],
    calcSurfaces: Array.isArray(r.calcSurfaces)
      ? (structuredClone(r.calcSurfaces) as OfficialCalcSurface[])
      : [],
    verticalCalcSurfaces: Array.isArray(r.verticalCalcSurfaces)
      ? (structuredClone(r.verticalCalcSurfaces) as OfficialVerticalCalcSurface[])
      : [],
    tiltedCalcSurfaces: Array.isArray(r.tiltedCalcSurfaces)
      ? (structuredClone(r.tiltedCalcSurfaces) as OfficialTiltedCalcSurface[])
      : [],
    escapeRoutes: Array.isArray(r.escapeRoutes)
      ? (structuredClone(r.escapeRoutes) as OfficialEscapeRoute[])
      : [],
    antiPanicAreas: Array.isArray(r.antiPanicAreas)
      ? (structuredClone(r.antiPanicAreas) as OfficialAntiPanicArea[])
      : [],
    lightingSensors: Array.isArray(r.lightingSensors)
      ? (structuredClone(r.lightingSensors) as OfficialLightingSensor[])
      : [],
  };
}

export function parseCrossProjectClipboard(raw: unknown): CrossProjectClipboard | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if ((o.version !== 1 && o.version !== 2) || o.kind !== "luxsim-cross-project-objects") return null;
  const fixtures = (Array.isArray(o.fixtures) ? o.fixtures : [])
    .map(parseFixtureClip)
    .filter((x): x is CrossProjectFixtureClip => !!x);
  const furniture = (Array.isArray(o.furniture) ? o.furniture : [])
    .map(parseFurnitureClip)
    .filter((x): x is CrossProjectFurnitureClip => !!x);
  const rooms = (Array.isArray(o.rooms) ? o.rooms : [])
    .map(parseRoomClip)
    .filter((x): x is CrossProjectRoomClip => !!x);
  const displayModels = (Array.isArray(o.displayModels) ? o.displayModels : [])
    .map(parseDisplayModelClip)
    .filter((x): x is CrossProjectDisplayModelClip => !!x);
  if (!fixtures.length && !furniture.length && !rooms.length && !displayModels.length) return null;
  return {
    version: o.version === 2 ? 2 : 1,
    kind: "luxsim-cross-project-objects",
    fixtures,
    furniture,
    rooms,
    displayModels,
  };
}

export function loadCrossProjectClipboard(): CrossProjectClipboard | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CROSS_PROJECT_CLIPBOARD_KEY);
    if (!raw) return null;
    return parseCrossProjectClipboard(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveCrossProjectClipboard(clip: CrossProjectClipboard): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CROSS_PROJECT_CLIPBOARD_KEY, JSON.stringify(clip));
  } catch {
    // ignore quota / private mode
  }
}

export function fixtureToCrossProjectClip(inst: FixtureInstance): CrossProjectFixtureClip {
  const clip: CrossProjectFixtureClip = {
    luminaireId: inst.luminaireId,
    name: inst.name,
    position: { ...inst.position },
    rotationDeg: normalizeRotationDeg(inst.rotationDeg),
  };
  if (inst.emergencyMode && inst.emergencyMode !== "normal") {
    clip.emergencyMode = inst.emergencyMode;
  }
  if (typeof inst.emergencyFluxFactor === "number") {
    clip.emergencyFluxFactor = inst.emergencyFluxFactor;
  }
  if (typeof inst.aimTiltDeg === "number") {
    clip.aimTiltDeg = inst.aimTiltDeg;
  }
  if (inst.controlRole && inst.controlRole !== "normal") {
    clip.controlRole = inst.controlRole;
  }
  return clip;
}

export function furnitureToCrossProjectClip(f: OfficialFurniture): CrossProjectFurnitureClip {
  return {
    name: f.name,
    kind: f.kind,
    center: { ...f.center },
    widthM: f.widthM,
    depthM: f.depthM,
    heightM: f.heightM,
    rotationDeg: f.rotationDeg,
    reflectance: f.reflectance,
  };
}

export function roomToCrossProjectClip(scene: ProjectSceneV2, room: RoomV2): CrossProjectRoomClip {
  const roomId = room.id;
  const ugrObservers: OfficialUgrUserObserver[] = (room.calc.ugrUserObservers ?? []).map((o) => ({
    ...o,
    id: "", // remapped on paste
  }));
  const calc: RoomV2["calc"] = {
    ...room.calc,
    mfBreakdown: room.calc.mfBreakdown ? { ...room.calc.mfBreakdown } : undefined,
    ugrUserObservers: ugrObservers.length ? ugrObservers : undefined,
  };
  return {
    name: room.name,
    polygon: room.polygon.map(cloneVec2),
    heightM: room.heightM,
    workplaneHeightM: room.workplaneHeightM,
    reflectance: { ...room.reflectance },
    calc,
    ...(room.energy ? { energy: { ...room.energy } } : {}),
    fixtures: scene.instances
      .filter((i) => i.roomId === roomId)
      .map(fixtureToCrossProjectClip),
    furniture: officialFurnitureOf(scene)
      .filter((f) => f.roomId === roomId)
      .map(furnitureToCrossProjectClip),
    displayModels: officialDisplayModelsOf(scene)
      .filter((m) => m.roomId === roomId)
      .map(displayModelToCrossProjectClip),
    windows: officialWindowsOf(scene)
      .filter((w) => w.hostKind === "room" && w.hostId === roomId)
      .map((w) => ({ ...w })),
    doors: officialDoorsOf(scene)
      .filter((d) => d.hostKind === "room" && d.hostId === roomId)
      .map((d) => ({ ...d })),
    skylights: officialSkylightsOf(scene)
      .filter((s) => s.roomId === roomId)
      .map((s) => ({ ...s })),
    taskAreas: officialTaskAreasOf(scene)
      .filter((t) => t.roomId === roomId)
      .map((t) => ({ ...t, polygon: t.polygon.map(cloneVec2) })),
    calcSurfaces: officialCalcSurfacesOf(scene)
      .filter((c) => c.roomId === roomId)
      .map((c) => ({ ...c, polygon: c.polygon.map(cloneVec2) })),
    verticalCalcSurfaces: officialVerticalCalcSurfacesOf(scene)
      .filter((c) => c.roomId === roomId)
      .map((c) => ({ ...c, polyline: c.polyline.map(cloneVec2) })),
    tiltedCalcSurfaces: officialTiltedCalcSurfacesOf(scene)
      .filter((c) => c.roomId === roomId)
      .map((c) => ({ ...c, polygon: c.polygon.map(cloneVec2) })),
    escapeRoutes: officialEscapeRoutesOf(scene)
      .filter((e) => e.roomId === roomId)
      .map((e) => ({ ...e, centreLine: e.centreLine.map(cloneVec2) })),
    antiPanicAreas: officialAntiPanicAreasOf(scene)
      .filter((a) => a.roomId === roomId)
      .map((a) => ({ ...a, polygon: a.polygon.map(cloneVec2) })),
    lightingSensors: officialLightingSensorsForRoom(scene, roomId).map((s) => ({
      ...s,
      position: cloneVec2(s.position),
    })),
  };
}

function fixtureClipToInstance(
  f: CrossProjectFixtureClip,
  storeyId: string,
  roomId: string
): FixtureInstance {
  return {
    instanceId: newInstanceId(),
    luminaireId: f.luminaireId,
    storeyId,
    roomId,
    name: f.name,
    position: { ...f.position },
    rotationDeg: normalizeRotationDeg(f.rotationDeg),
    ...(f.emergencyMode ? { emergencyMode: f.emergencyMode } : {}),
    ...(typeof f.emergencyFluxFactor === "number"
      ? { emergencyFluxFactor: f.emergencyFluxFactor }
      : {}),
    ...(typeof f.aimTiltDeg === "number" ? { aimTiltDeg: f.aimTiltDeg } : {}),
    ...(f.controlRole ? { controlRole: f.controlRole } : {}),
  };
}

export type PasteCrossProjectResult = {
  scene: ProjectSceneV2;
  results: ResultsV2;
  pastedFixtures: number;
  pastedFurniture: number;
  pastedRooms: number;
  pastedDisplayModels: number;
  skippedDisplayModels: number;
  skippedMissingLuminaire: number;
  skippedNoRoom: number;
  skippedFurniture: number;
  skippedRooms: number;
};

function pasteStandaloneFixtures(
  scene: ProjectSceneV2,
  clipFixtures: CrossProjectFixtureClip[],
  storeyId: string,
  knownLibraryIds: ReadonlySet<string>,
  libraryIds: Set<string>,
  affectedRooms: Set<string>
): {
  scene: ProjectSceneV2;
  pasted: number;
  skippedMissingLuminaire: number;
  skippedNoRoom: number;
} {
  let nextScene = scene;
  let pasted = 0;
  let skippedMissingLuminaire = 0;
  let skippedNoRoom = 0;
  const added: FixtureInstance[] = [];
  for (const f of clipFixtures) {
    if (!knownLibraryIds.has(f.luminaireId)) {
      skippedMissingLuminaire += 1;
      continue;
    }
    const room = findRoomAt(nextScene.rooms, storeyId, {
      x: f.position.x,
      y: f.position.y,
    });
    if (!room) {
      skippedNoRoom += 1;
      continue;
    }
    libraryIds.add(f.luminaireId);
    affectedRooms.add(room.id);
    added.push(fixtureClipToInstance(f, storeyId, room.id));
    pasted += 1;
  }
  if (added.length) {
    nextScene = {
      ...nextScene,
      instances: [...nextScene.instances, ...added],
      fixtureLibraryIds: [...libraryIds],
      ui: {
        ...nextScene.ui,
        activeRoomId: added[added.length - 1]!.roomId,
      },
    };
  }
  return { scene: nextScene, pasted, skippedMissingLuminaire, skippedNoRoom };
}

function pasteStandaloneFurniture(
  scene: ProjectSceneV2,
  items: CrossProjectFurnitureClip[],
  storeyId: string,
  affectedRooms: Set<string>
): { scene: ProjectSceneV2; pasted: number; skipped: number } {
  let nextScene = scene;
  let pasted = 0;
  let skipped = 0;
  for (const furn of items) {
    const added = officialAddFurnitureAt(nextScene, {
      id: prefixedId("furn"),
      storeyId,
      point: furn.center,
      kind: furn.kind,
      name: furn.name,
      widthM: furn.widthM,
      depthM: furn.depthM,
      heightM: furn.heightM,
      rotationDeg: furn.rotationDeg,
      reflectance: furn.reflectance,
    });
    if (!added.ok) {
      skipped += 1;
      continue;
    }
    nextScene = added.scene;
    affectedRooms.add(added.furniture.roomId);
    pasted += 1;
  }
  return { scene: nextScene, pasted, skipped };
}

function pasteRoomClip(
  scene: ProjectSceneV2,
  roomClip: CrossProjectRoomClip,
  storeyId: string,
  knownLibraryIds: ReadonlySet<string>,
  libraryIds: Set<string>,
  affectedRooms: Set<string>
): {
  scene: ProjectSceneV2;
  ok: boolean;
  skippedMissingLuminaire: number;
  pastedFurniture: number;
  pastedDisplayModels: number;
  skippedDisplayModels: number;
} {
  const geom = validateStretchedRoomPolygon(roomClip.polygon);
  if (!geom.ok) {
    return {
      scene,
      ok: false,
      skippedMissingLuminaire: 0,
      pastedFurniture: 0,
      pastedDisplayModels: 0,
      skippedDisplayModels: 0,
    };
  }
  const newRoomId = prefixedId("room");
  const ugrUserObservers = (roomClip.calc.ugrUserObservers ?? []).map((o) => ({
    ...o,
    id: prefixedId("ugr"),
  }));
  const room: RoomV2 = {
    id: newRoomId,
    storeyId,
    name: roomClip.name,
    polygon: roomClip.polygon.map(cloneVec2),
    heightM: roomClip.heightM,
    workplaneHeightM: roomClip.workplaneHeightM,
    reflectance: { ...roomClip.reflectance },
    calc: {
      ...roomClip.calc,
      mfBreakdown: roomClip.calc.mfBreakdown
        ? { ...roomClip.calc.mfBreakdown }
        : undefined,
      ugrUserObservers: ugrUserObservers.length ? ugrUserObservers : undefined,
    },
    ...(roomClip.energy ? { energy: { ...roomClip.energy } } : {}),
  };

  let nextScene: ProjectSceneV2 = {
    ...scene,
    rooms: [...scene.rooms, room],
    ui: { ...scene.ui, activeRoomId: newRoomId },
  };
  affectedRooms.add(newRoomId);

  let skippedMissingLuminaire = 0;
  const addedFixtures: FixtureInstance[] = [];
  for (const f of roomClip.fixtures) {
    if (!knownLibraryIds.has(f.luminaireId)) {
      skippedMissingLuminaire += 1;
      continue;
    }
    libraryIds.add(f.luminaireId);
    addedFixtures.push(fixtureClipToInstance(f, storeyId, newRoomId));
  }
  if (addedFixtures.length) {
    nextScene = {
      ...nextScene,
      instances: [...nextScene.instances, ...addedFixtures],
      fixtureLibraryIds: [...libraryIds],
    };
  }

  let pastedFurniture = 0;
  for (const furn of roomClip.furniture) {
    const added = officialAddFurnitureAt(nextScene, {
      id: prefixedId("furn"),
      storeyId,
      point: furn.center,
      preferRoomId: newRoomId,
      kind: furn.kind,
      name: furn.name,
      widthM: furn.widthM,
      depthM: furn.depthM,
      heightM: furn.heightM,
      rotationDeg: furn.rotationDeg,
      reflectance: furn.reflectance,
    });
    if (added.ok) {
      nextScene = added.scene;
      pastedFurniture += 1;
    }
  }

  const windows = roomClip.windows.map((w) => ({
    ...w,
    id: prefixedId("win"),
    storeyId,
    hostKind: "room" as const,
    hostId: newRoomId,
  }));
  const doors = roomClip.doors.map((d) => ({
    ...d,
    id: prefixedId("door"),
    storeyId,
    hostKind: "room" as const,
    hostId: newRoomId,
  }));
  const skylights = roomClip.skylights.map((s) => ({
    ...s,
    id: prefixedId("skylight"),
    storeyId,
    roomId: newRoomId,
  }));
  const taskAreas = roomClip.taskAreas.map((t) => ({
    ...t,
    id: prefixedId("task"),
    storeyId,
    roomId: newRoomId,
    polygon: t.polygon.map(cloneVec2),
  }));
  const calcSurfaces = roomClip.calcSurfaces.map((c) => ({
    ...c,
    id: prefixedId("calc"),
    storeyId,
    roomId: newRoomId,
    polygon: c.polygon.map(cloneVec2),
  }));
  const verticalCalcSurfaces = roomClip.verticalCalcSurfaces.map((c) => ({
    ...c,
    id: prefixedId("vcalc"),
    storeyId,
    roomId: newRoomId,
    polyline: c.polyline.map(cloneVec2),
  }));
  const tiltedCalcSurfaces = roomClip.tiltedCalcSurfaces.map((c) => ({
    ...c,
    id: prefixedId("tcalc"),
    storeyId,
    roomId: newRoomId,
    polygon: c.polygon.map(cloneVec2),
  }));
  const escapeRoutes = roomClip.escapeRoutes.map((e) => ({
    ...e,
    id: prefixedId("escape"),
    storeyId,
    roomId: newRoomId,
    centreLine: e.centreLine.map(cloneVec2),
  }));
  const antiPanicAreas = roomClip.antiPanicAreas.map((a) => ({
    ...a,
    id: prefixedId("panic"),
    storeyId,
    roomId: newRoomId,
    polygon: a.polygon.map(cloneVec2),
  }));
  const lightingSensors = roomClip.lightingSensors.map((s) => ({
    ...s,
    id: prefixedId("sensor"),
    roomId: newRoomId,
    position: cloneVec2(s.position),
  }));

  nextScene = {
    ...nextScene,
    windows: [...officialWindowsOf(nextScene), ...windows],
    doors: [...officialDoorsOf(nextScene), ...doors],
    skylights: [...officialSkylightsOf(nextScene), ...skylights],
    taskAreas: [...officialTaskAreasOf(nextScene), ...taskAreas],
    calcSurfaces: [...officialCalcSurfacesOf(nextScene), ...calcSurfaces],
    verticalCalcSurfaces: [
      ...officialVerticalCalcSurfacesOf(nextScene),
      ...verticalCalcSurfaces,
    ],
    tiltedCalcSurfaces: [
      ...officialTiltedCalcSurfacesOf(nextScene),
      ...tiltedCalcSurfaces,
    ],
    escapeRoutes: [...officialEscapeRoutesOf(nextScene), ...escapeRoutes],
    antiPanicAreas: [...officialAntiPanicAreasOf(nextScene), ...antiPanicAreas],
    lightingSensors: [
      ...(Array.isArray(nextScene.lightingSensors) ? nextScene.lightingSensors : []),
      ...lightingSensors,
    ],
    fixtureLibraryIds: [...libraryIds],
  };

  let pastedDisplayModels = 0;
  let skippedDisplayModels = 0;
  for (const dm of roomClip.displayModels ?? []) {
    const out = pasteDisplayModelClip(nextScene, dm, storeyId, newRoomId);
    if (out.ok) {
      nextScene = out.scene;
      pastedDisplayModels += 1;
    } else {
      skippedDisplayModels += 1;
    }
  }

  return {
    scene: nextScene,
    ok: true,
    skippedMissingLuminaire,
    pastedFurniture,
    pastedDisplayModels,
    skippedDisplayModels,
  };
}

/** Place one copied display model; keeps its name and placement values. Display only. */
function pasteDisplayModelClip(
  scene: ProjectSceneV2,
  clip: CrossProjectDisplayModelClip,
  storeyId: string,
  preferRoomId?: string | null
): { scene: ProjectSceneV2; ok: boolean } {
  const placed = officialPlaceDisplayModelAt(scene, {
    id: prefixedId("model3d"),
    storeyId,
    point: clip.center,
    preferRoomId,
    fileName: clip.fileName || clip.name,
    mesh: clip.mesh,
    upAxis: clip.upAxis,
    unit: clip.unit,
  });
  if (!placed.ok) return { scene, ok: false };
  const updated = officialUpdateDisplayModel(placed.scene, placed.model.id, {
    ...(clip.name ? { name: clip.name } : {}),
    baseHeightM: clip.baseHeightM,
    rotationDeg: clip.rotationDeg,
    scale: clip.scale,
  });
  return { scene: updated.ok ? updated.scene : placed.scene, ok: true };
}

/**
 * Paste clipboard objects onto the active storey. New ids only; does not remove or
 * replace existing objects. Standalone fixtures need a room under their plan point
 * and a luminaire id in knownLibraryIds. Rooms are validated as simple polygons
 * and bring nested room objects with remapped ids.
 */
export function pasteCrossProjectClipboard(
  scene: ProjectSceneV2,
  results: ResultsV2,
  clip: CrossProjectClipboard,
  knownLibraryIds: ReadonlySet<string>
): PasteCrossProjectResult {
  const storeyId = scene.ui.activeStoreyId;
  let nextScene = scene;
  const affectedRooms = new Set<string>();
  const libraryIds = new Set(nextScene.fixtureLibraryIds);
  let pastedFixtures = 0;
  let pastedFurniture = 0;
  let pastedRooms = 0;
  let skippedMissingLuminaire = 0;
  let skippedNoRoom = 0;
  let skippedFurniture = 0;
  let skippedRooms = 0;
  let pastedDisplayModels = 0;
  let skippedDisplayModels = 0;

  const fx = pasteStandaloneFixtures(
    nextScene,
    clip.fixtures,
    storeyId,
    knownLibraryIds,
    libraryIds,
    affectedRooms
  );
  nextScene = fx.scene;
  pastedFixtures += fx.pasted;
  skippedMissingLuminaire += fx.skippedMissingLuminaire;
  skippedNoRoom += fx.skippedNoRoom;

  const furn = pasteStandaloneFurniture(
    nextScene,
    clip.furniture,
    storeyId,
    affectedRooms
  );
  nextScene = furn.scene;
  pastedFurniture += furn.pasted;
  skippedFurniture += furn.skipped;

  for (const dm of clip.displayModels ?? []) {
    const out = pasteDisplayModelClip(nextScene, dm, storeyId);
    if (!out.ok) {
      skippedDisplayModels += 1;
      continue;
    }
    nextScene = out.scene;
    pastedDisplayModels += 1;
  }

  for (const roomClip of clip.rooms ?? []) {
    const out = pasteRoomClip(
      nextScene,
      roomClip,
      storeyId,
      knownLibraryIds,
      libraryIds,
      affectedRooms
    );
    if (!out.ok) {
      skippedRooms += 1;
      continue;
    }
    nextScene = out.scene;
    pastedRooms += 1;
    skippedMissingLuminaire += out.skippedMissingLuminaire;
    const nestedOk = roomClip.fixtures.length - out.skippedMissingLuminaire;
    if (nestedOk > 0) pastedFixtures += nestedOk;
    pastedFurniture += out.pastedFurniture;
    pastedDisplayModels += out.pastedDisplayModels;
    skippedDisplayModels += out.skippedDisplayModels;
  }

  const nextResults =
    affectedRooms.size > 0
      ? clearResultsForRooms(results, [...affectedRooms])
      : results;

  return {
    scene: nextScene,
    results: nextResults,
    pastedFixtures,
    pastedFurniture,
    pastedRooms,
    pastedDisplayModels,
    skippedDisplayModels,
    skippedMissingLuminaire,
    skippedNoRoom,
    skippedFurniture,
    skippedRooms,
  };
}
