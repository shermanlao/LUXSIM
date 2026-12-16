import { sampleIntensityCd } from "../../photometry/src/interpolate";
import type { PhotometricData } from "../../photometry/src/types";
import { length, normalize, radToDeg, rotateX, rotateZ, sub, type Vec3 } from "./geometry";
import { gatherIndirectAtPoint, type EnclosureRadiosity } from "./radiosity";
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
 * CIE 117:1995 unified glare rating formula, design assist only — not certified UGR
 * and not the EN 12464-1 tabular method.
 *
 *   UGR = 8 log10( (0.25 / Lb) · Σ L² ω / p² )
 *
 * - L = I / A_p: luminaire intensity toward the observer (including the scene dim
 *   factor) divided by the projected luminous area A_p.
 * - ω = A_p / r²: solid angle of the luminous area seen from the observer.
 * - A_p = A · cos θ, where A is the luminous opening area from the photometric
 *   file (rectangle, or circle when the opening is circular) and θ is the angle
 *   from the luminaire nadir axis to the observer. When the file has no opening
 *   size, A is estimated from flux / peak intensity.
 * - p: Guth position index from σ (angle between the line of sight and the
 *   luminaire) and τ (angle, in the plane perpendicular to the line of sight,
 *   between the upward direction and the luminaire direction).
 * - Luminaires in front of the observer and not below eye level are included;
 *   the Guth index weights peripheral luminaires instead of a fixed cut-off.
 * - Background luminance Lb: when an enclosure radiosity solve is supplied,
 *   Lb = Eind / π at each observer, where Eind is the vertical indirect
 *   illuminance on a plane facing the viewing direction (CIE 117 assist). Floor
 *   3 cd/m². Without a solve (or when Eind is zero), Lb falls back to the
 *   workplane proxy Ēm × 0.35 / π, at least 3 cd/m².
 * - Observer eye height 1.2 m (seated). Default view toward room centre; optional
 *   per-observer plan heading (0° = +Y, clockwise). Six default positions, not the
 *   CIE 117 19-position table. No window glare.
 */
