"use client";

import { useLocalizedText } from "@/components/AppLangProvider";
import { HelpTip } from "@/components/HelpTip";

function overlayButtonClass(on: boolean, enabled: boolean) {
  return `!py-1.5 !px-3 !text-xs btn ${
    on
      ? "btn-accent !text-[#f5f7f8] !border-[#c45c26]"
      : "!bg-[#162630]/90 !text-[#e8eef2] !border-[#4a6270] hover:!bg-[#1f3542]"
  } ${!enabled ? "opacity-50 cursor-not-allowed" : ""}`;
}

export function PlanIsoluxToggle({
  showFixtures,
  onShowFixturesChange,
  showFalseColor,
  onShowFalseColorChange,
  showIsolines,
  onShowIsolinesChange,
  showValueLabels,
  onShowValueLabelsChange,
  enabled,
  reason,
  className = "",
}: {
  showFixtures: boolean;
  onShowFixturesChange: (show: boolean) => void;
  showFalseColor: boolean;
  onShowFalseColorChange: (show: boolean) => void;
  showIsolines: boolean;
  onShowIsolinesChange: (show: boolean) => void;
  showValueLabels: boolean;
  onShowValueLabelsChange: (show: boolean) => void;
  enabled: boolean;
  reason: string | null;
  className?: string;
}) {
  const { tx } = useLocalizedText();
  const btn = (on: boolean, label: string, onToggle: (next: boolean) => void) => (
    <button
      type="button"
      className={overlayButtonClass(on, enabled)}
      aria-pressed={on}
      disabled={!enabled}
      onClick={() => enabled && onToggle(!on)}
    >
      {label}
    </button>
  );

  return (
    <div className={`flex flex-col gap-1 ${className}`} data-plan-isolux-toggle="">
      <div className="inline-flex items-center gap-1" role="group" aria-label={tx("Plan results display / 平面結果顯示")}>
        <button
          type="button"
          className={overlayButtonClass(showFixtures, true)}
          aria-pressed={showFixtures}
          data-plan-show-fixtures=""
          onClick={() => onShowFixturesChange(!showFixtures)}
        >
          {tx("Fixtures / 燈具")}
        </button>
        {btn(showFalseColor, tx("False colour / 偽彩"), onShowFalseColorChange)}
        {btn(showIsolines, tx("Isolines / 等照度線"), onShowIsolinesChange)}
        {btn(showValueLabels, tx("Value labels / 數值標籤"), onShowValueLabelsChange)}
        <HelpTip helpKey="view.planIsolux" />
      </div>
      {reason && (
        <p className="text-[10px] text-[#c5d0d6] max-w-[22rem] leading-snug" data-plan-isolux-reason="">
          {tx(reason)}
        </p>
      )}
    </div>
  );
}
