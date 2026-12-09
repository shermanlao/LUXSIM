"use client";

import { useEffect, useState } from "react";
import { useLocalizedText } from "@/components/AppLangProvider";
import {
  gridSnapSpacingFieldMm,
  parseGridSnapSpacingInputM,
} from "@/lib/official-top-grid-snap";

/**
 * Official Top-view Grid snap / 網格捕捉 control: one toggle plus a spacing
 * field (millimetres). Invalid or non-positive spacing keeps the previous
 * valid spacing; positive values outside 10–10000 mm are clamped.
 */
export function GridSnapControl({
  enabled,
  spacingM,
  onEnabledChange,
  onSpacingChange,
  readOnly = false,
}: {
  enabled: boolean;
  spacingM: number;
  onEnabledChange: (enabled: boolean) => void;
  onSpacingChange: (spacingM: number) => void;
  readOnly?: boolean;
}) {
  const { tx } = useLocalizedText();
  const [draft, setDraft] = useState(() => gridSnapSpacingFieldMm(spacingM));

  useEffect(() => {
    setDraft(gridSnapSpacingFieldMm(spacingM));
  }, [spacingM]);

  function commit() {
    const next = parseGridSnapSpacingInputM(draft);
    if (next == null) {
      setDraft(gridSnapSpacingFieldMm(spacingM));
      return;
    }
    setDraft(gridSnapSpacingFieldMm(next));
    if (Math.abs(next - spacingM) > 1e-12) onSpacingChange(next);
  }

  return (
    <div
      className="inline-flex items-center gap-2 rounded border border-[#2a3842] bg-[rgba(15,23,29,0.92)] px-2 py-1 text-xs text-[#e8eef2]"
      data-grid-snap-control=""
      role="group"
      aria-label={tx("Grid snap / 網格捕捉")}
    >
      <label className="inline-flex items-center gap-1.5 cursor-pointer">
        <input
          type="checkbox"
          className="shrink-0"
          checked={enabled}
          disabled={readOnly}
          data-grid-snap-toggle=""
          onChange={(e) => onEnabledChange(e.target.checked)}
        />
        <span>{tx("Grid snap / 網格捕捉")}</span>
      </label>
      <label className="inline-flex items-center gap-1">
        <span className="text-[#b8c7cf]">{tx("Spacing (mm) / 間距（毫米）")}</span>
        <input
          type="text"
          inputMode="decimal"
          className="input !py-0.5 !px-1.5 !text-xs w-16"
          value={draft}
          disabled={readOnly}
          data-grid-snap-spacing=""
          title={tx(
            "Grid spacing in millimetres (10–10000 mm). Suffix m / cm / mm is accepted. / 網格間距（毫米，10–10000 毫米），可加 m／cm／mm 後綴。"
          )}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
              (e.target as HTMLInputElement).blur();
            } else if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              setDraft(gridSnapSpacingFieldMm(spacingM));
            }
          }}
        />
      </label>
    </div>
  );
}
