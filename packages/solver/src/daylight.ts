import {
  CIE_CLEAR_PARAMS,
  CIE_INTERMEDIATE_PARAMS,
  beamNormalIlluminance,
  cieClearFamilyRelativeLuminance,
  diffuseHorizontalIlluminance,
  integrateDiffuseHorizontalOverLz,
  type CieSkyParams,
} from "./cie-sky";
import { WORKPLANE_CLEARANCE_M, clampGridSpacingM } from "./grid-spacing";
import { shiftedGridAxis } from "./grid-offset";
import {
  DEFAULT_GROUND_REFLECTANCE,
  externallyReflectedWorkplaneBoost,
} from "./interreflect";
import {
  gatherIndirectAtPoint,
  illuminanceFromApertures,
  resolveRoomPolygon,
  solveEnclosureRadiosityFromDirect,
  type PlanPoint,
  type RadiosityApertureSource,
} from "./radiosity";
import type { Vec3 } from "./geometry";
import { sunDirectionScene, type SolarPosition } from "./solar";
import {
  skylightRevealBlocksOutgoing,
  windowShadingBlocksOutgoing,
} from "./daylight-shading";
import type {
  DirectOccluder,
  DaylightCalcOptions,
  DaylightResults,
  DaylightSkylightSpec,
  DaylightWindowSpec,
  OfficialSkyType,
} from "./types";

export {
  clampShadeDepthM,
  OFFICIAL_MAX_SHADE_DEPTH_M,
  skylightRevealBlocksOutgoing,
  windowOverhangBlocksOutgoing,
  windowShadingBlocksOutgoing,
} from "./daylight-shading";

/** Design outdoor horizontal illuminance (lux) used to report indoor lux from DF under overcast. */
export const DEFAULT_DESIGN_OUTDOOR_HORIZONTAL_LUX = 10_000;

/**
 * Unobstructed CIE overcast horizontal illuminance / zenith luminance:
 * E_h = (7/9) · π · Lz
 */
export const CIE_OVERCAST_EH_OVER_LZ = (7 / 9) * Math.PI;

const DISCLAIMER_OVERCAST =
  "LUXSIM design-assist daylight (CIE overcast, direct sky through windows and skylights with simple exterior shading + simplified IRC + simplified ERC from ground). Not certified. Verify critical projects with a certified daylight tool.";
const DISCLAIMER_CLEAR =
  "LUXSIM design-assist daylight (CIE clear sky + direct sun through windows and skylights with simple exterior shading + simplified IRC + simplified ERC from ground). Not certified.";
const DISCLAIMER_INTERMEDIATE =
  "LUXSIM design-assist daylight (CIE intermediate sky + direct sun through windows and skylights with simple exterior shading + simplified IRC + simplified ERC from ground). Not certified.";

/** Relative CIE overcast luminance L(γ)/Lz = (1 + 2 sin γ) / 3. γ = elevation above horizon (rad). */
export function cieOvercastRelativeLuminance(elevationRad: number): number {
  if (!(elevationRad > 0)) return 0;
  const sinG = Math.sin(elevationRad);
  return (1 + 2 * sinG) / 3;
}

function clampTau(v: number): number {
  if (!Number.isFinite(v)) return 0.75;
  return Math.min(1, Math.max(0.05, v));
}

/**
 * Direct-sky illuminance / Lz at one workplane point from one rectangular vertical window.
 * Overcast-only relative path (bit-compatible with the first daylight slice).
 */
export function directSkyIlluminanceOverLz(
  point: { x: number; y: number; z: number },
  window: DaylightWindowSpec,
  opts?: { widthDivs?: number; heightDivs?: number }
): number {
  return integrateWindowSky(point, window, (elev) => cieOvercastRelativeLuminance(elev), opts);
}

/**
 * Receiver cosine for a ray direction from the receiver toward an opening.
 * Without a receiver normal the receiver is the horizontal upward workplane,
 * so the cosine is exactly `dir.z` (unchanged workplane numbers). With a
 * normal (enclosure patch inward normal) it is dir · normal.
 */
function receiverCosine(
  dir: { x: number; y: number; z: number },
  receiverNormal?: Vec3
): number {
  if (!receiverNormal) return dir.z;
  return dir.x * receiverNormal.x + dir.y * receiverNormal.y + dir.z * receiverNormal.z;
}

function integrateWindowSky(
  point: { x: number; y: number; z: number },
  window: DaylightWindowSpec,
  relativeL: (elev: number, azFromSun: number) => number,
  opts?: { widthDivs?: number; heightDivs?: number },
  receiverNormal?: Vec3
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
  const areaFull = Math.hypot(bx - ax, by - ay) * Math.max(0, window.heightM);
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

      // Workplane horizontal: cosΘ = dir·up; patches: cosΘ = dir·patch normal.
      const cosTheta = receiverCosine({ x: dirx, y: diry, z: dirz }, receiverNormal);
      if (!(cosTheta > 0)) continue;

      const cosAlpha = -(inx * dirx + iny * diry);
      if (!(cosAlpha > 0)) continue;

      if (
        windowShadingBlocksOutgoing(
          { x: wx, y: wy, z: wz },
          { x: dirx, y: diry, z: dirz },
          window
        )
      ) {
        continue;
      }

      const elev = Math.asin(Math.min(1, Math.max(-1, dirz)));
      const az = Math.atan2(dirx, diry); // from +Y
      const relL = relativeL(elev, az);
      if (!(relL > 0)) continue;

      const dOmega = (areaPatch * cosAlpha) / distSq;
      sum += relL * tau * cosTheta * dOmega;
    }
  }
  return sum;
}

