/**
 * Calculate illuminance on official user-drawn vertical calculation surfaces.
 *
 * Reuses the automatic wall grid spacing / inset and sample path. Normals are
 * horizontal and point into the lit room volume. Does not replace or modify
 * automatic wall, workplane, ceiling, task-area, or horizontal calc-surface
 * results. A surface that coincides with a wall is still calculated separately.
 */
import { totalDirectIlluminance } from "../../solver/src/direct";
import { officialFurnitureSolverContribution } from "./official-furniture";
import { clampGridSpacingM } from "../../solver/src/grid-spacing";
import type { LuminaireInstance } from "../../solver/src/types";
import type { PhotometricData } from "../../photometry/src/types";
import { pointInOrOnPolygon } from "./geometry";
import { officialVerticalCalcSurfacesForRoom } from "./official-vertical-calc-surfaces";
import { wallZoneM } from "./report-model";
import { officialFixtureAimTiltDeg } from "./official-aim-tilt";
import type {
  FixtureInstance,
  OfficialVerticalCalcSurface,
  OfficialEnergySettings,
  ProjectSceneV2,
  RoomV2,
  Vec2,
  VerticalCalcSurfaceResult,
} from "./types";
import {
  locateOnPolyline,
  WALL_SURFACE_OFFSET_M,
  wallGridAxes,
  type WallChain,
  signedPolygonArea,
  buildRoomCalcSurfaceRadiosity,
  gatherRoomCalcSurfaceIndirect,
  type RoomCalcSurfaceRadiosity,
} from "./wall-surfaces";

/** Horizontal unit normal for a plan segment that points into the room volume. */
export function verticalCalcSurfaceIntoRoomNormal(
  a: Vec2,
  b: Vec2,
  roomPolygon: Vec2[]
): Vec2 {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const left = { x: -dy / len, y: dx / len };
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const probeDist = Math.max(WALL_SURFACE_OFFSET_M * 4, 0.02);
  const probeLeft = {
    x: mid.x + left.x * probeDist,
    y: mid.y + left.y * probeDist,
  };
  if (pointInOrOnPolygon(probeLeft, roomPolygon)) return left;
  const right = { x: -left.x, y: -left.y };
  const probeRight = {
    x: mid.x + right.x * probeDist,
    y: mid.y + right.y * probeDist,
  };
  if (pointInOrOnPolygon(probeRight, roomPolygon)) return right;
  // Fallback: same side convention as automatic walls for a CCW room.
  const ccw = signedPolygonArea(roomPolygon) > 0;
  return ccw ? left : right;
}

export function verticalCalcSurfaceAsWallChain(
  surface: OfficialVerticalCalcSurface,
  room: RoomV2
): WallChain {
  const polyline = surface.polyline.map((p) => ({ x: p.x, y: p.y }));
  const normals: Vec2[] = [];
  let lengthM = 0;
  for (let i = 0; i < polyline.length - 1; i += 1) {
    const a = polyline[i]!;
    const b = polyline[i + 1]!;
    lengthM += Math.hypot(b.x - a.x, b.y - a.y);
    normals.push(verticalCalcSurfaceIntoRoomNormal(a, b, room.polygon));
  }
  const curved =
    normals.length > 1 &&
    normals.some((n) => {
      const m = normals[0]!;
      return n.x * m.x + n.y * m.y < 0.985;
    });
  return { polyline, lengthM, normals, curved };
}

function meanVector(vectors: Vec2[]): Vec2 {
  let x = 0;
  let y = 0;
  for (const v of vectors) {
    x += v.x;
    y += v.y;
  }
  const n = vectors.length || 1;
  const L = Math.hypot(x / n, y / n) || 1;
  return { x: x / n / L, y: y / n / L };
}

export interface CalculateVerticalCalcSurfacesInput {
  room: RoomV2;
  surfaces: OfficialVerticalCalcSurface[];
  instances: FixtureInstance[];
  photometry: Record<string, PhotometricData>;
  wattsById?: Record<string, number | null | undefined>;
  /** Unused; kept for API parity with other surface calcs. */
  energy?: number | Partial<OfficialEnergySettings>;
  workplaneDirectMean?: number;
  /** Precomputed enclosure (door-coupled). When set, replaces the single-room solve. */
  calcRadiosity?: RoomCalcSurfaceRadiosity | null;
  /** Optional furniture occluders in world metres. */
  occluders?: import("../../solver/src/types").DirectOccluder[] | null;
}

/**
 * Sample a vertical band [bottomM, topM] with the same inset/spacing as walls.
 * z = bottomM + v, where v runs over the band height.
 */
export function sampleVerticalCalcSurfaceGrid(
  chain: WallChain,
  bottomM: number,
  topM: number,
  spacing: number,
  insetM: number
) {
  const bandH = Math.max(0, topM - bottomM);
  const { us, vs } = wallGridAxes(chain.lengthM, bandH, spacing, insetM);
  const samples: {
    u: number;
    v: number;
    point: { x: number; y: number; z: number };
    normal: { x: number; y: number; z: number };
  }[] = [];
  for (const v of vs) {
    for (const u of us) {
      const loc = locateOnPolyline(chain.polyline, chain.normals, u);
      samples.push({
        u,
        v,
        point: {
          x: loc.x + loc.normal.x * WALL_SURFACE_OFFSET_M,
          y: loc.y + loc.normal.y * WALL_SURFACE_OFFSET_M,
          z: bottomM + v,
        },
        normal: { x: loc.normal.x, y: loc.normal.y, z: 0 },
      });
    }
  }
  return samples;
}

