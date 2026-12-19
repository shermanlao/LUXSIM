import type {
  FixtureInstance,
  ProjectSceneV2,
  RoomV2,
  Storey,
  Vec2,
} from "./types";
import { officialEscapeRouteOutlinePolygon, officialEscapeRoutesOf } from "./official-escape-routes";
import { officialFurnitureOf, officialFurniturePlanCorners } from "./official-furniture";
import { officialOutdoorAreasOf } from "./official-outdoor-areas";
import { officialRoadCarriagewayPolygon, officialRoadsOf } from "./official-roads";
import { officialStoreyOutlineRing } from "./official-storey-outline";
import { officialWindowsOf, officialWindowHostPolygon, officialWindowPlanEnds } from "./official-windows";
import { officialDoorsOf } from "./official-doors";
import { officialSkylightsOf, officialSkylightPlanRect } from "./official-skylights";
import { officialTaskAreasOf } from "./official-task-areas";
import { officialCalcSurfacesOf } from "./official-calc-surfaces";
import { officialVerticalCalcSurfacesOf } from "./official-vertical-calc-surfaces";
import { officialTiltedCalcSurfacesOf } from "./official-tilted-calc-surfaces";
import { officialAntiPanicAreasOf } from "./official-anti-panic-areas";
import { officialSportsAreasOf } from "./official-sports-areas";
import { officialLightingSensorsOf } from "./official-lighting-sensors";
import { officialObtrusiveObserversOf } from "./official-obtrusive";
import { officialUgrUserObserversOf } from "./official-ugr-user-observers";
import {
  officialDisplayModelsOf,
  officialDisplayModelWorld,
  officialDisplayModelPlanDetailEdges,
  officialPlanConvexHull,
} from "./official-display-models";

type PushFn = (...parts: (string | number)[]) => void;

function makePush(lines: string[]): PushFn {
  return (...parts: (string | number)[]) => {
    for (let i = 0; i < parts.length; i += 2) {
      lines.push(String(parts[i]), String(parts[i + 1]));
    }
  };
}

function polyline(push: PushFn, layer: string, pts: Vec2[], closed: boolean) {
  push(0, "LWPOLYLINE", 8, layer, 90, pts.length, 70, closed ? 1 : 0);
  for (const p of pts) {
    push(10, p.x, 20, p.y);
  }
}

function line(push: PushFn, layer: string, a: Vec2, b: Vec2) {
  push(0, "LINE", 8, layer, 10, a.x, 20, a.y, 30, 0, 11, b.x, 21, b.y, 31, 0);
}

function textAt(
  push: PushFn,
  layer: string,
  x: number,
  y: number,
  height: number,
  value: string,
  z = 0
) {
  const safe = sanitizeDxfText(value);
  if (!safe) return;
  push(0, "TEXT", 8, layer, 10, x, 20, y, 30, z, 40, height, 1, safe);
}

/** DXF TEXT group 1: strip control characters and keep a short label. */
function sanitizeDxfText(raw: string): string {
  return raw
    .replace(/[\r\n\t]/g, " ")
    .replace(/[^\x20-\x7E\u00A0-\uFFFF]/g, "")
    .trim()
    .slice(0, 128);
}

function writeLayerTable(
  push: PushFn,
  layers: readonly (readonly [string, number])[]
) {
  push(0, "TABLE", 2, "LAYER", 70, layers.length);
  for (const [name, color] of layers) {
    push(0, "LAYER", 2, name, 70, 0, 62, color, 6, "CONTINUOUS");
  }
  push(0, "ENDTAB");
}

function storeyLabel(storeys: Storey[], storeyId: string): string {
  return storeys.find((s) => s.id === storeyId)?.name ?? storeyId;
}

function polygonLabelPoint(pts: Vec2[]): Vec2 {
  let sx = 0;
  let sy = 0;
  for (const p of pts) {
    sx += p.x;
    sy += p.y;
  }
  const n = pts.length || 1;
  return { x: sx / n, y: sy / n };
}

