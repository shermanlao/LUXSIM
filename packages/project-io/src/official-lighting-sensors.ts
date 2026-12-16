/**
 * Lighting-control sensor planning assist (occupancy / daylight points).
 * Design assist only — not EN 15193 daylight-autonomy certification.
 */
import { roomBounds } from "./geometry";
import { resolveMaintenanceFactor } from "./maintenance-factor";
import type {
  FixtureInstance,
  RoomV2,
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

export const LIGHTING_SENSOR_COVERAGE_SET_STATUS =
  "Lighting sensor coverage radius updated. / 已更新感測點覆蓋半徑。";

/** Set the plan coverage radius (metres, clamped 0.5–30). Planning mark only. */
export function officialSetLightingSensorCoverageRadius(
  scene: ProjectSceneV2,
  id: string,
  coverageRadiusM: number
): { ok: boolean; scene: ProjectSceneV2; status: string } {
  const list = officialLightingSensorsOf(scene);
  const idx = list.findIndex((s) => s.id === id);
  if (idx < 0) return { ok: false, scene, status: "Lighting sensor not found. / 找不到照明感測點。" };
  if (!Number.isFinite(coverageRadiusM)) {
    return { ok: false, scene, status: "Enter a coverage radius. / 請輸入覆蓋半徑。" };
  }
  const next = list.slice();
  next[idx] = { ...next[idx]!, coverageRadiusM: officialClampCoverageRadiusM(coverageRadiusM) };
  return { ok: true, scene: { ...scene, lightingSensors: next }, status: LIGHTING_SENSOR_COVERAGE_SET_STATUS };
}

export const LIGHTING_SENSOR_HEIGHT_SET_STATUS =
  "Lighting sensor height updated. / 已更新感測點高度。";

/**
 * Set the stored sensor height (metres, clamped 0.5-10 like placement).
 * Planning property only - does not change calculated results or the
 * daylight-control assist, which samples the workplane under the sensor.
 */
export function officialSetLightingSensorHeight(
  scene: ProjectSceneV2,
  id: string,
  heightM: number
): { ok: boolean; scene: ProjectSceneV2; status: string } {
  const list = officialLightingSensorsOf(scene);
  const idx = list.findIndex((s) => s.id === id);
  if (idx < 0) return { ok: false, scene, status: "Lighting sensor not found. / 找不到照明感測點。" };
  if (!Number.isFinite(heightM)) {
    return { ok: false, scene, status: "Enter a sensor height. / 請輸入感測高度。" };
  }
  const next = list.slice();
  next[idx] = { ...next[idx]!, heightM: officialClampSensorHeightM(heightM) };
  return { ok: true, scene: { ...scene, lightingSensors: next }, status: LIGHTING_SENSOR_HEIGHT_SET_STATUS };
}

/**
 * Move a placed lighting sensor in plan. The sensor stays in its own room
 * (placement requires a click inside a room).
 */
export function officialMoveLightingSensor(
  scene: ProjectSceneV2,
  id: string,
  position: Vec2
): { ok: boolean; scene: ProjectSceneV2; status: string } {
  const list = officialLightingSensorsOf(scene);
  const idx = list.findIndex((s) => s.id === id);
  if (idx < 0) return { ok: false, scene, status: "Lighting sensor not found. / 找不到照明感測點。" };
  if (!Number.isFinite(position.x) || !Number.isFinite(position.y)) {
    return { ok: false, scene, status: "Invalid sensor position. / 感測點位置無效。" };
  }
  const cur = list[idx]!;
  const room = scene.rooms.find((r) => r.id === cur.roomId);
  if (!room) return { ok: false, scene, status: LIGHTING_SENSOR_REFUSE_NO_ROOM_STATUS };
  if (!pointInRoomPolygon(position, room.polygon)) {
    return { ok: false, scene, status: "Lighting sensor must stay inside its room. / 照明感測點須留在所屬房間內。" };
  }
  if (Math.abs(cur.position.x - position.x) < 1e-9 && Math.abs(cur.position.y - position.y) < 1e-9) {
    return { ok: true, scene, status: "" };
  }
  const next = list.slice();
  next[idx] = { ...cur, position: { x: position.x, y: position.y } };
  return {
    ok: true,
    scene: { ...scene, lightingSensors: next },
    status: "Lighting sensor moved. / 已移動照明感測點。",
  };
}

export type OfficialSensorCoverageAssist = {
  radiusM: number;
  /** Fixtures of the sensor's room whose plan position is inside the coverage circle. */
  fixturesInCoverage: number;
  roomFixtures: number;
  /** Share of the room floor area inside the coverage circle (plan sampling, 0–1). */
  roomAreaShare: number;
  /** Daylight-controlled fixtures of the room inside the coverage circle. */
  daylightControlledInCoverage: number;
};

function pointInRoomPolygon(pt: Vec2, poly: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a.y > pt.y !== b.y > pt.y && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * Planning assist from geometry only: which room fixtures lie inside the plan
 * coverage circle, and how much of the room floor the circle covers.
 * Not a sensor detection or control calculation, and not EN 15193.
 */
export function officialSensorCoverageAssist(
  scene: ProjectSceneV2,
  sensorId: string
): OfficialSensorCoverageAssist | null {
  const sensor = officialLightingSensorsOf(scene).find((s) => s.id === sensorId);
  if (!sensor) return null;
  const room = scene.rooms.find((r) => r.id === sensor.roomId);
  if (!room || room.polygon.length < 3) return null;
  const radiusM = officialClampCoverageRadiusM(
    sensor.coverageRadiusM ?? LIGHTING_SENSOR_DEFAULT_COVERAGE_M
  );
  const r2 = radiusM * radiusM;
  const fixtures = scene.instances.filter((i) => i.roomId === room.id);
  const inside = fixtures.filter((f) => {
    const dx = f.position.x - sensor.position.x;
    const dy = f.position.y - sensor.position.y;
    return dx * dx + dy * dy <= r2 + 1e-9;
  });
  const xs = room.polygon.map((p) => p.x);
  const ys = room.polygon.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const n = 60;
  const sx = (maxX - minX) / n;
  const sy = (maxY - minY) / n;
  let inRoom = 0;
  let inBoth = 0;
  for (let j = 0; j < n; j += 1) {
    for (let i = 0; i < n; i += 1) {
      const pt = { x: minX + (i + 0.5) * sx, y: minY + (j + 0.5) * sy };
      if (!pointInRoomPolygon(pt, room.polygon)) continue;
      inRoom += 1;
      const dx = pt.x - sensor.position.x;
      const dy = pt.y - sensor.position.y;
      if (dx * dx + dy * dy <= r2) inBoth += 1;
    }
  }
  return {
    radiusM,
    fixturesInCoverage: inside.length,
    roomFixtures: fixtures.length,
    roomAreaShare: inRoom > 0 ? inBoth / inRoom : 0,
    daylightControlledInCoverage: inside.filter((f) => f.controlRole === "daylightControlled").length,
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

export type OfficialDaylightSensorControlAssist =
  | {
      status: "ok";
      /** Daylight illuminance on the workplane under the sensor (lux). */
      daylightLux: number;
      /** Maintained electric illuminance on the workplane under the sensor (lux). */
      electricMaintainedLux: number;
      targetLux: number;
      /** Estimated dim level of the daylight-controlled fixtures (0–1). */
      dimLevel: number;
      maintenanceFactor: number;
    }
  | { status: "no-daylight" | "no-electric" | "no-target" | "no-sample" };

type GridLike = {
  originX: number;
  originY: number;
  spacing: number;
  nx: number;
  ny: number;
  lux: number[];
};

/** Bilinear sample of a room grid at a world plan point; null outside the grid. */
function sampleRoomGrid(grid: GridLike, room: RoomV2, pt: Vec2): number | null {
  if (!(grid.spacing > 0) || grid.nx < 1 || grid.ny < 1) return null;
  const b = roomBounds(room);
  const fx = (pt.x - b.minX - grid.originX) / grid.spacing;
  const fy = (pt.y - b.minY - grid.originY) / grid.spacing;
  if (fx < -1e-9 || fy < -1e-9 || fx > grid.nx - 1 + 1e-9 || fy > grid.ny - 1 + 1e-9) return null;
  const i0 = Math.min(grid.nx - 1, Math.max(0, Math.floor(fx)));
  const j0 = Math.min(grid.ny - 1, Math.max(0, Math.floor(fy)));
  const i1 = Math.min(grid.nx - 1, i0 + 1);
  const j1 = Math.min(grid.ny - 1, j0 + 1);
  const tx = Math.min(1, Math.max(0, fx - i0));
  const ty = Math.min(1, Math.max(0, fy - j0));
  const at = (i: number, j: number) => grid.lux[j * grid.nx + i] ?? 0;
  const a = at(i0, j0) * (1 - tx) + at(i1, j0) * tx;
  const c = at(i0, j1) * (1 - tx) + at(i1, j1) * tx;
  const v = a * (1 - ty) + c * ty;
  return Number.isFinite(v) ? v : null;
}

/**
 * Design-assist daylight-control estimate for one daylight sensor:
 * reads the calculated daylight and electric workplane illuminance under the
 * sensor and estimates the dim level at which maintained electric light plus
 * daylight meets the room's EN assist maintained target.
 * Does not change calculated illuminance or energy. Not EN 15193, not certified.
 */
export function officialDaylightSensorControlAssist(
  scene: ProjectSceneV2,
  sensorId: string,
  daylight: { grid: GridLike } | null | undefined,
  electric: { grid: GridLike } | null | undefined,
  targetMaintainedLux: number | null | undefined): OfficialDaylightSensorControlAssist | null {
  const sensor = officialLightingSensorsOf(scene).find((s) => s.id === sensorId);
  if (!sensor || sensor.kind !== "daylight") return null;
  const room = scene.rooms.find((r) => r.id === sensor.roomId);
  if (!room) return null;
  if (!daylight?.grid?.lux?.length) return { status: "no-daylight" };
  if (!electric?.grid?.lux?.length) return { status: "no-electric" };
  if (targetMaintainedLux == null || !(targetMaintainedLux > 0)) return { status: "no-target" };
  const d = sampleRoomGrid(daylight.grid, room, sensor.position);
  const e = sampleRoomGrid(electric.grid, room, sensor.position);
  if (d == null || e == null) return { status: "no-sample" };
  const mf = resolveMaintenanceFactor({
    maintenanceFactor: room.calc.maintenanceFactor,
    mfBreakdown: room.calc.mfBreakdown,
  }).mf;
  const em = Math.max(0, e) * (Number.isFinite(mf) && mf > 0 ? mf : 1);
  const dl = Math.max(0, d);
  let dim = 1;
  if (dl >= targetMaintainedLux) dim = 0;
  else if (em > 1e-9) dim = Math.min(1, Math.max(0, (targetMaintainedLux - dl) / em));
  return {
    status: "ok",
    daylightLux: dl,
    electricMaintainedLux: em,
    targetLux: targetMaintainedLux,
    dimLevel: dim,
    maintenanceFactor: Number.isFinite(mf) && mf > 0 ? mf : 1,
  };
}
