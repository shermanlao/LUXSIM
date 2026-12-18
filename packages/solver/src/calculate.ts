import { estimateFlux, totalDirectIlluminance } from "./direct";
import { WORKPLANE_CLEARANCE_M, clampGridSpacingM } from "./grid-spacing";
import { shiftedGridAxis } from "./grid-offset";
import {
  gatherIndirectAtPoint,
  illuminanceFromApertures,
  resolveRoomPolygon,
  solveEnclosureRadiosity,
  type EnclosureRadiosity,
} from "./radiosity";
import { computeUgr } from "./ugr";
import type { CalcOptions, CalcResults } from "./types";

const DISCLAIMER =
  "LUXSIM design-assist results. Not tender-certified. Verify critical projects in a certified lighting calculation tool.";

export function calculate(options: CalcOptions): CalcResults {
  const { room, luminaires, grid } = options;
  const spacing = clampGridSpacingM(grid.spacing);
  const z = Math.min(room.workplaneHeight, room.height - WORKPLANE_CLEARANCE_M);
  const margin = spacing / 2;

  const xs: number[] = [];
  const ys: number[] = [];
  if (grid.offsetXM || grid.offsetYM) {
    xs.push(...shiftedGridAxis(room.width, spacing, grid.offsetXM));
    ys.push(...shiftedGridAxis(room.depth, spacing, grid.offsetYM));
  } else {
    for (let x = margin; x < room.width - 1e-9; x += spacing) xs.push(x);
    for (let y = margin; y < room.depth - 1e-9; y += spacing) ys.push(y);
  }
  if (xs.length === 0) xs.push(room.width / 2);
  if (ys.length === 0) ys.push(room.depth / 2);

  const nx = xs.length;
  const ny = ys.length;
  const normal = { x: 0, y: 0, z: 1 };
  const direct: number[] = new Array(nx * ny);
  const points: { x: number; y: number; z: number }[] = new Array(nx * ny);

  let sum = 0;
  let emin = Infinity;
  let emax = -Infinity;

  for (let j = 0; j < ny; j += 1) {
    for (let i = 0; i < nx; i += 1) {
      const p = { x: xs[i]!, y: ys[j]!, z };
      const e = totalDirectIlluminance(p, normal, luminaires, options.occluders);
      const idx = j * nx + i;
      points[idx] = p;
      direct[idx] = e;
      sum += e;
      emin = Math.min(emin, e);
      emax = Math.max(emax, e);
    }
  }

  // One enclosure solve shared by workplane IRC and UGR background luminance.
  const needEnclosure =
    Boolean(options.interreflection) || (Boolean(options.computeUgr) && luminaires.length > 0);
  let enclosure: EnclosureRadiosity | null = null;
  if (needEnclosure) {
    enclosure = solveEnclosureRadiosity({
      room,
      luminaires,
      bounces: options.bounces ?? 2,
      polygon: options.polygon,
      apertures: options.radiosityApertures,
      occluders: options.occluders,
      furnitureRadiosityPatches: options.furnitureRadiosityPatches,
    });
  }

  let lux: number[];
  if (options.interreflection) {
    if (enclosure) {
      lux = points.map((p, idx) => {
        const irc = gatherIndirectAtPoint(
          p,
          enclosure!.patches,
          enclosure!.B,
          enclosure!.polygon,
          undefined,
          enclosure!.apertures,
          enclosure!.occluders
        );
        return direct[idx]! + irc;
      });
    } else if (options.radiosityApertures?.length) {
      // Zero-ρ room with door apertures only (same path as interreflectedWorkplaneField).
      const polygon = resolveRoomPolygon(room, options.polygon);
      const up = { x: 0, y: 0, z: 1 };
      lux = points.map((p, idx) => {
        const irc = illuminanceFromApertures(
          p,
          up,
          options.radiosityApertures!,
          polygon,
          options.occluders
        );
        return direct[idx]! + (irc > 0 ? irc : 0);
      });
    } else {
      lux = direct.slice();
    }
  } else {
    lux = direct.slice();
  }

  sum = 0;
  emin = Infinity;
  emax = -Infinity;
  for (const e of lux) {
    sum += e;
    emin = Math.min(emin, e);
    emax = Math.max(emax, e);
  }
  const eave = sum / lux.length;
  const uo = eave > 1e-6 ? emin / eave : 0;

  let totalWatts = 0;
  for (const lum of luminaires) {
    const w = lum.watts ?? lum.photometry.watts;
    if (w && w > 0) totalWatts += w;
  }
  const areaM2 = room.width * room.depth;
  const lpd = totalWatts > 0 ? totalWatts / areaM2 : null;
  // Official default 2500 h/a — same constant as project-io official-energy.
  const hoursRaw = options.annualOperatingHours;
  const annualOperatingHours =
    typeof hoursRaw === "number" && Number.isFinite(hoursRaw)
      ? Math.min(8760, Math.max(0, hoursRaw))
      : 2500;
  const foRaw = options.occupancyFactor;
  const occupancyFactor =
    typeof foRaw === "number" && Number.isFinite(foRaw)
      ? Math.min(1, Math.max(0, foRaw))
      : 1;
  const fcRaw = options.constantIlluminanceFactor;
  const constantIlluminanceFactor =
    typeof fcRaw === "number" && Number.isFinite(fcRaw)
      ? Math.min(1, Math.max(0, fcRaw))
      : 1;
  const fdRaw = options.daylightDependencyFactor;
  const daylightDependencyFactor =
    typeof fdRaw === "number" && Number.isFinite(fdRaw)
      ? Math.min(1, Math.max(0, fdRaw))
      : 1;
  const annualEnergyKwh =
    totalWatts > 0
      ? (totalWatts * annualOperatingHours * occupancyFactor * constantIlluminanceFactor * daylightDependencyFactor) / 1000
      : null;
  const leni =
    annualEnergyKwh != null && areaM2 > 0 ? annualEnergyKwh / areaM2 : null;

  let ugr: number | null = null;
  let ugrObservers: CalcResults["ugrObservers"];
  if (options.computeUgr && luminaires.length > 0) {
    const ugrResult = computeUgr(room, luminaires, eave, undefined, enclosure);
    ugr = ugrResult.ugr;
    ugrObservers = ugrResult.observers;
  }

  // Touch estimateFlux so unused import lint stays clean / available for future LPD from flux
  void estimateFlux;

  return {
    version: 1,
    grid: {
      originX: xs[0]!,
      originY: ys[0]!,
      spacing,
      nx,
      ny,
      z,
      lux,
    },
    summary: {
      eave,
      emin: Number.isFinite(emin) ? emin : 0,
      emax: Number.isFinite(emax) ? emax : 0,
      uo,
      ugr,
      lpd,
      totalWatts,
      areaM2,
      annualEnergyKwh,
      leni,
    },
    ugrObservers,
    meta: {
      interreflection: Boolean(options.interreflection),
      bounces: options.bounces ?? 0,
      calculatedAt: new Date().toISOString(),
      disclaimer: DISCLAIMER,
      annualOperatingHours,
      occupancyFactor,
      constantIlluminanceFactor,
      daylightDependencyFactor,
    },
  };
}
