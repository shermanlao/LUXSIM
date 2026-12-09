/** Official Top-view grid snap spacing limits (metres). */
export const OFFICIAL_GRID_SNAP_MIN_SPACING_M = 0.01; // 10 mm
export const OFFICIAL_GRID_SNAP_MAX_SPACING_M = 10; // 10000 mm

type GridUi = { gridSnapEnabled?: unknown; gridSnapSpacingM?: unknown } | null | undefined;

/**
 * Persisted Top-view grid snap fields for scene.ui. Absent fields stay absent
 * (older projects: grid snap off, spacing 1 m). Invalid spacing is dropped.
 */
export function officialGridSnapUiFields(ui: GridUi): {
  gridSnapEnabled?: boolean;
  gridSnapSpacingM?: number;
} {
  const out: { gridSnapEnabled?: boolean; gridSnapSpacingM?: number } = {};
  if (typeof ui?.gridSnapEnabled === "boolean") out.gridSnapEnabled = ui.gridSnapEnabled;
  const s = ui?.gridSnapSpacingM;
  if (typeof s === "number" && Number.isFinite(s) && s > 0) {
    out.gridSnapSpacingM = Math.min(
      OFFICIAL_GRID_SNAP_MAX_SPACING_M,
      Math.max(OFFICIAL_GRID_SNAP_MIN_SPACING_M, s)
    );
  }
  return out;
}
