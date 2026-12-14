/**
 * Lighting-control sensor planning assist (occupancy / daylight points).
 * Design assist only — not EN 15193 daylight-autonomy certification.
 */
import type {
  FixtureInstance,
  OfficialLightingSensor,
  ProjectSceneV2,
  Vec2,
} from "./types";

export const LIGHTING_SENSOR_DEFAULT_HEIGHT_M = 2.5;
export const LIGHTING_SENSOR_DEFAULT_COVERAGE_M = 3;
export const LIGHTING_SENSOR_ADDED_STATUS = "Lighting sensor added. / 已加入照明感測點。";
export const LIGHTING_SENSOR_DELETED_STATUS = "Lighting sensor deleted. / 已刪除照明感測點。";
export const LIGHTING_SENSOR_DRAW_HINT_STATUS =
  "Click inside a room to place a lighting sensor. / 在房間內點一下以放置照明感測點。";
export const LIGHTING_SENSOR_REFUSE_NO_ROOM_STATUS =
  "Lighting sensors must be placed inside a room. / 照明感測點必須放在房間內。";

export function officialLightingSensorsOf(scene: ProjectSceneV2): OfficialLightingSensor[] {
  return Array.isArray(scene.lightingSensors) ? scene.lightingSensors : [];
}

export function officialLightingSensorsForRoom(
  scene: ProjectSceneV2,
  roomId: string
): OfficialLightingSensor[] {
  return officialLightingSensorsOf(scene).filter((s) => s.roomId === roomId);
}

export function officialDefaultLightingSensorName(n: number): string {
  return `Lighting sensor ${n} / 照明感測點 ${n}`;
}

export function officialNextLightingSensorName(scene: ProjectSceneV2): string {
  let n = officialLightingSensorsOf(scene).length + 1;
  const used = new Set(officialLightingSensorsOf(scene).map((s) => s.name));
  while (used.has(officialDefaultLightingSensorName(n))) n += 1;
  return officialDefaultLightingSensorName(n);
}

export function officialClampSensorHeightM(raw: number): number {
  if (!Number.isFinite(raw)) return LIGHTING_SENSOR_DEFAULT_HEIGHT_M;
  return Math.min(10, Math.max(0.5, raw));
}

export function officialClampCoverageRadiusM(raw: number): number {
  if (!Number.isFinite(raw)) return LIGHTING_SENSOR_DEFAULT_COVERAGE_M;
  return Math.min(30, Math.max(0.5, raw));
}

export function officialNormalizeLightingSensors(
  raw: OfficialLightingSensor[] | undefined
): OfficialLightingSensor[] {
  if (!Array.isArray(raw) || !raw.length) return [];
  const out: OfficialLightingSensor[] = [];
  const seen = new Set<string>();
  for (const row of raw) {
    if (!row || !row.id || seen.has(row.id) || !row.roomId) continue;
    if (!row.position || !Number.isFinite(row.position.x) || !Number.isFinite(row.position.y)) continue;
    seen.add(row.id);
    const kind = row.kind === "daylight" ? "daylight" : "occupancy";
    out.push({
      id: row.id,
      roomId: row.roomId,
      name:
        typeof row.name === "string" && row.name.trim()
          ? row.name.trim()
          : officialDefaultLightingSensorName(out.length + 1),
      position: { x: row.position.x, y: row.position.y },
      heightM: officialClampSensorHeightM(
        typeof row.heightM === "number" ? row.heightM : LIGHTING_SENSOR_DEFAULT_HEIGHT_M
      ),
      kind,
      coverageRadiusM:
        row.coverageRadiusM != null
          ? officialClampCoverageRadiusM(row.coverageRadiusM)
          : undefined,
    });
  }
  return out;
}

export function officialAddLightingSensor(
  scene: ProjectSceneV2,
  input: {
    id: string;
    roomId: string;
    position: Vec2;
    heightM?: number;
    kind?: "occupancy" | "daylight";
    name?: string;
    coverageRadiusM?: number;
  }
): { ok: true; scene: ProjectSceneV2; sensor: OfficialLightingSensor; status: string } | { ok: false; status: string } {
  if (!scene.rooms.some((r) => r.id === input.roomId)) {
    return { ok: false, status: LIGHTING_SENSOR_REFUSE_NO_ROOM_STATUS };
  }
  const sensor: OfficialLightingSensor = {
    id: input.id,
    roomId: input.roomId,
    name: input.name?.trim() || officialNextLightingSensorName(scene),
    position: { x: input.position.x, y: input.position.y },
    heightM: officialClampSensorHeightM(
      input.heightM ?? LIGHTING_SENSOR_DEFAULT_HEIGHT_M
    ),
    kind: input.kind === "daylight" ? "daylight" : "occupancy",
    coverageRadiusM:
      input.coverageRadiusM != null
        ? officialClampCoverageRadiusM(input.coverageRadiusM)
        : LIGHTING_SENSOR_DEFAULT_COVERAGE_M,
  };
  return {
    ok: true,
    scene: {
      ...scene,
      lightingSensors: [...officialLightingSensorsOf(scene), sensor],
    },
    sensor,
    status: LIGHTING_SENSOR_ADDED_STATUS,
  };
}

