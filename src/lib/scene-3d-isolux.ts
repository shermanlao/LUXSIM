import * as THREE from "three";
import type {
  CalcResults,
  FixtureInstance,
  IsolineLevelSettings,
  IsoluxModel,
  ResultsV2,
  RoomV2,
} from "@luxsim/project-io";
import {
  buildIsoluxModel,
  isoluxPxToWorld,
  locateOnPolyline,
  officialDisplayIlluminanceResults,
  officialIsoluxModelForRoom,
  officialTiltedCalcSurfaceCentroid,
  officialTiltedCalcSurfaceNormal,
  officialTiltedCalcSurfaceZAt,
  resolveIsolineLevels,
} from "@luxsim/project-io";
import {
  OFFICIAL_ILLUMINANCE_DISPLAY_LIFT_M,
  officialIlluminanceFieldHeightM,
} from "./workplane-display";
import { WALL_FALSE_COLOR_INSET_M } from "./scene-3d-model";

/**
 * Official plan→Three convention used by BuildingScene3D:
 * plan (x, y, z) maps to Three.js (x, z, y). The scene root then applies
 * scale={[-1, 1, 1]} and CW front faces so the 3D floor plate matches Top.
 */
export function planToThree(x: number, y: number, z: number): [number, number, number] {
  return [x, z, y];
}

/** Same lift as the official false-colour workplane so contours do not z-fight the floor. */
export const ISOLUX_WORKPLANE_LIFT_M = OFFICIAL_ILLUMINANCE_DISPLAY_LIFT_M;

/** Counter-scale X so billboard labels stay legible under the official mirrored root. */
export const ISOLUX_LABEL_MIRROR_SCALE_X = -1;

/** Official 3D isoline overlay styling for the dark-theme editor viewer. */
export const ISOLUX_CONTOUR_COLOR = "#e8eef2";
export const ISOLUX_CONTOUR_LABEL_FILL = "#f5f7f8";
export const ISOLUX_VALUE_LABEL_FILL = "#dce8ff";
/** Light-theme Full PDF capture: dark ink so isolines stay visible on greyscale floors. */
export const OFFICIAL_REPORT_3D_ISOLINE_COLOR = "#1a2a36";
export const OFFICIAL_REPORT_3D_ISOLINE_LABEL_FILL = "#1a2a36";
export const OFFICIAL_REPORT_3D_ISOLINE_VALUE_FILL = "#1a2a36";
export const OFFICIAL_REPORT_3D_ISOLINE_EXTRA_LIFT_M = 0.02;
export const ISOLUX_LABEL_STROKE = "#0a1218";
export const ISOLUX_CONTOUR_LABEL_HEIGHT_M = 0.2;
export const ISOLUX_VALUE_LABEL_HEIGHT_M = 0.16;

/** Canvas texture for official 3D isoline / value labels. Returns null without a document. */
export function createOfficial3dIsoluxLabelTexture(text: string, fill: string): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = "700 48px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 8;
    ctx.strokeStyle = ISOLUX_LABEL_STROKE;
    ctx.fillStyle = fill;
    const x = canvas.width / 2;
    const y = canvas.height / 2;
    ctx.strokeText(text, x, y);
    ctx.fillText(text, x, y);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

/**
 * Attach official 3D isoline contours and labels to a scene group (must be the
 * mirrored plan-handedness `content` group). Never invents a field for rooms
 * without results. Custom levels outside emin–emax yield no contour, as in the editor.
 */
