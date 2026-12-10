import type { RoomSpec } from "./types";

/**
 * Uniform box-room workplane boost (area-weighted mean ρ + bounce decay).
 * Still used by daylight IRC and as a legacy helper. Electric workplane
 * interreflection now uses enclosure radiosity in radiosity.ts instead.
 * Design-assist only — not a full radiosity mesh.
 */
export function interreflectedWorkplaneBoost(
  room: RoomSpec,
  eDirectMean: number,
  bounces: number
): number {
  const rhoF = clamp01(room.reflectance.floor);
  const rhoC = clamp01(room.reflectance.ceiling);
  const rhoW = clamp01(room.reflectance.walls);

  // Area-weighted average reflectance
  const Afloor = room.width * room.depth;
  const Aceil = Afloor;
  const Aw = 2 * (room.width + room.depth) * room.height;
  const Atot = Afloor + Aceil + Aw;
  const rho =
    (Afloor * rhoF + Aceil * rhoC + Aw * rhoW) / Math.max(Atot, 1e-6);

  // Fraction of flux that reaches workplane via diffuse bounce (crude)
  const formToWorkplane = 0.35 + 0.15 * rhoC + 0.1 * rhoW;
  let indirect = 0;
  let bounceEnergy = eDirectMean * rho * formToWorkplane;
  const n = Math.max(1, Math.min(5, Math.round(bounces)));
  for (let i = 0; i < n; i += 1) {
    indirect += bounceEnergy;
    bounceEnergy *= rho * 0.55;
  }
  return indirect;
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

function clampTauWindow(v: number): number {
  if (!Number.isFinite(v)) return 0.75;
  return Math.min(1, Math.max(0.05, v));
}

/**
 * Indirect component for a vertical wall surface.
 *
 * Electric workplane radiosity is separate (radiosity.ts). Walls still use
 * this uniform boost: same area-weighted mean reflectance and bounce decay,
 * but a wall-specific form factor (ceiling / floor / other walls).
 *
 * `eDirectWorkplaneMean` is the room's characteristic direct irradiance
 * (same energy basis as the workplane model). `eDirectWallMean` is a small
 * extra contribution from light already arriving on this wall.
 * The boost is uniform over the wall (design-assist, not radiosity).
 */
export function interreflectedWallBoost(
  room: RoomSpec,
  eDirectWorkplaneMean: number,
  eDirectWallMean: number,
  bounces: number
): number {
  const rhoF = clamp01(room.reflectance.floor);
  const rhoC = clamp01(room.reflectance.ceiling);
  const rhoW = clamp01(room.reflectance.walls);
  const Afloor = room.width * room.depth;
  const Aceil = Afloor;
  const Aw = 2 * (room.width + room.depth) * room.height;
  const Atot = Afloor + Aceil + Aw;
  const rho = (Afloor * rhoF + Aceil * rhoC + Aw * rhoW) / Math.max(Atot, 1e-6);
  const formToWall = 0.22 + 0.22 * rhoC + 0.12 * rhoF + 0.08 * rhoW;
  let bounceEnergy = eDirectWorkplaneMean * rho * formToWall + eDirectWallMean * rho * 0.12;
  let indirect = 0;
  const n = Math.max(1, Math.min(5, Math.round(bounces)));
  for (let i = 0; i < n; i += 1) {
    indirect += bounceEnergy;
    bounceEnergy *= rho * 0.55;
  }
  return indirect;
}

/**
 * Indirect component for the underside of the ceiling (downward normal).
 *
 * Same area-weighted mean reflectance and bounce decay as the wall model.
 * Ceiling illuminance from typical downlights is mostly bounce from the floor
 * and walls, so the form factor emphasises those surfaces.
 */
export function interreflectedCeilingBoost(
  room: RoomSpec,
  eDirectWorkplaneMean: number,
  eDirectCeilingMean: number,
  bounces: number
): number {
  const rhoF = clamp01(room.reflectance.floor);
  const rhoC = clamp01(room.reflectance.ceiling);
  const rhoW = clamp01(room.reflectance.walls);
  const Afloor = room.width * room.depth;
  const Aceil = Afloor;
  const Aw = 2 * (room.width + room.depth) * room.height;
  const Atot = Afloor + Aceil + Aw;
  const rho = (Afloor * rhoF + Aceil * rhoC + Aw * rhoW) / Math.max(Atot, 1e-6);
  const formToCeiling = 0.2 + 0.28 * rhoF + 0.12 * rhoW;
  let bounceEnergy = eDirectWorkplaneMean * rho * formToCeiling + eDirectCeilingMean * rho * 0.1;
  let indirect = 0;
  const n = Math.max(1, Math.min(5, Math.round(bounces)));
  for (let i = 0; i < n; i += 1) {
    indirect += bounceEnergy;
    bounceEnergy *= rho * 0.55;
  }
  return indirect;
}

/**
 * Default site ground reflectance for simplified ERC (unobstructed ground plane).
 * Typical light ground / pavement; editable in Calculation daylight settings.
 */
export const DEFAULT_GROUND_REFLECTANCE = 0.2;

/** Design-assist share of transmitted ground-reflected flux that reaches the workplane. */
export const ERC_FORM_TO_WORKPLANE = 0.4;

/**
 * Simplified externally reflected component (ERC) on the workplane.
 *
 * Unobstructed Lambertian ground under outdoor horizontal illuminance E_h
 * produces vertical-façade irradiance ≈ (ρ_g · E_h) / 2 (infinite ground;
 * a vertical surface sees the lower half of the reflected hemisphere).
 * Flux through glazing ≈ Σ (τ_i · A_w_i) · E_ground_vertical.
 * Uniform workplane share ≈ that flux × ERC_FORM_TO_WORKPLANE / A_floor.
 *
 * No adjacent buildings / urban canyon. ρ_g = 0 → zero ERC.
 * Deterministic design-assist only — not certified radiosity.
 */
export function externallyReflectedWorkplaneBoost(
  windows: Array<{
    a: { x: number; y: number };
    b: { x: number; y: number };
    heightM: number;
    visibleLightTransmittance: number;
  }>,
  room: { width: number; depth: number },
  outdoorHorizontalLux: number,
  groundReflectance: number
): number {
  const rhoG = clamp01(groundReflectance);
  if (!(rhoG > 0) || !(outdoorHorizontalLux > 0)) return 0;
  const Afloor = Math.max(room.width * room.depth, 1e-6);
  let awTau = 0;
  for (const w of windows) {
    const width = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
    const area = width * Math.max(0, w.heightM);
    if (!(area > 0)) continue;
    awTau += area * clampTauWindow(w.visibleLightTransmittance);
  }
  if (!(awTau > 0)) return 0;
  const eGroundVertical = (rhoG * outdoorHorizontalLux) / 2;
  return (awTau * eGroundVertical * ERC_FORM_TO_WORKPLANE) / Afloor;
}
