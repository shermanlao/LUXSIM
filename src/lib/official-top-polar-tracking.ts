import {
  OFFICIAL_POLAR_TRACKING_DEFAULT_INCREMENT_DEG,
  OFFICIAL_POLAR_TRACKING_MAX_INCREMENT_DEG,
  OFFICIAL_POLAR_TRACKING_MIN_INCREMENT_DEG,
  type Vec2,
} from "@luxsim/project-io";

/**
 * Official Top-view polar tracking for drawing drafts (Draw room, storey
 * contour, task area, calculation surfaces). While a draft has a previous
 * point, a cursor direction within the aperture of a multiple of the increment
 * locks the next point onto that polar ray, at the perpendicular projection of
 * the cursor onto the ray.
 *
 * Angle convention: plan +X is 0°, counterclockwise toward plan +Y (screen-up
 * on the Top view), so 90° is straight up on the plan.
 */
export const POLAR_TRACKING_DEFAULT_INCREMENT_DEG = OFFICIAL_POLAR_TRACKING_DEFAULT_INCREMENT_DEG;
export const POLAR_TRACKING_MIN_INCREMENT_DEG = OFFICIAL_POLAR_TRACKING_MIN_INCREMENT_DEG;
export const POLAR_TRACKING_MAX_INCREMENT_DEG = OFFICIAL_POLAR_TRACKING_MAX_INCREMENT_DEG;

/** Angular aperture (degrees) around each polar angle that locks. */
export const POLAR_TRACKING_APERTURE_DEG = 3;
/** Cursor closer than this to the last draft point (CSS px) never locks: the angle is unstable. */
export const POLAR_TRACKING_MIN_CURSOR_CSS_PX = 4;

type PolarUi =
  | { polarTrackingEnabled?: boolean; polarTrackingIncrementDeg?: number }
  | null
  | undefined;

export function officialPolarTrackingEnabled(ui: PolarUi): boolean {
  return ui?.polarTrackingEnabled === true;
}

export function clampPolarTrackingIncrementDeg(incrementDeg: number): number {
  if (!(Number.isFinite(incrementDeg) && incrementDeg > 0)) {
    return POLAR_TRACKING_DEFAULT_INCREMENT_DEG;
  }
  return Math.min(
    POLAR_TRACKING_MAX_INCREMENT_DEG,
    Math.max(POLAR_TRACKING_MIN_INCREMENT_DEG, incrementDeg)
  );
}

/** Stored increment in degrees; older projects without the field use 45°. */
export function officialPolarTrackingIncrementDeg(ui: PolarUi): number {
  const inc = ui?.polarTrackingIncrementDeg;
  if (typeof inc !== "number" || !(Number.isFinite(inc) && inc > 0)) {
    return POLAR_TRACKING_DEFAULT_INCREMENT_DEG;
  }
  return clampPolarTrackingIncrementDeg(inc);
}

/**
 * Parse the increment field. A bare number is degrees; a trailing ° / deg is
 * accepted. Returns null for invalid or non-positive input (caller keeps the
 * previous increment). Positive values outside 1° … 90° are clamped.
 */
export function parsePolarTrackingIncrementInputDeg(raw: string): number | null {
  const s = raw.trim().toLowerCase().replace(/\s+/g, "").replace(/(°|deg)$/, "");
  if (!/^\+?(?:\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || !(n > 0)) return null;
  return clampPolarTrackingIncrementDeg(n);
}

/** Increment shown in the field, in degrees. */
export function polarTrackingIncrementFieldDeg(incrementDeg: number): string {
  return String(Math.round(clampPolarTrackingIncrementDeg(incrementDeg) * 1000) / 1000);
}

export type PolarTrackingLock = {
  /** Polar angle of the locked ray, degrees in [0, 360). */
  angleDeg: number;
  /** Unit direction of the locked ray in plan coordinates. */
  dir: Vec2;
  /** Perpendicular projection of the cursor onto the locked ray. */
  point: Vec2;
  /** Distance from the last draft point to `point` along the ray (metres, ≥ 0). */
  alongM: number;
};

function normalizeDeg(a: number): number {
  const r = ((a % 360) + 360) % 360;
  return r >= 360 - 1e-9 ? 0 : r;
}

/** Smallest absolute difference between two angles, in degrees (0 … 180). */
export function angleDeltaDeg(a: number, b: number): number {
  const d = Math.abs(normalizeDeg(a) - normalizeDeg(b));
  return d > 180 ? 360 - d : d;
}

/**
 * Polar tracking lock for a cursor relative to the last draft point.
 * Returns null when the cursor is too close to the last point or its direction
 * is outside the aperture of every multiple of the increment.
 */
export function polarTrackingLock(
  lastPoint: Vec2,
  cursor: Vec2,
  incrementDeg: number,
  metresPerCssPx: number,
  apertureDeg: number = POLAR_TRACKING_APERTURE_DEG
): PolarTrackingLock | null {
  const dx = cursor.x - lastPoint.x;
  const dy = cursor.y - lastPoint.y;
  const dist = Math.hypot(dx, dy);
  if (!Number.isFinite(dist)) return null;
  const minM =
    metresPerCssPx > 0 && Number.isFinite(metresPerCssPx)
      ? metresPerCssPx * POLAR_TRACKING_MIN_CURSOR_CSS_PX
      : 1e-9;
  if (dist < minM || dist < 1e-9) return null;

  const inc = clampPolarTrackingIncrementDeg(incrementDeg);
  const cursorDeg = normalizeDeg((Math.atan2(dy, dx) * 180) / Math.PI);
  const targetDeg = normalizeDeg(Math.round(cursorDeg / inc) * inc);
  if (angleDeltaDeg(cursorDeg, targetDeg) > apertureDeg + 1e-9) return null;

  const rad = (targetDeg * Math.PI) / 180;
  // Snap the unit vector for exact cardinal / diagonal directions.
  const clean = (v: number) => (Math.abs(v) < 1e-12 ? 0 : Math.abs(Math.abs(v) - 1) < 1e-12 ? Math.sign(v) : v);
  const dir = { x: clean(Math.cos(rad)), y: clean(Math.sin(rad)) };
  const along = dx * dir.x + dy * dir.y;
  if (!(along > 0)) return null;
  return {
    angleDeg: targetDeg,
    dir,
    point: { x: lastPoint.x + dir.x * along, y: lastPoint.y + dir.y * along },
    alongM: along,
  };
}

/** Angle label text, e.g. "45°" or "22.5°". */
export function polarTrackingAngleLabel(angleDeg: number): string {
  return `${Math.round(angleDeg * 100) / 100}°`;
}
