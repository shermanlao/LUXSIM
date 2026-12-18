import type { CalcResults } from "../../solver/src/types";
import {
  clampMf,
  defaultMaintenanceFactor,
  resolveMaintenanceFactor,
  type MfBreakdown,
} from "./maintenance-factor";

import { getAssistTemplate, type LightingAssistTemplate } from "./lighting-standards";
import { officialApplyContextModifier } from "./official-context-modifier";

export {
  EN12464_TEMPLATES,
  getAssistTemplate,
  getEn12464Template,
  type LightingAssistTemplate,
} from "./lighting-standards";

/** @deprecated Use LightingAssistTemplate. Kept as the historic assist template name. */
export type En12464Template = LightingAssistTemplate;

export type En12464ZoneCheck = {
  pass: boolean | null;
  target: number | null;
  actual: number | null;
  note?: string;
};

export type En12464Check = {
  templateId: string;
  templateLabel: string;
  maintenanceFactor: number;
  mfBreakdown?: MfBreakdown;
  maintainedEave: number;
  checks: {
    taskEm: En12464ZoneCheck;
    taskUo: En12464ZoneCheck;
    surroundingEm: En12464ZoneCheck;
    backgroundEm: En12464ZoneCheck;
    ugr: En12464ZoneCheck;
  };
  overallPass: boolean | null;
};

export type En12464EvaluateInput = {
  templateId: string | undefined | null;
  /** Project lighting standard; omitted or unknown keeps EN 12464-1:2021. */
  standardId?: string | null;
  maintenanceFactor?: number | null;
  mfBreakdown?: Partial<MfBreakdown> | null;
  /** Primary task / reference plane results (required) */
  taskResults: CalcResults;
  /** Optional second grid (not computed by v2 editor today) */
  surroundingResults?: CalcResults | null;
  backgroundResults?: CalcResults | null;
  /** Room context-modifier steps on the illuminance scale. Omitted or 0 = template value. */
  contextModifierSteps?: number | null;
};

export function evaluateEn12464(input: En12464EvaluateInput): En12464Check | null {
  const template = officialApplyContextModifier(
    getAssistTemplate(input.standardId, input.templateId),
    input.contextModifierSteps
  );
  if (!template) return null;

  const { mf, breakdown } = resolveMaintenanceFactor({
    maintenanceFactor: input.maintenanceFactor,
    mfBreakdown: input.mfBreakdown,
  });

  const task = input.taskResults.summary;
  const maintainedTaskEave = task.eave * mf;
  const maintainedTaskEmin = task.emin * mf;
  const taskUo = task.eave > 1e-6 ? maintainedTaskEmin / maintainedTaskEave : task.uo;

  const taskEmPass = maintainedTaskEave >= template.em - 1e-6;
  const taskUoPass = taskUo >= template.uo - 1e-6;

  const ugrPass: En12464ZoneCheck =
    template.ugrMax == null
      ? { pass: null, target: null, actual: task.ugr, note: "No UGR limit for template" }
      : task.ugr != null
        ? {
            pass: task.ugr <= template.ugrMax + 1e-6,
            target: template.ugrMax,
            actual: task.ugr,
          }
        : { pass: null, target: template.ugrMax, actual: null, note: "UGR not calculated" };

  let surroundingEm: En12464ZoneCheck = {
    pass: null,
    target: null,
    actual: null,
    note: "No surrounding-area target for template",
  };
  if (template.surroundingEmRatio != null) {
    const target = template.em * template.surroundingEmRatio;
    if (input.surroundingResults) {
      const s = input.surroundingResults.summary;
      const actual = s.eave * mf;
      surroundingEm = {
        pass: actual >= target - 1e-6,
        target,
        actual,
      };
    } else {
      surroundingEm = {
        pass: null,
        target,
        actual: null,
        note: "Surrounding target defined; supply surroundingResults to evaluate",
      };
    }
  }

  let backgroundEm: En12464ZoneCheck = {
    pass: null,
    target: null,
    actual: null,
    note: "No background target for template",
  };
  if (template.backgroundEm != null) {
    if (input.backgroundResults) {
      const actual = input.backgroundResults.summary.eave * mf;
      backgroundEm = {
        pass: actual >= template.backgroundEm - 1e-6,
        target: template.backgroundEm,
        actual,
      };
    } else {
      backgroundEm = {
        pass: null,
        target: template.backgroundEm,
        actual: null,
        note: "Background target defined; supply backgroundResults to evaluate",
      };
    }
  }

  const parts = [
    taskEmPass,
    taskUoPass,
    ugrPass.pass,
    surroundingEm.pass,
    backgroundEm.pass,
  ].filter((p) => p !== null) as boolean[];
  const overallPass = parts.length ? parts.every(Boolean) : null;

  return {
    templateId: template.id,
    templateLabel: template.label,
    maintenanceFactor: mf,
    mfBreakdown: breakdown,
    maintainedEave: maintainedTaskEave,
    checks: {
      taskEm: { pass: taskEmPass, target: template.em, actual: maintainedTaskEave },
      taskUo: { pass: taskUoPass, target: template.uo, actual: taskUo },
      surroundingEm,
      backgroundEm,
      ugr: ugrPass,
    },
    overallPass,
  };
}