export function calculateRoomVerticalCalcSurfaces(
  input: CalculateVerticalCalcSurfacesInput
): VerticalCalcSurfaceResult[] {
  const { room, surfaces, instances, photometry, wattsById } = input;
  if (!surfaces.length) return [];
  const spacing = clampGridSpacingM(room.calc.gridSpacing);
  const insetM = wallZoneM(room);
  const luminaires: LuminaireInstance[] = [];
  for (const inst of instances) {
    if (inst.roomId !== room.id) continue;
    const photo = photometry[inst.luminaireId];
    if (!photo) continue;
    luminaires.push({
      id: inst.instanceId,
      name: inst.name,
      position: { ...inst.position },
      rotationDeg: inst.rotationDeg,
      tiltDeg: officialFixtureAimTiltDeg(inst),
      photometry: photo,
      watts: wattsById?.[inst.luminaireId] ?? photo.watts,
    });
  }
  if (!luminaires.length && input.calcRadiosity === undefined) return [];

  // Same enclosure radiosity mesh as the electric workplane and automatic walls.
  const radiosity =
    input.calcRadiosity !== undefined
      ? input.calcRadiosity
      : buildRoomCalcSurfaceRadiosity(room, luminaires, { occluders: input.occluders });

  const out: VerticalCalcSurfaceResult[] = [];
  for (const surface of surfaces) {
    if (surface.roomId !== room.id) continue;
    const bandH = surface.topM - surface.bottomM;
    if (bandH < 1e-9) continue;
    const chain = verticalCalcSurfaceAsWallChain(surface, room);
    if (chain.lengthM < 1e-9 || !chain.normals.length) continue;
    const samples = sampleVerticalCalcSurfaceGrid(
      chain,
      surface.bottomM,
      surface.topM,
      spacing,
      insetM
    );
    if (!samples.length) continue;
    const us = [...new Set(samples.map((s) => s.u))].sort((a, b) => a - b);
    const vs = [...new Set(samples.map((s) => s.v))].sort((a, b) => a - b);
    const nu = us.length;
    const nv = vs.length;
    const direct = new Array(nu * nv).fill(0);
    for (const s of samples) {
      const i = us.indexOf(s.u);
      const j = vs.indexOf(s.v);
      const e = totalDirectIlluminance(s.point, s.normal, luminaires, input.occluders);
      direct[j * nu + i] = e;
    }
    const lux = direct.slice();
    if (radiosity) {
      for (const smp of samples) {
        const i = us.indexOf(smp.u);
        const j = vs.indexOf(smp.v);
        const idx = j * nu + i;
        lux[idx] = direct[idx]! + gatherRoomCalcSurfaceIndirect(radiosity, smp.point, smp.normal);
      }
    }
    let sumE = 0;
    let emin = Infinity;
    let emax = -Infinity;
    for (const e of lux) {
      sumE += e;
      emin = Math.min(emin, e);
      emax = Math.max(emax, e);
    }
    const eave = lux.length ? sumE / lux.length : 0;
    const usableW =
      nu > 1 ? (nu - 1) * spacing : Math.max(chain.lengthM - 2 * insetM, spacing * 0.5);
    const usableH =
      nv > 1 ? (nv - 1) * spacing : Math.max(bandH - 2 * insetM, spacing * 0.5);
    out.push({
      id: `${room.id}-vcalcSurface-${surface.id}`,
      roomId: room.id,
      verticalCalcSurfaceId: surface.id,
      name: surface.name,
      polyline: chain.polyline,
      normals: chain.normals,
      bottomM: surface.bottomM,
      topM: surface.topM,
      insetM,
      normal: meanVector(chain.normals),
      widthM: chain.lengthM,
      grid: {
        originU: us[0] ?? insetM,
        originV: vs[0] ?? insetM,
        spacing,
        nu,
        nv,
        lux,
      },
      summary: {
        eave,
        emin: Number.isFinite(emin) ? emin : 0,
        emax: Number.isFinite(emax) ? emax : 0,
        uo: eave > 1e-6 ? emin / eave : 0,
        areaM2: Math.max(0, usableW * usableH),
      },
    });
  }
  return out;
}

export function calculateSceneRoomVerticalCalcSurfaces(
  scene: ProjectSceneV2,
  room: RoomV2,
  instances: FixtureInstance[],
  photometry: Record<string, PhotometricData>,
  wattsById?: Record<string, number | null | undefined>,
  energy?: number | Partial<OfficialEnergySettings>,
  workplaneDirectMean?: number,
  calcRadiosity?: RoomCalcSurfaceRadiosity | null
): VerticalCalcSurfaceResult[] {
  const { occluders } = officialFurnitureSolverContribution(scene.furniture ?? [], room.id, 0, 0);
  return calculateRoomVerticalCalcSurfaces({
    room,
    surfaces: officialVerticalCalcSurfacesForRoom(scene, room.id),
    instances,
    photometry,
    wattsById,
    energy,
    workplaneDirectMean,
    occluders,
    ...(calcRadiosity !== undefined ? { calcRadiosity } : {}),
  });
}

