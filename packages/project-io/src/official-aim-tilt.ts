/**
 * Fixture aim tilt (floodlight / projector) from nadir toward C0.
 * Degrees; 0 = straight down. Not a photometric file tilt — scene aiming only.
 */
import type { FixtureInstance } from "./types";

export const AIM_TILT_MIN_DEG = 0;
export const AIM_TILT_MAX_DEG = 90;
export const AIM_TILT_DEFAULT_DEG = 0;

export function officialClampAimTiltDeg(raw: number): number {
  if (!Number.isFinite(raw)) return AIM_TILT_DEFAULT_DEG;
  return Math.min(AIM_TILT_MAX_DEG, Math.max(AIM_TILT_MIN_DEG, raw));
}

export function officialFixtureAimTiltDeg(inst: FixtureInstance): number {
  if (inst.aimTiltDeg == null || !Number.isFinite(inst.aimTiltDeg)) return AIM_TILT_DEFAULT_DEG;
  return officialClampAimTiltDeg(inst.aimTiltDeg);
}