/**
 * True when the ray from `point` along unit direction `dir` (toward the sun)
 * intersects the window rectangle from the room side.
 */
export function sunRayHitsWindow(
  point: { x: number; y: number; z: number },
  dir: { x: number; y: number; z: number },
  window: DaylightWindowSpec
): boolean {
  const inx = window.inward.x;
  const iny = window.inward.y;
  const nLen = Math.hypot(inx, iny) || 1;
  const nx = inx / nLen;
  const ny = iny / nLen;
  // Window plane at wall; outward = -inward. Ray must leave through exterior.
  const den = -(nx * dir.x + ny * dir.y);
  if (!(den > 1e-8)) return false; // parallel or entering from outside
  // Plane through window centre in plan, z free — use plan projection of opening.
  const midX = (window.a.x + window.b.x) / 2;
  const midY = (window.a.y + window.b.y) / 2;
  const distPlane = nx * (midX - point.x) + ny * (midY - point.y);
  // Point is inside → inward side of plane: (mid - point)·inward should be ~0 at wall;
  // distance from point to plane along inward: (centre - p)·inward
  const t = distPlane / (nx * dir.x + ny * dir.y);
  // Using plane equation n·(X - centre)=0 with n=inward:
  // t = n·(centre - p) / n·dir
  const tHit = (nx * (midX - point.x) + ny * (midY - point.y)) / (nx * dir.x + ny * dir.y);
  if (!(tHit > 1e-6)) return false;
  const hx = point.x + dir.x * tHit;
  const hy = point.y + dir.y * tHit;
  const hz = point.z + dir.z * tHit;
  const z0 = window.sillHeightM;
  const z1 = window.sillHeightM + window.heightM;
  if (hz < z0 - 1e-6 || hz > z1 + 1e-6) return false;
  // Along-wall coordinate between a and b
  const wx = window.b.x - window.a.x;
  const wy = window.b.y - window.a.y;
  const wLenSq = wx * wx + wy * wy;
  if (!(wLenSq > 1e-12)) return false;
  const u = ((hx - window.a.x) * wx + (hy - window.a.y) * wy) / wLenSq;
  if (u < -1e-6 || u > 1 + 1e-6) return false;
  // Hit should be near the wall plane (plan distance to segment small)
  const px = window.a.x + wx * u;
  const py = window.a.y + wy * u;
  const dPlan = Math.hypot(hx - px, hy - py);
  if (dPlan > 0.05) return false;
  if (
    windowShadingBlocksOutgoing(
      { x: hx, y: hy, z: hz },
      dir,
      window
    )
  ) {
    return false;
  }
  void den;
  void t;
  return true;
}


/**
 * Direct-sky illuminance / Lz at one workplane point from one horizontal skylight.
 * Opening normal faces into the room (downward); receiving plane is horizontal.
 */
export function directSkyIlluminanceOverLzFromSkylight(
  point: { x: number; y: number; z: number },
  skylight: DaylightSkylightSpec,
  opts?: { widthDivs?: number; depthDivs?: number }
): number {
  return integrateSkylightSky(point, skylight, (elev) => cieOvercastRelativeLuminance(elev), opts);
}

