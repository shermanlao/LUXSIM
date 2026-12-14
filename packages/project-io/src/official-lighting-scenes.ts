/**
 * Named lighting scenes: per-fixture dim factors (0–1).
 * Active scene scales direct/interreflected luminous intensity in calc.
 */
import type { FixtureInstance, OfficialLightingScene, ProjectSceneV2 } from "./types";

export const LIGHTING_SCENE_DEFAULT_DIM = 1;
export const LIGHTING_SCENE_ADDED_STATUS = "Lighting scene added. / 已加入照明情境。";
export const LIGHTING_SCENE_DELETED_STATUS = "Lighting scene deleted. / 已刪除照明情境。";
export const LIGHTING_SCENE_ACTIVATED_STATUS = "Lighting scene activated. / 已啟用照明情境。";

export function officialLightingScenesOf(scene: ProjectSceneV2): OfficialLightingScene[] {
  return Array.isArray(scene.lightingScenes) ? scene.lightingScenes : [];
}

export function officialActiveLightingSceneId(scene: ProjectSceneV2): string | null {
  return scene.activeLightingSceneId ?? null;
}

export function officialActiveLightingScene(scene: ProjectSceneV2): OfficialLightingScene | null {
  const id = officialActiveLightingSceneId(scene);
  if (!id) return null;
  return officialLightingScenesOf(scene).find((s) => s.id === id) ?? null;
}

export function officialClampSceneDim(raw: number): number {
  if (!Number.isFinite(raw)) return LIGHTING_SCENE_DEFAULT_DIM;
  return Math.min(1, Math.max(0, raw));
}

export function officialFixtureSceneDim(scene: ProjectSceneV2, instanceId: string): number {
  const active = officialActiveLightingScene(scene);
  if (!active?.dimByInstanceId) return LIGHTING_SCENE_DEFAULT_DIM;
  const v = active.dimByInstanceId[instanceId];
  if (v == null || !Number.isFinite(v)) return LIGHTING_SCENE_DEFAULT_DIM;
  return officialClampSceneDim(v);
}

export function officialDefaultLightingSceneName(n: number): string {
  return `Lighting scene ${n} / 照明情境 ${n}`;
}

export function officialNextLightingSceneName(scene: ProjectSceneV2): string {
  let n = officialLightingScenesOf(scene).length + 1;
  const used = new Set(officialLightingScenesOf(scene).map((s) => s.name));
  while (used.has(officialDefaultLightingSceneName(n))) n += 1;
  return officialDefaultLightingSceneName(n);
}

export function officialNormalizeLightingScenes(
  raw: OfficialLightingScene[] | undefined
): OfficialLightingScene[] {
  if (!Array.isArray(raw) || !raw.length) return [];
  const out: OfficialLightingScene[] = [];
  const seen = new Set<string>();
  for (const row of raw) {
    if (!row || !row.id || seen.has(row.id)) continue;
    seen.add(row.id);
    const dimByInstanceId: Record<string, number> = {};
    if (row.dimByInstanceId && typeof row.dimByInstanceId === "object") {
      for (const [k, v] of Object.entries(row.dimByInstanceId)) {
        if (typeof v === "number" && Number.isFinite(v)) {
          dimByInstanceId[k] = officialClampSceneDim(v);
        }
      }
    }
    out.push({
      id: row.id,
      name:
        typeof row.name === "string" && row.name.trim()
          ? row.name.trim()
          : officialDefaultLightingSceneName(out.length + 1),
      dimByInstanceId: Object.keys(dimByInstanceId).length ? dimByInstanceId : undefined,
    });
  }
  return out;
}

export function officialAddLightingScene(
  scene: ProjectSceneV2,
  input: { id: string; name?: string }
): { ok: true; scene: ProjectSceneV2; sceneRow: OfficialLightingScene; status: string } {
  const sceneRow: OfficialLightingScene = {
    id: input.id,
    name: input.name?.trim() || officialNextLightingSceneName(scene),
  };
  return {
    ok: true,
    scene: {
      ...scene,
      lightingScenes: [...officialLightingScenesOf(scene), sceneRow],
      activeLightingSceneId: scene.activeLightingSceneId ?? sceneRow.id,
    },
    sceneRow,
    status: LIGHTING_SCENE_ADDED_STATUS,
  };
}

