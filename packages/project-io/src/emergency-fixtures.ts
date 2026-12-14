/**
 * Emergency lighting marks on placed fixtures.
 * Default / omitted = normal only (older projects unchanged).
 */
import type { FixtureInstance } from "./types";
import type { PhotometricData } from "../../photometry/src/types";

export type OfficialEmergencyMode = "normal" | "emergency" | "both";

export const EMERGENCY_NO_FIXTURES_STATUS =
  "No fixtures marked for emergency. Mark a fixture as Emergency only or Both, then calculate. / 沒有標示緊急照明的燈具。請將燈具標為「只作緊急」或「正常與緊急」後再計算。";

export function officialFixtureEmergencyMode(
  inst: Pick<FixtureInstance, "emergencyMode">
): OfficialEmergencyMode {
  if (inst.emergencyMode === "emergency" || inst.emergencyMode === "both") {
    return inst.emergencyMode;
  }
  return "normal";
}

/** Included in indoor / outdoor / road (normal) calculation. */
export function officialFixtureContributesToNormal(
  inst: Pick<FixtureInstance, "emergencyMode">
): boolean {
  return officialFixtureEmergencyMode(inst) !== "emergency";
}

/** Included in emergency escape-route calculation. */
export function officialFixtureContributesToEmergency(
  inst: Pick<FixtureInstance, "emergencyMode">
): boolean {
  const m = officialFixtureEmergencyMode(inst);
  return m === "emergency" || m === "both";
}

export function officialClampEmergencyFluxFactor(raw: number | undefined | null): number {
  if (raw == null || !Number.isFinite(raw) || raw <= 0) return 1;
  return Math.min(10, Math.max(0.01, raw));
}

export function officialFixtureEmergencyFluxFactor(
  inst: Pick<FixtureInstance, "emergencyFluxFactor">
): number {
  return officialClampEmergencyFluxFactor(inst.emergencyFluxFactor);
}

/** Scale photometric intensities for emergency flux factor (does not mutate input). */
export function officialScalePhotometryForEmergency(
  photo: PhotometricData,
  factor: number
): PhotometricData {
  const f = officialClampEmergencyFluxFactor(factor);
  if (Math.abs(f - 1) < 1e-12) return photo;
  return {
    ...photo,
    intensities: photo.intensities.map((row) => row.map((v) => v * f)),
    luminousFlux:
      photo.luminousFlux != null && Number.isFinite(photo.luminousFlux)
        ? photo.luminousFlux * f
        : photo.luminousFlux,
  };
}

export function officialNormalizeEmergencyMode(
  raw: unknown
): OfficialEmergencyMode | undefined {
  if (raw === "emergency" || raw === "both" || raw === "normal") return raw;
  return undefined;
}