function integrateSkylightSky(
  point: { x: number; y: number; z: number },
  skylight: DaylightSkylightSpec,
  relativeL: (elev: number, azFromSun: number) => number,
  opts?: { widthDivs?: number; depthDivs?: number },
  receiverNormal?: Vec3
): number {
  const widthDivs = Math.max(2, Math.min(24, opts?.widthDivs ?? 8));
  const depthDivs = Math.max(2, Math.min(24, opts?.depthDivs ?? 8));
  const tau = clampTau(skylight.visibleLightTransmittance);
  const zOpen = skylight.zM;
  if (!(zOpen > point.z + 1e-6)) return 0;
  const w = skylight.maxX - skylight.minX;
  const d = skylight.maxY - skylight.minY;
  if (!(w > 1e-6) || !(d > 1e-6)) return 0;
  const areaFull = w * d;
  const areaPatch = areaFull / (widthDivs * depthDivs);
  const patchU = 1 / widthDivs;
  const patchV = 1 / depthDivs;
  let sum = 0;
  for (let j = 0; j < depthDivs; j += 1) {
    const v = (j + 0.5) * patchV;
    const wy = skylight.minY + d * v;
    for (let i = 0; i < widthDivs; i += 1) {
      const u = (i + 0.5) * patchU;
      const wx = skylight.minX + w * u;
      const dx = wx - point.x;
      const dy = wy - point.y;
      const dz = zOpen - point.z;
      const distSq = dx * dx + dy * dy + dz * dz;
      if (distSq < 1e-8) continue;
      const dist = Math.sqrt(distSq);
      const inv = 1 / dist;
      const dirx = dx * inv;
      const diry = dy * inv;
      const dirz = dz * inv;
      // Workplane horizontal: cosΘ = dir·up; patches: cosΘ = dir·patch normal.
      const cosTheta = receiverCosine({ x: dirx, y: diry, z: dirz }, receiverNormal);
      if (!(cosTheta > 0)) continue;
      if (
        skylightRevealBlocksOutgoing(
          { x: wx, y: wy, z: zOpen },
          { x: dirx, y: diry, z: dirz },
          skylight
        )
      ) {
        continue;
      }
      // Opening faces into room (downward normal). From patch to point: -dir.
      // cosα = (-dir)·(0,0,-1) = dirz
      const cosAlpha = dirz;
      const elev = Math.asin(Math.min(1, Math.max(-1, dirz)));
      const az = Math.atan2(dirx, diry);
      const relL = relativeL(elev, az);
      if (!(relL > 0)) continue;
      const dOmega = (areaPatch * cosAlpha) / distSq;
      sum += relL * tau * cosTheta * dOmega;
    }
  }
  return sum;
}

/**
 * True when the ray from `point` along unit direction `dir` (toward the sun)
 * intersects the horizontal skylight rectangle (room/roof self-occlusion only).
 */
export function sunRayHitsSkylight(
  point: { x: number; y: number; z: number },
  dir: { x: number; y: number; z: number },
  skylight: DaylightSkylightSpec
): boolean {
  if (!(dir.z > 1e-8)) return false;
  const dz = skylight.zM - point.z;
  if (!(dz > 1e-6)) return false;
  const t = dz / dir.z;
  if (!(t > 1e-6)) return false;
  const hx = point.x + dir.x * t;
  const hy = point.y + dir.y * t;
  if (hx < skylight.minX - 1e-6 || hx > skylight.maxX + 1e-6) return false;
  if (hy < skylight.minY - 1e-6 || hy > skylight.maxY + 1e-6) return false;
  if (
    skylightRevealBlocksOutgoing(
      { x: hx, y: hy, z: skylight.zM },
      dir,
      skylight
    )
  ) {
    return false;
  }
  return true;
}

function directSunIlluminance(
  point: { x: number; y: number; z: number },
  windows: DaylightWindowSpec[],
  sunDir: { x: number; y: number; z: number },
  Ebn: number,
  skylights: DaylightSkylightSpec[] = [],
  receiverNormal?: Vec3
): number {
  if (!(Ebn > 0) || !(sunDir.z > 0)) return 0;
  // Workplane horizontal: cosΘ = sunDir·up; patches: cosΘ = sunDir·patch normal.
  const cosTheta = receiverCosine(sunDir, receiverNormal);
  if (!(cosTheta > 0)) return 0;
  for (const w of windows) {
    if (!sunRayHitsWindow(point, sunDir, w)) continue;
    const tau = clampTau(w.visibleLightTransmittance);
    return Ebn * tau * cosTheta;
  }
  for (const s of skylights) {
    if (!sunRayHitsSkylight(point, sunDir, s)) continue;
    const tau = clampTau(s.visibleLightTransmittance);
    return Ebn * tau * cosTheta;
  }
  return 0;
}

/**
 * Daylight source that drives the enclosure radiosity for IRC.
 * `directAt(point, normal)` is the daylight (sky, plus sun for clear /
 * intermediate) arriving at `point` on a surface with that receiver normal.
 */
interface DaylightIrcSource {
  directAt: (point: { x: number; y: number; z: number }, normal?: Vec3) => number;
  /** Workplane ERC boost (lux) already added before IRC; 0 when ERC off. */
  ercBoostLux: number;
  polygon?: PlanPoint[] | null;
  /** Workplane grid sample points (AABB-local), row-major like the lux array. */
  points: Array<{ x: number; y: number; z: number }>;
  /**
   * Optional door apertures (AABB-local) carrying daylight IRC from a
   * neighbouring room through an official door. Not gated by the electric
   * Interreflection flag.
   */
  apertures?: RadiosityApertureSource[] | null;
  /** Furniture box occluders (AABB-local) that block indirect daylight. */
  occluders?: DirectOccluder[] | null;
}

function gridPoints(g: ReturnType<typeof buildGrid>): Array<{ x: number; y: number; z: number }> {
  const pts: Array<{ x: number; y: number; z: number }> = [];
  for (let j = 0; j < g.ny; j += 1) {
    for (let i = 0; i < g.nx; i += 1) {
      pts.push({ x: g.xs[i]!, y: g.ys[j]!, z: g.z });
    }
  }
  return pts;
}

