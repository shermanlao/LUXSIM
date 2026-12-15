/**
 * Automatic horizontal calculation surface on every room ceiling.
 *
 * Follows the automatic wall-surface pattern: every official room gets one
 * ceiling grid at the room height with a downward (into-room) normal, using
 * the same grid spacing and first-point inset as the workplane, clipped to
 * the official room polygon (edge counts as inside). Does not replace
 * workplane, wall, or task-area results.
 */
import { totalDirectIlluminance } from "../../solver/src/direct";
import { clampGridSpacingM } from "../../solver/src/grid-spacing";
import type { LuminaireInstance } from "../../solver/src/types";
import type { PhotometricData } from "../../photometry/src/types";
import { pointInOrOnPolygon, roomAreaM2, roomBounds } from "./geometry";
import { wallZoneM } from "./report-model";
import type { CeilingSurfaceResult, FixtureInstance, RoomV2 } from "./types";
import { officialFixtureAimTiltDeg } from "./official-aim-tilt";
import {
  WALL_SURFACE_OFFSET_M,
  buildRoomCalcSurfaceRadiosity,
  gatherRoomCalcSurfaceIndirect,
  type RoomCalcSurfaceRadiosity,
} from "./wall-surfaces";

/** Tiny inward offset from the geometric ceiling plane (same magnitude as walls). */
export const CEILING_SURFACE_OFFSET_M = WALL_SURFACE_OFFSET_M;

export interface CalculateCeilingInput {
  room: RoomV2;
  instances: FixtureInstance[];
  photometry: Record<string, PhotometricData>;
  wattsById?: Record<string, number | null | undefined>;
  /** Workplane direct-only mean, if already known. Otherwise recomputed (not written back). */
  workplaneDirectMean?: number;
  /** Precomputed enclosure (door-coupled). When set, replaces the single-room solve. */
  calcRadiosity?: RoomCalcSurfaceRadiosity | null;
  /** Optional furniture occluders in world metres. */
  occluders?: import("../../solver/src/types").DirectOccluder[] | null;
}

/**
 * Build workplane-style XY sample axes on the room AABB with first-point inset.
 * World coordinates; callers must clip to the room polygon.
 */
export function ceilingGridAxes(
  room: RoomV2,
  spacing: number,
  insetM: number
): { xs: number[]; ys: number[]; minX: number; minY: number } {
  const b = roomBounds(room);
  const xs: number[] = [];
  const ys: number[] = [];
  for (let x = b.minX + insetM; x < b.maxX - 1e-9; x += spacing) xs.push(x);
  for (let y = b.minY + insetM; y < b.maxY - 1e-9; y += spacing) ys.push(y);
  if (!xs.length) xs.push((b.minX + b.maxX) / 2);
  if (!ys.length) ys.push((b.minY + b.maxY) / 2);
  return { xs, ys, minX: b.minX, minY: b.minY };
}

/**
 * Calculate horizontal illuminance on the automatic ceiling grid of a room.
 * Normals face into the room (downward). Does not modify workplane / walls /
 * task areas.
 */
export function calculateRoomCeiling(input: CalculateCeilingInput): CeilingSurfaceResult | null {
  const { room, instances, photometry, wattsById } = input;
  const spacing = clampGridSpacingM(room.calc.gridSpacing);
  const insetM = wallZoneM(room);
  const { xs, ys, minX, minY } = ceilingGridAxes(room, spacing, insetM);
  const nx = xs.length;
  const ny = ys.length;
  if (!nx || !ny) return null;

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
  // Empty luminaires allowed when door-coupled radiosity still lights the room.
  if (!luminaires.length && input.calcRadiosity === undefined) return null;

  const z = Math.max(0, room.heightM - CEILING_SURFACE_OFFSET_M);
  const down = { x: 0, y: 0, z: -1 };
  const inside: boolean[] = new Array(nx * ny).fill(false);
  const direct = new Array(nx * ny).fill(0);
  let nInside = 0;

  for (let j = 0; j < ny; j += 1) {
    for (let i = 0; i < nx; i += 1) {
      const x = xs[i]!;
      const y = ys[j]!;
      const idx = j * nx + i;
      if (!pointInOrOnPolygon({ x, y }, room.polygon)) continue;
      inside[idx] = true;
      const e = totalDirectIlluminance({ x, y, z }, down, luminaires, input.occluders);
      direct[idx] = e;
      nInside += 1;
    }
  }
  if (!nInside) return null;

  // Same enclosure radiosity mesh as the electric workplane and the walls.
  const radiosity =
    input.calcRadiosity !== undefined
      ? input.calcRadiosity
      : buildRoomCalcSurfaceRadiosity(room, luminaires, { occluders: input.occluders });

  const lux = new Array(nx * ny).fill(0);
  let sumE = 0;
  let emin = Infinity;
  let emax = -Infinity;
  for (let idx = 0; idx < lux.length; idx += 1) {
    if (!inside[idx]) continue;
    const i = idx % nx;
    const j = Math.floor(idx / nx);
    const indirect = gatherRoomCalcSurfaceIndirect(
      radiosity,
      { x: xs[i]!, y: ys[j]!, z },
      down
    );
    const e = direct[idx]! + indirect;
    lux[idx] = e;
    sumE += e;
    emin = Math.min(emin, e);
    emax = Math.max(emax, e);
  }

  const eave = nInside > 0 ? sumE / nInside : 0;

  return {
    id: `${room.id}-ceiling`,
    roomId: room.id,
    name: `Ceiling (${room.name})`,
    heightM: room.heightM,
    insetM,
    normal: { x: 0, y: 0, z: -1 },
    grid: {
      originX: xs[0]! - minX,
      originY: ys[0]! - minY,
      spacing,
      nx,
      ny,
      z,
      lux,
    },
    summary: {
      eave,
      emin: Number.isFinite(emin) ? emin : 0,
      emax: Number.isFinite(emax) ? emax : 0,
      uo: eave > 1e-6 ? emin / eave : 0,
      areaM2: roomAreaM2(room),
    },
  };
}
