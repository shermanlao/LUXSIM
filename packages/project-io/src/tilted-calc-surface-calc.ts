/**
 * Calculate illuminance on official user-drawn tilted calculation surfaces.
 *
 * Samples a plan grid with the same spacing and first-point inset as the
 * workplane / horizontal calc surfaces, evaluates height on the tilted plane,
 * and uses the plane normal (into the useful lit volume) with
 * totalDirectIlluminance. When the room's interreflection flag is on, each
 * inside grid point adds indirect illuminance gathered from the same enclosure
 * radiosity mesh as the electric workplane, walls, vertical calc surfaces and
 * the ceiling grid, using this surface's own plane normal. Does not replace
 * workplane, wall, ceiling, task-area, horizontal, or vertical calc-surface
 * results.
 */
import { totalDirectIlluminance } from "../../solver/src/direct";
import { officialFurnitureSolverContribution } from "./official-furniture";
import { clampGridSpacingM } from "../../solver/src/grid-spacing";
import type { LuminaireInstance } from "../../solver/src/types";
import type { PhotometricData } from "../../photometry/src/types";
import { pointInOrOnPolygon, roomAreaM2, roomBounds } from "./geometry";
import {
  officialTiltedCalcSurfaceCentroid,
  officialTiltedCalcSurfaceNormal,
  officialTiltedCalcSurfaceZAt,
  officialTiltedCalcSurfacesForRoom,
} from "./official-tilted-calc-surfaces";
import { wallZoneM } from "./report-model";
import { officialFixtureAimTiltDeg } from "./official-aim-tilt";
import {
  buildRoomCalcSurfaceRadiosity,
  gatherRoomCalcSurfaceIndirect,
  type RoomCalcSurfaceRadiosity,
} from "./wall-surfaces";
import type {
  FixtureInstance,
  OfficialEnergySettings,
  OfficialTiltedCalcSurface,
  ProjectSceneV2,
  RoomV2,
  TiltedCalcSurfaceResult,
} from "./types";
export interface CalculateTiltedCalcSurfacesInput {
  room: RoomV2;
  surfaces: OfficialTiltedCalcSurface[];
  instances: FixtureInstance[];
  photometry: Record<string, PhotometricData>;
  wattsById?: Record<string, number | null | undefined>;
  energy?: number | Partial<OfficialEnergySettings>;
  /** Precomputed enclosure (door-coupled). When set, replaces the single-room solve. */
  calcRadiosity?: RoomCalcSurfaceRadiosity | null;
  /** Optional furniture occluders in world metres. */
  occluders?: import("../../solver/src/types").DirectOccluder[] | null;
}

/** Plan AABB sample axes for a polygon with first-point inset (workplane-like). */
export function tiltedCalcSurfaceGridAxes(
  polygon: { x: number; y: number }[],
  spacing: number,
  insetM: number
): { xs: number[]; ys: number[]; minX: number; minY: number } {
  const b = roomBounds({ polygon } as RoomV2);
  const xs: number[] = [];
  const ys: number[] = [];
  for (let x = b.minX + insetM; x < b.maxX - 1e-9; x += spacing) xs.push(x);
  for (let y = b.minY + insetM; y < b.maxY - 1e-9; y += spacing) ys.push(y);
  if (!xs.length) xs.push((b.minX + b.maxX) / 2);
  if (!ys.length) ys.push((b.minY + b.maxY) / 2);
  return { xs, ys, minX: b.minX, minY: b.minY };
}

