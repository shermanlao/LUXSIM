"use client";

import { useEffect } from "react";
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
          {titleEn}
        </h2>
        <p className="discard-results-zh">{titleZh}</p>
        <div id="discard-results-message">
          <p>{bodyEn}</p>
          <p className="discard-results-zh">{bodyZh}</p>
        </div>
        {scopeOptions && scopeOptions.length > 0 && (
          <div className="discard-results-scopes" role="radiogroup" aria-label="Discard results scope / 捨棄結果範圍">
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
                <span>
                  {option.labelEn}
                  <span className="discard-results-zh"> {option.labelZh}</span>
                </span>
              </label>
            ))}
          </div>
        )}
        <div className="discard-results-actions">
          <button type="button" className="btn btn-secondary" onClick={onCancel}>
            {DISCARD_RESULTS_CANCEL_LABEL}
          </button>
          <button
            type="button"
            className="btn btn-accent"
            onClick={onConfirm}
            disabled={confirmDisabled}
          >
            {DISCARD_RESULTS_CONFIRM_LABEL}
          </button>
        </div>
      </div>
    </div>
  );
}