function summarize(
  lux: number[],
  df: number[] | null,
  mask?: boolean[]
): {
  eave: number;
  emin: number;
  emax: number;
  uo: number;
  dfAve: number | null;
  dfMin: number | null;
  dfMax: number | null;
} {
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
    sumE += e;
    n += 1;
    emin = Math.min(emin, e);
    emax = Math.max(emax, e);
    if (df) {
      const d = df[i]!;
      sumD += d;
      dfMin = Math.min(dfMin, d);
      dfMax = Math.max(dfMax, d);
    }
  }
  if (n === 0) {
    return {
      eave: 0,
      emin: 0,
      emax: 0,
      uo: 0,
      dfAve: df ? 0 : null,
      dfMin: df ? 0 : null,
      dfMax: df ? 0 : null,
    };
  }
  const eave = sumE / n;
  return {
    eave,
    emin: Number.isFinite(emin) ? emin : 0,
    emax: Number.isFinite(emax) ? emax : 0,
    uo: eave > 1e-6 ? emin / eave : 0,
    dfAve: df ? sumD / n : null,
    dfMin: df && Number.isFinite(dfMin) ? dfMin : df ? 0 : null,
    dfMax: df && Number.isFinite(dfMax) ? dfMax : df ? 0 : null,
  };
}


/**
 * Apply daylight IRC (internally reflected component) to the workplane field
 * that already contains direct daylight + ERC.
 *
 * IRC is now per-point enclosure radiosity driven by daylight, on the same
 * room mesh as the electric workplane (floor polygon, ceiling polygon, vertical
 * walls on the polygon edges; `solveEnclosureRadiosityFromDirect`).
 *
 * Patch direct: each patch receives the daylight (sky, plus sun for clear /
 * intermediate) arriving on it with the patch's own inward normal, so a patch
 * does not receive sky through an opening it faces away from. ERC: the
 * simplified ERC model is a uniform workplane value with no surface
 * distribution. To keep the previous intent that IRC also bounces ERC, and to
 * count it once, every enclosure patch additionally receives the same uniform
 * ERC illuminance that the workplane received (E_erc). It is not added to the
 * workplane again.
 * The ERC model itself is unchanged, and the workplane direct + ERC values
 * before IRC are unchanged.
 *
 * Each inside workplane point gathers its IRC from the solved patch
 * radiosities with the upward normal, so IRC varies across the room and follows
 * the real room polygon. Outside-polygon masked points stay unchanged (0).
 * `includeInternallyReflected: false` → no IRC. All reflectances 0 → zero IRC.
 *
 * `ircBoostLux` is the mean IRC over inside points (single number kept for
 * compatibility; IRC itself is no longer uniform), including daylight IRC
 * received through official doors when `source.apertures` is given.
 */
export function applyDaylightIrc(
  room: DaylightCalcOptions["room"],
  luxDirect: number[],
  opts?: {
    includeInternallyReflected?: boolean;
    bounces?: number;
    mask?: boolean[];
    source?: DaylightIrcSource;
  }
): { lux: number[]; ircBoostLux: number; includesIrc: boolean } {
  const include = opts?.includeInternallyReflected !== false;
  const lux = luxDirect.slice();
  if (!include) {
    return { lux, ircBoostLux: 0, includesIrc: false };
  }
  const source = opts?.source;
  if (!source) {
    return { lux, ircBoostLux: 0, includesIrc: true };
  }
  const bounces = opts?.bounces ?? 2;
  const ercPatch = source.ercBoostLux > 0 ? source.ercBoostLux : 0;
  const solved = solveEnclosureRadiosityFromDirect({
    room,
    bounces,
    polygon: source.polygon,
    patchDirect: (point, normal) => source.directAt(point, normal) + ercPatch,
    apertures: source.apertures,
    occluders: source.occluders,
  });
  const apertures = source.apertures?.length ? source.apertures : null;
  if (!solved && !apertures) {
    return { lux, ircBoostLux: 0, includesIrc: true };
  }
  if (!solved && apertures) {
    // Zero-ρ room with door apertures only: gather aperture light, no bounce mesh.
    const polygon = resolveRoomPolygon(room, source.polygon);
    let sumA = 0;
    let insideA = 0;
    for (let i = 0; i < lux.length; i += 1) {
      if (opts?.mask && !opts.mask[i]) continue;
      insideA += 1;
      const p = source.points[i];
      if (!p) continue;
      const irc = illuminanceFromApertures(
        p,
        { x: 0, y: 0, z: 1 },
        apertures,
        polygon,
        source.occluders
      );
      if (!(irc > 0)) continue;
      lux[i] = luxDirect[i]! + irc;
      sumA += irc;
    }
    return { lux, ircBoostLux: insideA > 0 ? sumA / insideA : 0, includesIrc: true };
  }
  let sum = 0;
  let inside = 0;
  for (let i = 0; i < lux.length; i += 1) {
    if (opts?.mask && !opts.mask[i]) continue;
    inside += 1;
    const p = source.points[i];
    if (!p) continue;
    const irc = gatherIndirectAtPoint(
      p,
      solved!.patches,
      solved!.B,
      solved!.polygon,
      undefined,
      solved!.apertures ?? apertures,
      solved!.occluders ?? source.occluders
    );
    if (!(irc > 0)) continue;
    lux[i] = luxDirect[i]! + irc;
    sum += irc;
  }
  // meta.ircBoostLux is a single number: the mean IRC over inside points.
  const ircBoostLux = inside > 0 ? sum / inside : 0;
  return { lux, ircBoostLux, includesIrc: true };
}