/** Minimal ASCII DXF for walls, fixtures, and calc grid points (metres). */
export function buildVerificationDxf(opts: {
  storeys: Storey[];
  rooms: RoomV2[];
  instances: FixtureInstance[];
  /** World-space measure points (e.g. calc grid centres) */
  measurePoints: { x: number; y: number; z: number; lux: number; roomId: string }[];
}): string {
  const lines: string[] = [];
  const push = makePush(lines);

  push(0, "SECTION", 2, "HEADER", 0, "ENDSEC");
  push(0, "SECTION", 2, "TABLES");
  writeLayerTable(push, [
    ["LUXSIM_WALLS", 8],
    ["LUXSIM_FIXTURES", 1],
    ["LUXSIM_GRID", 3],
  ]);
  push(0, "ENDSEC");
  push(0, "SECTION", 2, "ENTITIES");

  for (const room of opts.rooms) {
    if (room.polygon.length >= 2) {
      polyline(push, "LUXSIM_WALLS", room.polygon, true);
      push(
        0,
        "TEXT",
        8,
        "LUXSIM_WALLS",
        10,
        room.polygon[0]!.x,
        20,
        room.polygon[0]!.y,
        30,
        0,
        40,
        0.25,
        1,
        `${room.name} (${storeyLabel(opts.storeys, room.storeyId)})`
      );
    }
  }

  for (const inst of opts.instances) {
    push(
      0,
      "CIRCLE",
      8,
      "LUXSIM_FIXTURES",
      10,
      inst.position.x,
      20,
      inst.position.y,
      30,
      inst.position.z,
      40,
      0.15
    );
    push(
      0,
      "TEXT",
      8,
      "LUXSIM_FIXTURES",
      10,
      inst.position.x + 0.2,
      20,
      inst.position.y,
      30,
      inst.position.z,
      40,
      0.12,
      1,
      inst.name.slice(0, 32)
    );
  }

  for (const pt of opts.measurePoints) {
    push(0, "POINT", 8, "LUXSIM_GRID", 10, pt.x, 20, pt.y, 30, pt.z);
  }

  push(0, "ENDSEC", 0, "EOF");
  return lines.join("\n");
}

export type CadPlanDxfResult = {
  storeyOutlineCount: number;
  text: string;
  roomCount: number;
  fixtureCount: number;
  furnitureCount: number;
  outdoorCount: number;
  roadCount: number;
  escapeCount: number;
  openingCount: number;
  calcObjectCount: number;
  sensorObserverCount: number;
  /** Display-only imported 3D model outlines. */
  displayModelCount: number;
};

/**
 * Building / storey plan as ASCII DXF (metres). Rooms, room names, fixtures,
 * furniture footprints, outdoor areas, roads, and escape routes go on named
 * layers, together with windows, doors, and skylights (LUXSIM_OPENINGS),
 * calculation objects (LUXSIM_CALC_OBJECTS: task, anti-panic, and sports areas,
 * horizontal, vertical, and tilted calculation surfaces), and lighting sensors
 * and UGR / obtrusive observers (LUXSIM_SENSORS). This is separate from the verification-pack geometry.dxf.
 * DWG write is not available from the project libraries.
 */
