import type { DxfEntity } from "./types";
import {
  officialDxfLayerName,
  officialExtractVisibleCadEntities,
} from "./official-dxf-layers";
import { officialCompressCadEntities } from "./official-cad-compress";
import { officialRobustDxfBounds } from "./dxf";

/** Soft cap so Top-view plan underlays stay transferable and drawable. */
export const OFFICIAL_CAD_DISPLAY_MAX_ENTITIES = 50_000;

const FURNITURE_LAYER_RE =
  /f-?\s*fur|furn|plant|people|chair|naughtone|locker|sofa|table(?!t)/i;
const LOW_PRIORITY_LAYER_RE =
  /hatch|defpoint|tact|anno|ceiling|txt|\btext\b|pattern|eqm|equip/i;
const HIGH_PRIORITY_LAYER_RE =
  /wall|door|glaz|partition|stair|column|grid|slab|a-wall|i-wall|operable/i;

function layerPriority(name: string): number {
  if (HIGH_PRIORITY_LAYER_RE.test(name)) return 0;
  if (FURNITURE_LAYER_RE.test(name)) return 3;
  if (LOW_PRIORITY_LAYER_RE.test(name)) return 2;
  return 1;
}

function entityLength(entity: Pick<DxfEntity, "points">): number {
  const pts = entity.points;
  if (!pts || pts.length < 2) return 0;
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    len += Math.hypot(b.x - a.x, b.y - a.y);
  }
  if (entity && (entity as DxfEntity).closed && pts.length >= 3) {
    const a = pts[pts.length - 1]!;
    const b = pts[0]!;
    len += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return len;
}

/**
 * Layers that start hidden after a large DWG/DXF import or layer backfill so
 * Top view is not flooded by furniture blocks. Architectural layers stay on.
 * Full source remains on the stored file for snap/calibrate/Create rooms/AI.
 */
export function officialCadDefaultHiddenLayerNames(
  entities: ReadonlyArray<Pick<DxfEntity, "layer">>
): string[] {
  const counts = new Map<string, number>();
  for (const entity of entities) {
    const name = officialDxfLayerName(entity.layer);
    counts.set(name, (counts.get(name) || 0) + 1);
  }
  const hidden: string[] = [];
  for (const [name, count] of counts) {
    if (FURNITURE_LAYER_RE.test(name)) {
      hidden.push(name);
      continue;
    }
    if (/hatch/i.test(name) && count >= 2_000) {
      hidden.push(name);
      continue;
    }
    if (count >= 100_000) {
      hidden.push(name);
    }
  }
  return hidden;
}

export type OfficialCadDisplayOptions = {
  maxEntities?: number;
  hiddenLayers?: Iterable<string> | null;
  /**
   * When true (default), drop entities whose centroid falls outside the robust
   * main-cluster bounds so a few garbage coordinates are not drawn.
   */
  clipToRobustBounds?: boolean;
};

/**
 * Build a density-limited linework set for Top-view underlay paint / API
 * responses. Prefers walls and doors, then general layers, and leaves dense
 * furniture for last. Full source must stay available from the stored file.
 */
export function officialCadDisplayEntities(
  entities: ReadonlyArray<DxfEntity>,
  options: OfficialCadDisplayOptions = {}
): DxfEntity[] {
  const maxEntities = Math.max(
    1,
    Math.floor(options.maxEntities ?? OFFICIAL_CAD_DISPLAY_MAX_ENTITIES)
  );
  const hidden = options.hiddenLayers ?? null;
  const visible = officialExtractVisibleCadEntities(
    entities as DxfEntity[],
    hidden
  );
  const clip = options.clipToRobustBounds !== false;
  const robust = clip ? officialRobustDxfBounds(visible) : null;
  const pad = robust
    ? Math.max(
        1,
        0.02 *
          Math.max(robust.maxX - robust.minX, robust.maxY - robust.minY, 1)
      )
    : 0;

  type Ranked = { entity: DxfEntity; priority: number; length: number };
  const ranked: Ranked[] = [];
  for (const entity of visible) {
    if (!entity.points || entity.points.length < 2) continue;
    if (robust) {
      let cx = 0;
      let cy = 0;
      for (const p of entity.points) {
        cx += p.x;
        cy += p.y;
      }
      cx /= entity.points.length;
      cy /= entity.points.length;
      if (
        cx < robust.minX - pad ||
        cx > robust.maxX + pad ||
        cy < robust.minY - pad ||
        cy > robust.maxY + pad
      ) {
        continue;
      }
    }
    const name = officialDxfLayerName(entity.layer);
    ranked.push({
      entity,
      priority: layerPriority(name),
      length: entityLength(entity),
    });
  }
  ranked.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    return b.length - a.length;
  });

  const picked: DxfEntity[] = [];
  for (const row of ranked) {
    if (picked.length >= maxEntities) break;
    picked.push(row.entity);
  }
  return officialCompressCadEntities(picked);
}
