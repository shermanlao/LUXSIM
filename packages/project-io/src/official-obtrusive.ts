/**
 * Outdoor obtrusive-light observers: vertical illuminance at a facade/check point.
 * Assist limit only — not a certified CIE 150 / EN 12464-2 assessment.
 */
import type { PhotometricData } from "../../photometry/src/types";
import { directIlluminance } from "../../solver/src/direct";
import type { LuminaireInstance } from "../../solver/src/types";
import { officialFixtureAimTiltDeg } from "./official-aim-tilt";
import { officialFixtureContributesToNormal } from "./emergency-fixtures";
import type {
  FixtureInstance,
  OfficialObtrusiveObserver,
  ObtrusiveObserverResult,
  ProjectSceneV2,
  Vec2,
} from "./types";

/** Assist vertical illuminance limit (lx) for residential-style check — not certification. */
export const OBTRUSIVE_ASSIST_EV_MAX_LX = 25;
export const OBTRUSIVE_DEFAULT_HEIGHT_M = 1.5;

export const OBTRUSIVE_ADDED_STATUS = "Obtrusive-light observer added. / 已加入溢光觀測點。";
export const OBTRUSIVE_DELETED_STATUS = "Obtrusive-light observer deleted. / 已刪除溢光觀測點。";
export const OBTRUSIVE_UPDATED_STATUS = "Obtrusive-light observer updated. / 已更新溢光觀測點。";
export const OBTRUSIVE_DRAW_HINT_STATUS =
  "Click on Top to place an obtrusive-light observer. Esc cancels. / 於俯視圖點一下放置溢光觀測點。Esc 取消。";

export function officialObtrusiveObserversOf(scene: ProjectSceneV2): OfficialObtrusiveObserver[] {
  return Array.isArray(scene.obtrusiveObservers) ? scene.obtrusiveObservers : [];
}

export function officialObtrusiveObserversForStorey(
  scene: ProjectSceneV2,
  storeyId: string
): OfficialObtrusiveObserver[] {
  return officialObtrusiveObserversOf(scene).filter((o) => o.storeyId === storeyId);
}

export function officialDefaultObtrusiveName(n: number): string {
  return `Obtrusive observer ${n} / 溢光觀測點 ${n}`;
}

export function officialNextObtrusiveName(scene: ProjectSceneV2): string {
  let n = officialObtrusiveObserversOf(scene).length + 1;
  const used = new Set(officialObtrusiveObserversOf(scene).map((o) => o.name));
  while (used.has(officialDefaultObtrusiveName(n))) n += 1;
  return officialDefaultObtrusiveName(n);
}

export function officialAddObtrusiveObserver(
  scene: ProjectSceneV2,
  input: { id: string; storeyId: string; position: Vec2; heightM?: number; facingDeg?: number; name?: string }
): { ok: true; scene: ProjectSceneV2; observer: OfficialObtrusiveObserver; status: string } | { ok: false; scene: ProjectSceneV2; status: string } {
  if (!scene.storeys.some((s) => s.id === input.storeyId)) {
    return { ok: false, scene, status: "Select a storey first. / 請先選取樓層。" };
  }
  if (!Number.isFinite(input.position.x) || !Number.isFinite(input.position.y)) {
    return { ok: false, scene, status: "Invalid observer position. / 觀測點位置無效。" };
  }
  const observer: OfficialObtrusiveObserver = {
    id: input.id,
    storeyId: input.storeyId,
    name: input.name?.trim() || officialNextObtrusiveName(scene),
    position: { x: input.position.x, y: input.position.y },
    heightM:
      typeof input.heightM === "number" && Number.isFinite(input.heightM) && input.heightM >= 0
        ? input.heightM
        : OBTRUSIVE_DEFAULT_HEIGHT_M,
    facingDeg:
      typeof input.facingDeg === "number" && Number.isFinite(input.facingDeg)
        ? ((input.facingDeg % 360) + 360) % 360
        : 0,
  };
  return {
    ok: true,
    scene: { ...scene, obtrusiveObservers: [...officialObtrusiveObserversOf(scene), observer] },
    observer,
    status: OBTRUSIVE_ADDED_STATUS,
  };
}

export function officialDeleteObtrusiveObserver(
  scene: ProjectSceneV2,
  id: string
): { scene: ProjectSceneV2; status: string; deleted: boolean } {
  const existing = officialObtrusiveObserversOf(scene);
  const next = existing.filter((o) => o.id !== id);
  if (next.length === existing.length) {
    return { scene, status: OBTRUSIVE_DELETED_STATUS, deleted: false };
  }
  return {
    scene: { ...scene, obtrusiveObservers: next.length ? next : undefined },
    status: OBTRUSIVE_DELETED_STATUS,
    deleted: true,
  };
}

export function officialUpdateObtrusiveObserver(
  scene: ProjectSceneV2,
  id: string,
  patch: { name?: string; heightM?: number; facingDeg?: number }
): { ok: true; scene: ProjectSceneV2; observer: OfficialObtrusiveObserver; status: string } | { ok: false; scene: ProjectSceneV2; status: string } {
  const existing = officialObtrusiveObserversOf(scene);
  const idx = existing.findIndex((o) => o.id === id);
  if (idx < 0) {
    return { ok: false, scene, status: "Obtrusive-light observer not found. / 找不到溢光觀測點。" };
  }
  const cur = existing[idx]!;
  let name = cur.name;
  if (typeof patch.name === "string") {
    const trimmed = patch.name.trim();
    if (!trimmed) {
      return { ok: false, scene, status: "Enter a name. / 請輸入名稱。" };
    }
    name = trimmed;
  }
  let heightM = cur.heightM;
  if (typeof patch.heightM === "number" && Number.isFinite(patch.heightM)) {
    if (patch.heightM < 0) {
      return { ok: false, scene, status: "Height must be ≥ 0. / 高度須 ≥ 0。" };
    }
    heightM = patch.heightM;
  }
  let facingDeg = cur.facingDeg;
  if (typeof patch.facingDeg === "number" && Number.isFinite(patch.facingDeg)) {
    facingDeg = ((patch.facingDeg % 360) + 360) % 360;
  }
  const observer: OfficialObtrusiveObserver = { ...cur, name, heightM, facingDeg };
  const next = existing.slice();
  next[idx] = observer;
  return {
    ok: true,
    scene: { ...scene, obtrusiveObservers: next },
    observer,
    status: OBTRUSIVE_UPDATED_STATUS,
  };
}