/**
 * Apply the simplified ERC boost (unobstructed ground reflecting into vertical windows)
 * as a uniform additive on the workplane, before IRC. ρ_g = 0 → zero boost.
 */
export function applyDaylightErc(
  luxDirect: number[],
  windows: DaylightCalcOptions["windows"],
  room: Pick<DaylightCalcOptions["room"], "width" | "depth">,
  outdoorHorizontalLux: number,
  opts?: {
    includeExternallyReflected?: boolean;
    groundReflectance?: number;
    mask?: boolean[];
  }
): { lux: number[]; ercBoostLux: number; includesErc: boolean; groundReflectance: number } {
  const include = opts?.includeExternallyReflected !== false;
  const rho =
    opts?.groundReflectance != null && Number.isFinite(opts.groundReflectance)
      ? Math.min(1, Math.max(0, opts.groundReflectance))
      : DEFAULT_GROUND_REFLECTANCE;
  const lux = luxDirect.slice();
  if (!include) {
    return { lux, ercBoostLux: 0, includesErc: false, groundReflectance: rho };
  }
  const ercBoostLux = externallyReflectedWorkplaneBoost(
    windows,
    room,
    outdoorHorizontalLux,
    rho
  );
  if (!(ercBoostLux > 0)) {
    return { lux, ercBoostLux: 0, includesErc: true, groundReflectance: rho };
  }
  for (let i = 0; i < lux.length; i += 1) {
    if (opts?.mask && !opts.mask[i]) continue;
    lux[i] = luxDirect[i]! + ercBoostLux;
  }
  return { lux, ercBoostLux, includesErc: true, groundReflectance: rho };
}

function daylightMethod(
  skyType: OfficialSkyType,
  includesIrc: boolean,
  includesErc: boolean
): DaylightResults["meta"]["method"] {
  if (skyType === "cie_overcast") {
    if (includesIrc && includesErc) return "direct_sky_irc_erc_cie_overcast";
    if (includesIrc) return "direct_sky_irc_cie_overcast";
    if (includesErc) return "direct_sky_erc_cie_overcast";
    return "direct_sky_cie_overcast";
  }
  if (skyType === "cie_clear") {
    if (includesIrc && includesErc) return "direct_sky_sun_irc_erc_cie_clear";
    if (includesIrc) return "direct_sky_sun_irc_cie_clear";
    if (includesErc) return "direct_sky_sun_erc_cie_clear";
    return "direct_sky_sun_cie_clear";
  }
  if (includesIrc && includesErc) return "direct_sky_sun_irc_erc_cie_intermediate";
  if (includesIrc) return "direct_sky_sun_irc_cie_intermediate";
  if (includesErc) return "direct_sky_sun_erc_cie_intermediate";
  return "direct_sky_sun_cie_intermediate";
}

function buildGrid(options: DaylightCalcOptions) {
  const { room, grid, pointInside } = options;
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
  const n = nx * ny;
  const mask = pointInside ? new Array<boolean>(n) : undefined;
  return { spacing, z, xs, ys, nx, ny, n, mask, pointInside };
}

