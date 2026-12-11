/**
 * CIE sky luminance relatives (ISO 15469 / CIE S 011 family).
 * Design-assist only — not a certified sky model implementation.
 *
 * Type 1  overcast: handled separately in daylight.ts (1+2sinγ)/3
 * Type 6  intermediate: a=0, b=-1, c=2, d=-1.5, e=0.15
 * Type 12 clear: a=-1, b=-0.32, c=10, d=-3, e=0.45
 */

export type CieSkyParams = {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
};

/** ISO 15469 sky type 12 — CIE Standard Clear Sky. */
export const CIE_CLEAR_PARAMS: CieSkyParams = {
  a: -1.0,
  b: -0.32,
  c: 10,
  d: -3.0,
  e: 0.45,
};

/** ISO 15469 sky type 6 — CIE Intermediate Sky. */
export const CIE_INTERMEDIATE_PARAMS: CieSkyParams = {
  a: 0,
  b: -1.0,
  c: 2,
  d: -1.5,
  e: 0.15,
};

function phi(gamma: number, p: CieSkyParams): number {
  if (!(gamma > 1e-6)) return 1 + p.a * Math.exp(p.b); // limit toward horizon
  return 1 + p.a * Math.exp(p.b / Math.sin(gamma));
}

function f(chi: number, p: CieSkyParams): number {
  return 1 + p.c * (Math.exp(p.d * chi) - Math.exp(p.d * (Math.PI / 2))) + p.e * Math.cos(chi) ** 2;
}

/** Angle χ between sun and sky element (rad). */
export function angleBetweenSunAndSky(
  skyElev: number,
  skyAzFromSun: number,
  sunZenith: number
): number {
  // sky zenith Z = π/2 - elev; sun zenith Zs
  const Z = Math.PI / 2 - skyElev;
  const Zs = sunZenith;
  const cosChi =
    Math.cos(Zs) * Math.cos(Z) + Math.sin(Zs) * Math.sin(Z) * Math.cos(skyAzFromSun);
  return Math.acos(Math.min(1, Math.max(-1, cosChi)));
}

/**
 * Relative luminance L/Lz for CIE clear / intermediate.
 * skyElev: elevation of sky element (rad); sunElev: sun elevation (rad);
 * azFromSun: azimuth of sky element relative to sun (rad).
 */
export function cieClearFamilyRelativeLuminance(
  skyElev: number,
  sunElev: number,
  azFromSun: number,
  params: CieSkyParams
): number {
  if (!(skyElev > 0) || !(sunElev > 0)) return 0;
  const Zs = Math.PI / 2 - sunElev;
  const chi = angleBetweenSunAndSky(skyElev, azFromSun, Zs);
  const num = f(chi, params) * phi(skyElev, params);
  const den = f(Zs, params) * phi(Math.PI / 2, params);
  if (!(den > 1e-12)) return 0;
  return num / den;
}

/**
 * Integrate relative sky luminance × cos(zenith) over the vault → E_dh / Lz.
 * Coarse but stable for design-assist scaling of absolute Lz.
 */
export function integrateDiffuseHorizontalOverLz(
  sunElev: number,
  params: CieSkyParams,
  opts?: { elevSteps?: number; azSteps?: number }
): number {
  if (!(sunElev > 0)) return 0;
  const nE = opts?.elevSteps ?? 18;
  const nA = opts?.azSteps ?? 36;
  let sum = 0;
  for (let ie = 0; ie < nE; ie += 1) {
    const elev = ((ie + 0.5) / nE) * (Math.PI / 2);
    const dElev = (Math.PI / 2) / nE;
    // dΩ = cos(elev) dElev dAz (elevation from horizon; zenith = π/2 − elev)
    for (let ia = 0; ia < nA; ia += 1) {
      const azFromSun = ((ia + 0.5) / nA) * 2 * Math.PI - Math.PI;
      const dAz = (2 * Math.PI) / nA;
      const rel = cieClearFamilyRelativeLuminance(elev, sunElev, azFromSun, params);
      // Horizontal: L · cos(zenith) · dΩ = L · sin(elev) · cos(elev) · dElev · dAz
      sum += rel * Math.sin(elev) * Math.cos(elev) * dElev * dAz;
    }
  }
  return sum;
}

/**
 * Extraterrestrial luminous solar constant (lx) and simple beam model.
 * Clear uses lower optical depth than intermediate.
 */
export const LUMINOUS_SOLAR_CONSTANT_LX = 133_000;

export function beamNormalIlluminance(
  sunElevRad: number,
  kind: "clear" | "intermediate"
): number {
  if (!(sunElevRad > 0)) return 0;
  const m = 1 / Math.max(Math.sin(sunElevRad), 0.02);
  const k = kind === "clear" ? 0.14 : 0.28;
  return LUMINOUS_SOLAR_CONSTANT_LX * Math.exp(-k * m);
}

/** Diffuse horizontal illuminance estimate (lx) from sun elevation for clear/intermediate. */
export function diffuseHorizontalIlluminance(
  sunElevRad: number,
  kind: "clear" | "intermediate"
): number {
  if (!(sunElevRad > 0)) {
    // Night: tiny residual vault — treat as zero for design-assist
    return 0;
  }
  const Ebn = beamNormalIlluminance(sunElevRad, kind);
  // Rough clear-sky diffuse fraction of beam-on-horizontal
  const frac = kind === "clear" ? 0.18 : 0.4;
  return Math.max(500, Ebn * Math.sin(sunElevRad) * frac);
}
