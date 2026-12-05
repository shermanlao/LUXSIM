import type {
  OfficialWindow,
  OfficialWindowHostKind,
  ProjectSceneV2,
  Storey,
  Vec2,
} from "./types";
import { officialOpeningsOverlap } from "./official-opening-overlap";
import { clampOfficialShadeDepthM } from "./official-shade-depth";
import {
  officialClosestPointOnSegment,
  officialRoomEdges,
} from "./official-room-vertex";

export const OFFICIAL_DEFAULT_WINDOW_WIDTH_M = 1.2;
export const OFFICIAL_DEFAULT_WINDOW_HEIGHT_M = 1.5;
export const OFFICIAL_DEFAULT_WINDOW_SILL_M = 0.9;
/** Clear-glass default visible light transmittance (fraction). */
export const OFFICIAL_DEFAULT_WINDOW_TAU = 0.75;
export const OFFICIAL_MIN_WINDOW_WIDTH_M = 0.1;
export const OFFICIAL_MIN_WINDOW_HEIGHT_M = 0.1;
export const OFFICIAL_MIN_WINDOW_SILL_M = 0;
export const OFFICIAL_WINDOW_OVERLAP_EPS_M = 1e-4;
export const OFFICIAL_WINDOW_WALL_PICK_EPS_M = 1e-4;

export const ADD_WINDOW_HINT_STATUS =
  "Click a wall to place a window. / 請在牆上點一下以放置窗戶。";
export const WINDOW_ADDED_STATUS = "Window added. / 已加入窗戶。";
export const WINDOW_DELETED_STATUS = "Window deleted. / 已刪除窗戶。";
export const WINDOW_REFUSE_WALL_STATUS = "Window must sit on a wall. / 窗戶必須落在牆上。";
export const WINDOW_REFUSE_SIZE_STATUS = "Window size is not valid. / 窗戶尺寸無效。";
export const WINDOW_REFUSE_FIT_STATUS =
  "This window does not fit on the wall. / 此窗戶無法放進這段牆。";
export const WINDOW_REFUSE_HEIGHT_STATUS =
  "Sill and height must fit within the wall height. / 窗台高度與窗高必須落在牆高之內。";
export const WINDOW_REFUSE_OVERLAP_STATUS =
  "This window would overlap another window or door on the same wall. / 此窗戶會與同一面牆上的另一個窗戶或門重疊。";

export type OfficialWindowRefuseReason = "wall" | "size" | "fit" | "height" | "overlap";

export type OfficialWallHit = {
  storeyId: string;
  hostKind: OfficialWindowHostKind;
  hostId: string;
  wallIndex: number;
  offsetM: number;
  wallLengthM: number;
  point: Vec2;
  distanceM: number;
};

export type OfficialAddWindowInput = {
  id: string;
  storeyId: string;
  point: Vec2;
  maxDistanceM: number;
  preferHostId?: string | null;
  widthM?: number;
  heightM?: number;
  sillHeightM?: number;
  visibleLightTransmittance?: number;
};

export type OfficialAddWindowResult =
  | { ok: true; scene: ProjectSceneV2; window: OfficialWindow; status: string }
  | {
      ok: false;
      scene: ProjectSceneV2;
      status: string;
      reason: OfficialWindowRefuseReason;
    };

function finitePositive(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n);
}

function segmentLength(a: Vec2, b: Vec2): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function hostPolygon(scene: ProjectSceneV2, hostKind: OfficialWindowHostKind, hostId: string): Vec2[] | null {
  if (hostKind === "room") {
    const room = scene.rooms.find((r) => r.id === hostId);
    return room ? room.polygon : null;
  }
  const storey = scene.storeys.find((s) => s.id === hostId);
  if (!storey?.outline || storey.outline.length < 3) return null;
  return storey.outline;
}