function calculateOvercast(options: DaylightCalcOptions): DaylightResults {
  const { windows, designOutdoorHorizontalLux } = options;
  const g = buildGrid(options);
  const eOverLz = new Array<number>(g.n).fill(0);
  const eExtOverLz = CIE_OVERCAST_EH_OVER_LZ;
  const eExt =
    Number.isFinite(designOutdoorHorizontalLux) && designOutdoorHorizontalLux! > 0
      ? designOutdoorHorizontalLux!
      : DEFAULT_DESIGN_OUTDOOR_HORIZONTAL_LUX;

  for (let j = 0; j < g.ny; j += 1) {
    for (let i = 0; i < g.nx; i += 1) {
      const idx = j * g.nx + i;
      const lx = g.xs[i]!;
      const ly = g.ys[j]!;
      if (g.pointInside && !g.pointInside(lx, ly)) {
        g.mask![idx] = false;
        continue;
      }
      if (g.mask) g.mask[idx] = true;
      const p = { x: lx, y: ly, z: g.z };
      let sum = 0;
      for (const w of windows) {
        sum += directSkyIlluminanceOverLz(p, w);
      }
      for (const s of options.skylights ?? []) {
        sum += directSkyIlluminanceOverLzFromSkylight(p, s);
      }
      eOverLz[idx] = sum;
    }
  }

  const dfDirect = eOverLz.map((e) => e / eExtOverLz);
  const luxDirect = dfDirect.map((d) => d * eExt);
  if (g.mask) {
    for (let i = 0; i < g.n; i += 1) {
      if (!g.mask[i]) {
        dfDirect[i] = 0;
        luxDirect[i] = 0;
      }
    }
  }
  // ERC first (ground into windows), then IRC on (direct + ERC).
  const {
    lux: luxWithErc,
    ercBoostLux,
    includesErc,
    groundReflectance,
  } = applyDaylightErc(luxDirect, windows, options.room, eExt, {
    includeExternallyReflected: options.includeExternallyReflected,
    groundReflectance: options.groundReflectance,
    mask: g.mask,
  });
  const luxPerOverLz = eExt / eExtOverLz;
  const { lux, ircBoostLux, includesIrc } = applyDaylightIrc(options.room, luxWithErc, {
    includeInternallyReflected: options.includeInternallyReflected,
    bounces: options.bounces,
    mask: g.mask,
    source: {
      ercBoostLux,
      polygon: options.polygon,
      points: gridPoints(g),
      apertures: options.ircDoorApertures,
      occluders: options.ircOccluders,
      // Same conversion as the workplane: (E / Lz) / (E_h / Lz) · E_ext.
      directAt: (p, normal) => {
        let sum = 0;
        for (const w of windows) {
          sum += integrateWindowSky(
            p,
            w,
            (elev) => cieOvercastRelativeLuminance(elev),
            undefined,
            normal
          );
        }
        for (const sk of options.skylights ?? []) {
          sum += integrateSkylightSky(
            p,
            sk,
            (elev) => cieOvercastRelativeLuminance(elev),
            undefined,
            normal
          );
        }
        return sum * luxPerOverLz;
      },
    },
  });
  // Standard DF includes ERC + IRC: Ein / Eext with Ein = direct + ERC + IRC.
  const df = lux.map((e) => e / eExt);
  if (g.mask) {
    for (let i = 0; i < g.n; i += 1) {
      if (!g.mask[i]) df[i] = 0;
    }
  }
  const summary = summarize(lux, df, g.mask);
  return {
    version: 1,
    skyType: "cie_overcast",
    designOutdoorHorizontalLux: eExt,
    outdoorHorizontalLux: eExt,
    grid: {
      originX: g.xs[0]!,
      originY: g.ys[0]!,
      spacing: g.spacing,
      nx: g.nx,
      ny: g.ny,
      z: g.z,
      lux,
      df,
    },
    summary: {
      eave: summary.eave,
      emin: summary.emin,
      emax: summary.emax,
      uo: summary.uo,
      dfAve: summary.dfAve ?? 0,
      dfMin: summary.dfMin ?? 0,
      dfMax: summary.dfMax ?? 0,
    },
    meta: {
      method: daylightMethod("cie_overcast", includesIrc, includesErc),
      calculatedAt: new Date().toISOString(),
      disclaimer: DISCLAIMER_OVERCAST,
      includesIrc,
      ircBoostLux,
      includesErc,
      ercBoostLux,
      groundReflectance,
    },
  };
}

function clearFamilyParams(skyType: OfficialSkyType): {
  params: CieSkyParams;
  kind: "clear" | "intermediate";
  method: DaylightResults["meta"]["method"];
  disclaimer: string;
} | null {
  if (skyType === "cie_clear") {
    return {
      params: CIE_CLEAR_PARAMS,
      kind: "clear",
      method: "direct_sky_sun_cie_clear",
      disclaimer: DISCLAIMER_CLEAR,
    };
  }
  if (skyType === "cie_intermediate") {
    return {
      params: CIE_INTERMEDIATE_PARAMS,
      kind: "intermediate",
      method: "direct_sky_sun_cie_intermediate",
      disclaimer: DISCLAIMER_INTERMEDIATE,
    };
  }
  return null;
}

