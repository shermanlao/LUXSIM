"use client";

import { useState, type InputHTMLAttributes } from "react";
import { OfficialMaybeInput } from "@/components/editor/OfficialViewField";
import {
  isAllowedOfficialEnergyNumericDraft,
  isOfficialEnergyNumericDraftComplete,
} from "@/lib/official-energy-clamp-input";

type Props = {
  readOnly?: boolean;
  id: string;
  className?: string;
  /** Committed value from the scene, or null when not set (field shows empty). */
  value: number | null;
  /** Persist a parsed value; null means not set (blank field). */
  onCommit: (next: number | null) => void;
  /** Parse draft / fill / blur raw text; null means not set. */
  parse: (raw: string) => number | null;
  placeholder?: string;
  min?: number;
  max?: number;
  step?: number | string;
  inputMode?: InputHTMLAttributes<HTMLInputElement>["inputMode"];
  "data-energy-absence-factor"?: string;
};

/**
 * Optional official Energy factor field (absence factor FA).
 * Empty means "not set"; clearing the field commits null so the stored value is removed.
 */
export function OfficialEnergyOptionalFactorInput({
  readOnly = false,
  id,
  className = "input",
  value,
  onCommit,
  parse,
  placeholder,
  min,
  max,
  step,
  inputMode = "decimal",
  ...dataAttrs
}: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const stored = value == null ? "" : String(value);
  const display = draft !== null ? draft : stored;

  return (
    <OfficialMaybeInput
      readOnly={readOnly}
      id={id}
      className={className}
      type="text"
      inputMode={inputMode}
      min={min}
      max={max}
      step={step}
      placeholder={placeholder}
      value={display}
      onFocus={() => {
        if (readOnly) return;
        setDraft(stored);
      }}
      onChange={(e) => {
        if (readOnly) return;
        const raw = e.target.value;
        if (!isAllowedOfficialEnergyNumericDraft(raw)) return;
        setDraft(raw);
        if (raw.trim() === "") {
          onCommit(null);
          return;
        }
        if (isOfficialEnergyNumericDraftComplete(raw)) {
          onCommit(parse(raw));
        }
      }}
      onBlur={(e) => {
        if (readOnly) return;
        const raw = e.target.value;
        onCommit(raw.trim() === "" ? null : parse(raw));
        setDraft(null);
      }}
      onKeyDown={(e) => {
        if (e.key === "e" || e.key === "E" || e.key === "+") {
          e.preventDefault();
        }
      }}
      {...dataAttrs}
    />
  );
}