export function addOfficial3dIsoluxOverlay(
  parent: THREE.Object3D,
  rooms: RoomV2[],
  results: ResultsV2 | null | undefined,
  elevationM = 0,
  fixtures: FixtureInstance[] = [],
  opts?: {
    showWorkplane?: boolean;
    isolineSettings?: Pick<IsolineLevelSettings, "mode" | "levels"> | null;
    showValueLabels?: boolean;
    contourColor?: string;
    contourLabelFill?: string;
    valueLabelFill?: string;
    extraLiftM?: number;
  }
): { hasOverlay: boolean; dispose: () => void } {
  const overlays = official3dIsoluxOverlaysForRooms(rooms, results, elevationM, fixtures, {
    showWorkplane: opts?.showWorkplane,
    isolineSettings: opts?.isolineSettings,
  });
  if (overlays.length === 0) {
    return { hasOverlay: false, dispose: () => undefined };
  }
  const group = new THREE.Group();
  group.name = "official3dIsoluxOverlay";
  const disposables: Array<{ dispose: () => void }> = [];
  const contourColor = opts?.contourColor ?? ISOLUX_CONTOUR_COLOR;
  const contourLabelFill = opts?.contourLabelFill ?? ISOLUX_CONTOUR_LABEL_FILL;
  const valueLabelFill = opts?.valueLabelFill ?? ISOLUX_VALUE_LABEL_FILL;
  const extraLiftM = opts?.extraLiftM ?? 0;
  const lineMat = new THREE.LineBasicMaterial({
    color: contourColor,
    depthTest: true,
    depthWrite: false,
  });
  disposables.push(lineMat);

  const addLabels = (labels: Official3dIsoluxLabel[], fill: string, heightM: number) => {
    const scale = isoluxLabelSpriteScale(heightM);
    for (const label of labels) {
      const texture = createOfficial3dIsoluxLabelTexture(label.text, fill);
      if (!texture) continue;
      const material = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthTest: true,
        depthWrite: false,
        sizeAttenuation: true,
      });
      const sprite = new THREE.Sprite(material);
      sprite.position.set(label.position[0], label.position[1] + extraLiftM, label.position[2]);
      sprite.scale.set(scale[0], scale[1], scale[2]);
      sprite.renderOrder = 3;
      group.add(sprite);
      disposables.push(texture, material);
    }
  };

  for (const overlay of overlays) {
    for (const contour of overlay.contours) {
      for (const polyline of contour.polylines) {
        if (polyline.length < 2) continue;
        const geo = new THREE.BufferGeometry();
        geo.setFromPoints(polyline.map((p) => new THREE.Vector3(p[0], p[1] + extraLiftM, p[2])));
        const line = new THREE.Line(geo, lineMat);
        line.renderOrder = 2;
        group.add(line);
        disposables.push(geo);
      }
    }
    addLabels(overlay.contourLabels, contourLabelFill, ISOLUX_CONTOUR_LABEL_HEIGHT_M);
    if (opts?.showValueLabels !== false) {
      addLabels(overlay.valueLabels, valueLabelFill, ISOLUX_VALUE_LABEL_HEIGHT_M);
    }
  }
  parent.add(group);
  return {
    hasOverlay: true,
    dispose: () => {
      parent.remove(group);
      for (const d of disposables) {
        try {
          d.dispose();
        } catch {
          /* ignore */
        }
      }
    },
  };
}


export function isoluxWorkplaneHeightM(
  room: Pick<RoomV2, "workplaneHeightM">,
  results?: Pick<CalcResults, "grid"> | null,
  elevationM = 0,
  showWorkplane = true
): number {
  // Display follows the live room property, not the last calculated grid z.
  // When the workplane is hidden, isolines and labels sit on the floor with the field.
  void results;
  return officialIlluminanceFieldHeightM(room, elevationM, showWorkplane);
}

export type Official3dIsoluxPolyline = [number, number, number][];

export type Official3dIsoluxContour = {
  level: number;
  polylines: Official3dIsoluxPolyline[];
};

export type Official3dIsoluxLabel = {
  text: string;
  position: [number, number, number];
};

export type Official3dIsoluxOverlay = {
  roomId: string;
  heightM: number;
  model: IsoluxModel;
  contours: Official3dIsoluxContour[];
  contourLabels: Official3dIsoluxLabel[];
  valueLabels: Official3dIsoluxLabel[];
};

function toWorkplanePoint(
  model: IsoluxModel,
  px: { x: number; y: number },
  heightM: number
): [number, number, number] {
  const world = isoluxPxToWorld(model.world, px);
  return planToThree(world.x, world.y, heightM);
}

/**
 * Build the official 3D isoline overlay from `buildIsoluxModel` /
 * `officialIsoluxModelForRoom`. Returns null when the room has no calc grid
 * — never invents numbers.
 */