function calculateClearFamily(options: DaylightCalcOptions): DaylightResults {
  const skyType = options.skyType ?? "cie_clear";
  const cfg = clearFamilyParams(skyType)!;
  const solar = options.solar;
  const north = options.northDegCwFromPosY ?? 0;
  const g = buildGrid(options);
  const lux = new Array<number>(g.n).fill(0);

  const sunElev = solar?.elevationRad ?? -1;
  const sunDir = solar ? sunDirectionScene(solar, north) : null;
  const Ebn = sunDir ? beamNormalIlluminance(sunElev, cfg.kind) : 0;
  const Edh = diffuseHorizontalIlluminance(Math.max(sunElev, 0), cfg.kind);
  const ehOverLz =
    sunElev > 0 ? integrateDiffuseHorizontalOverLz(sunElev, cfg.params) : 0;
  const Lz = ehOverLz > 1e-12 ? Edh / ehOverLz : 0;
  const sunAz = solar?.azimuthRadFromNorthCw ?? 0;

  for (let j = 0; j < g.ny; j += 1) {
    for (let i = 0; i < g.nx; i += 1) {
      const idx = j * g.nx + i;
      const lx = g.xs[i]!;
      const ly = g.ys[j]!;
      if (g.pointInside && !g.pointInside(lx, ly)) {
        g.mask![idx] = false;
        continue;
      }
      if (g.mask) g.mask[idx] = true;
      const p = { x: lx, y: ly, z: g.z };
      let eSky = 0;
      const relClear = (elev: number, azFromPosY: number) => {
        const viewAzGeo = azFromPosY + (north * Math.PI) / 180;
        let dAz = viewAzGeo - sunAz;
        while (dAz > Math.PI) dAz -= 2 * Math.PI;
        while (dAz < -Math.PI) dAz += 2 * Math.PI;
        return cieClearFamilyRelativeLuminance(elev, sunElev, dAz, cfg.params);
      };
      if (Lz > 0 && sunElev > 0) {
        for (const w of options.windows) {
          eSky += Lz * integrateWindowSky(p, w, relClear);
        }
        for (const s of options.skylights ?? []) {
          eSky += Lz * integrateSkylightSky(p, s, relClear);
        }
      }
      const eSun =
        sunDir && Ebn > 0
          ? directSunIlluminance(p, options.windows, sunDir, Ebn, options.skylights ?? [])
          : 0;
      lux[idx] = eSky + eSun;
    }
  }

  if (g.mask) {
    for (let i = 0; i < g.n; i += 1) {
      if (!g.mask[i]) lux[i] = 0;
    }
  }

  const outdoorHorizontal = Edh + (sunDir && sunElev > 0 ? Ebn * Math.sin(sunElev) : 0);
  // ERC first (ground into windows using this sky's outdoor horizontal), then IRC.
  const {
    lux: luxWithErc,
    ercBoostLux,
    includesErc,
    groundReflectance,
  } = applyDaylightErc(lux, options.windows, options.room, outdoorHorizontal, {
    includeExternallyReflected: options.includeExternallyReflected,
    groundReflectance: options.groundReflectance,
    mask: g.mask,
  });
  const relClearPatch = (elev: number, azFromPosY: number) => {
    const viewAzGeo = azFromPosY + (north * Math.PI) / 180;
    let dAz = viewAzGeo - sunAz;
    while (dAz > Math.PI) dAz -= 2 * Math.PI;
    while (dAz < -Math.PI) dAz += 2 * Math.PI;
    return cieClearFamilyRelativeLuminance(elev, sunElev, dAz, cfg.params);
  };
  const { lux: luxWithIrc, ircBoostLux, includesIrc } = applyDaylightIrc(
    options.room,
    luxWithErc,
    {
      includeInternallyReflected: options.includeInternallyReflected,
      bounces: options.bounces,
      mask: g.mask,
      source: {
        ercBoostLux,
        polygon: options.polygon,
        points: gridPoints(g),
        apertures: options.ircDoorApertures,
      occluders: options.ircOccluders,
        directAt: (p, normal) => {
          let eSky = 0;
          if (Lz > 0 && sunElev > 0) {
            for (const w of options.windows) {
              eSky += Lz * integrateWindowSky(p, w, relClearPatch, undefined, normal);
            }
            for (const sk of options.skylights ?? []) {
              eSky += Lz * integrateSkylightSky(p, sk, relClearPatch, undefined, normal);
            }
          }
          const eSun =
            sunDir && Ebn > 0
              ? directSunIlluminance(
                  p,
                  options.windows,
                  sunDir,
                  Ebn,
                  options.skylights ?? [],
                  normal
                )
              : 0;
          return eSky + eSun;
        },
      },
    }
  );

  const summary = summarize(luxWithIrc, null, g.mask);
  // df grid kept as zeros — DF is overcast-only
  const df = new Array<number>(g.n).fill(0);

  return {
    version: 1,
    skyType,
    designOutdoorHorizontalLux: outdoorHorizontal,
    outdoorHorizontalLux: outdoorHorizontal,
    grid: {
      originX: g.xs[0]!,
      originY: g.ys[0]!,
      spacing: g.spacing,
      nx: g.nx,
      ny: g.ny,
      z: g.z,
      lux: luxWithIrc,
      df,
    },
    summary: {
      eave: summary.eave,
      emin: summary.emin,
      emax: summary.emax,
      uo: summary.uo,
      dfAve: null,
      dfMin: null,
      dfMax: null,
    },
    meta: {
      method: daylightMethod(skyType, includesIrc, includesErc),
      calculatedAt: new Date().toISOString(),
      disclaimer: cfg.disclaimer,
      includesIrc,
      ircBoostLux,
      includesErc,
      ercBoostLux,
      groundReflectance,
      sunElevationDeg: solar?.elevationDeg ?? null,
      sunAzimuthDegFromNorthCw: solar?.azimuthDegFromNorthCw ?? null,
    },
  };
}

