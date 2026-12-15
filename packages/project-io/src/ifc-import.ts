import type { OfficialFurniture, ProjectSceneV2, RoomV2, Storey, Vec2 } from "./types";
import { defaultSceneV2 } from "./migrate";
import { pointInPolygon, rectPolygon } from "./geometry";
import { officialNewRoom } from "./new-room-defaults";
import { officialValidateSimplePolygon } from "./official-storey-outline";
import {
  OFFICIAL_DEFAULT_FURNITURE_REFLECTANCE,
  officialNormalizeFurnitureRotationDeg,
} from "./official-furniture";

export interface IfcImportResult {
  scene: ProjectSceneV2;
  warnings: string[];
  /** Spaces whose official room polygon came from readable IFC footprint geometry. */
  footprintRooms: number;
  /** Spaces that fell back to the default 5×4 m box. */
  fallbackRooms: number;
  /** IfcFurnishingElement objects imported as official furniture boxes. */
  furnitureCount: number;
}

/**
 * Lightweight IFC STEP text import:
 * - IfcBuildingStorey → storeys (Name, then LongName; never the GlobalId token)
 * - IfcSpace → rooms (same label rule)
 * - When space (or storey) geometry can be read as a plan footprint
 *   (IfcExtrudedAreaSolid / closed profile / polyline / indexed polycurve +
 *   placements), create an official simple-polygon room from that footprint.
 * - Missing or unreadable geometry keeps the previous default 5×4 m box and
 *   adds an import warning — shapes are never invented.
 * - IfcRelAggregates / IfcRelContainedInSpatialStructure assign spaces to storeys
 * - IfcFurnishingElement with readable extruded footprints become official furniture
 *   boxes (length unit conversion applied). Lighting terminals are not re-imported
 *   as editable fixtures in this slice (export still writes them for BIM round-trip
 *   of geometry markers).
 * Full mesh visualization remains out of scope; underlay kind "ifc" marks source.
 */