export function official3dIsoluxOverlayForRoom(
  room: RoomV2,
  results: CalcResults | null | undefined,
  elevationM = 0,
  opts?: {
    fixtures?: FixtureInstance[];
    targetLongSide?: number;
    showWorkplane?: boolean;
    isolineSettings?: Pick<IsolineLevelSettings, "mode" | "levels"> | null;
  }
): Official3dIsoluxOverlay | null {
  const model = officialIsoluxModelForRoom(room, results, {
    mode: "isolines",
    fixtures: opts?.fixtures,
    targetLongSide: opts?.targetLongSide ?? 800,
    isolineSettings: opts?.isolineSettings,
  });
  if (!model || !results) return null;
  const heightM = isoluxWorkplaneHeightM(room, results, elevationM, opts?.showWorkplane ?? true);
  const mapLine = (line: { x: number; y: number }[]): Official3dIsoluxPolyline =>
    line.map((px) => toWorkplanePoint(model, px, heightM));
  return {
    roomId: room.id,
    heightM,
    model,
    contours: model.contours.map((c) => ({
      level: c.level,
      polylines: c.polylines.filter((line) => line.length >= 2).map(mapLine),
    })),
    contourLabels: model.contourLabels.map((label) => ({
      text: label.text,
      position: toWorkplanePoint(model, label, heightM),
    })),
    valueLabels: model.valueLabels.map((label) => ({
      text: label.text,
      position: toWorkplanePoint(model, label, heightM),
    })),
  };
}

export function official3dIsoluxOverlaysForRooms(
  rooms: RoomV2[],
  results: ResultsV2 | null | undefined,
  elevationM = 0,
  fixtures: FixtureInstance[] = [],
  opts?: { showWorkplane?: boolean; isolineSettings?: Pick<IsolineLevelSettings, "mode" | "levels"> | null }
): Official3dIsoluxOverlay[] {
  if (!results) return [];
  const out: Official3dIsoluxOverlay[] = [];
  for (const room of rooms) {
    const overlay = official3dIsoluxOverlayForRoom(
      room,
      officialDisplayIlluminanceResults(results, room.id),
      elevationM,
      {
        fixtures: fixtures.filter((i) => i.roomId === room.id),
        showWorkplane: opts?.showWorkplane,
        isolineSettings: opts?.isolineSettings,
      }
    );
    if (overlay) out.push(overlay);
  }
  return out;
}

export function isoluxLabelSpriteScale(worldHeightM: number, aspect = 2.6): [number, number, number] {
  const h = Math.max(0.08, worldHeightM);
  return [ISOLUX_LABEL_MIRROR_SCALE_X * h * aspect, h, 1];
}

function official3dIsoluxOverlayFromPlanGrid(
  idPrefix: string,
  item: {
    id: string;
    storeyId: string;
    name: string;
    polygon: Array<{ x: number; y: number }>;
    grid: {
      originX: number;
      originY: number;
      spacing: number;
      nx: number;
      ny: number;
      z: number;
      lux: number[];
    };
    summary: { eave: number; emin: number; emax: number; uo: number; areaM2?: number };
    maintenanceFactor?: number;
    heightM?: number;
  },
  elevationM: number,
  opts?: { isolineSettings?: Pick<IsolineLevelSettings, "mode" | "levels"> | null }
): Official3dIsoluxOverlay | null {
  const g = item.grid;
  if (!g || !Array.isArray(g.lux) || !(g.nx > 0) || !(g.ny > 0)) return null;
  const wp = Number.isFinite(item.heightM) ? item.heightM! : g.z;
  const fakeRoom = {
    id: item.id,
    storeyId: item.storeyId,
    name: item.name,
    polygon: item.polygon.map((pt) => ({ x: pt.x, y: pt.y })),
    heightM: Math.max(3, (Number.isFinite(wp) ? wp : 0) + 1, 8),
    workplaneHeightM: Number.isFinite(wp) ? wp! : 0,
    reflectance: { floor: 0, ceiling: 0, walls: 0 },
    calc: {
      gridSpacing: g.spacing,
      interreflection: false,
      bounces: 0,
      computeUgr: false,
      maintenanceFactor: item.maintenanceFactor ?? 0.8,
      en12464TemplateId: "",
    },
  } as unknown as RoomV2;
  const calc = {
    grid: {
      originX: g.originX,
      originY: g.originY,
      spacing: g.spacing,
      nx: g.nx,
      ny: g.ny,
      z: g.z,
      lux: g.lux,
    },
    summary: {
      eave: item.summary.eave,
      emin: item.summary.emin,
      emax: item.summary.emax,
      uo: item.summary.uo,
      areaM2: item.summary.areaM2 ?? 0,
      totalWatts: 0,
      lpd: null,
      annualEnergyKwh: null,
      leni: null,
      ugr: null,
    },
  } as unknown as CalcResults;
  const model = officialIsoluxModelForRoom(fakeRoom, calc, {
    mode: "isolines",
    includeContours: true,
    includeValueLabels: true,
    targetLongSide: 800,
    isolineSettings: opts?.isolineSettings,
  });
  if (!model) return null;
  const heightM = elevationM + (Number.isFinite(g.z) ? g.z : 0) + ISOLUX_WORKPLANE_LIFT_M;
  const mapLine = (line: { x: number; y: number }[]): Official3dIsoluxPolyline =>
    line.map((px) => toWorkplanePoint(model, px, heightM));
  return {
    roomId: idPrefix + item.id,
    heightM,
    model,
    contours: model.contours.map((c) => ({
      level: c.level,
      polylines: c.polylines.filter((line) => line.length >= 2).map(mapLine),
    })),
    contourLabels: model.contourLabels.map((label) => ({
      text: label.text,
      position: toWorkplanePoint(model, label, heightM),
    })),
    valueLabels: model.valueLabels.map((label) => ({
      text: label.text,
      position: toWorkplanePoint(model, label, heightM),
    })),
  };
}
/**
 * 3D isolines for calculated outdoor-area grids on one storey.
 * Same shared room isoline settings as sports; height is elevation + grid z.
 */
