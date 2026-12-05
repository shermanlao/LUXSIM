import { WORKPLANE_CLEARANCE_M, clampGridSpacingM } from "./grid-spacing";
import type { DaylightCalcOptions, DaylightResults, DaylightWindowSpec } from "./types";

/** Design outdoor horizontal illuminance (lux) used to report indoor lux from DF under overcast. */
export const DEFAULT_DESIGN_OUTDOOR_HORIZONTAL_LUX = 10_000;

/**
 * Unobstructed CIE overcast horizontal illuminance / zenith luminance:
 * E_h = (7/9) · π · Lz
 */
export const CIE_OVERCAST_EH_OVER_LZ = (7 / 9) * Math.PI;

const DISCLAIMER =
  "LUXSIM design-assist daylight (CIE overcast, direct sky through windows). Not certified. Verify critical projects with a certified daylight tool.";

/** Relative CIE overcast luminance L(γ)/Lz = (1 + 2 sin γ) / 3. γ = elevation above horizon (rad). */
export function cieOvercastRelativeLuminance(elevationRad: number): number {
  if (!(elevationRad > 0)) return 0;
  const sinG = Math.sin(elevationRad);
  return (1 + 2 * sinG) / 3;
}

/**
 * Direct-sky illuminance / Lz at one workplane point from one rectangular vertical window.
 * Window patches face the room with `inward` (unit, plan XY). Only the CIE overcast sky vault
 * visible through the opening contributes; no internal reflection in this first slice.
 */
export function directSkyIlluminanceOverLz(
  point: { x: number; y: number; z: number },
  window: DaylightWindowSpec,
  opts?: { widthDivs?: number; heightDivs?: number }
): number {
  const widthDivs = Math.max(2, Math.min(24, opts?.widthDivs ?? 8));
  const heightDivs = Math.max(2, Math.min(24, opts?.heightDivs ?? 6));
  const tau = clampTau(window.visibleLightTransmittance);
  const nx = window.inward.x;
  const ny = window.inward.y;
  const nLen = Math.hypot(nx, ny) || 1;
  const inx = nx / nLen;
  const iny = ny / nLen;

  const ax = window.a.x;
  const ay = window.a.y;
  const bx = window.b.x;
  const by = window.b.y;
  const z0 = window.sillHeightM;
  const z1 = window.sillHeightM + window.heightM;
  if (!(window.heightM > 1e-6) || !(z1 > z0)) return 0;

  const patchW = 1 / widthDivs;
  const patchH = 1 / heightDivs;
  const areaFull =
    Math.hypot(bx - ax, by - ay) * Math.max(0, window.heightM);
  if (!(areaFull > 1e-12)) return 0;
  const areaPatch = areaFull / (widthDivs * heightDivs);

  let sum = 0;
  for (let j = 0; j < heightDivs; j += 1) {
    const v = (j + 0.5) * patchH;
    const wz = z0 + (z1 - z0) * v;
    for (let i = 0; i < widthDivs; i += 1) {
      const u = (i + 0.5) * patchW;
      const wx = ax + (bx - ax) * u;
      const wy = ay + (by - ay) * u;
      const dx = wx - point.x;
      const dy = wy - point.y;
      const dz = wz - point.z;
      const distSq = dx * dx + dy * dy + dz * dz;
      if (distSq < 1e-8) continue;
      const dist = Math.sqrt(distSq);
      const inv = 1 / dist;
      const dirx = dx * inv;
      const diry = dy * inv;
      const dirz = dz * inv;

      // Receiver (upward workplane): incidence from direction toward the patch.
      const cosTheta = dirz;
      if (!(cosTheta > 0)) continue;

      // Patch faces the room; point must lie in front of the interior face.
      const cosAlpha = -(inx * dirx + iny * diry);
      if (!(cosAlpha > 0)) continue;

      // Sky elevation of the view direction through the patch.
      const elev = Math.asin(Math.min(1, Math.max(-1, dirz)));
      const relL = cieOvercastRelativeLuminance(elev);
      if (!(relL > 0)) continue;

      const dOmega = (areaPatch * cosAlpha) / distSq;
      sum += relL * tau * cosTheta * dOmega;
    }
  }
  return sum;
}

function clampTau(v: number): number {
  if (!Number.isFinite(v)) return 0.75;
  return Math.min(1, Math.max(0.05, v));
}