export function importIfcText(text: string, projectName = "IFC Import"): IfcImportResult {
  const warnings: string[] = [];
  const entities = parseIfcEntities(text);
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const lengthScale = ifcLengthUnitToMetres(entities, byId);
  const storeys: Storey[] = [];
  const storeyEntityIds = new Set<string>();

  for (const entity of entities) {
    if (entity.type !== "IFCBUILDINGSTOREY") continue;
    const name = ifcDisplayName(entity.args) || `Storey ${storeys.length + 1}`;
    const elev = extractStoreyElevation(entity.args) * lengthScale;
    const storey: Storey = {
      id: `ifc_storey_${entity.id}`,
      name,
      elevationM: elev,
      heightM: 3.0,
    };
    const storeyFootprint = scaleFootprint(footprintForProduct(entity, byId), lengthScale);
    if (storeyFootprint) {
      const valid = officialValidateSimplePolygon(storeyFootprint);
      if (valid.ok) storey.outline = valid.ring;
    }
    storeys.push(storey);
    storeyEntityIds.add(entity.id);
  }

  if (!storeys.length) {
    warnings.push(
      "No IfcBuildingStorey found — created default GF / 找不到 IfcBuildingStorey — 已建立預設 GF"
    );
    storeys.push(...defaultSceneV2().storeys);
  }

  const parentOf = buildSpatialParentMap(entities);
  const rooms: RoomV2[] = [];
  const spaceEntities = entities.filter((entity) => entity.type === "IFCSPACE");
  let unassigned = 0;
  let footprintRooms = 0;
  let fallbackRooms = 0;
  const fallbackNames: string[] = [];

  spaceEntities.forEach((entity, spaceIndex) => {
    const name = ifcDisplayName(entity.args) || `Space ${spaceIndex + 1}`;
    const storeyEntityId = resolveStoreyEntityId(entity.id, parentOf, storeyEntityIds);
    const storey = storeyEntityId
      ? storeys.find((item) => item.id === `ifc_storey_${storeyEntityId}`)
      : undefined;
    if (!storey) unassigned += 1;
    const assigned = storey ?? storeys[0]!;
    const ox = (spaceIndex % 4) * 6;
    const oy = Math.floor(spaceIndex / 4) * 6;
    let polygon = rectPolygon(ox, oy, 5, 4);
    let usedFootprint = false;
    const footprint = scaleFootprint(footprintForProduct(entity, byId), lengthScale);
    if (footprint) {
      const valid = officialValidateSimplePolygon(footprint);
      if (valid.ok) {
        polygon = valid.ring;
        usedFootprint = true;
      } else {
        fallbackNames.push(name);
      }
    } else {
      fallbackNames.push(name);
    }
    if (usedFootprint) footprintRooms += 1;
    else fallbackRooms += 1;

    const room = officialNewRoom({
      id: `ifc_space_${entity.id}`,
      storeyId: assigned.id,
      name,
      polygon,
      heightM: assigned.heightM,
    });
    rooms.push(room);
  });

  if (!rooms.length) {
    warnings.push(
      "No IfcSpace found — draw rooms manually on imported storeys / 找不到 IfcSpace — 請在已匯入樓層上手動畫房"
    );
  } else if (unassigned > 0) {
    const fallback = storeys[0]!.name;
    warnings.push(
      unassigned === 1
        ? `No spatial containment for 1 space — placed on ${fallback} / 1 個空間沒有空間從屬 — 已放在 ${fallback}`
        : `No spatial containment for ${unassigned} spaces — placed on ${fallback} / ${unassigned} 個空間沒有空間從屬 — 已放在 ${fallback}`
    );
  }

  if (fallbackRooms > 0 && rooms.length > 0) {
    const listed =
      fallbackNames.length <= 3
        ? fallbackNames.map((n) => `"${n}"`).join(", ")
        : `${fallbackNames
            .slice(0, 3)
            .map((n) => `"${n}"`)
            .join(", ")} +${fallbackNames.length - 3} more`;
    warnings.push(
      fallbackRooms === 1
        ? `1 space used the default 5×4 m box (geometry missing or unreadable: ${listed}) / 1 個空間使用預設 5×4 m 盒子（缺少或無法讀取幾何：${listed}）`
        : `${fallbackRooms} spaces used default 5×4 m boxes (geometry missing or unreadable: ${listed}) / ${fallbackRooms} 個空間使用預設 5×4 m 盒子（缺少或無法讀取幾何：${listed}）`
    );
  }

  // Furniture from IfcFurnishingElement
  const furniture: OfficialFurniture[] = [];
  const containedStoreyOf = buildContainedStoreyMap(entities, storeyEntityIds);
  for (const entity of entities) {
    if (entity.type !== "IFCFURNISHINGELEMENT") continue;
    const name = ifcDisplayName(entity.args) || `Furniture ${furniture.length + 1}`;
    const footprint = scaleFootprint(footprintForProduct(entity, byId), lengthScale);
    if (!footprint || footprint.length < 3) {
      warnings.push(
        `Furniture "${name}" skipped — footprint unreadable / 家具「${name}」略過 — 無法讀取平面輪廓`
      );
      continue;
    }
    // Oriented box: use the furniture placement's local +X so rotated boxes keep
    // their size and plan rotation on round-trip (axis-aligned bounds lost both).
    const placement = placementTransform(byId.get(parseIfcRef(entity.args[5]) ?? ""), byId);
    const box = orientedFurnitureBox(footprint, placement);
    const widthM = Math.max(0.05, box.widthM);
    const depthM = Math.max(0.05, box.depthM);
    const center = box.center;
    const heightM = Math.max(
      0.05,
      extrudedHeightForProduct(entity, byId) * lengthScale || 1
    );
    const storeyEntityId =
      containedStoreyOf.get(entity.id) ??
      resolveStoreyEntityId(entity.id, parentOf, storeyEntityIds);
    const storey = storeyEntityId
      ? storeys.find((item) => item.id === `ifc_storey_${storeyEntityId}`)
      : storeys[0];
    if (!storey) continue;
    const room =
      rooms.find(
        (r) => r.storeyId === storey.id && pointInPolygon(center, r.polygon)
      ) ?? rooms.find((r) => r.storeyId === storey.id);
    if (!room) {
      warnings.push(
        `Furniture "${name}" skipped — no room on storey ${storey.name} / 家具「${name}」略過 — 樓層 ${storey.name} 沒有房間`
      );
      continue;
    }
    furniture.push({
      id: `ifc_furn_${entity.id}`,
      storeyId: storey.id,
      roomId: room.id,
      name,
      kind: "box",
      center,
      widthM,
      depthM,
      heightM,
      rotationDeg: officialNormalizeFurnitureRotationDeg(box.rotationDeg),
      reflectance: OFFICIAL_DEFAULT_FURNITURE_REFLECTANCE,
    });
  }

  void projectName;

  const scene: ProjectSceneV2 = {
    version: 2,
    storeys,
    rooms,
    underlays: [],
    fixtureLibraryIds: [],
    instances: [],
    ...(furniture.length ? { furniture } : {}),
    ui: {
      activeStoreyId: storeys[0]!.id,
      activeRoomId: rooms[0]?.id ?? null,
      viewMode: "top",
      tool: "select",
      camera3d: null,
    },
  };

  return { scene, warnings, footprintRooms, fallbackRooms, furnitureCount: furniture.length };
}