export function official3dIsoluxOverlaysForOutdoorAreas(
  results: ResultsV2 | null | undefined,
  storeyId: string | null | undefined,
  elevationM = 0,
  opts?: { isolineSettings?: Pick<IsolineLevelSettings, "mode" | "levels"> | null }
): Official3dIsoluxOverlay[] {
  if (!results || !storeyId) return [];
  const out: Official3dIsoluxOverlay[] = [];
  for (const oa of results.outdoorAreasByStoreyId?.[storeyId] ?? []) {
    const overlay = official3dIsoluxOverlayFromPlanGrid("outdoor-", {
      id: oa.id,
      storeyId: oa.storeyId,
      name: oa.name,
      polygon: oa.polygon,
      grid: oa.grid,
      summary: oa.summary,
      maintenanceFactor: oa.maintenanceFactor,
      heightM: oa.heightM,
    }, elevationM, opts);
    if (overlay) out.push(overlay);
  }
  return out;
}

/**
 * 3D isolines for calculated road carriageway grids on one storey.
 * Same shared room isoline settings as sports; height is elevation + grid z.
 */
export function official3dIsoluxOverlaysForRoads(
  results: ResultsV2 | null | undefined,
  storeyId: string | null | undefined,
  elevationM = 0,
  opts?: { isolineSettings?: Pick<IsolineLevelSettings, "mode" | "levels"> | null }
): Official3dIsoluxOverlay[] {
  if (!results || !storeyId) return [];
  const out: Official3dIsoluxOverlay[] = [];
  for (const rr of results.roadsByStoreyId?.[storeyId] ?? []) {
    const overlay = official3dIsoluxOverlayFromPlanGrid("road-", {
      id: rr.id,
      storeyId: rr.storeyId,
      name: rr.name,
      polygon: rr.polygon,
      grid: rr.grid,
      summary: rr.summary,
      maintenanceFactor: rr.maintenanceFactor,
      heightM: rr.heightM,
    }, elevationM, opts);
    if (overlay) out.push(overlay);
  }
  return out;
}

/**
 * 3D isolines for calculated sports-area grids on one storey.
 * Reuses the same plan-grid path as outdoor / road; height is elevation + grid z.
 * Returns nothing for areas without a calculated grid — never invents numbers.
 */
export function official3dIsoluxOverlaysForSportsAreas(
  results: ResultsV2 | null | undefined,
  storeyId: string | null | undefined,
  elevationM = 0,
  opts?: { isolineSettings?: Pick<IsolineLevelSettings, "mode" | "levels"> | null }
): Official3dIsoluxOverlay[] {
  if (!results || !storeyId) return [];
  const out: Official3dIsoluxOverlay[] = [];
  for (const sr of results.sportsAreasByStoreyId?.[storeyId] ?? []) {
    const overlay = official3dIsoluxOverlayFromPlanGrid("sports-", {
      id: sr.id,
      storeyId: sr.storeyId,
      name: sr.name,
      polygon: sr.polygon,
      grid: sr.grid,
      summary: sr.summary,
      heightM: sr.grid.z,
    }, elevationM, opts);
    if (overlay) out.push(overlay);
  }
  return out;
}
/**
 * 3D isolines for calculated anti-panic area grids on one storey.
 * Same shared room isoline settings as outdoor / road / sports; height is elevation + grid z.
 */
