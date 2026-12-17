"use client";

import { useLocalizedText } from "@/components/AppLangProvider";
import {
  OFFICIAL_OBJECT_VISIBILITY_CATEGORIES,
  officialHiddenObjectCategoryCount,
  type OfficialObjectVisibility,
  type OfficialObjectVisibilityCategory,
} from "@/lib/official-object-visibility";

/**
 * Display popover section: show or hide object categories in the views.
 * Display-only; the choices are stored with the project.
 */
export function ObjectVisibilityToggles({
  visibility,
  onChange,
  onShowAll,
}: {
  visibility: OfficialObjectVisibility;
  onChange: (category: OfficialObjectVisibilityCategory, show: boolean) => void;
  onShowAll: () => void;
}) {
  const { tx } = useLocalizedText();
  const hidden = officialHiddenObjectCategoryCount(visibility);
  return (
    <div
      className="mt-2 flex flex-col gap-1 border-t border-[#2a3842] pt-2"
      data-object-visibility=""
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-[#e8eef2]">
          {tx("Show / hide objects / 顯示／隱藏物件")}
        </span>
        {hidden > 0 && (
          <button
            type="button"
            className="btn btn-secondary !py-0.5 !px-2 !text-[11px]"
            data-object-visibility-show-all=""
            onClick={onShowAll}
          >
            {tx("Show all / 全部顯示")}
          </button>
        )}
      </div>
      {OFFICIAL_OBJECT_VISIBILITY_CATEGORIES.map((c) => (
        <label
          key={c.key}
          className="flex cursor-pointer items-center gap-2 text-xs text-[#e8eef2]"
        >
          <input
            type="checkbox"
            checked={visibility[c.key]}
            data-object-visibility-category={c.key}
            onChange={(e) => onChange(c.key, e.target.checked)}
          />
          <span>{tx(c.label)}</span>
        </label>
      ))}
      <p className="text-[10px] leading-snug text-[#c5d0d6]">
        {tx(
          "Display only: hidden objects stay in the project and are still calculated, listed, and exported. While a tool that places one of these objects is active, that category is shown. / 只影響顯示：隱藏的物件仍保留在專案中，仍會計算、列出及匯出。使用放置這類物件的工具時，該類別會暫時顯示。"
        )}
      </p>
    </div>
  );
}