export function computeUgr(
  room: RoomSpec,
  luminaires: LuminaireInstance[],
  backgroundLux: number,
  observerPositions?: UgrObserverPosition[],
  /**
   * Optional enclosure radiosity already solved for this room (AABB-local).
   * When present, each observer uses Lb = Eind/π from vertical indirect
   * illuminance at the eye. When omitted / null, Lb uses the workplane proxy.
   */
  enclosure?: EnclosureRadiosity | null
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

  // Proxy Lb (cd/m²) from average workplane illuminance — used when no enclosure.
  const rhoBg = 0.35;
  const LbProxy = Math.max((backgroundLux * rhoBg) / Math.PI, 3);
  const useEyeLb = Boolean(enclosure?.patches?.length && enclosure.B?.length);

  for (const eyePos of positions) {
    const eye: Vec3 = { x: eyePos.x, y: eyePos.y, z: eyePos.z };
    const view = viewDirectionForObserver(eye, room, eyePos.viewHeadingDeg);
    let Lb = LbProxy;
    if (useEyeLb && enclosure) {
      const Eind = gatherIndirectAtPoint(
        eye,
        enclosure.patches,
        enclosure.B,
        enclosure.polygon,
        view,
        enclosure.apertures,
        enclosure.occluders
      );
      if (Eind > 0) Lb = Math.max(Eind / Math.PI, 3);
    }
    let sum = 0;
    for (const lum of luminaires) {
      const toLum = sub(lum.position, eye);
      const r = length(toLum);
      if (r < 0.2) continue;
      const dir = normalize(toLum);
      const cosSigma = dir.x * view.x + dir.y * view.y + dir.z * view.z;
      // Behind the observer, or below eye level: not in the glare field.
      if (cosSigma <= 0) continue;
      if (lum.position.z < eye.z - 1e-6) continue;

      const fromLum = normalize(sub(eye, lum.position));
      let local = rotateZ(fromLum, -lum.rotationDeg);
      const tilt = lum.tiltDeg ?? 0;
      if (tilt !== 0) local = rotateX(local, -tilt);
      const cosTheta = -local.z; // angle from luminaire nadir axis
      if (cosTheta <= 1e-3) continue;
      const theta = radToDeg(Math.acos(Math.min(1, Math.max(-1, -local.z))));
      const phi = radToDeg(Math.atan2(local.y, local.x));
      const dim = lum.dimFactor == null ? 1 : Math.min(1, Math.max(0, lum.dimFactor));
      if (dim <= 0) continue;
      const I = sampleIntensityCd(lum.photometry, theta, phi) * dim;
      if (!(I > 0)) continue;

      const projectedArea = luminousOpeningAreaM2(lum.photometry) * cosTheta;
      if (!(projectedArea > 1e-6)) continue;
      const L = I / projectedArea;
      const omega = projectedArea / (r * r);
      const p = guthPositionIndex(dir, view);
      sum += (L * L * omega) / (p * p);
    }
    const ugr = sum > 0 ? Math.max(0, 8 * Math.log10((0.25 / Lb) * sum)) : 0;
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

/**
 * Guth position index. sigmaDeg: angle between line of sight and luminaire.
 * tauDeg: angle between the upward direction and the luminaire direction, both
 * projected onto the plane perpendicular to the line of sight.
 */
export function guthPositionIndexFromAngles(sigmaDeg: number, tauDeg: number): number {
  const s = Math.max(0, sigmaDeg);
  const t = Math.min(90, Math.max(0, tauDeg));
  const a = (35.2 - 0.31889 * t - 1.22 * Math.exp((-2 * t) / 9)) / 1000;
  const b = (21 + 0.26667 * t - 0.002963 * t * t) / 100000;
  return Math.exp(a * s + b * s * s);
}

function guthPositionIndex(dirToLum: Vec3, view: Vec3): number {
  const cosSigma = Math.min(1, Math.max(-1, dirToLum.x * view.x + dirToLum.y * view.y + dirToLum.z * view.z));
  const sigma = radToDeg(Math.acos(cosSigma));
  // Project luminaire direction and world up onto the plane perpendicular to view.
  const dDotV = cosSigma;
  const proj = {
    x: dirToLum.x - dDotV * view.x,
    y: dirToLum.y - dDotV * view.y,
    z: dirToLum.z - dDotV * view.z,
  };
  const upDotV = view.z;
  const up = { x: -upDotV * view.x, y: -upDotV * view.y, z: 1 - upDotV * view.z };
  const projLen = length(proj);
  const upLen = length(up);
  let tau = 0;
  if (projLen > 1e-9 && upLen > 1e-9) {
    const c = (proj.x * up.x + proj.y * up.y + proj.z * up.z) / (projLen * upLen);
    tau = radToDeg(Math.acos(Math.min(1, Math.max(-1, c))));
  }
  return guthPositionIndexFromAngles(sigma, tau);
}

/** Luminous opening area (m²) from the photometric file, else flux / peak estimate. */
function luminousOpeningAreaM2(photo: PhotometricData): number {
  const wRaw = photo.openingWidthM ?? 0;
  const lRaw = photo.openingLengthM ?? 0;
  const w = Math.abs(wRaw);
  const l = Math.abs(lRaw);
  const circular = wRaw < 0 || lRaw < 0;
  if (circular) {
    const d = Math.max(w, l);
    if (d > 1e-4) return (Math.PI * d * d) / 4;
  } else if (w > 1e-4 && l > 1e-4) {
    return w * l;
  } else if (w > 1e-4 || l > 1e-4) {
    // One plan dimension only: treat as circular with that diameter.
    const d = Math.max(w, l);
    return (Math.PI * d * d) / 4;
  }
  return estimatedAreaM2(photo);
}

/** Rough luminous area from flux / peak intensity when the file has no opening size. */
function estimatedAreaM2(photo: PhotometricData): number {
  let peak = 0;
  for (const row of photo.intensities ?? []) {
    for (const cd of row) peak = Math.max(peak, cd);
  }
  if (photo.luminousFlux && peak > 0) {
    return Math.max(0.005, photo.luminousFlux / (peak * Math.PI));
  }
  return 0.03;
}