export function officialWindowHostPolygon(
  scene: ProjectSceneV2,
  window: Pick<OfficialWindow, "hostKind" | "hostId">
): Vec2[] | null {
  return hostPolygon(scene, window.hostKind, window.hostId);
}

export function officialWallHeightM(
  scene: ProjectSceneV2,
  hostKind: OfficialWindowHostKind,
  hostId: string
): number | null {
  if (hostKind === "room") {
    const room = scene.rooms.find((r) => r.id === hostId);
    return room && Number.isFinite(room.heightM) ? room.heightM : null;
  }
  const storey = scene.storeys.find((s) => s.id === hostId);
  return storey && Number.isFinite(storey.heightM) ? storey.heightM : null;
}

export function officialWindowEdge(
  polygon: Vec2[],
  wallIndex: number
): { a: Vec2; b: Vec2; lengthM: number } | null {
  const edges = officialRoomEdges(polygon);
  const edge = edges[wallIndex];
  if (!edge) return null;
  const lengthM = segmentLength(edge.a, edge.b);
  if (!(lengthM > 0)) return null;
  return { a: edge.a, b: edge.b, lengthM };
}

export function officialWindowCentreOnWall(
  polygon: Vec2[],
  wallIndex: number,
  offsetM: number
): Vec2 | null {
  const edge = officialWindowEdge(polygon, wallIndex);
  if (!edge) return null;
  const t = offsetM / edge.lengthM;
  return {
    x: edge.a.x + (edge.b.x - edge.a.x) * t,
    y: edge.a.y + (edge.b.y - edge.a.y) * t,
  };
}

/** Endpoints of the opening along the wall, for Top-view drawing. */
export function officialWindowPlanEnds(
  polygon: Vec2[],
  window: Pick<OfficialWindow, "wallIndex" | "offsetM" | "widthM">
): { a: Vec2; b: Vec2; inward: Vec2 } | null {
  const edge = officialWindowEdge(polygon, window.wallIndex);
  if (!edge) return null;
  const ux = (edge.b.x - edge.a.x) / edge.lengthM;
  const uy = (edge.b.y - edge.a.y) / edge.lengthM;
  const half = window.widthM / 2;
  const t0 = window.offsetM - half;
  const t1 = window.offsetM + half;
  return {
    a: { x: edge.a.x + ux * t0, y: edge.a.y + uy * t0 },
    b: { x: edge.a.x + ux * t1, y: edge.a.y + uy * t1 },
    inward: { x: -uy, y: ux },
  };
}

function interval(window: Pick<OfficialWindow, "offsetM" | "widthM">): { lo: number; hi: number } {
  const half = window.widthM / 2;
  return { lo: window.offsetM - half, hi: window.offsetM + half };
}


export function officialWindowRefuseStatus(reason: OfficialWindowRefuseReason): string {
  if (reason === "wall") return WINDOW_REFUSE_WALL_STATUS;
  if (reason === "size") return WINDOW_REFUSE_SIZE_STATUS;
  if (reason === "fit") return WINDOW_REFUSE_FIT_STATUS;
  if (reason === "height") return WINDOW_REFUSE_HEIGHT_STATUS;
  return WINDOW_REFUSE_OVERLAP_STATUS;
}

/**
 * Validate a window against its host wall. Does not change the room polygon.
 */
