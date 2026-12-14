import { sampleIntensityCd } from "../../photometry/src/interpolate";
import type { PhotometricData } from "../../photometry/src/types";
import { length, normalize, radToDeg, rotateX, rotateZ, sub, type Vec3 } from "./geometry";
import type { DirectOccluder, LuminaireInstance } from "./types";

export type { DirectOccluder };

/**
 * True when the open segment from `from` to `to` intersects the occluder box
 * (excluding the endpoints, so a sample on the top face is not self-blocked).
 */
export function segmentHitsDirectOccluder(
  from: Vec3,
  to: Vec3,
  occluder: DirectOccluder
): boolean {
  const w = occluder.widthM;
  const d = occluder.depthM;
  const h = occluder.heightM;
  if (!(w > 0) || !(d > 0) || !(h > 0)) return false;

  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const rad = ((occluder.rotationDeg ?? 0) * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);

  // World → local. Furniture corners use:
  //   world = center + (lx*c + ly*s, -lx*s + ly*c)
  // so lx = (wx-cx)*c + (wy-cy)*s, ly = (wx-cx)*s + (wy-cy)*c.
  const ox = from.x - occluder.centerX;
  const oy = from.y - occluder.centerY;
  const fx = ox * c + oy * s;
  const fy = ox * s + oy * c;
  const fz = from.z;
  const lx = dx * c + dy * s;
  const ly = dx * s + dy * c;
  const lz = dz;

  const hx = w / 2;
  const hy = d / 2;
  let tMin = 0;
  let tMax = 1;
  // X slab
  if (Math.abs(lx) < 1e-12) {
    if (fx < -hx || fx > hx) return false;
  } else {
    let t1 = (-hx - fx) / lx;
    let t2 = (hx - fx) / lx;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }
  // Y slab
  if (Math.abs(ly) < 1e-12) {
    if (fy < -hy || fy > hy) return false;
  } else {
    let t1 = (-hy - fy) / ly;
    let t2 = (hy - fy) / ly;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }
  // Z slab [0, h]
  if (Math.abs(lz) < 1e-12) {
    if (fz < 0 || fz > h) return false;
  } else {
    let t1 = (0 - fz) / lz;
    let t2 = (h - fz) / lz;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }
  // Require a hit strictly inside the open segment.
  return tMax > 1e-4 && tMin < 1 - 1e-4 && tMax >= tMin;
}

export function isDirectOccluded(
  from: Vec3,
  to: Vec3,
  occluders: DirectOccluder[] | null | undefined
): boolean {
  if (!occluders?.length) return false;
  for (const o of occluders) {
    if (segmentHitsDirectOccluder(from, to, o)) return true;
  }
  return false;
}

/**
 * Illuminance (lux) at a point with upward normal (workplane) from one luminaire.
 * Uses inverse-square law + IES intensity at (theta, phi).
 * When `occluders` is set, a blocked luminaire→point segment contributes 0.
 */
export function directIlluminance(
  point: Vec3,
  normal: Vec3,
  lum: LuminaireInstance,
  occluders?: DirectOccluder[] | null
): number {
  const toPoint = sub(point, lum.position);
  const dist = length(toPoint);
  if (dist < 0.05) return 0;

  if (isDirectOccluded(lum.position, point, occluders)) return 0;

  const dirFromLum = normalize(toPoint); // luminaire → point
  // Incidence cosine uses direction from surface toward the source
  const toLight = { x: -dirFromLum.x, y: -dirFromLum.y, z: -dirFromLum.z };
  const cosInc = Math.max(
    0,
    normal.x * toLight.x + normal.y * toLight.y + normal.z * toLight.z
  );
  if (cosInc <= 0) return 0;

  // Photometric angles in luminaire frame (nadir = -Z). Heading then aim tilt from nadir toward C0 (+Y).
  let local = rotateZ(dirFromLum, -lum.rotationDeg);
  const tilt = lum.tiltDeg ?? 0;
  if (tilt !== 0) local = rotateX(local, -tilt);
  const theta = radToDeg(Math.acos(Math.min(1, Math.max(-1, -local.z))));
  const phi = radToDeg(Math.atan2(local.y, local.x));
  const I = sampleIntensityCd(lum.photometry, theta, phi); // cd
  const dim = lum.dimFactor == null ? 1 : Math.min(1, Math.max(0, lum.dimFactor));
  if (dim <= 0) return 0;

  return (I * dim * cosInc) / (dist * dist);
}

export function totalDirectIlluminance(
  point: Vec3,
  normal: Vec3,
  luminaires: LuminaireInstance[],
  occluders?: DirectOccluder[] | null
): number {
  let e = 0;
  for (const lum of luminaires) {
    e += directIlluminance(point, normal, lum, occluders);
  }
  return e;
}

/** Approximate emitted luminous flux from intensity table (lm) */
export { estimateFlux } from "../../photometry/src/flux";
