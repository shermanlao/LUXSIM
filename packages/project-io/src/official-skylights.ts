import { pointInPolygon } from "./geometry";
import { clampOfficialShadeDepthM } from "./official-shade-depth";
import type { OfficialSkylight, ProjectSceneV2, RoomV2, Storey, Vec2 } from "./types";

export const OFFICIAL_DEFAULT_SKYLIGHT_WIDTH_M = 1.2;
export const OFFICIAL_DEFAULT_SKYLIGHT_DEPTH_M = 1.2;
/** Clear-glass default visible light transmittance (fraction). */
export const OFFICIAL_DEFAULT_SKYLIGHT_TAU = 0.75;
export const OFFICIAL_MIN_SKYLIGHT_WIDTH_M = 0.1;
export const OFFICIAL_MIN_SKYLIGHT_DEPTH_M = 0.1;
export const OFFICIAL_SKYLIGHT_OVERLAP_EPS_M = 1e-4;
export const OFFICIAL_MIN_SKYLIGHT_TAU = 0.05;
export const OFFICIAL_MAX_SKYLIGHT_TAU = 1;

export const ADD_SKYLIGHT_HINT_STATUS =
  "Click inside a room to place a skylight on the ceiling. / 請在房間內點一下以在天花放置天窗。";
export const SKYLIGHT_ADDED_STATUS = "Skylight added. / 已加入天窗。";
export const SKYLIGHT_DELETED_STATUS = "Skylight deleted. / 已刪除天窗。";
export const SKYLIGHT_REFUSE_ROOM_STATUS =
  "Skylight must sit on a room ceiling. / 天窗必須落在房間天花上。";
export const SKYLIGHT_REFUSE_SIZE_STATUS = "Skylight size is not valid. / 天窗尺寸無效。";
export const SKYLIGHT_REFUSE_FIT_STATUS =
  "This skylight does not fit inside the room. / 此天窗無法放進房間內。";
export const SKYLIGHT_REFUSE_OVERLAP_STATUS =
  "This skylight would overlap another skylight in the same room. / 此天窗會與同一房間內的另一個天窗重疊。";

export type OfficialSkylightRefuseReason = "room" | "size" | "fit" | "overlap";

export type OfficialAddSkylightInput = {
  id: string;
  storeyId: string;
  point: Vec2;
  preferRoomId?: string | null;
  widthM?: number;
  depthM?: number;
  visibleLightTransmittance?: number;
};

export type OfficialAddSkylightResult =
  | { ok: true; scene: ProjectSceneV2; skylight: OfficialSkylight; status: string }
  | {
      ok: false;
      scene: ProjectSceneV2;
      status: string;
      reason: OfficialSkylightRefuseReason;
    };

function finitePositive(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n) && n > 0;
}

function asFiniteNumber(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string" && raw.trim()) {
    const n = Number(raw);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

export function clampSkylightVisibleLightTransmittance(raw: unknown): number {
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n)) return OFFICIAL_DEFAULT_SKYLIGHT_TAU;
  return Math.min(OFFICIAL_MAX_SKYLIGHT_TAU, Math.max(OFFICIAL_MIN_SKYLIGHT_TAU, n));
}

export function officialSkylightTau(
  skylight: Pick<OfficialSkylight, "visibleLightTransmittance">
): number {
  return clampSkylightVisibleLightTransmittance(
    skylight.visibleLightTransmittance ?? OFFICIAL_DEFAULT_SKYLIGHT_TAU
  );
}

export function officialSkylightsOf(scene: ProjectSceneV2): OfficialSkylight[] {
  return Array.isArray(scene.skylights) ? scene.skylights : [];
}

export function officialSkylightsOnStorey(
  scene: ProjectSceneV2,
  storeyId: string
): OfficialSkylight[] {
  return officialSkylightsOf(scene).filter((s) => s.storeyId === storeyId);
}

export function officialSkylightsForRoom(
  scene: ProjectSceneV2,
  roomId: string
): OfficialSkylight[] {
  return officialSkylightsOf(scene).filter((s) => s.roomId === roomId);
}

export function officialSkylightRefuseStatus(reason: OfficialSkylightRefuseReason): string {
  if (reason === "room") return SKYLIGHT_REFUSE_ROOM_STATUS;
  if (reason === "size") return SKYLIGHT_REFUSE_SIZE_STATUS;
  if (reason === "fit") return SKYLIGHT_REFUSE_FIT_STATUS;
  return SKYLIGHT_REFUSE_OVERLAP_STATUS;
}

export function officialSkylightPlanRect(skylight: OfficialSkylight): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  const halfW = skylight.widthM / 2;
  const halfD = skylight.depthM / 2;
  return {
    minX: skylight.center.x - halfW,
    minY: skylight.center.y - halfD,
    maxX: skylight.center.x + halfW,
    maxY: skylight.center.y + halfD,
  };
}