function summarize(
  lux: number[],
  df: number[],
  mask?: boolean[]
): { eave: number; emin: number; emax: number; uo: number; dfAve: number; dfMin: number; dfMax: number } {
  let sumE = 0;
  let sumD = 0;
  let emin = Infinity;
  let emax = -Infinity;
  let dfMin = Infinity;
  let dfMax = -Infinity;
  let n = 0;
  for (let i = 0; i < lux.length; i += 1) {
    if (mask && !mask[i]) continue;
    const e = lux[i]!;
    const d = df[i]!;
    sumE += e;
    sumD += d;
    n += 1;
    emin = Math.min(emin, e);
    emax = Math.max(emax, e);
    dfMin = Math.min(dfMin, d);
    dfMax = Math.max(dfMax, d);
  }
  if (n === 0) {
    return { eave: 0, emin: 0, emax: 0, uo: 0, dfAve: 0, dfMin: 0, dfMax: 0 };
  }
  const eave = sumE / n;
  const dfAve = sumD / n;
  return {
    eave,
    emin: Number.isFinite(emin) ? emin : 0,
    emax: Number.isFinite(emax) ? emax : 0,
    uo: eave > 1e-6 ? emin / eave : 0,
    dfAve,
    dfMin: Number.isFinite(dfMin) ? dfMin : 0,
    dfMax: Number.isFinite(dfMax) ? dfMax : 0,
  };
}

/**
 * CIE standard overcast daylight through vertical windows onto a rectangular workplane grid.
 * Reports daylight factor DF = E_in / E_ext_horizontal and lux = DF × designOutdoorHorizontalLux.
 * First slice: direct sky component only (no internally reflected daylight).
 */
export function calculateDaylight(options: DaylightCalcOptions): DaylightResults {
  const { room, windows, grid, designOutdoorHorizontalLux, pointInside } = options;
  const spacing = clampGridSpacingM(grid.spacing);
  const z = Math.min(room.workplaneHeight, room.height - WORKPLANE_CLEARANCE_M);
  const margin = spacing / 2;
  const xs: number[] = [];
  const ys: number[] = [];
  for (let x = margin; x < room.width - 1e-9; x += spacing) xs.push(x);
  for (let y = margin; y < room.depth - 1e-9; y += spacing) ys.push(y);
  if (xs.length === 0) xs.push(room.width / 2);
  if (ys.length === 0) ys.push(room.depth / 2);
  const nx = xs.length;
  const ny = ys.length;
  const n = nx * ny;
  const eOverLz = new Array<number>(n).fill(0);
  const mask = pointInside ? new Array<boolean>(n) : undefined;

  const eExtOverLz = CIE_OVERCAST_EH_OVER_LZ;
  const eExt =
    Number.isFinite(designOutdoorHorizontalLux) && designOutdoorHorizontalLux > 0
      ? designOutdoorHorizontalLux
      : DEFAULT_DESIGN_OUTDOOR_HORIZONTAL_LUX;

  for (let j = 0; j < ny; j += 1) {
    for (let i = 0; i < nx; i += 1) {
      const idx = j * nx + i;
      const lx = xs[i]!;
      const ly = ys[j]!;
      if (pointInside && !pointInside(lx, ly)) {
        mask![idx] = false;
        continue;
      }
      if (mask) mask[idx] = true;
      const p = { x: lx, y: ly, z };
      let sum = 0;
      for (const w of windows) {
        sum += directSkyIlluminanceOverLz(p, w);
      }
      eOverLz[idx] = sum;
    }
  }

  const df = eOverLz.map((e) => e / eExtOverLz);
  const lux = df.map((d) => d * eExt);
  // Zero exterior samples for summary (same convention as electric clip).
  if (mask) {
    for (let i = 0; i < n; i += 1) {
      if (!mask[i]) {
        df[i] = 0;
        lux[i] = 0;
      }
    }
  }
  const summary = summarize(lux, df, mask);

  return {
    version: 1,
    skyType: "cie_overcast",
    designOutdoorHorizontalLux: eExt,
    grid: {
      originX: xs[0]!,
      originY: ys[0]!,
      spacing,
      nx,
      ny,
      z,
      lux,
      df,
    },
    summary,
    meta: {
      method: "direct_sky_cie_overcast",
      calculatedAt: new Date().toISOString(),
      disclaimer: DISCLAIMER,
    },
  };
}