export function officialRenameLightingSensor(
  scene: ProjectSceneV2,
  id: string,
  name: string
): { ok: boolean; scene: ProjectSceneV2; status: string } {
  const trimmed = name.trim();
  if (!trimmed) {
    return { ok: false, scene, status: "Enter a lighting sensor name. / 請輸入照明感測點名稱。" };
  }
  const list = officialLightingSensorsOf(scene);
  const idx = list.findIndex((s) => s.id === id);
  if (idx < 0) return { ok: false, scene, status: "Lighting sensor not found. / 找不到照明感測點。" };
  const next = list.slice();
  next[idx] = { ...next[idx]!, name: trimmed };
  return {
    ok: true,
    scene: { ...scene, lightingSensors: next },
    status: "Lighting sensor renamed. / 已重新命名照明感測點。",
  };
}

export function officialDeleteLightingSensor(
  scene: ProjectSceneV2,
  id: string
): { scene: ProjectSceneV2; status: string; deleted: boolean } {
  const existing = officialLightingSensorsOf(scene);
  const next = existing.filter((s) => s.id !== id);
  if (next.length === existing.length) {
    return { scene, status: LIGHTING_SENSOR_DELETED_STATUS, deleted: false };
  }
  return {
    scene: {
      ...scene,
      lightingSensors: next.length ? next : undefined,
    },
    status: LIGHTING_SENSOR_DELETED_STATUS,
    deleted: true,
  };
}

export function officialSetLightingSensorKind(
  scene: ProjectSceneV2,
  id: string,
  kind: "occupancy" | "daylight"
): { ok: boolean; scene: ProjectSceneV2; status: string } {
  const list = officialLightingSensorsOf(scene);
  const idx = list.findIndex((s) => s.id === id);
  if (idx < 0) return { ok: false, scene, status: "Lighting sensor not found. / 找不到照明感測點。" };
  const next = list.slice();
  next[idx] = { ...next[idx]!, kind };
  return {
    ok: true,
    scene: { ...scene, lightingSensors: next },
    status: "Lighting sensor kind updated. / 已更新感測點類型。",
  };
}

export function officialFixtureControlRole(
  inst: FixtureInstance
): "normal" | "daylightControlled" | "alwaysOn" | "alwaysOff" {
  return inst.controlRole ?? "normal";
}

export function officialSetFixtureControlRole(
  scene: ProjectSceneV2,
  instanceId: string,
  role: "normal" | "daylightControlled" | "alwaysOn" | "alwaysOff"
): { ok: boolean; scene: ProjectSceneV2; status: string } {
  const idx = scene.instances.findIndex((i) => i.instanceId === instanceId);
  if (idx < 0) return { ok: false, scene, status: "Fixture not found. / 找不到燈具。" };
  const next = scene.instances.slice();
  const cur = next[idx]!;
  if (role === "normal") {
    const { controlRole: _drop, ...rest } = cur;
    next[idx] = rest;
  } else {
    next[idx] = { ...cur, controlRole: role };
  }
  return {
    ok: true,
    scene: { ...scene, instances: next },
    status: "Fixture control role updated. / 已更新燈具控制角色。",
  };
}

/** Assist: rooms that have at least one sensor of each needed kind for planning notes. */
export function officialRoomSensorAssistSummary(
  scene: ProjectSceneV2,
  roomId: string
): { occupancy: number; daylight: number; fixturesDaylight: number; fixturesAlwaysOn: number; fixturesAlwaysOff: number } {
  const sensors = officialLightingSensorsForRoom(scene, roomId);
  const fixtures = scene.instances.filter((i) => i.roomId === roomId);
  return {
    occupancy: sensors.filter((s) => s.kind === "occupancy").length,
    daylight: sensors.filter((s) => s.kind === "daylight").length,
    fixturesDaylight: fixtures.filter((i) => officialFixtureControlRole(i) === "daylightControlled").length,
    fixturesAlwaysOn: fixtures.filter((i) => officialFixtureControlRole(i) === "alwaysOn").length,
    fixturesAlwaysOff: fixtures.filter((i) => officialFixtureControlRole(i) === "alwaysOff").length,
  };
}
