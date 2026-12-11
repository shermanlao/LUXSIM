"use client";

import { useState, type InputHTMLAttributes } from "react";
import { OfficialMaybeInput } from "@/components/editor/OfficialViewField";
import {
  isAllowedOfficialEnergyNumericDraft,
  isOfficialEnergyNumericDraftComplete,
} from "@/lib/official-energy-clamp-input";

type OfficialEnergyClampInputProps = {
  readOnly?: boolean;
  id: string;
  className?: string;
  /** Committed numeric value from the scene. */
  value: number;
  /** Persist a parsed clamp result into the scene. */
  onCommit: (next: number) => void;
  /** Parse draft / fill / blur raw text into the stored number (already clamps). */
  parse: (raw: string) => number;
  min?: number;
  max?: number;
  step?: number | string;
  inputMode?: InputHTMLAttributes<HTMLInputElement>["inputMode"];
  "data-energy-annual-hours"?: string;
  "data-energy-occupancy-factor"?: string;
  "data-energy-constant-illuminance-factor"?: string;
  "data-energy-daylight-dependency-factor"?: string;
  "data-energy-daytime-hours"?: string;
  "data-energy-nighttime-hours"?: string;
  "data-energy-control-standby-power"?: string;
  "data-energy-emergency-charging-power"?: string;
};

/**
 * Official Energy hours / Fo / Fc / Fd field.
 * Uses a focused draft string so typing or filling "-10" commits as one value
 * through `parse` (→ 0), instead of swallowing minus and keeping the digits.
 */
export function OfficialEnergyClampInput({
  readOnly = false,
  id,
  className = "input",
  value,
  onCommit,
  parse,
  min,
  max,
  step,
  inputMode = "decimal",
  ...dataAttrs
}: OfficialEnergyClampInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const display = draft !== null ? draft : String(value);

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
      value={display}
      onFocus={() => {
        if (readOnly) return;
        setDraft(String(value));
      }}
      onChange={(e) => {
        if (readOnly) return;
        const raw = e.target.value;
        if (!isAllowedOfficialEnergyNumericDraft(raw)) return;
        setDraft(raw);
        // Commit finished numbers while typing (e.g. fill/insertText of "-10"),
        // but keep the draft so an in-progress "-" is not rewritten to "0" then "10".
        if (isOfficialEnergyNumericDraftComplete(raw)) {
          onCommit(parse(raw));
        }
      }}
      onBlur={(e) => {
        if (readOnly) return;
        const next = parse(e.target.value);
        onCommit(next);
        setDraft(null);
      }}
      onKeyDown={(e) => {
        // Allow "-" so negatives reach parse; still block scientific-notation quirks.
        if (e.key === "e" || e.key === "E" || e.key === "+") {
          e.preventDefault();
        }
      }}
      {...dataAttrs}
    />
  );
}
