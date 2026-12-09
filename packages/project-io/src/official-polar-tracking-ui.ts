/** Official Top-view polar tracking increment limits (degrees). */
export const OFFICIAL_POLAR_TRACKING_DEFAULT_INCREMENT_DEG = 45;
export const OFFICIAL_POLAR_TRACKING_MIN_INCREMENT_DEG = 1;
export const OFFICIAL_POLAR_TRACKING_MAX_INCREMENT_DEG = 90;

type PolarUi =
  | { polarTrackingEnabled?: unknown; polarTrackingIncrementDeg?: unknown }
  | null
  | undefined;

/**
 * Persisted Top-view polar tracking fields for scene.ui. Absent fields stay
 * absent (older projects: polar tracking off, increment 45°). Invalid
 * increment values are dropped.
 */
export function officialPolarTrackingUiFields(ui: PolarUi): {
  polarTrackingEnabled?: boolean;
  polarTrackingIncrementDeg?: number;
} {
  const out: { polarTrackingEnabled?: boolean; polarTrackingIncrementDeg?: number } = {};
  if (typeof ui?.polarTrackingEnabled === "boolean") {
    out.polarTrackingEnabled = ui.polarTrackingEnabled;
  }
  const inc = ui?.polarTrackingIncrementDeg;
  if (typeof inc === "number" && Number.isFinite(inc) && inc > 0) {
    out.polarTrackingIncrementDeg = Math.min(
      OFFICIAL_POLAR_TRACKING_MAX_INCREMENT_DEG,
      Math.max(OFFICIAL_POLAR_TRACKING_MIN_INCREMENT_DEG, inc)
    );
  }
  return out;
}