interface IfcEntity {
  id: string;
  type: string;
  args: string[];
}

type Aff2 = {
  // column-major 2D affine: [a c tx; b d ty]
  a: number;
  b: number;
  c: number;
  d: number;
  tx: number;
  ty: number;
};

const IDENTITY: Aff2 = { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 };


function scaleFootprint(points: Vec2[] | null, scale: number): Vec2[] | null {
  if (!points) return null;
  if (scale === 1) return points;
  return points.map((p) => ({ x: p.x * scale, y: p.y * scale }));
}

/** Metres per file length unit. Millimetre IFC files are common from BIM tools. */
function ifcLengthUnitToMetres(entities: IfcEntity[], byId: Map<string, IfcEntity>): number {
  const prefixes: Record<string, number> = {
    EXA: 1e18, PETA: 1e15, TERA: 1e12, GIGA: 1e9, MEGA: 1e6, KILO: 1e3,
    HECTO: 1e2, DECA: 1e1, DECI: 1e-1, CENTI: 1e-2, MILLI: 1e-3,
    MICRO: 1e-6, NANO: 1e-9,
  };
  const assignment = entities.find((e) => e.type === "IFCUNITASSIGNMENT");
  const unitIds = assignment ? parseIfcRefs(assignment.args[0]) : entities.filter((e) => e.type === "IFCSIUNIT" || e.type === "IFCCONVERSIONBASEDUNIT").map((e) => e.id);
  for (const id of unitIds) {
    const unit = byId.get(id);
    if (!unit) continue;
    const unitType = (unit.args[1] ?? "").replace(/\./g, "").toUpperCase();
    if (unit.type === "IFCSIUNIT" && unitType === "LENGTHUNIT") {
      const prefix = (unit.args[2] ?? "").replace(/\./g, "").replace(/\$/g, "").toUpperCase();
      return prefixes[prefix] ?? 1;
    }
    if (unit.type === "IFCCONVERSIONBASEDUNIT" && unitType === "LENGTHUNIT") {
      const factor = byId.get(parseIfcRef(unit.args[3]) ?? "");
      if (!factor || factor.type !== "IFCMEASUREWITHUNIT") continue;
      const value = Number(String(factor.args[0] ?? "").replace(/[^0-9eE+\-.]/g, ""));
      if (!Number.isFinite(value) || value === 0) continue;
      const base = byId.get(parseIfcRef(factor.args[1]) ?? "");
      let baseScale = 1;
      if (base?.type === "IFCSIUNIT") {
        const prefix = (base.args[2] ?? "").replace(/\./g, "").replace(/\$/g, "").toUpperCase();
        baseScale = prefixes[prefix] ?? 1;
      }
      return value * baseScale;
    }
  }
  return 1;
}

function parseIfcEntities(text: string): IfcEntity[] {
  const entities: IfcEntity[] = [];
  const re = /#(\d+)\s*=\s*([A-Z][A-Z0-9]*)\s*\(([^;]*)\)/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    entities.push({
      id: match[1]!,
      type: match[2]!.toUpperCase(),
      args: splitIfcArgs(match[3] ?? ""),
    });
  }
  return entities;
}

