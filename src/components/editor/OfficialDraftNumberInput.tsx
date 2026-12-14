"use client";

import { useState, type KeyboardEvent } from "react";
import { OfficialMaybeInput } from "@/components/editor/OfficialViewField";

type OfficialDraftNumberInputProps = {
  readOnly?: boolean;
  className?: string;
  /** Committed numeric value from the scene, shown when the field is not being edited. */
  value: number;
  /** Store a finished number. Called with the parsed value; the caller clamps. */
  onCommit: (next: number) => void;
  /** Called after blur commit (e.g. endCoalesce). */
  onBlur?: () => void;
  step?: number | string;
  min?: number;
  max?: number;
};

/** True for an in-progress decimal draft such as "", ".", "0.", "-.", "0,", "12.30". */
export function isAllowedOfficialDecimalDraft(raw: string): boolean {
  return /^-?\d*[.,]?\d*$/.test(raw.trim());
}

/** Parse a finished draft; null when empty or incomplete ("", ".", "-", "-."). */
export function parseOfficialDecimalDraft(raw: string): number | null {
  const t = raw.trim().replace(",", ".");
  if (t === "" || t === "." || t === "-" || t === "-.") return null;
  const n = Number(t.endsWith(".") ? t.slice(0, -1) : t);
  return Number.isFinite(n) ? n : null;
}

/**
 * Controlled numeric field that keeps the typed text while editing, so
 * intermediate states ("", "0.", ".") are not rewritten to a stored number.
 * Complete numbers commit while typing; blur commits the final text, and an
 * empty or incomplete blur leaves the stored value unchanged.
 */
export function OfficialDraftNumberInput({
  readOnly = false,
  className = "input",
  value,
  onCommit,
  onBlur,
  step,
  min,
  max,
}: OfficialDraftNumberInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const display = draft !== null ? draft : String(value);

  const commitDraft = (raw: string) => {
    const parsed = parseOfficialDecimalDraft(raw);
    if (parsed != null && parsed !== value) onCommit(parsed);
  };

  return (
    <OfficialMaybeInput
      readOnly={readOnly}
      className={className}
      type="text"
      inputMode="decimal"
      step={step}
      min={min}
      max={max}
      value={display}
      onFocus={() => {
        if (readOnly) return;
        setDraft(String(value));
      }}
      onChange={(e) => {
        if (readOnly) return;
        const raw = e.target.value;
        if (!isAllowedOfficialDecimalDraft(raw)) return;
        setDraft(raw);
        // Keep the draft text; only store finished numbers.
        if (/\d/.test(raw) && !/[.,]$/.test(raw.trim())) commitDraft(raw);
      }}
      onBlur={() => {
        if (readOnly) return;
        if (draft !== null) commitDraft(draft);
        setDraft(null);
        onBlur?.();
      }}
      onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Enter") {
          if (draft !== null) commitDraft(draft);
          setDraft(null);
        } else if (e.key === "Escape") {
          setDraft(null);
        }
      }}
    />
  );
}