/**
 * Official daylight through vertical windows onto a rectangular workplane grid.
 * Overcast: DF + design 10000 lx (DF includes ERC + IRC). Clear/intermediate: sky vault +
 * direct sun + ERC + IRC; no DF. Direct through glazing applies simple exterior overhang/fin/reveal shading; ERC is simplified
 * unobstructed-ground reflection into windows; IRC is daylight-driven enclosure radiosity.
 */
export function calculateDaylight(options: DaylightCalcOptions): DaylightResults {
  const skyType: OfficialSkyType = options.skyType ?? "cie_overcast";
  if (skyType === "cie_overcast") return calculateOvercast(options);
  return calculateClearFamily({ ...options, skyType });
}

export type { SolarPosition };

export type DaylightIrcDriver = {
  /** Daylight (sky, plus sun for clear / intermediate) at a point with a receiver normal. */
  directAt: (point: { x: number; y: number; z: number }, normal?: Vec3) => number;
  /** Uniform workplane ERC boost (lux) that IRC also reflects; 0 when ERC off. */
  ercBoostLux: number;
  bounces: number;
};

/**
 * Daylight source that drives the enclosure radiosity for IRC, exactly as
 * `calculateDaylight` builds it (same sky, windows, skylights, ERC, bounces).
 * Used by daylight door exchange to solve the same per-room daylight
 * enclosure and to measure daylight leaving a room through a door.
 */
export function daylightIrcDriver(options: DaylightCalcOptions): DaylightIrcDriver {
  const skyType: OfficialSkyType = options.skyType ?? "cie_overcast";
  const bounces = options.bounces ?? 2;
  const ercOf = (windows: DaylightCalcOptions["windows"], outdoor: number) =>
    applyDaylightErc([], windows, options.room, outdoor, {
      includeExternallyReflected: options.includeExternallyReflected,
      groundReflectance: options.groundReflectance,
    }).ercBoostLux;

  if (skyType === "cie_overcast") {
    const windows = options.windows;
    const eExt =
      Number.isFinite(options.designOutdoorHorizontalLux) &&
      options.designOutdoorHorizontalLux! > 0
        ? options.designOutdoorHorizontalLux!
        : DEFAULT_DESIGN_OUTDOOR_HORIZONTAL_LUX;
    const luxPerOverLz = eExt / CIE_OVERCAST_EH_OVER_LZ;
    return {
      bounces,
      ercBoostLux: ercOf(windows, eExt),
      directAt: (p, normal) => {
        let sum = 0;
        for (const w of windows) {
          sum += integrateWindowSky(
            p,
            w,
            (elev) => cieOvercastRelativeLuminance(elev),
            undefined,
            normal
          );
        }
        for (const sk of options.skylights ?? []) {
          sum += integrateSkylightSky(
            p,
            sk,
            (elev) => cieOvercastRelativeLuminance(elev),
            undefined,
            normal
          );
        }
        return sum * luxPerOverLz;
      },
    };
  }

  const cfg = clearFamilyParams(skyType)!;
  const solar = options.solar;
  const north = options.northDegCwFromPosY ?? 0;
  const sunElev = solar?.elevationRad ?? -1;
  const sunDir = solar ? sunDirectionScene(solar, north) : null;
  const Ebn = sunDir ? beamNormalIlluminance(sunElev, cfg.kind) : 0;
  const Edh = diffuseHorizontalIlluminance(Math.max(sunElev, 0), cfg.kind);
  const ehOverLz =
    sunElev > 0 ? integrateDiffuseHorizontalOverLz(sunElev, cfg.params) : 0;
  const Lz = ehOverLz > 1e-12 ? Edh / ehOverLz : 0;
  const sunAz = solar?.azimuthRadFromNorthCw ?? 0;
  const outdoorHorizontal = Edh + (sunDir && sunElev > 0 ? Ebn * Math.sin(sunElev) : 0);
  const relClearPatch = (elev: number, azFromPosY: number) => {
    const viewAzGeo = azFromPosY + (north * Math.PI) / 180;
    let dAz = viewAzGeo - sunAz;
    while (dAz > Math.PI) dAz -= 2 * Math.PI;
    while (dAz < -Math.PI) dAz += 2 * Math.PI;
    return cieClearFamilyRelativeLuminance(elev, sunElev, dAz, cfg.params);
  };
  return {
    bounces,
    ercBoostLux: ercOf(options.windows, outdoorHorizontal),
    directAt: (p, normal) => {
      let eSky = 0;
      if (Lz > 0 && sunElev > 0) {
        for (const w of options.windows) {
          eSky += Lz * integrateWindowSky(p, w, relClearPatch, undefined, normal);
        }
        for (const sk of options.skylights ?? []) {
          eSky += Lz * integrateSkylightSky(p, sk, relClearPatch, undefined, normal);
        }
      }
      const eSun =
        sunDir && Ebn > 0
          ? directSunIlluminance(
              p,
              options.windows,
              sunDir,
              Ebn,
              options.skylights ?? [],
              normal
            )
          : 0;
      return eSky + eSun;
    },
  };
}