export function official3dIsoluxOverlaysForAntiPanicAreas(
  results: ResultsV2 | null | undefined,
  storeyId: string | null | undefined,
  elevationM = 0,
  opts?: { isolineSettings?: Pick<IsolineLevelSettings, "mode" | "levels"> | null }
): Official3dIsoluxOverlay[] {
  if (!results || !storeyId) return [];
  const out: Official3dIsoluxOverlay[] = [];
  for (const ap of results.antiPanicAreasByStoreyId?.[storeyId] ?? []) {
    const overlay = official3dIsoluxOverlayFromPlanGrid("antipanic-", {
      id: ap.id,
      storeyId: ap.storeyId,
      name: ap.name,
      polygon: ap.polygon,
      grid: ap.grid,
      summary: ap.summary,
      heightM: ap.grid.z,
    }, elevationM, opts);
    if (overlay) out.push(overlay);
  }
  return out;
}

/**
 * 3D value labels for calculated escape-route centre-line samples on one storey.
 * Floor height = storey elevation + official illuminance lift. No false-colour grid —
 * escape routes are centre-line samples only (same as Top Value labels).
 */

/**
 * 3D isolines for calculated task-area grids on the given rooms.
 * Same shared room isoline settings as outdoor / road / sports / anti-panic;
 * height is elevation + workplane (grid z).
 */

/**
 * 3D isolines for calculated horizontal calculation-surface grids on the given rooms.
 * Same shared room isoline settings; height is elevation + surface heightM (grid z).
 */
/**
 * 3D isolines for calculated automatic ceiling grids on the given rooms.
 * Height is elevation + ceiling heightM. Not painted on Top (would cover the workplane).
 */
export function official3dIsoluxOverlaysForCeilings(
  results: ResultsV2 | null | undefined,
  rooms: RoomV2[],
  elevationM = 0,
  opts?: { isolineSettings?: Pick<IsolineLevelSettings, "mode" | "levels"> | null }
): Official3dIsoluxOverlay[] {
  if (!results || !rooms.length) return [];
  const out: Official3dIsoluxOverlay[] = [];
  for (const room of rooms) {
    const ceiling = results.ceilingsByRoomId?.[room.id];
    if (!ceiling) continue;
    const hp = Number.isFinite(ceiling.heightM) ? ceiling.heightM : ceiling.grid.z;
    const overlay = official3dIsoluxOverlayFromPlanGrid("ceiling-", {
      id: ceiling.id,
      storeyId: room.storeyId,
      name: ceiling.name,
      polygon: room.polygon,
      grid: ceiling.grid,
      summary: ceiling.summary,
      heightM: hp,
    }, elevationM, opts);
    if (overlay) out.push(overlay);
  }
  return out;
}

export function official3dIsoluxOverlaysForCalcSurfaces(
  results: ResultsV2 | null | undefined,
  rooms: RoomV2[],
  elevationM = 0,
  opts?: { isolineSettings?: Pick<IsolineLevelSettings, "mode" | "levels"> | null }
): Official3dIsoluxOverlay[] {
  if (!results || !rooms.length) return [];
  const out: Official3dIsoluxOverlay[] = [];
  for (const room of rooms) {
    for (const cs of results.calcSurfacesByRoomId?.[room.id] ?? []) {
      const hp = Number.isFinite(cs.heightM) ? cs.heightM : cs.grid.z;
      const overlay = official3dIsoluxOverlayFromPlanGrid("calc-", {
        id: cs.id,
        storeyId: room.storeyId,
        name: cs.name,
        polygon: cs.polygon,
        grid: cs.grid,
        summary: cs.summary,
        heightM: hp,
      }, elevationM, opts);
      if (overlay) out.push(overlay);
    }
  }
  return out;
}

export function official3dIsoluxOverlaysForTaskAreas(
  results: ResultsV2 | null | undefined,
  rooms: RoomV2[],
  elevationM = 0,
  opts?: { isolineSettings?: Pick<IsolineLevelSettings, "mode" | "levels"> | null }
): Official3dIsoluxOverlay[] {
  if (!results || !rooms.length) return [];
  const out: Official3dIsoluxOverlay[] = [];
  for (const room of rooms) {
    for (const ta of results.taskAreasByRoomId?.[room.id] ?? []) {
      const wp = Number.isFinite(ta.workplaneHeightM) ? ta.workplaneHeightM : ta.grid.z;
      const overlay = official3dIsoluxOverlayFromPlanGrid("task-", {
        id: ta.id,
        storeyId: room.storeyId,
        name: ta.name,
        polygon: ta.polygon,
        grid: ta.grid,
        summary: ta.summary,
        heightM: wp,
      }, elevationM, opts);
      if (overlay) out.push(overlay);
    }
  }
  return out;
}