function rectsOverlap(
  a: { minX: number; minY: number; maxX: number; maxY: number },
  b: { minX: number; minY: number; maxX: number; maxY: number },
  eps = OFFICIAL_SKYLIGHT_OVERLAP_EPS_M
): boolean {
  return !(
    a.maxX <= b.minX + eps ||
    b.maxX <= a.minX + eps ||
    a.maxY <= b.minY + eps ||
    b.maxY <= a.minY + eps
  );
}

function cornersInsideRoom(
  room: RoomV2,
  rect: { minX: number; minY: number; maxX: number; maxY: number }
): boolean {
  const corners: Vec2[] = [
    { x: rect.minX, y: rect.minY },
    { x: rect.maxX, y: rect.minY },
    { x: rect.maxX, y: rect.maxY },
    { x: rect.minX, y: rect.maxY },
  ];
  return corners.every((c) => pointInPolygon(c, room.polygon));
}

function pickRoomAtPoint(
  scene: ProjectSceneV2,
  storeyId: string,
  point: Vec2,
  preferRoomId?: string | null
): RoomV2 | null {
  const rooms = scene.rooms.filter((r) => r.storeyId === storeyId);
  if (preferRoomId) {
    const preferred = rooms.find((r) => r.id === preferRoomId);
    if (preferred && pointInPolygon(point, preferred.polygon)) return preferred;
  }
  for (const room of rooms) {
    if (pointInPolygon(point, room.polygon)) return room;
  }
  return null;
}

/**
 * Validate a skylight against its host room and other skylights in that room.
 * Does not change the room polygon.
 */
export function officialValidateSkylight(
  scene: ProjectSceneV2,
  skylight: OfficialSkylight,
  others?: OfficialSkylight[]
): OfficialSkylightRefuseReason | null {
  if (!skylight.id || !skylight.storeyId || !skylight.roomId) return "room";
  if (
    !skylight.center ||
    !Number.isFinite(skylight.center.x) ||
    !Number.isFinite(skylight.center.y)
  ) {
    return "room";
  }
  const room = scene.rooms.find((r) => r.id === skylight.roomId);
  if (!room || room.storeyId !== skylight.storeyId) return "room";
  if (!scene.storeys.some((s) => s.id === skylight.storeyId)) return "room";

  const widthOk =
    finitePositive(skylight.widthM) && skylight.widthM >= OFFICIAL_MIN_SKYLIGHT_WIDTH_M;
  const depthOk =
    finitePositive(skylight.depthM) && skylight.depthM >= OFFICIAL_MIN_SKYLIGHT_DEPTH_M;
  if (!widthOk || !depthOk) return "size";

  const rect = officialSkylightPlanRect(skylight);
  if (!(rect.maxX > rect.minX + 1e-9 && rect.maxY > rect.minY + 1e-9)) return "size";
  if (!cornersInsideRoom(room, rect)) return "fit";

  const peers = (others ?? officialSkylightsOf(scene)).filter((s) => s.id !== skylight.id);
  for (const peer of peers) {
    if (peer.roomId !== skylight.roomId) continue;
    if (rectsOverlap(rect, officialSkylightPlanRect(peer))) return "overlap";
  }
  return null;
}

export function officialNormalizeSkylights(
  raw: unknown,
  scene: ProjectSceneV2
): OfficialSkylight[] {
  if (!Array.isArray(raw)) return [];
  const out: OfficialSkylight[] = [];
  const used = new Set<string>();
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const rec = row as Partial<OfficialSkylight> & { center?: Partial<Vec2> };
    const id = typeof rec.id === "string" ? rec.id.trim() : "";
    if (!id || used.has(id)) continue;
    const storeyId = typeof rec.storeyId === "string" ? rec.storeyId : "";
    const roomId = typeof rec.roomId === "string" ? rec.roomId : "";
    const cx = asFiniteNumber(rec.center?.x);
    const cy = asFiniteNumber(rec.center?.y);
    const widthM = asFiniteNumber(rec.widthM);
    const depthM = asFiniteNumber(rec.depthM);
    if (cx == null || cy == null || widthM == null || depthM == null) continue;
    const skylight: OfficialSkylight = {
      id,
      storeyId,
      roomId,
      center: { x: cx, y: cy },
      widthM,
      depthM,
      visibleLightTransmittance: clampSkylightVisibleLightTransmittance(
        rec.visibleLightTransmittance ?? OFFICIAL_DEFAULT_SKYLIGHT_TAU
      ),
      revealDepthM: clampOfficialShadeDepthM(rec.revealDepthM),
    };
    if (officialValidateSkylight(scene, skylight, out) != null) continue;
    used.add(id);
    out.push(skylight);
  }
  return out;
}