export function officialDeleteLightingScene(
  scene: ProjectSceneV2,
  id: string
): { scene: ProjectSceneV2; status: string; deleted: boolean } {
  const existing = officialLightingScenesOf(scene);
  const next = existing.filter((s) => s.id !== id);
  if (next.length === existing.length) {
    return { scene, status: LIGHTING_SCENE_DELETED_STATUS, deleted: false };
  }
  const active =
    scene.activeLightingSceneId === id
      ? next[0]?.id ?? null
      : scene.activeLightingSceneId ?? null;
  return {
    scene: {
      ...scene,
      lightingScenes: next.length ? next : undefined,
      activeLightingSceneId: active,
    },
    status: LIGHTING_SCENE_DELETED_STATUS,
    deleted: true,
  };
}

export function officialRenameLightingScene(
  scene: ProjectSceneV2,
  id: string,
  name: string
): { ok: boolean; scene: ProjectSceneV2; status: string } {
  const trimmed = name.trim();
  if (!trimmed) {
    return { ok: false, scene, status: "Enter a lighting scene name. / 請輸入照明情境名稱。" };
  }
  const scenesList = officialLightingScenesOf(scene);
  const idx = scenesList.findIndex((s) => s.id === id);
  if (idx < 0) return { ok: false, scene, status: "Lighting scene not found. / 找不到照明情境。" };
  const next = scenesList.slice();
  next[idx] = { ...next[idx]!, name: trimmed };
  return {
    ok: true,
    scene: { ...scene, lightingScenes: next },
    status: "Lighting scene renamed. / 已重新命名照明情境。",
  };
}

export function officialSetActiveLightingScene(
  scene: ProjectSceneV2,
  id: string | null
): { scene: ProjectSceneV2; status: string } {
  if (id == null) {
    return {
      scene: { ...scene, activeLightingSceneId: null },
      status: "No lighting scene active (full output). / 未啟用照明情境（全輸出）。",
    };
  }
  if (!officialLightingScenesOf(scene).some((s) => s.id === id)) {
    return { scene, status: "Lighting scene not found. / 找不到照明情境。" };
  }
  return {
    scene: { ...scene, activeLightingSceneId: id },
    status: LIGHTING_SCENE_ACTIVATED_STATUS,
  };
}

export function officialSetFixtureSceneDim(
  scene: ProjectSceneV2,
  sceneId: string,
  instanceId: string,
  dim: number
): { ok: boolean; scene: ProjectSceneV2; status: string } {
  const scenes = officialLightingScenesOf(scene);
  const idx = scenes.findIndex((s) => s.id === sceneId);
  if (idx < 0) return { ok: false, scene, status: "Lighting scene not found. / 找不到照明情境。" };
  if (!scene.instances.some((i: FixtureInstance) => i.instanceId === instanceId)) {
    return { ok: false, scene, status: "Fixture not found. / 找不到燈具。" };
  }
  const next = scenes.slice();
  const row = { ...next[idx]! };
  const dims = { ...(row.dimByInstanceId ?? {}) };
  const d = officialClampSceneDim(dim);
  if (Math.abs(d - 1) < 1e-9) delete dims[instanceId];
  else dims[instanceId] = d;
  row.dimByInstanceId = Object.keys(dims).length ? dims : undefined;
  next[idx] = row;
  return {
    ok: true,
    scene: { ...scene, lightingScenes: next },
    status: "Scene dim updated. / 已更新情境調光。",
  };
}

export function officialSceneDimByInstanceId(scene: ProjectSceneV2): Record<string, number> | null {
  const active = officialActiveLightingScene(scene);
  if (!active?.dimByInstanceId) return null;
  return active.dimByInstanceId;
}