/**
 * 3D isolines / value labels for calculated tilted calculation surfaces.
 * Contours are built in plan from the lux grid; each point is lifted to the
 * tilted plane height (storey elevation + Z on plane + display lift).
 * Same shared isoline settings as horizontal calculation surfaces.
 */
export function official3dIsoluxOverlaysForTiltedCalcSurfaces(
  results: ResultsV2 | null | undefined,
  rooms: RoomV2[],
  elevationM = 0,
  opts?: { isolineSettings?: Pick<IsolineLevelSettings, "mode" | "levels"> | null }
): Official3dIsoluxOverlay[] {
  if (!results || !rooms.length) return [];
  const out: Official3dIsoluxOverlay[] = [];
  for (const room of rooms) {
    for (const ts of results.tiltedCalcSurfacesByRoomId?.[room.id] ?? []) {
      const g = ts.grid;
      if (!g || !Array.isArray(g.lux) || !(g.nx > 0) || !(g.ny > 0)) continue;
      const hp = Number.isFinite(ts.heightM) ? ts.heightM : 0;
      const fakeRoom = {
        id: ts.id,
        storeyId: room.storeyId,
        name: ts.name,
        polygon: ts.polygon.map((pt) => ({ x: pt.x, y: pt.y })),
        heightM: Math.max(room.heightM, hp + 1, 8),
        workplaneHeightM: hp,
        reflectance: { floor: 0, ceiling: 0, walls: 0 },
        calc: {
          gridSpacing: g.spacing,
          interreflection: false,
          bounces: 0,
          computeUgr: false,
          maintenanceFactor: 0.8,
          en12464TemplateId: "",
        },
      } as unknown as RoomV2;
      const calc = {
        grid: {
          originX: g.originX,
          originY: g.originY,
          spacing: g.spacing,
          nx: g.nx,
          ny: g.ny,
          z: hp,
          lux: g.lux,
        },
        summary: {
          eave: ts.summary.eave,
          emin: ts.summary.emin,
          emax: ts.summary.emax,
          uo: ts.summary.uo,
          areaM2: ts.summary.areaM2,
          totalWatts: 0,
          lpd: null,
          annualEnergyKwh: null,
          leni: null,
          ugr: null,
        },
      } as unknown as CalcResults;
      const model = officialIsoluxModelForRoom(fakeRoom, calc, {
        mode: "isolines",
        includeContours: true,
        includeValueLabels: true,
        targetLongSide: 800,
        isolineSettings: opts?.isolineSettings,
      });
      if (!model) continue;
      const normal = officialTiltedCalcSurfaceNormal(ts.tiltDeg, ts.headingDeg);
      const c = officialTiltedCalcSurfaceCentroid(ts.polygon);
      const mapPoint = (px: { x: number; y: number }): [number, number, number] => {
        const world = isoluxPxToWorld(model.world, px);
        const z =
          elevationM +
          officialTiltedCalcSurfaceZAt(world.x, world.y, c.x, c.y, hp, normal) +
          ISOLUX_WORKPLANE_LIFT_M;
        return planToThree(world.x, world.y, z);
      };
      const mapLine = (line: { x: number; y: number }[]): Official3dIsoluxPolyline =>
        line.map((px) => mapPoint(px));
      const refZ =
        elevationM +
        officialTiltedCalcSurfaceZAt(c.x, c.y, c.x, c.y, hp, normal) +
        ISOLUX_WORKPLANE_LIFT_M;
      out.push({
        roomId: "tilted-" + ts.id,
        heightM: refZ,
        model,
        contours: model.contours.map((contour) => ({
          level: contour.level,
          polylines: contour.polylines.filter((line) => line.length >= 2).map(mapLine),
        })),
        contourLabels: model.contourLabels.map((label) => ({
          text: label.text,
          position: mapPoint(label),
        })),
        valueLabels: model.valueLabels.map((label) => ({
          text: label.text,
          position: mapPoint(label),
        })),
      });
    }
  }
  return out;
}

/**
 * Shared UV-wall isoline overlay: contours in unrolled (u, v), mapped with
 * locateOnPolyline and the same inset as wall false colour.
 */