/** Move a placed obtrusive-light observer in plan on its storey. */
export function officialMoveObtrusiveObserver(
  scene: ProjectSceneV2,
  id: string,
  position: Vec2
): { ok: true; scene: ProjectSceneV2; observer: OfficialObtrusiveObserver; status: string } | { ok: false; scene: ProjectSceneV2; status: string } {
  const existing = officialObtrusiveObserversOf(scene);
  const idx = existing.findIndex((o) => o.id === id);
  if (idx < 0) {
    return { ok: false, scene, status: "Obtrusive-light observer not found. / 找不到溢光觀測點。" };
  }
  if (!Number.isFinite(position.x) || !Number.isFinite(position.y)) {
    return { ok: false, scene, status: "Invalid observer position. / 觀測點位置無效。" };
  }
  const cur = existing[idx]!;
  const observer: OfficialObtrusiveObserver = { ...cur, position: { x: position.x, y: position.y } };
  const next = existing.slice();
  next[idx] = observer;
  return {
    ok: true,
    scene: { ...scene, obtrusiveObservers: next },
    observer,
    status: "Obtrusive-light observer moved. / 已移動溢光觀測點。",
  };
}

export function officialNormalizeObtrusiveObservers(
  raw: OfficialObtrusiveObserver[] | undefined,
  scene: ProjectSceneV2
): OfficialObtrusiveObserver[] {
  if (!Array.isArray(raw) || !raw.length) return [];
  const storeyIds = new Set(scene.storeys.map((s) => s.id));
  const out: OfficialObtrusiveObserver[] = [];
  const seen = new Set<string>();
  for (const row of raw) {
    if (!row || !row.id || seen.has(row.id) || !storeyIds.has(row.storeyId)) continue;
    if (!row.position || !Number.isFinite(row.position.x) || !Number.isFinite(row.position.y)) continue;
    seen.add(row.id);
    out.push({
      id: row.id,
      storeyId: row.storeyId,
      name: typeof row.name === "string" && row.name.trim() ? row.name.trim() : officialDefaultObtrusiveName(out.length + 1),
      position: { x: row.position.x, y: row.position.y },
      heightM:
        typeof row.heightM === "number" && Number.isFinite(row.heightM) && row.heightM >= 0
          ? row.heightM
          : OBTRUSIVE_DEFAULT_HEIGHT_M,
      facingDeg:
        typeof row.facingDeg === "number" && Number.isFinite(row.facingDeg)
          ? ((row.facingDeg % 360) + 360) % 360
          : 0,
    });
  }
  return out;
}

function buildStoreyLuminaires(
  instances: FixtureInstance[],
  storeyId: string,
  photometry: Record<string, PhotometricData>,
  wattsById?: Record<string, number | null | undefined>
): LuminaireInstance[] {
  const out: LuminaireInstance[] = [];
  for (const inst of instances) {
    if (inst.storeyId !== storeyId) continue;
    if (!officialFixtureContributesToNormal(inst)) continue;
    const photo = photometry[inst.luminaireId];
    if (!photo || !Array.isArray(photo.intensities)) continue;
    out.push({
      id: inst.instanceId,
      name: inst.name,
      position: { x: inst.position.x, y: inst.position.y, z: inst.position.z },
      rotationDeg: inst.rotationDeg,
      tiltDeg: officialFixtureAimTiltDeg(inst),
      photometry: photo,
      watts: wattsById?.[inst.luminaireId] ?? photo.watts,
    });
  }
  return out;
}

export async function calculateSceneStoreyObtrusiveObservers(
  scene: ProjectSceneV2,
  storeyId: string,
  instances: FixtureInstance[],
  photometry: Record<string, PhotometricData>,
  wattsById?: Record<string, number | null | undefined>
): Promise<{ results: ObtrusiveObserverResult[] }> {
  const observers = officialObtrusiveObserversForStorey(scene, storeyId);
  if (!observers.length) return { results: [] };
  const luminaires = buildStoreyLuminaires(instances, storeyId, photometry, wattsById);
  const results: ObtrusiveObserverResult[] = [];
  for (const obs of observers) {
    const rad = (obs.facingDeg * Math.PI) / 180;
    // Facing: 0° = +Y (same as fixture heading 0).
    const normal = { x: Math.sin(rad), y: Math.cos(rad), z: 0 };
    const point = { x: obs.position.x, y: obs.position.y, z: obs.heightM };
    let ev = 0;
    for (const lum of luminaires) {
      ev += directIlluminance(point, normal, lum, null);
    }
    results.push({
      id: `obtrusive-result-${obs.id}`,
      storeyId,
      observerId: obs.id,
      name: obs.name,
      position: { ...obs.position },
      heightM: obs.heightM,
      facingDeg: obs.facingDeg,
      ev,
      assistCheck: {
        maxLx: OBTRUSIVE_ASSIST_EV_MAX_LX,
        pass: ev <= OBTRUSIVE_ASSIST_EV_MAX_LX,
      },
    });
  }
  return { results };
}
