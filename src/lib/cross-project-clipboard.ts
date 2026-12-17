import {
  findRoomAt,
  officialAddFurnitureAt,
  officialFurnitureKindOf,
  type FixtureInstance,
  type OfficialFurniture,
  type OfficialFurnitureKind,
  type ProjectSceneV2,
  type ResultsV2,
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

export type CrossProjectClipboard = {
  version: 1;
  kind: "luxsim-cross-project-objects";
  fixtures: CrossProjectFixtureClip[];
  furniture: CrossProjectFurnitureClip[];
};

export function emptyCrossProjectClipboard(): CrossProjectClipboard {
  return {
    version: 1,
    kind: "luxsim-cross-project-objects",
    fixtures: [],
    furniture: [],
  };
}

export function crossProjectClipboardCount(clip: CrossProjectClipboard | null): number {
  if (!clip) return 0;
  return clip.fixtures.length + clip.furniture.length;
}

function asFiniteNumber(v: unknown): number | null {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

export function parseCrossProjectClipboard(raw: unknown): CrossProjectClipboard | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (o.version !== 1 || o.kind !== "luxsim-cross-project-objects") return null;
  const fixturesIn = Array.isArray(o.fixtures) ? o.fixtures : [];
  const furnitureIn = Array.isArray(o.furniture) ? o.furniture : [];
  const fixtures: CrossProjectFixtureClip[] = [];
  for (const row of fixturesIn) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    if (typeof r.luminaireId !== "string" || !r.luminaireId) continue;
    if (typeof r.name !== "string") continue;
    const pos = r.position as Record<string, unknown> | undefined;
    const x = asFiniteNumber(pos?.x);
    const y = asFiniteNumber(pos?.y);
    const z = asFiniteNumber(pos?.z);
    if (x == null || y == null || z == null) continue;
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
    fixtures.push(clip);
  }
  const furniture: CrossProjectFurnitureClip[] = [];
  for (const row of furnitureIn) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    if (typeof r.name !== "string") continue;
    const center = r.center as Record<string, unknown> | undefined;
    const cx = asFiniteNumber(center?.x);
    const cy = asFiniteNumber(center?.y);
    const widthM = asFiniteNumber(r.widthM);
    const depthM = asFiniteNumber(r.depthM);
    const heightM = asFiniteNumber(r.heightM);
    if (cx == null || cy == null || widthM == null || depthM == null || heightM == null) continue;
    furniture.push({
      name: r.name,
      kind: officialFurnitureKindOf(r.kind),
      center: { x: cx, y: cy },
      widthM,
      depthM,
      heightM,
      rotationDeg: asFiniteNumber(r.rotationDeg) ?? 0,
      reflectance: asFiniteNumber(r.reflectance) ?? 0.5,
    });
  }
  if (!fixtures.length && !furniture.length) return null;
  return { version: 1, kind: "luxsim-cross-project-objects", fixtures, furniture };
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

export type PasteCrossProjectResult = {
  scene: ProjectSceneV2;
  results: ResultsV2;
  pastedFixtures: number;
  pastedFurniture: number;
  skippedMissingLuminaire: number;
  skippedNoRoom: number;
  skippedFurniture: number;
};

/**
 * Paste clipboard objects onto the active storey. New ids only; does not remove or
 * replace existing objects. Fixtures need a room under their plan point and a
 * luminaire id present in knownLibraryIds. Furniture uses the same room-footprint
 * checks as Add furniture.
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
  let pastedFixtures = 0;
  let pastedFurniture = 0;
  let skippedMissingLuminaire = 0;
  let skippedNoRoom = 0;
  let skippedFurniture = 0;
  const libraryIds = new Set(nextScene.fixtureLibraryIds);

  const addedFixtures: FixtureInstance[] = [];
  for (const f of clip.fixtures) {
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
    const inst: FixtureInstance = {
      instanceId: newInstanceId(),
      luminaireId: f.luminaireId,
      storeyId,
      roomId: room.id,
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
    addedFixtures.push(inst);
    pastedFixtures += 1;
  }

  if (addedFixtures.length) {
    nextScene = {
      ...nextScene,
      instances: [...nextScene.instances, ...addedFixtures],
      fixtureLibraryIds: [...libraryIds],
      ui: {
        ...nextScene.ui,
        activeRoomId: addedFixtures[addedFixtures.length - 1]!.roomId,
      },
    };
  }

  for (const furn of clip.furniture) {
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
      skippedFurniture += 1;
      continue;
    }
    nextScene = added.scene;
    affectedRooms.add(added.furniture.roomId);
    pastedFurniture += 1;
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
    skippedMissingLuminaire,
    skippedNoRoom,
    skippedFurniture,
  };
}
