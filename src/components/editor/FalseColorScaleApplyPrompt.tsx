"use client";

import { useLocalizedText } from "@/components/AppLangProvider";

import type { IsoluxPalette } from "@luxsim/project-io";
import { FALSE_COLOR_SCALE_APPLY_PROMPT } from "@/lib/false-color-scale-commit";

export function FalseColorScaleApplyPrompt({
  palette = "falsecolor",
  onApply,
}: {
  palette?: IsoluxPalette;
  onApply: () => void;
}) {
  const copy = FALSE_COLOR_SCALE_APPLY_PROMPT;
  const { lang, tx } = useLocalizedText();
  const titleEn = palette === "greyscale" ? copy.titleEnGreyscale : copy.titleEnFalseColour;
  const titleZh = palette === "greyscale" ? copy.titleZhGreyscale : copy.titleZhFalseColour;

  return (
    <div className="falsecolor-scale-apply-prompt" data-falsecolor-scale-apply-prompt role="status">
      <p className="falsecolor-scale-apply-prompt__title">{lang === "zh" ? titleZh : titleEn}</p>
      <button
        type="button"
        className="falsecolor-scale-apply-prompt__apply"
        onClick={onApply}
      >
        {lang === "zh" ? copy.applyZh : copy.applyEn}
      </button>
    </div>
  );
}