export function officialValidateWindow(
  scene: ProjectSceneV2,
  window: OfficialWindow,
  others?: OfficialWindow[]
): OfficialWindowRefuseReason | null {
  if (
    !window.id ||
    !window.storeyId ||
    (window.hostKind !== "room" && window.hostKind !== "storey") ||
    !window.hostId ||
    !Number.isInteger(window.wallIndex) ||
    window.wallIndex < 0
  ) {
    return "wall";
  }
  if (window.hostKind === "storey" && window.hostId !== window.storeyId) return "wall";
  if (window.hostKind === "room") {
    const room = scene.rooms.find((r) => r.id === window.hostId);
    if (!room || room.storeyId !== window.storeyId) return "wall";
  } else if (!scene.storeys.some((s) => s.id === window.storeyId)) {
    return "wall";
  }
  const widthOk =
    finitePositive(window.widthM) && window.widthM >= OFFICIAL_MIN_WINDOW_WIDTH_M;
  const heightOk =
    finitePositive(window.heightM) && window.heightM >= OFFICIAL_MIN_WINDOW_HEIGHT_M;
  const sillOk =
    finitePositive(window.sillHeightM) && window.sillHeightM >= OFFICIAL_MIN_WINDOW_SILL_M;
  if (!widthOk || !heightOk || !sillOk) return "size";

  const wallHeight = officialWallHeightM(scene, window.hostKind, window.hostId);
  if (wallHeight == null) return "wall";
  if (window.sillHeightM + window.heightM > wallHeight + 1e-6) return "height";

  const polygon = hostPolygon(scene, window.hostKind, window.hostId);
  if (!polygon) return "wall";
  const edge = officialWindowEdge(polygon, window.wallIndex);
  if (!edge) return "wall";
  const { lo, hi } = interval(window);
  if (lo < -1e-6 || hi > edge.lengthM + 1e-6) return "fit";

  const peers = (others ?? officialWindowsOf(scene)).filter((w) => w.id !== window.id);
  if (peers.some((peer) => officialOpeningsOverlap(window, peer))) return "overlap";
  const doors = Array.isArray(scene.doors) ? scene.doors : [];
  if (doors.some((door) => officialOpeningsOverlap(window, door))) return "overlap";
  return null;
}

export function officialWindowsOf(scene: ProjectSceneV2): OfficialWindow[] {
  return Array.isArray(scene.windows) ? scene.windows : [];
}

export function officialWindowsOnStorey(scene: ProjectSceneV2, storeyId: string): OfficialWindow[] {
  return officialWindowsOf(scene).filter((w) => w.storeyId === storeyId);
}

function newWindowId(existing: OfficialWindow[]): string {
  let id = `win_${Math.random().toString(36).slice(2, 10)}`;
  const used = new Set(existing.map((w) => w.id));
  while (used.has(id)) id = `win_${Math.random().toString(36).slice(2, 10)}`;
  return id;
}

function asFiniteNumber(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string" && raw.trim()) {
    const n = Number(raw);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

export function officialNormalizeWindows(raw: unknown, scene: ProjectSceneV2): OfficialWindow[] {
  if (!Array.isArray(raw)) return [];
  const out: OfficialWindow[] = [];
  const used = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Partial<OfficialWindow> & { id?: unknown };
    const hostKind: OfficialWindowHostKind | null =
      rec.hostKind === "room" || rec.hostKind === "storey" ? rec.hostKind : null;
    if (!hostKind) continue;
    let id = typeof rec.id === "string" ? rec.id.trim() : "";
    if (!id || used.has(id)) id = newWindowId([...out]);
    const wallIndex = asFiniteNumber(rec.wallIndex);
    if (wallIndex == null || !Number.isInteger(wallIndex)) continue;
    const tauRaw = asFiniteNumber(rec.visibleLightTransmittance);
    const window: OfficialWindow = {
      id,
      storeyId: typeof rec.storeyId === "string" ? rec.storeyId : "",
      hostKind,
      hostId: typeof rec.hostId === "string" ? rec.hostId : "",
      wallIndex,
      offsetM: asFiniteNumber(rec.offsetM) ?? 0,
      widthM: asFiniteNumber(rec.widthM) ?? 0,
      heightM: asFiniteNumber(rec.heightM) ?? 0,
      sillHeightM: asFiniteNumber(rec.sillHeightM) ?? 0,
      visibleLightTransmittance:
        tauRaw != null
          ? Math.min(1, Math.max(0.05, tauRaw))
          : OFFICIAL_DEFAULT_WINDOW_TAU,
      overhangDepthM: clampOfficialShadeDepthM(rec.overhangDepthM),
      finDepthM: clampOfficialShadeDepthM(rec.finDepthM),
    };
    if (officialValidateWindow(scene, window, out)) continue;
    used.add(id);
    out.push(window);
  }
  return out;
}

