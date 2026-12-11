"use client";

import { OfficialOverlay } from "@/components/OfficialOverlay";
import { useEffect } from "react";
import { useAppLang, useLocalizedText } from "@/components/AppLangProvider";
import {
  DISCARD_RESULTS_BODY_EN,
  DISCARD_RESULTS_BODY_ZH,
  DISCARD_RESULTS_CANCEL_LABEL,
  DISCARD_RESULTS_CONFIRM_LABEL,
  DISCARD_RESULTS_TITLE_EN,
  DISCARD_RESULTS_TITLE_ZH,
} from "@/lib/discard-results-confirm";

export type DiscardResultsScopeOption = {
  id: string;
  labelEn: string;
  labelZh: string;
  disabled?: boolean;
};

type Props = {
  open: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  titleEn?: string;
  titleZh?: string;
  bodyEn?: string;
  bodyZh?: string;
  scopeOptions?: DiscardResultsScopeOption[];
  scope?: string;
  onScopeChange?: (id: string) => void;
  confirmDisabled?: boolean;
};

/** Cancellable warning shown before a fixture change discards calculation results. */
export function DiscardResultsDialog({
  open,
  onConfirm,
  onCancel,
  titleEn = DISCARD_RESULTS_TITLE_EN,
  titleZh = DISCARD_RESULTS_TITLE_ZH,
  bodyEn = DISCARD_RESULTS_BODY_EN,
  bodyZh = DISCARD_RESULTS_BODY_ZH,
  scopeOptions,
  scope,
  onScopeChange,
  confirmDisabled = false,
}: Props) {
  const { lang } = useAppLang();
  const { tx } = useLocalizedText();
  const title = lang === "zh" ? titleZh : titleEn;
  const body = lang === "zh" ? bodyZh : bodyEn;
  const confirmLabel = lang === "zh" ? "確認" : DISCARD_RESULTS_CONFIRM_LABEL;
  const cancelLabel = lang === "zh" ? "取消" : DISCARD_RESULTS_CANCEL_LABEL;
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <OfficialOverlay>
    <div className="discard-results-backdrop" role="presentation" onClick={onCancel}>
      <div
        className="discard-results-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="discard-results-title"
        aria-describedby="discard-results-message"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="discard-results-title" className="display">
          {title}
        </h2>
        <div id="discard-results-message">
          <p>{body}</p>
        </div>
        {scopeOptions && scopeOptions.length > 0 && (
          <div className="discard-results-scopes" role="radiogroup" aria-label={tx("Discard results scope / 捨棄結果範圍")}>
            {scopeOptions.map((option) => (
              <label
                key={option.id}
                className={`discard-results-scope${option.disabled ? " is-disabled" : ""}`}
              >
                <input
                  type="radio"
                  name="discard-results-scope"
                  value={option.id}
                  checked={scope === option.id}
                  disabled={option.disabled}
                  onChange={() => onScopeChange?.(option.id)}
                />
                <span>{lang === "zh" ? option.labelZh : option.labelEn}</span>
              </label>
            ))}
          </div>
        )}
        <div className="discard-results-actions">
          <button type="button" className="btn btn-secondary" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className="btn btn-accent"
            onClick={onConfirm}
            disabled={confirmDisabled}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
    </OfficialOverlay>
  );
}