export function calculateRoomTiltedCalcSurfaces(
  input: CalculateTiltedCalcSurfacesInput
): TiltedCalcSurfaceResult[] {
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

  // Same enclosure radiosity mesh as the electric workplane, automatic walls,
  // user vertical calc surfaces, and the ceiling grid. Null when
  // interreflection is off or all reflectances are 0 (results stay direct-only).
  const radiosity =
    input.calcRadiosity !== undefined
      ? input.calcRadiosity
      : buildRoomCalcSurfaceRadiosity(room, luminaires, { occluders: input.occluders });

  const out: TiltedCalcSurfaceResult[] = [];
  for (const surface of surfaces) {
    if (surface.roomId !== room.id) continue;
    const normal = officialTiltedCalcSurfaceNormal(surface.tiltDeg, surface.headingDeg);
    const c = officialTiltedCalcSurfaceCentroid(surface.polygon);
    const { xs, ys, minX, minY } = tiltedCalcSurfaceGridAxes(
      surface.polygon,
      spacing,
      insetM
    );
    const nx = xs.length;
    const ny = ys.length;
    if (!nx || !ny) continue;

    const lux = new Array(nx * ny).fill(0);
    const zSamples = new Array(nx * ny).fill(0);
    let nInside = 0;
    let emin = Infinity;
    let emax = -Infinity;

    // Direct on inside cells; indirect is gathered per point below.
    const direct = new Array(nx * ny).fill(0);
    const inside = new Array(nx * ny).fill(false);

    for (let j = 0; j < ny; j += 1) {
      for (let i = 0; i < nx; i += 1) {
        const x = xs[i]!;
        const y = ys[j]!;
        const idx = j * nx + i;
        if (!pointInOrOnPolygon({ x, y }, surface.polygon)) continue;
        inside[idx] = true;
        const z = officialTiltedCalcSurfaceZAt(x, y, c.x, c.y, surface.heightM, normal);
        zSamples[idx] = z;
        const e = totalDirectIlluminance({ x, y, z }, normal, luminaires, input.occluders);
        direct[idx] = e;
        nInside += 1;
      }
    }
    if (!nInside) continue;

    let sumE = 0;
    for (let idx = 0; idx < nx * ny; idx += 1) {
      if (!inside[idx]) continue;
      let indirect = 0;
      if (radiosity) {
        const i = idx % nx;
        const j = Math.floor(idx / nx);
        // World-frame receiver (same frame as walls); the gather shifts by the
        // AABB origin. Receiver normal = the tilted plane normal already used
        // for this surface's direct illuminance (not flipped).
        indirect = gatherRoomCalcSurfaceIndirect(
          radiosity,
          { x: xs[i]!, y: ys[j]!, z: zSamples[idx]! },
          normal
        );
      }
      const e = direct[idx]! + indirect;
      lux[idx] = e;
      sumE += e;
      emin = Math.min(emin, e);
      emax = Math.max(emax, e);
    }
    const eave = sumE / nInside;
    const planArea = roomAreaM2({ polygon: surface.polygon } as RoomV2);
    const cosTilt = Math.max(Math.cos((surface.tiltDeg * Math.PI) / 180), 1e-6);
    out.push({
      id: `${room.id}-tcalcSurface-${surface.id}`,
      roomId: room.id,
      tiltedCalcSurfaceId: surface.id,
      name: surface.name,
      polygon: surface.polygon.map((p) => ({ x: p.x, y: p.y })),
      heightM: surface.heightM,
      tiltDeg: surface.tiltDeg,
      headingDeg: surface.headingDeg,
      normal: { ...normal },
      grid: {
        originX: xs[0] ?? minX + insetM,
        originY: ys[0] ?? minY + insetM,
        spacing,
        nx,
        ny,
        z: zSamples,
        lux,
      },
      summary: {
        eave,
        emin: Number.isFinite(emin) ? emin : 0,
        emax: Number.isFinite(emax) ? emax : 0,
        uo: eave > 1e-6 ? emin / eave : 0,
        areaM2: planArea / cosTilt,
      },
    });
  }
  return out;
}

export function calculateSceneRoomTiltedCalcSurfaces(
  scene: ProjectSceneV2,
  room: RoomV2,
  instances: FixtureInstance[],
  photometry: Record<string, PhotometricData>,
  wattsById?: Record<string, number | null | undefined>,
  energy?: number | Partial<OfficialEnergySettings>,
  calcRadiosity?: RoomCalcSurfaceRadiosity | null
): TiltedCalcSurfaceResult[] {
  const { occluders } = officialFurnitureSolverContribution(scene.furniture ?? [], room.id, 0, 0);
  return calculateRoomTiltedCalcSurfaces({
    room,
    surfaces: officialTiltedCalcSurfacesForRoom(scene, room.id),
    instances,
    photometry,
    wattsById,
    energy,
    occluders,
    ...(calcRadiosity !== undefined ? { calcRadiosity } : {}),
  });
}