export function officialPruneWindows(scene: ProjectSceneV2): ProjectSceneV2 {
  const next = officialNormalizeWindows(officialWindowsOf(scene), scene);
  const prev = officialWindowsOf(scene);
  if (next.length === prev.length && next.every((w, i) => w === prev[i])) return scene;
  return { ...scene, windows: next };
}

export function officialPickWallAt(
  scene: ProjectSceneV2,
  storeyId: string,
  point: Vec2,
  maxDistanceM: number,
  preferHostId?: string | null
): OfficialWallHit | null {
  const hits: OfficialWallHit[] = [];
  const rooms = scene.rooms.filter((r) => r.storeyId === storeyId);
  for (const room of rooms) {
    for (const edge of officialRoomEdges(room.polygon)) {
      const lengthM = segmentLength(edge.a, edge.b);
      if (!(lengthM > 0)) continue;
      const closest = officialClosestPointOnSegment(edge.a, edge.b, point);
      const distanceM = segmentLength(point, closest);
      const offsetM = segmentLength(edge.a, closest);
      hits.push({
        storeyId,
        hostKind: "room",
        hostId: room.id,
        wallIndex: edge.edgeIndex,
        offsetM,
        wallLengthM: lengthM,
        point: closest,
        distanceM,
      });
    }
  }
  const storey = scene.storeys.find((s) => s.id === storeyId);
  if (storey?.outline && storey.outline.length >= 3) {
    for (const edge of officialRoomEdges(storey.outline)) {
      const lengthM = segmentLength(edge.a, edge.b);
      if (!(lengthM > 0)) continue;
      const closest = officialClosestPointOnSegment(edge.a, edge.b, point);
      const distanceM = segmentLength(point, closest);
      const offsetM = segmentLength(edge.a, closest);
      hits.push({
        storeyId,
        hostKind: "storey",
        hostId: storey.id,
        wallIndex: edge.edgeIndex,
        offsetM,
        wallLengthM: lengthM,
        point: closest,
        distanceM,
      });
    }
  }
  const inRange = hits.filter((h) => h.distanceM <= maxDistanceM);
  if (!inRange.length) return null;
  inRange.sort((a, b) => {
    const d = a.distanceM - b.distanceM;
    if (Math.abs(d) > OFFICIAL_WINDOW_WALL_PICK_EPS_M) return d;
    if (preferHostId) {
      const ap = a.hostId === preferHostId ? 0 : 1;
      const bp = b.hostId === preferHostId ? 0 : 1;
      if (ap !== bp) return ap - bp;
    }
    if (a.hostKind !== b.hostKind) return a.hostKind === "room" ? -1 : 1;
    return 0;
  });
  return inRange[0] ?? null;
}

export function officialAddWindowAt(
  scene: ProjectSceneV2,
  input: OfficialAddWindowInput
): OfficialAddWindowResult {
  const hit = officialPickWallAt(
    scene,
    input.storeyId,
    input.point,
    input.maxDistanceM,
    input.preferHostId
  );
  if (!hit) {
    return { ok: false, scene, status: WINDOW_REFUSE_WALL_STATUS, reason: "wall" };
  }
  const existing = officialWindowsOf(scene);
  const id = input.id.trim() || newWindowId(existing);
  if (existing.some((w) => w.id === id)) {
    return { ok: false, scene, status: WINDOW_REFUSE_SIZE_STATUS, reason: "size" };
  }
  const window: OfficialWindow = {
    id,
    storeyId: hit.storeyId,
    hostKind: hit.hostKind,
    hostId: hit.hostId,
    wallIndex: hit.wallIndex,
    offsetM: hit.offsetM,
    widthM: input.widthM ?? OFFICIAL_DEFAULT_WINDOW_WIDTH_M,
    heightM: input.heightM ?? OFFICIAL_DEFAULT_WINDOW_HEIGHT_M,
    sillHeightM: input.sillHeightM ?? OFFICIAL_DEFAULT_WINDOW_SILL_M,
    visibleLightTransmittance:
      input.visibleLightTransmittance ?? OFFICIAL_DEFAULT_WINDOW_TAU,
    overhangDepthM: 0,
    finDepthM: 0,
  };
  const reason = officialValidateWindow(scene, window, existing);
  if (reason) {
    return { ok: false, scene, status: officialWindowRefuseStatus(reason), reason };
  }
  return {
    ok: true,
    scene: { ...scene, windows: [...existing, window] },
    window,
    status: WINDOW_ADDED_STATUS,
  };
}

