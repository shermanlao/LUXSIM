"use client";

import { useEffect, useState } from "react";
import { useLocalizedText } from "@/components/AppLangProvider";
import {
  parsePolarTrackingIncrementInputDeg,
  polarTrackingIncrementFieldDeg,
} from "@/lib/official-top-polar-tracking";

/**
 * Official Top-view Polar tracking / 極座標追蹤 control: one toggle plus an
 * increment field (degrees). Invalid or non-positive input keeps the previous
 * valid increment; positive values outside 1°–90° are clamped.
 */
export function PolarTrackingControl({
  enabled,
  incrementDeg,
  onEnabledChange,
  onIncrementChange,
  readOnly = false,
}: {
  enabled: boolean;
  incrementDeg: number;
  onEnabledChange: (enabled: boolean) => void;
  onIncrementChange: (incrementDeg: number) => void;
  readOnly?: boolean;
}) {
  const { tx } = useLocalizedText();
  const [draft, setDraft] = useState(() => polarTrackingIncrementFieldDeg(incrementDeg));

  useEffect(() => {
    setDraft(polarTrackingIncrementFieldDeg(incrementDeg));
  }, [incrementDeg]);

  function commit() {
    const next = parsePolarTrackingIncrementInputDeg(draft);
    if (next == null) {
      setDraft(polarTrackingIncrementFieldDeg(incrementDeg));
      return;
    }
    setDraft(polarTrackingIncrementFieldDeg(next));
    if (Math.abs(next - incrementDeg) > 1e-12) onIncrementChange(next);
  }

  return (
    <div
      className="inline-flex items-center gap-2 rounded border border-[#2a3842] bg-[rgba(15,23,29,0.92)] px-2 py-1 text-xs text-[#e8eef2]"
      data-polar-tracking-control=""
      role="group"
      aria-label={tx("Polar tracking / 極座標追蹤")}
    >
      <label className="inline-flex items-center gap-1.5 cursor-pointer">
        <input
          type="checkbox"
          className="shrink-0"
          checked={enabled}
          disabled={readOnly}
          data-polar-tracking-toggle=""
          onChange={(e) => onEnabledChange(e.target.checked)}
        />
        <span>{tx("Polar tracking / 極座標追蹤")}</span>
      </label>
      <label className="inline-flex items-center gap-1">
        <span className="text-[#b8c7cf]">{tx("Increment (°) / 增量（°）")}</span>
        <input
          type="text"
          inputMode="decimal"
          className="input !py-0.5 !px-1.5 !text-xs w-14"
          value={draft}
          disabled={readOnly}
          data-polar-tracking-increment=""
          title={tx(
            "Polar tracking angle increment in degrees (1–90°). / 極座標追蹤角度增量（度，1–90°）。"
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
              setDraft(polarTrackingIncrementFieldDeg(incrementDeg));
            }
          }}
        />
      </label>
    </div>
  );
}
