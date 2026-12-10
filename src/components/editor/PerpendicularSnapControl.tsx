"use client";

import { useLocalizedText } from "@/components/AppLangProvider";

/**
 * Official Top-view Perpendicular snap / 垂直捕捉 checkbox, shown in the
 * Snap / 捕捉 popover under Polar tracking. Off by default.
 */
export function PerpendicularSnapControl({
  enabled,
  onEnabledChange,
  readOnly = false,
}: {
  enabled: boolean;
  onEnabledChange: (enabled: boolean) => void;
  readOnly?: boolean;
}) {
  const { tx } = useLocalizedText();
  return (
    <div
      className="inline-flex items-center gap-2 rounded border border-[#2a3842] bg-[rgba(15,23,29,0.92)] px-2 py-1 text-xs text-[#e8eef2]"
      data-perpendicular-snap-control=""
      role="group"
      aria-label={tx("Perpendicular snap / 垂直捕捉")}
    >
      <label
        className="inline-flex items-center gap-1.5 cursor-pointer"
        title={tx(
          "While drawing a draft, lock the next point to the foot of the perpendicular from the previous draft point onto a DXF/DWG underlay segment within 8 CSS pixels. / 畫草稿時，若游標在 8 個 CSS 像素內接近由上一個草稿點向 DXF/DWG 底圖線段所作垂線的垂足，下一點會鎖定在該垂足。"
        )}
      >
        <input
          type="checkbox"
          className="shrink-0"
          checked={enabled}
          disabled={readOnly}
          data-perpendicular-snap-toggle=""
          onChange={(e) => onEnabledChange(e.target.checked)}
        />
        <span>{tx("Perpendicular snap / 垂直捕捉")}</span>
      </label>
    </div>
  );
}