export function officialUpdateWindow(
  scene: ProjectSceneV2,
  windowId: string,
  patch: Partial<
    Pick<
      OfficialWindow,
      | "offsetM"
      | "widthM"
      | "heightM"
      | "sillHeightM"
      | "wallIndex"
      | "visibleLightTransmittance"
      | "overhangDepthM"
      | "finDepthM"
    >
  >
): OfficialAddWindowResult {
  const existing = officialWindowsOf(scene);
  const current = existing.find((w) => w.id === windowId);
  if (!current) {
    return { ok: false, scene, status: WINDOW_REFUSE_WALL_STATUS, reason: "wall" };
  }
  const next: OfficialWindow = { ...current, ...patch };
  if (patch.visibleLightTransmittance != null) {
    next.visibleLightTransmittance = Math.min(
      1,
      Math.max(0.05, patch.visibleLightTransmittance)
    );
  }
  if (patch.overhangDepthM != null) {
    next.overhangDepthM = clampOfficialShadeDepthM(patch.overhangDepthM);
  }
  if (patch.finDepthM != null) {
    next.finDepthM = clampOfficialShadeDepthM(patch.finDepthM);
  }
  const reason = officialValidateWindow(scene, next, existing);
  if (reason) {
    return { ok: false, scene, status: officialWindowRefuseStatus(reason), reason };
  }
  return {
    ok: true,
    scene: { ...scene, windows: existing.map((w) => (w.id === windowId ? next : w)) },
    window: next,
    status: WINDOW_ADDED_STATUS,
  };
}

export function officialDeleteWindow(
  scene: ProjectSceneV2,
  windowId: string
): { ok: boolean; scene: ProjectSceneV2; status: string } {
  const existing = officialWindowsOf(scene);
  if (!existing.some((w) => w.id === windowId)) {
    return { ok: false, scene, status: WINDOW_REFUSE_WALL_STATUS };
  }
  return {
    ok: true,
    scene: { ...scene, windows: existing.filter((w) => w.id !== windowId) },
    status: WINDOW_DELETED_STATUS,
  };
}

/** Clamp offset so a window of the given width stays fully on a wall of length `wallLengthM`. */
export function officialClampWindowOffsetM(offsetM: number, widthM: number, wallLengthM: number): number {
  const half = Math.max(widthM, 0) / 2;
  const min = half;
  const max = Math.max(half, wallLengthM - half);
  if (!Number.isFinite(offsetM)) return min;
  return Math.min(max, Math.max(min, offsetM));
}

