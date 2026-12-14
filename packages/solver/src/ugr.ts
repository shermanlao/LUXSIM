import { sampleIntensityCd } from "../../photometry/src/interpolate";
import type { PhotometricData } from "../../photometry/src/types";
import { length, normalize, radToDeg, rotateX, rotateZ, sub, type Vec3 } from "./geometry";
import type { LuminaireInstance, RoomSpec } from "./types";

/** Seated eye height used by the documented simplified CIE 117 assist. */
export const UGR_EYE_HEIGHT_M = 1.2;

export type UgrObserverPosition = {
  x: number;
  y: number;
  z: number;
  /**
   * Optional plan viewing heading in degrees.
   * Convention: 0° = look toward plan +Y (Top “north”), clockwise in plan
   * (same sense as official site `northDegCwFromPosY`). When omitted, the
   * observer looks horizontally toward the room AABB centre (legacy default).
   */
  viewHeadingDeg?: number;
  /** Optional tag so results can show default vs user-placed observers. */
  kind?: "default" | "user";
  id?: string;
  name?: string;
};

/**
 * Unit horizontal view vector for a plan heading.
 * 0° → +Y, 90° → +X (clockwise from +Y).
 */
export function ugrViewDirectionFromHeadingDeg(headingDeg: number): Vec3 {
  const rad = (headingDeg * Math.PI) / 180;
  return normalize({ x: Math.sin(rad), y: Math.cos(rad), z: 0 });
}

/**
 * Default six assist observer positions in room-local (AABB) coordinates.
 * These match the documented 0.25/0.5/0.75 by 0.15/0.85 layout.
 */
export function defaultUgrObserverPositions(
  width: number,
  depth: number,
  eyeZ: number = UGR_EYE_HEIGHT_M
): UgrObserverPosition[] {
  return [
    { x: width * 0.25, y: depth * 0.15, z: eyeZ },
    { x: width * 0.5, y: depth * 0.15, z: eyeZ },
    { x: width * 0.75, y: depth * 0.15, z: eyeZ },
    { x: width * 0.25, y: depth * 0.85, z: eyeZ },
    { x: width * 0.5, y: depth * 0.85, z: eyeZ },
    { x: width * 0.75, y: depth * 0.85, z: eyeZ },
  ];
}

function viewDirectionForObserver(
  eye: Vec3,
  room: RoomSpec,
  viewHeadingDeg?: number
): Vec3 {
  if (viewHeadingDeg != null && Number.isFinite(viewHeadingDeg)) {
    return ugrViewDirectionFromHeadingDeg(viewHeadingDeg);
  }
  return normalize({
    x: room.width * 0.5 - eye.x,
    y: room.depth * 0.5 - eye.y,
    z: 0,
  });
}

/**
 * Simplified CIE 117:1995 unified glare rating (assist only — not certified UGR).
 *
 * Practice notes (abbreviated):
 * - Observer eye height 1.2 m (seated). Default view toward room centre; optional
 *   per-observer plan heading (0° = +Y, clockwise) when supplied on the position.
 * - Background luminance Lb from indirect room illuminance (here: workplane E × k / π).
 * - Standard uses 19 positions; we use 6 grid points for a fast browser estimate.
 * - Does not model luminaire size tables, window glare, or precise solid angles.
 */
export function computeUgr(
  room: RoomSpec,
  luminaires: LuminaireInstance[],
  backgroundLux: number,
  observerPositions?: UgrObserverPosition[]
): {
  ugr: number;
  observers: {
    x: number;
    y: number;
    z: number;
    ugr: number;
    kind?: "default" | "user";
    id?: string;
    name?: string;
  }[];
} {
  const positions: UgrObserverPosition[] =
    observerPositions && observerPositions.length
      ? observerPositions
      : defaultUgrObserverPositions(room.width, room.depth);

  const observers: { x: number; y: number; z: number; ugr: number }[] = [];

  // Lb (cd/m²) from average workplane illuminance and typical wall reflectance proxy.
  const rhoBg = 0.35;
  const Lb = Math.max((backgroundLux * rhoBg) / Math.PI, 3);

  for (const eyePos of positions) {
    const eye: Vec3 = { x: eyePos.x, y: eyePos.y, z: eyePos.z };
    const view = viewDirectionForObserver(eye, room, eyePos.viewHeadingDeg);
    let sum = 0;
    for (const lum of luminaires) {
      const toLum = sub(lum.position, eye);
      const r = length(toLum);
      if (r < 0.2) continue;
      const dir = normalize(toLum);
      const cosGamma = dir.x * view.x + dir.y * view.y + dir.z * view.z;
      if (cosGamma <= 0.05) continue;
      const gammaDeg = radToDeg(Math.acos(Math.min(1, Math.max(-1, cosGamma))));
      if (gammaDeg > 60) continue;

      const fromLum = normalize(sub(eye, lum.position));
      let local = rotateZ(fromLum, -lum.rotationDeg);
      const tilt = lum.tiltDeg ?? 0;
      if (tilt !== 0) local = rotateX(local, -tilt);
      const theta = radToDeg(Math.acos(Math.min(1, Math.max(-1, -local.z))));
      const phi = radToDeg(Math.atan2(local.y, local.x));
      const I = sampleIntensityCd(lum.photometry, theta, phi);
      const area = projectedAreaM2(lum.photometry);
      const L = I / Math.max(area, 1e-4);
      const p = Math.max(cosGamma, 0.05);
      sum += (L * L * Math.max(area, 0.01)) / (p * p * r * r);
    }
    const ugr = 8 * Math.log10((0.25 / Lb) * Math.max(sum, 1e-12));
    observers.push({
      x: eye.x,
      y: eye.y,
      z: eye.z,
      ugr,
      ...(eyePos.kind ? { kind: eyePos.kind } : {}),
      ...(eyePos.id ? { id: eyePos.id } : {}),
      ...(eyePos.name ? { name: eyePos.name } : {}),
    });
  }

  const maxUgr = observers.reduce((m, o) => Math.max(m, o.ugr), -Infinity);
  return { ugr: Number.isFinite(maxUgr) ? maxUgr : 0, observers };
}

/** Rough luminous area from flux / peak intensity when not explicit. */
function projectedAreaM2(photo: PhotometricData): number {
  let peak = 0;
  for (const row of photo.intensities ?? []) {
    for (const cd of row) peak = Math.max(peak, cd);
  }
  if (photo.luminousFlux && peak > 0) {
    return Math.max(0.005, photo.luminousFlux / (peak * Math.PI));
  }
  return 0.03;
}