export function officialAddSkylightAt(
  scene: ProjectSceneV2,
  input: OfficialAddSkylightInput
): OfficialAddSkylightResult {
  const widthM = input.widthM ?? OFFICIAL_DEFAULT_SKYLIGHT_WIDTH_M;
  const depthM = input.depthM ?? OFFICIAL_DEFAULT_SKYLIGHT_DEPTH_M;
  const room = pickRoomAtPoint(scene, input.storeyId, input.point, input.preferRoomId);
  if (!room) {
    return {
      ok: false,
      scene,
      status: officialSkylightRefuseStatus("room"),
      reason: "room",
    };
  }
  const skylight: OfficialSkylight = {
    id: input.id,
    storeyId: input.storeyId,
    roomId: room.id,
    center: { x: input.point.x, y: input.point.y },
    widthM,
    depthM,
    visibleLightTransmittance: clampSkylightVisibleLightTransmittance(
      input.visibleLightTransmittance ?? OFFICIAL_DEFAULT_SKYLIGHT_TAU
    ),
    revealDepthM: 0,
  };
  const reason = officialValidateSkylight(scene, skylight);
  if (reason) {
    return { ok: false, scene, status: officialSkylightRefuseStatus(reason), reason };
  }
  const next: ProjectSceneV2 = {
    ...scene,
    skylights: [...officialSkylightsOf(scene), skylight],
    ui: { ...scene.ui, activeRoomId: room.id },
  };
  return { ok: true, scene: next, skylight, status: SKYLIGHT_ADDED_STATUS };
}

export function officialUpdateSkylight(
  scene: ProjectSceneV2,
  skylightId: string,
  patch: Partial<
    Pick<
      OfficialSkylight,
      "center" | "widthM" | "depthM" | "visibleLightTransmittance" | "revealDepthM"
    >
  >
): OfficialAddSkylightResult {
  const existing = officialSkylightsOf(scene);
  const idx = existing.findIndex((s) => s.id === skylightId);
  if (idx < 0) {
    return {
      ok: false,
      scene,
      status: officialSkylightRefuseStatus("room"),
      reason: "room",
    };
  }
  const prev = existing[idx]!;
  const nextSkylight: OfficialSkylight = {
    ...prev,
    ...patch,
    center: patch.center
      ? { x: patch.center.x, y: patch.center.y }
      : { ...prev.center },
    visibleLightTransmittance: clampSkylightVisibleLightTransmittance(
      patch.visibleLightTransmittance ?? prev.visibleLightTransmittance ?? OFFICIAL_DEFAULT_SKYLIGHT_TAU
    ),
    revealDepthM: clampOfficialShadeDepthM(
      patch.revealDepthM ?? prev.revealDepthM
    ),
  };
  const reason = officialValidateSkylight(scene, nextSkylight);
  if (reason) {
    return { ok: false, scene, status: officialSkylightRefuseStatus(reason), reason };
  }
  const skylights = existing.slice();
  skylights[idx] = nextSkylight;
  return {
    ok: true,
    scene: { ...scene, skylights },
    skylight: nextSkylight,
    status: SKYLIGHT_ADDED_STATUS,
  };
}

export function officialDeleteSkylight(
  scene: ProjectSceneV2,
  skylightId: string
): { scene: ProjectSceneV2; status: string; deleted: boolean } {
  const existing = officialSkylightsOf(scene);
  const next = existing.filter((s) => s.id !== skylightId);
  if (next.length === existing.length) {
    return { scene, status: SKYLIGHT_DELETED_STATUS, deleted: false };
  }
  return {
    scene: { ...scene, skylights: next },
    status: SKYLIGHT_DELETED_STATUS,
    deleted: true,
  };
}

export function officialPruneSkylights(scene: ProjectSceneV2): ProjectSceneV2 {
  const kept = officialNormalizeSkylights(officialSkylightsOf(scene), scene);
  const prev = officialSkylightsOf(scene);
  if (kept.length === prev.length && kept.every((s, i) => s.id === prev[i]!.id)) {
    return scene;
  }
  return { ...scene, skylights: kept };
}

export function officialCopySkylightsForStorey(
  scene: ProjectSceneV2,
  sourceStoreyId: string,
  nextStorey: Storey,
  roomIdMap: Map<string, string>,
  nextSkylightId: () => string
): OfficialSkylight[] {
  const copied: OfficialSkylight[] = [];
  const used = new Set(officialSkylightsOf(scene).map((s) => s.id));
  for (const skylight of officialSkylightsOnStorey(scene, sourceStoreyId)) {
    const mapped = roomIdMap.get(skylight.roomId);
    if (!mapped) continue;
    let id = nextSkylightId();
    if (!id || used.has(id)) continue;
    used.add(id);
    copied.push({
      ...skylight,
      id,
      storeyId: nextStorey.id,
      roomId: mapped,
    });
  }
  return copied;
}