export function officialRebindWindowsOnHost(
  scene: ProjectSceneV2,
  host: { hostKind: OfficialWindowHostKind; hostId: string },
  oldPolygon: Vec2[] | null | undefined,
  newPolygon: Vec2[]
): ProjectSceneV2 {
  const existing = officialWindowsOf(scene);
  if (!existing.length) return scene;
  const hosted = existing.filter((w) => w.hostKind === host.hostKind && w.hostId === host.hostId);
  if (!hosted.length) return scene;
  const nextWindows = existing.map((window) => {
    if (window.hostKind !== host.hostKind || window.hostId !== host.hostId) return window;
    const source = oldPolygon && oldPolygon.length >= 2 ? oldPolygon : newPolygon;
    const centre =
      officialWindowCentreOnWall(source, window.wallIndex, window.offsetM) ??
      officialWindowCentreOnWall(newPolygon, window.wallIndex, window.offsetM);
    if (!centre) return null;
    let best: OfficialWallHit | null = null;
    for (const edge of officialRoomEdges(newPolygon)) {
      const lengthM = segmentLength(edge.a, edge.b);
      if (!(lengthM > 0)) continue;
      const closest = officialClosestPointOnSegment(edge.a, edge.b, centre);
      const distanceM = segmentLength(centre, closest);
      const offsetM = segmentLength(edge.a, closest);
      const hit: OfficialWallHit = {
        storeyId: window.storeyId,
        hostKind: window.hostKind,
        hostId: window.hostId,
        wallIndex: edge.edgeIndex,
        offsetM,
        wallLengthM: lengthM,
        point: closest,
        distanceM,
      };
      if (!best || distanceM < best.distanceM) best = hit;
    }
    if (!best) return null;
    const rebound: OfficialWindow = {
      ...window,
      wallIndex: best.wallIndex,
      offsetM: officialClampWindowOffsetM(best.offsetM, window.widthM, best.wallLengthM),
    };
    if (officialValidateWindow(scene, rebound, existing.filter((w) => w.id !== window.id))) {
      if (window.widthM > best.wallLengthM && best.wallLengthM >= OFFICIAL_MIN_WINDOW_WIDTH_M) {
        const shrunk: OfficialWindow = {
          ...rebound,
          widthM: best.wallLengthM,
          offsetM: officialClampWindowOffsetM(best.offsetM, best.wallLengthM, best.wallLengthM),
        };
        if (!officialValidateWindow(scene, shrunk, existing.filter((w) => w.id !== window.id))) {
          return shrunk;
        }
      }
      return null;
    }
    return rebound;
  });
  const kept = nextWindows.filter((w): w is OfficialWindow => w != null);
  return { ...scene, windows: kept };
}

export function officialWindowOpeningSpec(window: OfficialWindow): {
  wallIndex: number;
  offsetM: number;
  widthM: number;
  sillHeightM: number;
  heightM: number;
  overhangDepthM: number;
  finDepthM: number;
} {
  return {
    wallIndex: window.wallIndex,
    offsetM: window.offsetM,
    widthM: window.widthM,
    sillHeightM: window.sillHeightM,
    heightM: window.heightM,
    overhangDepthM: clampOfficialShadeDepthM(window.overhangDepthM),
    finDepthM: clampOfficialShadeDepthM(window.finDepthM),
  };
}

export function officialWindowsForHost(
  scene: ProjectSceneV2,
  hostKind: OfficialWindowHostKind,
  hostId: string
): OfficialWindow[] {
  return officialWindowsOf(scene).filter((w) => w.hostKind === hostKind && w.hostId === hostId);
}

export function officialCopyWindowsForStorey(
  scene: ProjectSceneV2,
  sourceStoreyId: string,
  nextStorey: Storey,
  roomIdMap: Map<string, string>,
  nextWindowId: () => string
): OfficialWindow[] {
  const copied: OfficialWindow[] = [];
  const used = new Set(officialWindowsOf(scene).map((w) => w.id));
  for (const window of officialWindowsOnStorey(scene, sourceStoreyId)) {
    let hostId = window.hostId;
    if (window.hostKind === "room") {
      const mapped = roomIdMap.get(window.hostId);
      if (!mapped) continue;
      hostId = mapped;
    } else {
      hostId = nextStorey.id;
    }
    let id = nextWindowId();
    if (!id || used.has(id)) continue;
    used.add(id);
    copied.push({
      ...window,
      id,
      storeyId: nextStorey.id,
      hostId,
    });
  }
  return copied;
}
