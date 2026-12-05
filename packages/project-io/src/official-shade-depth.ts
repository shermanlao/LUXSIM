/** Max official exterior shade / overhang / fin / reveal depth (metres). */
export const OFFICIAL_MAX_SHADE_DEPTH_M = 5;

/** Clamp a shade depth; missing / non-finite / ≤0 → 0 (no shading). */
export function clampOfficialShadeDepthM(raw: unknown): number {
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(OFFICIAL_MAX_SHADE_DEPTH_M, n);
}
