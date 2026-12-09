import {
  OFFICIAL_GRID_SNAP_MAX_SPACING_M,
  OFFICIAL_GRID_SNAP_MIN_SPACING_M,
  parseLengthToM,
  type Vec2,
} from "@luxsim/project-io";

/**
 * Official Top-view grid snap. The lattice is aligned to the world origin
 * (0, 0) with lines parallel to plan X and Y. Spacing is stored in metres;
 * the UI field is typed in millimetres (bare number = mm, m / cm / mm suffix).
 */
export const GRID_SNAP_DEFAULT_SPACING_M = 1;
export const GRID_SNAP_MIN_SPACING_M = OFFICIAL_GRID_SNAP_MIN_SPACING_M; // 10 mm
export const GRID_SNAP_MAX_SPACING_M = OFFICIAL_GRID_SNAP_MAX_SPACING_M; // 10000 mm

/** Maximum grid lines per axis drawn over the visible Top viewport. */
export const GRID_SNAP_MAX_LINES_PER_AXIS = 160;
/** Minimum drawn grid spacing in plan (viewBox) pixels; denser grids are not drawn. */
export const GRID_SNAP_MIN_DRAWN_PX = 6;

type GridUi = { gridSnapEnabled?: boolean; gridSnapSpacingM?: number } | null | undefined;

export function officialGridSnapEnabled(ui: GridUi): boolean {
  return ui?.gridSnapEnabled === true;
}

export function clampGridSnapSpacingM(spacingM: number): number {
  if (!(Number.isFinite(spacingM) && spacingM > 0)) return GRID_SNAP_DEFAULT_SPACING_M;
  return Math.min(GRID_SNAP_MAX_SPACING_M, Math.max(GRID_SNAP_MIN_SPACING_M, spacingM));
}

/** Stored spacing in metres; older projects without the field use 1 m. */
export function officialGridSnapSpacingM(ui: GridUi): number {
  const s = ui?.gridSnapSpacingM;
  if (typeof s !== "number" || !(Number.isFinite(s) && s > 0)) return GRID_SNAP_DEFAULT_SPACING_M;
  return clampGridSnapSpacingM(s);
}

/**
 * Parse the spacing field. Bare number = millimetres; m / cm / mm suffixes ok.
 * Returns null for invalid or non-positive input (caller keeps previous spacing).
 * Positive values outside 10 mm … 10000 mm are clamped.
 */
export function parseGridSnapSpacingInputM(raw: string): number | null {
  const m = parseLengthToM(raw);
  if (m == null || !(m > 0)) return null;
  return clampGridSnapSpacingM(m);
}

/** Spacing shown in the field, in millimetres. */
export function gridSnapSpacingFieldMm(spacingM: number): string {
  const mm = spacingM * 1000;
  return String(Math.round(mm * 1000) / 1000);
}

function roundToLattice(v: number, spacing: number): number {
  const n = Math.round(v / spacing);
  // Normalise -0 and tiny float noise.
  const r = n * spacing;
  return Math.abs(r) < 1e-12 ? 0 : r;
}

/** Nearest lattice intersection (world origin aligned) to a world point. */
export function nearestGridSnapIntersection(p: Vec2, spacingM: number): Vec2 {
  const s = clampGridSnapSpacingM(spacingM);
  return { x: roundToLattice(p.x, s), y: roundToLattice(p.y, s) };
}

export type GridLineSet = {
  xs: number[];
  ys: number[];
};

/**
 * Grid lines covering a visible world box plus a small margin. Returns empty
 * lists when the grid would be too dense to draw (line cap or pixel spacing),
 * so snapping still works but nothing is drawn.
 */
export function gridSnapDisplayLines(
  box: { minX: number; minY: number; maxX: number; maxY: number },
  spacingM: number,
  pxPerMetre: number,
  marginM = 0
): GridLineSet {
  const s = clampGridSnapSpacingM(spacingM);
  if (!(pxPerMetre > 0) || !(s * pxPerMetre >= GRID_SNAP_MIN_DRAWN_PX)) return { xs: [], ys: [] };
  const axis = (min: number, max: number): number[] => {
    if (!Number.isFinite(min) || !Number.isFinite(max) || max < min) return [];
    const lo = min - marginM;
    const hi = max + marginM;
    const k0 = Math.ceil(lo / s - 1e-9);
    const k1 = Math.floor(hi / s + 1e-9);
    const count = k1 - k0 + 1;
    if (!(count > 0) || count > GRID_SNAP_MAX_LINES_PER_AXIS) return [];
    const out: number[] = [];
    for (let k = k0; k <= k1; k++) {
      const v = k * s;
      out.push(Math.abs(v) < 1e-12 ? 0 : v);
    }
    return out;
  };
  return { xs: axis(box.minX, box.maxX), ys: axis(box.minY, box.maxY) };
}