/** Plane Em/Uo assist vs a room lighting-standard template (task areas / horizontal calc surfaces). */
export type PlaneAssistCheck = {
  applied: boolean;
  templateId: string;
  templateLabel: string;
  maintenanceFactor: number;
  targetEm: number;
  targetUo: number;
  maintainedEave: number;
  maintainedUo: number;
  emPass: boolean;
  uoPass: boolean;
  /** Both Em and Uo must pass. */
  pass: boolean;
};

export type PlaneAssistEvaluateInput = {
  templateId: string | undefined | null;
  standardId?: string | null;
  maintenanceFactor?: number | null;
  mfBreakdown?: Partial<MfBreakdown> | null;
  summary: { eave: number; emin: number; uo: number };
  /** Room context-modifier steps on the illuminance scale. Omitted or 0 = template value. */
  contextModifierSteps?: number | null;
};

/**
 * Design-assist Em / Uo check for a horizontal calculation plane that uses the
 * host room's lighting-standard template. Not certification. Returns null when
 * the room has no template (same as evaluateEn12464).
 */
export function evaluatePlaneAssist(input: PlaneAssistEvaluateInput): PlaneAssistCheck | null {
  const template = officialApplyContextModifier(
    getAssistTemplate(input.standardId, input.templateId),
    input.contextModifierSteps
  );
  if (!template) return null;

  const { mf } = resolveMaintenanceFactor({
    maintenanceFactor: input.maintenanceFactor,
    mfBreakdown: input.mfBreakdown,
  });

  const eave = input.summary.eave;
  const emin = input.summary.emin;
  const maintainedEave = eave * mf;
  const maintainedEmin = emin * mf;
  const maintainedUo = eave > 1e-6 ? maintainedEmin / maintainedEave : input.summary.uo;
  const emPass = maintainedEave >= template.em - 1e-6;
  const uoPass = maintainedUo >= template.uo - 1e-6;

  return {
    applied: true,
    templateId: template.id,
    templateLabel: template.label,
    maintenanceFactor: mf,
    targetEm: template.em,
    targetUo: template.uo,
    maintainedEave,
    maintainedUo,
    emPass,
    uoPass,
    pass: emPass && uoPass,
  };
}

/**
 * Status after the em-dash in the editor EN assist PassRow when pass is null.
 * Keeps "no target in this template" distinct from "target defined, not evaluated".
 */
export function enAssistPendingStatus(check: En12464ZoneCheck): {
  status: "no-target" | "not-evaluated";
  label: string;
  showNoteBelow: boolean;
} {
  if (check.target == null) {
    return {
      status: "no-target",
      label: check.note ?? "No target in this template",
      showNoteBelow: false,
    };
  }
  return {
    status: "not-evaluated",
    label: "not evaluated",
    showNoteBelow: Boolean(check.note),
  };
}

/** @deprecated use resolveMaintenanceFactor from maintenance-factor */
export { clampMf, defaultMaintenanceFactor, resolveMaintenanceFactor, type MfBreakdown };