function official3dIsoluxOverlayFromUvWallGrid(
  idPrefix: string,
  item: {
    id: string;
    storeyId: string;
    name: string;
    polyline: Array<{ x: number; y: number }>;
    normals: Array<{ x: number; y: number }>;
    widthM: number;
    bottomM: number;
    bandH: number;
    grid: {
      originU: number;
      originV: number;
      spacing: number;
      nu: number;
      nv: number;
      lux: number[];
    };
    summary: {
      eave: number;
      emin: number;
      emax: number;
      uo: number;
      areaM2: number;
    };
  },
  elevationM: number,
  opts?: { isolineSettings?: Pick<IsolineLevelSettings, "mode" | "levels"> | null }
): Official3dIsoluxOverlay | null {
  const g = item.grid;
  if (!g || !Array.isArray(g.lux) || !(g.nu > 0) || !(g.nv > 0)) return null;
  if (!item.polyline || item.polyline.length < 2 || !item.normals?.length) return null;
  const bottom = Number.isFinite(item.bottomM) ? item.bottomM : 0;
  const bandH = Math.max(0.05, item.bandH);
  const widthM = Math.max(
    Number.isFinite(item.widthM) ? item.widthM : 0,
    g.originU + Math.max(0, g.nu - 1) * Math.max(g.spacing, 1e-6),
    0.05
  );
  const fakeRoom = {
    id: item.id,
    storeyId: item.storeyId,
    name: item.name,
    polygon: [
      { x: 0, y: 0 },
      { x: widthM, y: 0 },
      { x: widthM, y: bandH },
      { x: 0, y: bandH },
    ],
    heightM: Math.max(bandH, 1),
    workplaneHeightM: 0,
    reflectance: { floor: 0, ceiling: 0, walls: 0 },
    calc: {
      gridSpacing: g.spacing,
      interreflection: false,
      bounces: 0,
      computeUgr: false,
      maintenanceFactor: 0.8,
      en12464TemplateId: "",
    },
  } as unknown as RoomV2;
  const calc = {
    grid: {
      originX: g.originU,
      originY: g.originV,
      spacing: g.spacing,
      nx: g.nu,
      ny: g.nv,
      z: 0,
      lux: g.lux,
    },
    summary: {
      eave: item.summary.eave,
      emin: item.summary.emin,
      emax: item.summary.emax,
      uo: item.summary.uo,
      areaM2: item.summary.areaM2,
      totalWatts: 0,
      lpd: null,
      annualEnergyKwh: null,
      leni: null,
      ugr: null,
    },
  } as unknown as CalcResults;
  const contourLevels = resolveIsolineLevels(
    item.summary.emin,
    item.summary.emax,
    opts?.isolineSettings
  );
  const model = buildIsoluxModel(fakeRoom, calc, {
    mode: "isolines",
    wallZoneM: 0,
    includeContours: true,
    includeValueLabels: true,
    targetLongSide: 800,
    contourLevels,
  });
  if (!model) return null;
  const mapPoint = (px: { x: number; y: number }): [number, number, number] => {
    const uv = isoluxPxToWorld(model.world, px);
    const loc = locateOnPolyline(item.polyline, item.normals, uv.x);
    const z = elevationM + bottom + uv.y + ISOLUX_WORKPLANE_LIFT_M;
    return planToThree(
      loc.x + loc.normal.x * WALL_FALSE_COLOR_INSET_M,
      loc.y + loc.normal.y * WALL_FALSE_COLOR_INSET_M,
      z
    );
  };
  const mapLine = (line: { x: number; y: number }[]): Official3dIsoluxPolyline =>
    line.map((px) => mapPoint(px));
  const refZ = elevationM + bottom + bandH / 2 + ISOLUX_WORKPLANE_LIFT_M;
  return {
    roomId: idPrefix + item.id,
    heightM: refZ,
    model,
    contours: model.contours.map((contour) => ({
      level: contour.level,
      polylines: contour.polylines.filter((line) => line.length >= 2).map(mapLine),
    })),
    contourLabels: model.contourLabels.map((label) => ({
      text: label.text,
      position: mapPoint(label),
    })),
    valueLabels: model.valueLabels.map((label) => ({
      text: label.text,
      position: mapPoint(label),
    })),
  };
}