export function buildCadPlanDxf(scene: ProjectSceneV2): CadPlanDxfResult {
  const lines: string[] = [];
  const push = makePush(lines);
  const storeys = scene.storeys;
  const rooms = scene.rooms;
  const instances = scene.instances;
  const furniture = officialFurnitureOf(scene);
  const outdoorAreas = officialOutdoorAreasOf(scene);
  const roads = officialRoadsOf(scene);
  const escapeRoutes = officialEscapeRoutesOf(scene);

  push(0, "SECTION", 2, "HEADER");
  // Drawing units: metres (INSUNITS = 6).
  push(9, "$INSUNITS", 70, 6);
  push(0, "ENDSEC");
  push(0, "SECTION", 2, "TABLES");
  writeLayerTable(push, [
    ["LUXSIM_STOREY", 7],
    ["LUXSIM_ROOMS", 8],
    ["LUXSIM_FIXTURES", 1],
    ["LUXSIM_FURNITURE", 4],
    ["LUXSIM_OUTDOOR", 3],
    ["LUXSIM_ROADS", 5],
    ["LUXSIM_ESCAPE", 6],
    ["LUXSIM_OPENINGS", 2],
    ["LUXSIM_CALC_OBJECTS", 30],
    ["LUXSIM_SENSORS", 140],
    ["LUXSIM_3D_MODELS", 9],
  ]);
  push(0, "ENDSEC");
  push(0, "SECTION", 2, "ENTITIES");

  let storeyOutlineCount = 0;
  for (const storey of storeys) {
    const ring = officialStoreyOutlineRing(storey);
    if (!ring) continue;
    polyline(push, "LUXSIM_STOREY", ring, true);
    storeyOutlineCount += 1;
  }

  for (const room of rooms) {
    if (room.polygon.length < 3) continue;
    polyline(push, "LUXSIM_ROOMS", room.polygon, true);
    const label = polygonLabelPoint(room.polygon);
    const caption = `${room.name} (${storeyLabel(storeys, room.storeyId)})`;
    textAt(push, "LUXSIM_ROOMS", label.x, label.y, 0.25, caption);
  }

  for (const inst of instances) {
    push(
      0,
      "CIRCLE",
      8,
      "LUXSIM_FIXTURES",
      10,
      inst.position.x,
      20,
      inst.position.y,
      30,
      inst.position.z,
      40,
      0.15
    );
    textAt(
      push,
      "LUXSIM_FIXTURES",
      inst.position.x + 0.2,
      inst.position.y,
      0.12,
      inst.name,
      inst.position.z
    );
  }

  for (const item of furniture) {
    const corners = officialFurniturePlanCorners(item);
    if (corners.length < 3) continue;
    polyline(push, "LUXSIM_FURNITURE", corners, true);
    textAt(push, "LUXSIM_FURNITURE", item.center.x, item.center.y, 0.12, item.name);
  }

  for (const area of outdoorAreas) {
    if (area.polygon.length < 3) continue;
    polyline(push, "LUXSIM_OUTDOOR", area.polygon, true);
    const label = polygonLabelPoint(area.polygon);
    textAt(push, "LUXSIM_OUTDOOR", label.x, label.y, 0.2, area.name);
  }

  for (const road of roads) {
    line(push, "LUXSIM_ROADS", road.centreStart, road.centreEnd);
    const poly = officialRoadCarriagewayPolygon(road);
    if (poly.length >= 3) polyline(push, "LUXSIM_ROADS", poly, true);
    const mid = {
      x: (road.centreStart.x + road.centreEnd.x) / 2,
      y: (road.centreStart.y + road.centreEnd.y) / 2,
    };
    textAt(push, "LUXSIM_ROADS", mid.x, mid.y, 0.2, road.name);
  }

  for (const route of escapeRoutes) {
    if (route.centreLine.length >= 2) {
      for (let i = 0; i < route.centreLine.length - 1; i += 1) {
        line(push, "LUXSIM_ESCAPE", route.centreLine[i]!, route.centreLine[i + 1]!);
      }
    }
    const outline = officialEscapeRouteOutlinePolygon(route);
    if (outline.length >= 3) polyline(push, "LUXSIM_ESCAPE", outline, true);
    const label = route.centreLine[0] ?? { x: 0, y: 0 };
    textAt(push, "LUXSIM_ESCAPE", label.x, label.y, 0.15, route.name);
  }

  // Windows and doors: opening segment along the host wall, as drawn on Top.
  let openingCount = 0;
  for (const w of officialWindowsOf(scene)) {
    const polygon = officialWindowHostPolygon(scene, w);
    const ends = polygon ? officialWindowPlanEnds(polygon, w) : null;
    if (!ends) continue;
    line(push, "LUXSIM_OPENINGS", ends.a, ends.b);
    openingCount += 1;
  }
  for (const d of officialDoorsOf(scene)) {
    const polygon = officialWindowHostPolygon(scene, d);
    const ends = polygon ? officialWindowPlanEnds(polygon, d) : null;
    if (!ends) continue;
    line(push, "LUXSIM_OPENINGS", ends.a, ends.b);
    openingCount += 1;
  }
  for (const sk of officialSkylightsOf(scene)) {
    const r = officialSkylightPlanRect(sk);
    polyline(
      push,
      "LUXSIM_OPENINGS",
      [
        { x: r.minX, y: r.minY },
        { x: r.maxX, y: r.minY },
        { x: r.maxX, y: r.maxY },
        { x: r.minX, y: r.maxY },
      ],
      true
    );
    openingCount += 1;
  }

  // Calculation objects: plan outlines and names.
  let calcObjectCount = 0;
  const areaObjects: { polygon: Vec2[]; name: string }[] = [
    ...officialTaskAreasOf(scene),
    ...officialCalcSurfacesOf(scene),
    ...officialTiltedCalcSurfacesOf(scene),
    ...officialAntiPanicAreasOf(scene),
    ...officialSportsAreasOf(scene),
  ];
  for (const area of areaObjects) {
    if (area.polygon.length < 3) continue;
    polyline(push, "LUXSIM_CALC_OBJECTS", area.polygon, true);
    const label = polygonLabelPoint(area.polygon);
    textAt(push, "LUXSIM_CALC_OBJECTS", label.x, label.y, 0.15, area.name);
    calcObjectCount += 1;
  }
  for (const vs of officialVerticalCalcSurfacesOf(scene)) {
    if (!vs.polyline || vs.polyline.length < 2) continue;
    polyline(push, "LUXSIM_CALC_OBJECTS", vs.polyline, false);
    const mid = vs.polyline[Math.floor((vs.polyline.length - 1) / 2)]!;
    textAt(push, "LUXSIM_CALC_OBJECTS", mid.x, mid.y, 0.15, vs.name);
    calcObjectCount += 1;
  }

  // Lighting sensors and observers: small plan markers with names.
  let sensorObserverCount = 0;
  const markers: { position: Vec2; name: string }[] = [
    ...officialLightingSensorsOf(scene),
    ...officialObtrusiveObserversOf(scene),
    ...rooms.flatMap((room) =>
      officialUgrUserObserversOf(room).map((o) => ({ position: { x: o.x, y: o.y }, name: o.name }))
    ),
  ];
  for (const m of markers) {
    if (!Number.isFinite(m.position?.x) || !Number.isFinite(m.position?.y)) continue;
    push(0, "CIRCLE", 8, "LUXSIM_SENSORS", 10, m.position.x, 20, m.position.y, 30, 0, 40, 0.12);
    textAt(push, "LUXSIM_SENSORS", m.position.x + 0.18, m.position.y, 0.12, m.name);
    sensorObserverCount += 1;
  }

  // Display-only imported 3D models: plan outline (convex hull of the plan
  // projection) with the projected mesh triangle edges inside it as plan
  // detail (outline only when the model has very many edges), plus the name
  // and a display-only note.
  let displayModelCount = 0;
  for (const model of officialDisplayModelsOf(scene)) {
    const world = officialDisplayModelWorld(model);
    const hull = officialPlanConvexHull(world.plan);
    if (hull.length < 3) continue;
    polyline(push, "LUXSIM_3D_MODELS", hull, true);
    for (const edge of officialDisplayModelPlanDetailEdges(model, world, hull).edges) {
      line(push, "LUXSIM_3D_MODELS", edge.a, edge.b);
    }
    textAt(push, "LUXSIM_3D_MODELS", model.center.x, model.center.y, 0.12, `${model.name} (display only)`);
    displayModelCount += 1;
  }

  push(0, "ENDSEC", 0, "EOF");
  return {
    displayModelCount,
    text: lines.join("\n"),
    storeyOutlineCount,
    roomCount: rooms.filter((r) => r.polygon.length >= 3).length,
    fixtureCount: instances.length,
    furnitureCount: furniture.length,
    outdoorCount: outdoorAreas.length,
    roadCount: roads.length,
    escapeCount: escapeRoutes.length,
    openingCount,
    calcObjectCount,
    sensorObserverCount,
  };
}
