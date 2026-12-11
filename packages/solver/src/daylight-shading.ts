import type { DaylightSkylightSpec, DaylightWindowSpec } from "./types";

/** Max official shade / overhang / reveal / fin depth (metres). */
export const OFFICIAL_MAX_SHADE_DEPTH_M = 5;

/** Clamp a shade depth; missing / non-finite / ≤0 → 0 (no shading). */
export function clampShadeDepthM(raw: unknown): number {
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(OFFICIAL_MAX_SHADE_DEPTH_M, n);
}

function windowOutward(window: DaylightWindowSpec): { x: number; y: number } {
  const nLen = Math.hypot(window.inward.x, window.inward.y) || 1;
  return { x: -window.inward.x / nLen, y: -window.inward.y / nLen };
}

/**
 * Exterior overhang at the window head: horizontal plate spanning the opening
 * width and projecting outward by overhangDepthM. Blocks an outgoing unit ray
 * from a glass-plane origin when the ray hits the underside of the plate.
 */
export function windowOverhangBlocksOutgoing(
  origin: { x: number; y: number; z: number },
  dir: { x: number; y: number; z: number },
  window: DaylightWindowSpec
): boolean {
  const depth = clampShadeDepthM(window.overhangDepthM);
  if (!(depth > 1e-9)) return false;
  const headZ = window.sillHeightM + window.heightM;
  if (!(dir.z > 1e-8)) return false;
  const t = (headZ - origin.z) / dir.z;
  if (!(t > 1e-6)) return false;
  const hx = origin.x + dir.x * t;
  const hy = origin.y + dir.y * t;
  const wx = window.b.x - window.a.x;
  const wy = window.b.y - window.a.y;
  const wLenSq = wx * wx + wy * wy;
  if (!(wLenSq > 1e-12)) return false;
  const u = ((hx - window.a.x) * wx + (hy - window.a.y) * wy) / wLenSq;
  if (u < -1e-6 || u > 1 + 1e-6) return false;
  const px = window.a.x + wx * u;
  const py = window.a.y + wy * u;
  const out = windowOutward(window);
  const v = (hx - px) * out.x + (hy - py) * out.y;
  return v >= -1e-4 && v <= depth + 1e-4;
}

/**
 * Exterior side fin at one jamb: vertical plate from sill to head projecting
 * outward by finDepthM.
 */
function windowFinBlocksOutgoing(
  origin: { x: number; y: number; z: number },
  dir: { x: number; y: number; z: number },
  window: DaylightWindowSpec,
  atStart: boolean
): boolean {
  const depth = clampShadeDepthM(window.finDepthM);
  if (!(depth > 1e-9)) return false;
  const wx = window.b.x - window.a.x;
  const wy = window.b.y - window.a.y;
  const wLen = Math.hypot(wx, wy);
  if (!(wLen > 1e-9)) return false;
  const ux = wx / wLen;
  const uy = wy / wLen;
  const jx = atStart ? window.a.x : window.b.x;
  const jy = atStart ? window.a.y : window.b.y;
  const along0 = (origin.x - window.a.x) * ux + (origin.y - window.a.y) * uy;
  const alongDir = dir.x * ux + dir.y * uy;
  if (Math.abs(alongDir) < 1e-10) return false;
  const alongTarget = atStart ? 0 : wLen;
  const t = (alongTarget - along0) / alongDir;
  if (!(t > 1e-6)) return false;
  const hz = origin.z + dir.z * t;
  const z0 = window.sillHeightM;
  const z1 = window.sillHeightM + window.heightM;
  if (hz < z0 - 1e-4 || hz > z1 + 1e-4) return false;
  const hx = origin.x + dir.x * t;
  const hy = origin.y + dir.y * t;
  const out = windowOutward(window);
  const v = (hx - jx) * out.x + (hy - jy) * out.y;
  return v >= -1e-4 && v <= depth + 1e-4;
}

/** True when overhang and/or fins block the outgoing unit ray past the glass. */
export function windowShadingBlocksOutgoing(
  origin: { x: number; y: number; z: number },
  dir: { x: number; y: number; z: number },
  window: DaylightWindowSpec
): boolean {
  if (windowOverhangBlocksOutgoing(origin, dir, window)) return true;
  if (windowFinBlocksOutgoing(origin, dir, window, true)) return true;
  if (windowFinBlocksOutgoing(origin, dir, window, false)) return true;
  return false;
}

/**
 * Exterior shade / vertical reveal of height revealDepthM above the skylight
 * glass (same plan aperture). Blocks an outgoing unit ray that would strike a
 * reveal wall before exiting the top aperture.
 */
export function skylightRevealBlocksOutgoing(
  origin: { x: number; y: number; z: number },
  dir: { x: number; y: number; z: number },
  skylight: DaylightSkylightSpec
): boolean {
  const reveal = clampShadeDepthM(skylight.revealDepthM);
  if (!(reveal > 1e-9)) return false;
  if (!(dir.z > 1e-8)) return true;
  const t = reveal / dir.z;
  const hx = origin.x + dir.x * t;
  const hy = origin.y + dir.y * t;
  if (hx < skylight.minX - 1e-6 || hx > skylight.maxX + 1e-6) return true;
  if (hy < skylight.minY - 1e-6 || hy > skylight.maxY + 1e-6) return true;
  return false;
}