/** Split a STEP argument list, keeping quoted strings and nested tuples intact. */
function splitIfcArgs(raw: string): string[] {
  const args: string[] = [];
  let current = "";
  let depth = 0;
  let inQuote = false;
  for (let i = 0; i < raw.length; i += 1) {
    const char = raw[i]!;
    if (inQuote) {
      current += char;
      if (char === "'") {
        if (raw[i + 1] === "'") {
          current += raw[i + 1]!;
          i += 1;
        } else {
          inQuote = false;
        }
      }
      continue;
    }
    if (char === "'") {
      inQuote = true;
      current += char;
      continue;
    }
    if (char === "(") {
      depth += 1;
      current += char;
      continue;
    }
    if (char === ")") {
      depth = Math.max(0, depth - 1);
      current += char;
      continue;
    }
    if (char === "," && depth === 0) {
      args.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  if (current.trim() !== "") args.push(current.trim());
  return args;
}

function unquoteIfc(token: string | undefined): string {
  const value = (token ?? "").trim();
  if (!value || value === "$") return "";
  if (value.startsWith("'") && value.endsWith("'") && value.length >= 2) {
    return value
      .slice(1, -1)
      .replace(/''/g, "'")
      .replace(/\\X\\../g, "");
  }
  return "";
}

/** Prefer IfcRoot.Name, then IfcSpatialStructureElement.LongName. Never the GlobalId. */
function ifcDisplayName(args: string[]): string {
  return unquoteIfc(args[2]) || unquoteIfc(args[7]);
}

function extractStoreyElevation(args: string[]): number {
  const explicit = Number(args[9]);
  if (Number.isFinite(explicit)) return explicit;
  const nums = args
    .map((token) => Number(token))
    .filter((value) => Number.isFinite(value));
  for (const value of nums.reverse()) {
    if (value > -50 && value < 200) return value;
  }
  return 0;
}

function parseIfcRefs(token: string | undefined): string[] {
  if (!token) return [];
  return [...token.matchAll(/#(\d+)/g)].map((match) => match[1]!);
}

function parseIfcRef(token: string | undefined): string | undefined {
  return parseIfcRefs(token)[0];
}

/**
 * Map each related element to its relating spatial parent.
 * IfcRelAggregates: RelatingObject, RelatedObjects
 * IfcRelContainedInSpatialStructure: RelatedElements, RelatingStructure
 * When both exist, a direct storey parent wins over a non-storey parent.
 */
function buildSpatialParentMap(entities: IfcEntity[]): Map<string, string> {
  const storeyIds = new Set(
    entities.filter((entity) => entity.type === "IFCBUILDINGSTOREY").map((entity) => entity.id)
  );
  const parentOf = new Map<string, string>();

  const remember = (child: string, parent: string) => {
    if (!child || !parent || child === parent) return;
    const existing = parentOf.get(child);
    if (!existing || (!storeyIds.has(existing) && storeyIds.has(parent))) {
      parentOf.set(child, parent);
    }
  };

  for (const entity of entities) {
    if (entity.type === "IFCRELAGGREGATES") {
      const parent = parseIfcRefs(entity.args[4])[0];
      if (!parent) continue;
      for (const child of parseIfcRefs(entity.args[5])) remember(child, parent);
    } else if (entity.type === "IFCRELCONTAINEDINSPATIALSTRUCTURE") {
      const parent = parseIfcRefs(entity.args[5])[0];
      if (!parent) continue;
      for (const child of parseIfcRefs(entity.args[4])) remember(child, parent);
    }
  }

  return parentOf;
}

function resolveStoreyEntityId(
  spaceId: string,
  parentOf: Map<string, string>,
  storeyEntityIds: Set<string>
): string | undefined {
  const seen = new Set<string>();
  let current: string | undefined = parentOf.get(spaceId);
  while (current && !seen.has(current)) {
    seen.add(current);
    if (storeyEntityIds.has(current)) return current;
    current = parentOf.get(current);
  }
  return undefined;
}

function mulAff(left: Aff2, right: Aff2): Aff2 {
  return {
    a: left.a * right.a + left.c * right.b,
    b: left.b * right.a + left.d * right.b,
    c: left.a * right.c + left.c * right.d,
    d: left.b * right.c + left.d * right.d,
    tx: left.a * right.tx + left.c * right.ty + left.tx,
    ty: left.b * right.tx + left.d * right.ty + left.ty,
  };
}

function applyAff(t: Aff2, p: Vec2): Vec2 {
  return { x: t.a * p.x + t.c * p.y + t.tx, y: t.b * p.x + t.d * p.y + t.ty };
}

function mapPoints(t: Aff2, pts: Vec2[]): Vec2[] {
  return pts.map((p) => applyAff(t, p));
}

function parseNumberList(token: string | undefined): number[] {
  if (!token) return [];
  return [...token.matchAll(/[-+]?(?:\d+\.?\d*|\.\d+)(?:[Ee][-+]?\d+)?/g)].map((m) =>
    Number(m[0])
  );
}

function cartesianPoint(entity: IfcEntity | undefined): Vec2 | null {
  if (!entity || entity.type !== "IFCCARTESIANPOINT") return null;
  const nums = parseNumberList(entity.args[0]);
  if (nums.length < 2 || !Number.isFinite(nums[0]) || !Number.isFinite(nums[1])) return null;
  return { x: nums[0]!, y: nums[1]! };
}

function directionXY(entity: IfcEntity | undefined): Vec2 | null {
  if (!entity || entity.type !== "IFCDIRECTION") return null;
  const nums = parseNumberList(entity.args[0]);
  if (nums.length < 2 || !Number.isFinite(nums[0]) || !Number.isFinite(nums[1])) return null;
  const len = Math.hypot(nums[0]!, nums[1]!);
  if (len < 1e-12) return null;
  return { x: nums[0]! / len, y: nums[1]! / len };
}

function axis2Placement2D(entity: IfcEntity | undefined, byId: Map<string, IfcEntity>): Aff2 | null {
  if (!entity || entity.type !== "IFCAXIS2PLACEMENT2D") return null;
  const origin = cartesianPoint(byId.get(parseIfcRef(entity.args[0]) ?? ""));
  if (!origin) return null;
  const ref = directionXY(byId.get(parseIfcRef(entity.args[1]) ?? "")) ?? { x: 1, y: 0 };
  return { a: ref.x, b: ref.y, c: -ref.y, d: ref.x, tx: origin.x, ty: origin.y };
}

function axis2Placement3D(entity: IfcEntity | undefined, byId: Map<string, IfcEntity>): Aff2 | null {
  if (!entity || entity.type !== "IFCAXIS2PLACEMENT3D") return null;
  const origin = cartesianPoint(byId.get(parseIfcRef(entity.args[0]) ?? ""));
  if (!origin) return null;
  // Prefer RefDirection for plan X; Axis is the Z axis and is ignored for 2D footprint.
  const ref = directionXY(byId.get(parseIfcRef(entity.args[2]) ?? "")) ?? { x: 1, y: 0 };
  return { a: ref.x, b: ref.y, c: -ref.y, d: ref.x, tx: origin.x, ty: origin.y };
}

function placementTransform(
  entity: IfcEntity | undefined,
  byId: Map<string, IfcEntity>,
  seen = new Set<string>()
): Aff2 {
  if (!entity) return IDENTITY;
  if (seen.has(entity.id)) return IDENTITY;
  seen.add(entity.id);
  if (entity.type === "IFCLOCALPLACEMENT") {
    const relativeId = parseIfcRef(entity.args[1]);
    const relativeEnt = relativeId ? byId.get(relativeId) : undefined;
    let local: Aff2 = IDENTITY;
    if (relativeEnt?.type === "IFCAXIS2PLACEMENT3D") {
      local = axis2Placement3D(relativeEnt, byId) ?? IDENTITY;
    } else if (relativeEnt?.type === "IFCAXIS2PLACEMENT2D") {
      local = axis2Placement2D(relativeEnt, byId) ?? IDENTITY;
    }
    const parentId = parseIfcRef(entity.args[0]);
    if (!parentId) return local;
    const parent = placementTransform(byId.get(parentId), byId, seen);
    return mulAff(parent, local);
  }
  if (entity.type === "IFCAXIS2PLACEMENT3D") return axis2Placement3D(entity, byId) ?? IDENTITY;
  if (entity.type === "IFCAXIS2PLACEMENT2D") return axis2Placement2D(entity, byId) ?? IDENTITY;
  return IDENTITY;
}

function polylinePoints(entity: IfcEntity | undefined, byId: Map<string, IfcEntity>): Vec2[] | null {
  if (!entity || entity.type !== "IFCPOLYLINE") return null;
  const pts: Vec2[] = [];
  for (const id of parseIfcRefs(entity.args[0])) {
    const p = cartesianPoint(byId.get(id));
    if (!p) return null;
    pts.push(p);
  }
  return pts.length >= 3 ? pts : null;
}

function cartesianPointList2D(entity: IfcEntity | undefined): Vec2[] | null {
  if (!entity || entity.type !== "IFCCARTESIANPOINTLIST2D") return null;
  const raw = (entity.args[0] ?? "").trim();
  if (!raw.startsWith("(") || !raw.endsWith(")")) return null;
  const inner = raw.slice(1, -1);
  const tuples = splitIfcArgs(inner);
  const pts: Vec2[] = [];
  for (const tuple of tuples) {
    const nums = parseNumberList(tuple);
    if (nums.length < 2 || !Number.isFinite(nums[0]) || !Number.isFinite(nums[1])) return null;
    pts.push({ x: nums[0]!, y: nums[1]! });
  }
  return pts.length >= 3 ? pts : null;
}

function indexedPolyCurvePoints(
  entity: IfcEntity | undefined,
  byId: Map<string, IfcEntity>
): Vec2[] | null {
  if (!entity || entity.type !== "IFCINDEXEDPOLYCURVE") return null;
  const list = cartesianPointList2D(byId.get(parseIfcRef(entity.args[0]) ?? ""));
  if (!list) return null;
  // Optional segments: IfcLineIndex / IfcArcIndex. When absent, use the full list.
  const segToken = (entity.args[1] ?? "").trim();
  if (!segToken || segToken === "$") return list;
  const indices: number[] = [];
  for (const m of segToken.matchAll(/IfcLineIndex\s*\(([^)]*)\)/gi)) {
    for (const n of parseNumberList(m[1])) {
      if (Number.isFinite(n)) indices.push(Math.trunc(n));
    }
  }
  if (!indices.length) return list;
  const pts: Vec2[] = [];
  for (const idx of indices) {
    const p = list[idx - 1];
    if (!p) return null;
    if (!pts.length || pts[pts.length - 1]!.x !== p.x || pts[pts.length - 1]!.y !== p.y) {
      pts.push(p);
    }
  }
  return pts.length >= 3 ? pts : null;
}

function compositeCurvePoints(
  entity: IfcEntity | undefined,
  byId: Map<string, IfcEntity>
): Vec2[] | null {
  if (!entity || entity.type !== "IFCCOMPOSITECURVE") return null;
  const pts: Vec2[] = [];
  for (const segId of parseIfcRefs(entity.args[0])) {
    const seg = byId.get(segId);
    if (!seg || seg.type !== "IFCCOMPOSITECURVESEGMENT") continue;
    const parent = byId.get(parseIfcRef(seg.args[2]) ?? "");
    const curvePts =
      polylinePoints(parent, byId) ||
      indexedPolyCurvePoints(parent, byId) ||
      (parent?.type === "IFCTRIMMEDCURVE"
        ? polylinePoints(byId.get(parseIfcRef(parent.args[0]) ?? ""), byId)
        : null);
    if (!curvePts) continue;
    for (const p of curvePts) {
      if (!pts.length || pts[pts.length - 1]!.x !== p.x || pts[pts.length - 1]!.y !== p.y) {
        pts.push(p);
      }
    }
  }
  return pts.length >= 3 ? pts : null;
}

function closedCurvePoints(entity: IfcEntity | undefined, byId: Map<string, IfcEntity>): Vec2[] | null {
  if (!entity) return null;
  return (
    polylinePoints(entity, byId) ||
    indexedPolyCurvePoints(entity, byId) ||
    compositeCurvePoints(entity, byId)
  );
}

function rectangleProfilePoints(
  entity: IfcEntity | undefined,
  byId: Map<string, IfcEntity>
): Vec2[] | null {
  if (!entity || entity.type !== "IFCRECTANGLEPROFILEDEF") return null;
  const xDim = Number(entity.args[3]);
  const yDim = Number(entity.args[4]);
  if (!Number.isFinite(xDim) || !Number.isFinite(yDim) || xDim <= 0 || yDim <= 0) return null;
  const hx = xDim / 2;
  const hy = yDim / 2;
  const local: Vec2[] = [
    { x: -hx, y: -hy },
    { x: hx, y: -hy },
    { x: hx, y: hy },
    { x: -hx, y: hy },
  ];
  const posId = parseIfcRef(entity.args[2]);
  const pos = posId ? byId.get(posId) : undefined;
  const t =
    pos?.type === "IFCAXIS2PLACEMENT2D"
      ? axis2Placement2D(pos, byId)
      : pos?.type === "IFCAXIS2PLACEMENT3D"
        ? axis2Placement3D(pos, byId)
        : IDENTITY;
  return mapPoints(t ?? IDENTITY, local);
}

function profilePoints(entity: IfcEntity | undefined, byId: Map<string, IfcEntity>): Vec2[] | null {
  if (!entity) return null;
  if (
    entity.type === "IFCARBITRARYCLOSEDPROFILEDEF" ||
    entity.type === "IFCARBITRARYPROFILEDEFWITHVOIDS"
  ) {
    return closedCurvePoints(byId.get(parseIfcRef(entity.args[2]) ?? ""), byId);
  }
  if (entity.type === "IFCRECTANGLEPROFILEDEF") {
    return rectangleProfilePoints(entity, byId);
  }
  return null;
}

function extrudedAreaSolidPoints(
  entity: IfcEntity | undefined,
  byId: Map<string, IfcEntity>
): Vec2[] | null {
  if (!entity || entity.type !== "IFCEXTRUDEDAREASOLID") return null;
  const profile = profilePoints(byId.get(parseIfcRef(entity.args[0]) ?? ""), byId);
  if (!profile) return null;
  const pos = byId.get(parseIfcRef(entity.args[1]) ?? "");
  const t =
    pos?.type === "IFCAXIS2PLACEMENT3D"
      ? axis2Placement3D(pos, byId)
      : pos?.type === "IFCAXIS2PLACEMENT2D"
        ? axis2Placement2D(pos, byId)
        : IDENTITY;
  return mapPoints(t ?? IDENTITY, profile);
}

function mappedItemPoints(entity: IfcEntity | undefined, byId: Map<string, IfcEntity>): Vec2[] | null {
  if (!entity || entity.type !== "IFCMAPPEDITEM") return null;
  const mapSource = byId.get(parseIfcRef(entity.args[0]) ?? "");
  if (!mapSource || mapSource.type !== "IFCREPRESENTATIONMAP") return null;
  const mappedRep = byId.get(parseIfcRef(mapSource.args[1]) ?? "");
  const originPlacement = byId.get(parseIfcRef(mapSource.args[0]) ?? "");
  const mapT =
    originPlacement?.type === "IFCAXIS2PLACEMENT3D"
      ? axis2Placement3D(originPlacement, byId)
      : originPlacement?.type === "IFCAXIS2PLACEMENT2D"
        ? axis2Placement2D(originPlacement, byId)
        : IDENTITY;
  const target = byId.get(parseIfcRef(entity.args[1]) ?? "");
  let cartT = IDENTITY;
  if (target?.type === "IFCCARTESIANTRANSFORMATIONOPERATOR2D" || target?.type === "IFCCARTESIANTRANSFORMATIONOPERATOR2DNONUNIFORM") {
    const origin = cartesianPoint(byId.get(parseIfcRef(target.args[3]) ?? "")) ?? { x: 0, y: 0 };
    const axis1 = directionXY(byId.get(parseIfcRef(target.args[0]) ?? "")) ?? { x: 1, y: 0 };
    const scale = Number(target.args[2]);
    const s = Number.isFinite(scale) && scale !== 0 ? scale : 1;
    cartT = {
      a: axis1.x * s,
      b: axis1.y * s,
      c: -axis1.y * s,
      d: axis1.x * s,
      tx: origin.x,
      ty: origin.y,
    };
  } else if (
    target?.type === "IFCCARTESIANTRANSFORMATIONOPERATOR3D" ||
    target?.type === "IFCCARTESIANTRANSFORMATIONOPERATOR3DNONUNIFORM"
  ) {
    const origin = cartesianPoint(byId.get(parseIfcRef(target.args[4]) ?? "")) ?? { x: 0, y: 0 };
    const axis1 = directionXY(byId.get(parseIfcRef(target.args[0]) ?? "")) ?? { x: 1, y: 0 };
    const scale = Number(target.args[3]);
    const s = Number.isFinite(scale) && scale !== 0 ? scale : 1;
    cartT = {
      a: axis1.x * s,
      b: axis1.y * s,
      c: -axis1.y * s,
      d: axis1.x * s,
      tx: origin.x,
      ty: origin.y,
    };
  }
  const local = representationItemPoints(mappedRep, byId);
  if (!local) return null;
  return mapPoints(mulAff(cartT, mapT ?? IDENTITY), local);
}

function representationItemPoints(
  entity: IfcEntity | undefined,
  byId: Map<string, IfcEntity>
): Vec2[] | null {
  if (!entity) return null;
  if (entity.type === "IFCSHAPEREPRESENTATION" || entity.type === "IFCTOPOLOGYREPRESENTATION") {
    for (const itemId of parseIfcRefs(entity.args[3])) {
      const pts = representationItemPoints(byId.get(itemId), byId);
      if (pts) return pts;
    }
    return null;
  }
  if (entity.type === "IFCPRODUCTDEFINITIONSHAPE" || entity.type === "IFCMATERIALDEFINITIONREPRESENTATION") {
    for (const repId of parseIfcRefs(entity.args[2] ?? entity.args[1])) {
      const pts = representationItemPoints(byId.get(repId), byId);
      if (pts) return pts;
    }
    return null;
  }
  return (
    extrudedAreaSolidPoints(entity, byId) ||
    profilePoints(entity, byId) ||
    closedCurvePoints(entity, byId) ||
    mappedItemPoints(entity, byId)
  );
}

/** Map product entity id → storey entity id via IfcRelContainedInSpatialStructure. */
function buildContainedStoreyMap(
  entities: IfcEntity[],
  storeyEntityIds: Set<string>
): Map<string, string> {
  const out = new Map<string, string>();
  for (const entity of entities) {
    if (entity.type !== "IFCRELCONTAINEDINSPATIALSTRUCTURE") continue;
    const relating = parseIfcRef(entity.args[5]);
    const related = parseIfcRefs(entity.args[4]);
    if (!relating || !storeyEntityIds.has(relating)) continue;
    for (const prodId of related) out.set(prodId, relating);
  }
  return out;
}

/** Extrusion depth of the first IfcExtrudedAreaSolid under a product, or 0. */
function extrudedHeightForProduct(entity: IfcEntity, byId: Map<string, IfcEntity>): number {
  const representation = byId.get(parseIfcRef(entity.args[6]) ?? "");
  const solid = findExtrudedSolid(representation, byId, new Set());
  if (!solid) return 0;
  const depth = Number(String(solid.args[3] ?? "").replace(/[^0-9eE+\-.]/g, ""));
  return Number.isFinite(depth) && depth > 0 ? depth : 0;
}

function findExtrudedSolid(
  entity: IfcEntity | undefined,
  byId: Map<string, IfcEntity>,
  seen: Set<string>
): IfcEntity | null {
  if (!entity || seen.has(entity.id)) return null;
  seen.add(entity.id);
  if (entity.type === "IFCEXTRUDEDAREASOLID") return entity;
  for (const id of parseIfcRefs(entity.args.join(","))) {
    const found = findExtrudedSolid(byId.get(id), byId, seen);
    if (found) return found;
  }
  return null;
}

/**
 * Furniture box from a world footprint and its placement. Local +X of the
 * placement is the box width axis; LUXSIM plan rotation is clockwise, so
 * rotation = atan2(-b, a) of the placement's local +X (a, b).
 */
function orientedFurnitureBox(
  footprint: Vec2[],
  placement: Aff2
): { center: Vec2; widthM: number; depthM: number; rotationDeg: number } {
  let ax = placement.a;
  let ay = placement.b;
  const len = Math.hypot(ax, ay);
  if (!(len > 1e-12)) {
    ax = 1;
    ay = 0;
  } else {
    ax /= len;
    ay /= len;
  }
  // local +Y = local +X rotated 90° clockwise in plan (x right, y up)
  const bx = -ay;
  const by = ax;
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (const p of footprint) {
    const u = p.x * ax + p.y * ay;
    const v = p.x * bx + p.y * by;
    minU = Math.min(minU, u);
    maxU = Math.max(maxU, u);
    minV = Math.min(minV, v);
    maxV = Math.max(maxV, v);
  }
  const cu = (minU + maxU) / 2;
  const cv = (minV + maxV) / 2;
  let deg = (Math.atan2(-ay, ax) * 180) / Math.PI;
  if (Math.abs(deg) < 1e-9) deg = 0;
  return {
    center: { x: cu * ax + cv * bx, y: cu * ay + cv * by },
    widthM: maxU - minU,
    depthM: maxV - minV,
    rotationDeg: deg,
  };
}

function footprintForProduct(entity: IfcEntity, byId: Map<string, IfcEntity>): Vec2[] | null {
  // IfcProduct: ObjectPlacement is usually args[5], Representation args[6]
  const placement = placementTransform(byId.get(parseIfcRef(entity.args[5]) ?? ""), byId);
  const representation = byId.get(parseIfcRef(entity.args[6]) ?? "");
  const local = representationItemPoints(representation, byId);
  if (!local) return null;
  return mapPoints(placement, local);
}
