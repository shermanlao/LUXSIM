/**
 * Official fixture plan heading helpers.
 * Photometric C0 at 0° is +X in Top view; angles wrap in the half-open range [0, 360).
 */

/** Half-open wrap: 360 and 720 → 0, −90 → 270, 794.97126317 → 74.97126317. */
export function normalizeRotationDeg(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  const wrapped = ((deg % 360) + 360) % 360;
  return wrapped === 0 ? 0 : wrapped;
}

/**
 * Value for Properties / labels: wrapped to [0, 360) and rounded enough to avoid
 * binary float noise in the number field without inventing a new heading.
 */
export function formatRotationDegDisplay(deg: number): number {
  const n = normalizeRotationDeg(deg);
  const rounded = Math.round(n * 1e6) / 1e6;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Plan heading from a fixture centre to a world point.
 * Matches Top-view arrow drawing: x = cos(θ), y = −sin(θ).
 */
export function rotationDegFromPlanDelta(dx: number, dy: number): number {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return 0;
  if (dx === 0 && dy === 0) return 0;
  return normalizeRotationDeg((Math.atan2(-dy, dx) * 180) / Math.PI);
}