/**
 * 3D isolines / value labels for calculated vertical calculation surfaces.
 * Contours are built in the unrolled (u, v) wall grid; each point is mapped
 * onto the vertical plane with locateOnPolyline (same inset as wall false colour).
 * Shared isoline settings. Top stays plan polyline geometry only.
 */
export function official3dIsoluxOverlaysForVerticalCalcSurfaces(
  results: ResultsV2 | null | undefined,
  rooms: RoomV2[],
  elevationM = 0,
  opts?: { isolineSettings?: Pick<IsolineLevelSettings, "mode" | "levels"> | null }
): Official3dIsoluxOverlay[] {
  if (!results || !rooms.length) return [];
  const out: Official3dIsoluxOverlay[] = [];
  for (const room of rooms) {
    for (const vs of results.verticalCalcSurfacesByRoomId?.[room.id] ?? []) {
      const bottom = Number.isFinite(vs.bottomM) ? vs.bottomM : 0;
      const top = Number.isFinite(vs.topM) ? vs.topM : bottom;
      const overlay = official3dIsoluxOverlayFromUvWallGrid(
        "vcalc-",
        {
          id: vs.id,
          storeyId: room.storeyId,
          name: vs.name,
          polyline: vs.polyline,
          normals: vs.normals,
          widthM: vs.widthM,
          bottomM: bottom,
          bandH: Math.max(0.05, top - bottom),
          grid: vs.grid,
          summary: vs.summary,
        },
        elevationM,
        opts
      );
      if (overlay) out.push(overlay);
    }
  }
  return out;
}

/**
 * 3D isolines / value labels for automatic wall calculation surfaces.
 * Same UV-grid path as vertical calculation surfaces; height from finished floor
 * to room wall height. Shared isoline settings. Top has no wall false colour /
 * isoline grid (walls are vertical).
 */
export function official3dIsoluxOverlaysForWallSurfaces(
  results: ResultsV2 | null | undefined,
  rooms: RoomV2[],
  elevationM = 0,
  opts?: { isolineSettings?: Pick<IsolineLevelSettings, "mode" | "levels"> | null }
): Official3dIsoluxOverlay[] {
  if (!results || !rooms.length) return [];
  const out: Official3dIsoluxOverlay[] = [];
  for (const room of rooms) {
    for (const wall of results.wallsByRoomId?.[room.id] ?? []) {
      const overlay = official3dIsoluxOverlayFromUvWallGrid(
        "wall-",
        {
          id: wall.id,
          storeyId: room.storeyId,
          name: wall.name,
          polyline: wall.polyline,
          normals: wall.normals,
          widthM: wall.widthM,
          bottomM: 0,
          bandH: Math.max(0.05, Number.isFinite(wall.heightM) ? wall.heightM : 0),
          grid: wall.grid,
          summary: wall.summary,
        },
        elevationM,
        opts
      );
      if (overlay) out.push(overlay);
    }
  }
  return out;
}

/**
 * 3D value labels for calculated obtrusive-light observer Ev (design assist, not CIE 150).
 * Position = plan XY at storey elevation + observer height + illuminance lift.
 */
export function official3dObtrusiveObserverValueLabels(
  results: ResultsV2 | null | undefined,
  storeyId: string | null | undefined,
  elevationM = 0
): Official3dIsoluxLabel[] {
  if (!results || !storeyId) return [];
  const out: Official3dIsoluxLabel[] = [];
  for (const row of results.obtrusiveObserversByStoreyId?.[storeyId] ?? []) {
    if (!Number.isFinite(row.ev)) continue;
    const z = elevationM + (Number.isFinite(row.heightM) ? row.heightM : 0) + ISOLUX_WORKPLANE_LIFT_M;
    out.push({
      text: `Ev ${Math.round(row.ev)}`,
      position: planToThree(row.position.x, row.position.y, z),
    });
  }
  return out;
}

export function official3dEscapeRouteValueLabels(
  results: ResultsV2 | null | undefined,
  storeyId: string | null | undefined,
  elevationM = 0
): Official3dIsoluxLabel[] {
  if (!results || !storeyId) return [];
  const heightM = elevationM + ISOLUX_WORKPLANE_LIFT_M;
  const out: Official3dIsoluxLabel[] = [];
  for (const er of results.escapeRoutesByStoreyId?.[storeyId] ?? []) {
    for (const sm of er.samples ?? []) {
      out.push({
        text: String(Math.round(sm.lux)),
        position: planToThree(sm.x, sm.y, heightM),
      });
    }
  }
  return out;
}
