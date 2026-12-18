/**
 * EN 12464-1 context-modifier assist: raise or lower a room's template
 * maintained Ēm target by steps on the standard illuminance scale
 * (… 100, 150, 200, 300, 500, 750, 1000 …). Design assist only, not certification.
 */
import type { LightingAssistTemplate } from "./lighting-standards";

/** Illuminance scale steps (lx) used for context modifiers. */
export const OFFICIAL_ILLUMINANCE_SCALE = [
  5, 10, 15, 20, 30, 50, 75, 100, 150, 200, 300, 500, 750, 1000, 1500, 2000, 3000, 5000,
] as const;

export const OFFICIAL_CONTEXT_MODIFIER_MIN_STEPS = -2;
export const OFFICIAL_CONTEXT_MODIFIER_MAX_STEPS = 2;

/** Stored steps: integer in [-2, 2]; 0 or invalid means no modifier. */
export function normalizeOfficialContextModifierSteps(raw: unknown): number {
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n)) return 0;
  const i = Math.round(n);
  return Math.max(OFFICIAL_CONTEXT_MODIFIER_MIN_STEPS, Math.min(OFFICIAL_CONTEXT_MODIFIER_MAX_STEPS, i));
}

/** Move a maintained illuminance value by steps on the illuminance scale. */
export function officialShiftIlluminanceBySteps(lux: number, steps: number): number {
  if (!(lux > 0) || !steps) return lux;
  const scale = OFFICIAL_ILLUMINANCE_SCALE;
  let idx = 0;
  let best = Infinity;
  scale.forEach((v, i) => {
    const d = Math.abs(Math.log(v / lux));
    if (d < best) {
      best = d;
      idx = i;
    }
  });
  // If the value is not itself a scale step, keep its ratio to the nearest step.
  const ratio = lux / scale[idx]!;
  const next = Math.max(0, Math.min(scale.length - 1, idx + steps));
  return Math.round(scale[next]! * ratio * 10) / 10;
}

export type OfficialContextModifiedTemplate = LightingAssistTemplate & {
  contextModifierSteps?: number;
  baseEm?: number;
};

/** Template with Ēm (and background Ēm, when set) shifted by the room's context-modifier steps. */
export function officialApplyContextModifier<T extends LightingAssistTemplate>(
  template: T | null,
  stepsRaw: unknown
): T | null {
  if (!template) return null;
  const steps = normalizeOfficialContextModifierSteps(stepsRaw);
  if (!steps || !(template.em > 0)) return template;
  const em = officialShiftIlluminanceBySteps(template.em, steps);
  const backgroundEm =
    template.backgroundEm != null && template.backgroundEm > 0
      ? officialShiftIlluminanceBySteps(template.backgroundEm, steps)
      : template.backgroundEm;
  return { ...template, em, backgroundEm, contextModifierSteps: steps, baseEm: template.em } as T;
}
