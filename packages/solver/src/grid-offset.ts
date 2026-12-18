/**
 * Workplane grid origin shift.
 *
 * By default the first grid line is half a spacing in from the room bounding-box
 * minimum. A user shift moves every grid line along X and/or Y so grid points can
 * line up with on-site measurement points. The shift is taken modulo the spacing
 * (a shift of one full spacing gives the same grid), and lines stay inside the
 * room bounding box.
 */

/** Normalise a shift into [0, spacing). Non-finite values mean no shift. */
export function normalizeGridOffsetM(offset: number | null | undefined, spacing: number): number {
  if (typeof offset !== "number" || !Number.isFinite(offset) || !(spacing > 0)) return 0;
  const r = offset % spacing;
  const n = r < 0 ? r + spacing : r;
  return Math.abs(n) < 1e-9 || Math.abs(n - spacing) < 1e-9 ? 0 : n;
}

/** Grid line coordinates along one axis of length `size`, shifted by `offset`. */
export function shiftedGridAxis(size: number, spacing: number, offset: number | null | undefined): number[] {
  const margin = spacing / 2;
  const shift = normalizeGridOffsetM(offset, spacing);
  const out: number[] = [];
  const start = margin + shift;
  const first = start - spacing >= -1e-9 ? start - spacing : start;
  for (let v = first; v < size - 1e-9; v += spacing) {
    if (v >= -1e-9) out.push(v < 0 ? 0 : v);
  }
  if (out.length === 0) out.push(size / 2);
  return out;
}
