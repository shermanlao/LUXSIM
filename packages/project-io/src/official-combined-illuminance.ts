import type {
  CalcResults,
  CombinedIlluminanceResults,
  CombinedIlluminanceSource,
  DaylightResults,
} from "../../solver/src/types";
import type { ResultsV2 } from "./types";

const DISCLAIMER =
  "LUXSIM design-assist combined illuminance (electric + CIE overcast daylight). Not certified.";

function gridsCompatible(
  a: { originX: number; originY: number; spacing: number; nx: number; ny: number; z: number },
  b: { originX: number; originY: number; spacing: number; nx: number; ny: number; z: number }
): boolean {
  const eps = 1e-9;
  return (
    a.nx === b.nx &&
    a.ny === b.ny &&
    Math.abs(a.spacing - b.spacing) < eps &&
    Math.abs(a.originX - b.originX) < eps &&
    Math.abs(a.originY - b.originY) < eps &&
    Math.abs(a.z - b.z) < eps
  );
}

function summarizeLux(lux: number[]): { eave: number; emin: number; emax: number; uo: number } {
  let sum = 0;
  let emin = Infinity;
  let emax = -Infinity;
  let n = 0;
  for (const e of lux) {
    if (!(e > 0)) continue;
    sum += e;
    n += 1;
    emin = Math.min(emin, e);
    emax = Math.max(emax, e);
  }
  if (n === 0) return { eave: 0, emin: 0, emax: 0, uo: 0 };
  const eave = sum / n;
  return {
    eave,
    emin: Number.isFinite(emin) ? emin : 0,
    emax: Number.isFinite(emax) ? emax : 0,
    uo: eave > 1e-6 ? emin / eave : 0,
  };
}

function pack(
  grid: CombinedIlluminanceResults["grid"],
  lux: number[],
  source: CombinedIlluminanceSource
): CombinedIlluminanceResults {
  return {
    version: 1,
    source,
    grid: { ...grid, lux },
    summary: summarizeLux(lux),
    meta: {
      calculatedAt: new Date().toISOString(),
      disclaimer: DISCLAIMER,
    },
  };
}

/**
 * Official combined workplane illuminance.
 * - Requires daylight results (never invents combined when daylight was skipped).
 * - With electric on a matching grid: E_combined = E_electric + E_daylight per point.
 * - Daylight only (no fixtures / no electric grid): combined equals daylight lux.
 * - Mismatched grids: returns null (do not invent a false sum).
 */
export function combineElectricAndDaylight(
  electric: CalcResults | null | undefined,
  daylight: DaylightResults | null | undefined
): CombinedIlluminanceResults | null {
  if (!daylight?.grid?.lux?.length) return null;
  const dg = daylight.grid;
  if (!electric?.grid?.lux?.length) {
    return pack(
      {
        originX: dg.originX,
        originY: dg.originY,
        spacing: dg.spacing,
        nx: dg.nx,
        ny: dg.ny,
        z: dg.z,
        lux: [],
      },
      dg.lux.slice(),
      "daylight"
    );
  }
  const eg = electric.grid;
  if (!gridsCompatible(eg, dg) || eg.lux.length !== dg.lux.length) return null;
  const lux = new Array<number>(eg.lux.length);
  for (let i = 0; i < lux.length; i += 1) {
    lux[i] = (eg.lux[i] ?? 0) + (dg.lux[i] ?? 0);
  }
  return pack(
    {
      originX: eg.originX,
      originY: eg.originY,
      spacing: eg.spacing,
      nx: eg.nx,
      ny: eg.ny,
      z: eg.z,
      lux: [],
    },
    lux,
    "electric+daylight"
  );
}

/** CalcResults-shaped view of combined (or electric) illuminance for false colour / isolux. */
export function officialDisplayIlluminanceResults(
  results: ResultsV2 | null | undefined,
  roomId: string | null | undefined
): CalcResults | null {
  if (!results || !roomId) return null;
  const combined = results.combinedByRoomId?.[roomId];
  if (combined?.grid?.lux?.length) {
    return {
      version: 1,
      grid: {
        originX: combined.grid.originX,
        originY: combined.grid.originY,
        spacing: combined.grid.spacing,
        nx: combined.grid.nx,
        ny: combined.grid.ny,
        z: combined.grid.z,
        lux: combined.grid.lux,
      },
      summary: {
        eave: combined.summary.eave,
        emin: combined.summary.emin,
        emax: combined.summary.emax,
        uo: combined.summary.uo,
        ugr: null,
        lpd: null,
        totalWatts: 0,
        areaM2: 0,
      },
      meta: {
        interreflection: false,
        bounces: 0,
        calculatedAt: combined.meta.calculatedAt,
        disclaimer: combined.meta.disclaimer,
      },
    };
  }
  return results.byRoomId[roomId] ?? null;
}

export function roomHasDisplayIlluminance(
  results: ResultsV2 | null | undefined,
  roomId: string | null | undefined
): boolean {
  const res = officialDisplayIlluminanceResults(results, roomId);
  const grid = res?.grid;
  return Boolean(grid?.lux?.length && grid.nx >= 1 && grid.ny >= 1);
}
