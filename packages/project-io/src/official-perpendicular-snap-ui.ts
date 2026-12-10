type PerpendicularUi = { perpendicularSnapEnabled?: unknown } | null | undefined;

/**
 * Persisted Top-view perpendicular snap field for scene.ui. An absent field
 * stays absent (older projects: perpendicular snap off). Non-boolean values
 * are dropped.
 */
export function officialPerpendicularSnapUiFields(ui: PerpendicularUi): {
  perpendicularSnapEnabled?: boolean;
} {
  const out: { perpendicularSnapEnabled?: boolean } = {};
  if (typeof ui?.perpendicularSnapEnabled === "boolean") {
    out.perpendicularSnapEnabled = ui.perpendicularSnapEnabled;
  }
  return out;
}
