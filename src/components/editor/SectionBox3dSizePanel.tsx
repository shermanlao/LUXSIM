"use client";

import { useLocalizedText } from "@/components/AppLangProvider";
import type { OfficialSectionBox3d } from "@luxsim/project-io";
import { mToMm, parseLengthToM } from "@luxsim/project-io";

function fieldMm(
  label: string,
  metres: number,
  onCommit: (nextM: number) => void
) {
  const mm = String(Math.round(mToMm(metres)));
  return (
    <label className="flex items-center justify-between gap-2 text-[11px] text-[var(--muted)]">
      <span>{label}</span>
      <input
        type="text"
        className="input !py-0.5 !px-1.5 !text-xs w-[5.5rem] text-right"
        defaultValue={mm}
        key={label + ":" + mm}
        onBlur={(e) => {
          const m = parseLengthToM(e.target.value);
          if (m == null || !Number.isFinite(m)) {
            e.target.value = mm;
            return;
          }
          onCommit(m);
        }}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          (e.target as HTMLInputElement).blur();
        }}
      />
    </label>
  );
}

export function SectionBox3dSizePanel({
  box,
  onChange,
  onFit,
  readOnly,
}: {
  box: OfficialSectionBox3d;
  onChange: (next: OfficialSectionBox3d) => void;
  onFit: () => void;
  readOnly?: boolean;
}) {
  const { tx } = useLocalizedText();
  const patch = (partial: Partial<OfficialSectionBox3d>) => {
    const next = { ...box, ...partial };
    if (!(next.maxX > next.minX) || !(next.maxY > next.minY) || !(next.maxZ > next.minZ)) return;
    onChange(next);
  };
  return (
    <div className="flex flex-col gap-1.5 min-w-[13rem]" data-section-box-size="">
      <p className="text-[10px] text-[var(--muted)]">
        {tx("Sizes in millimetres. Clips the 3D view only. / 尺寸以毫米輸入。只裁切 3D 視圖。")}
      </p>
      {fieldMm(tx("Min X / 最小 X"), box.minX, (minX) => patch({ minX }))}
      {fieldMm(tx("Max X / 最大 X"), box.maxX, (maxX) => patch({ maxX }))}
      {fieldMm(tx("Min Y / 最小 Y"), box.minY, (minY) => patch({ minY }))}
      {fieldMm(tx("Max Y / 最大 Y"), box.maxY, (maxY) => patch({ maxY }))}
      {fieldMm(tx("Floor Z / 底部 Z"), box.minZ, (minZ) => patch({ minZ }))}
      {fieldMm(tx("Top Z / 頂部 Z"), box.maxZ, (maxZ) => patch({ maxZ }))}
      {!readOnly && (
        <button type="button" className="btn btn-secondary !text-xs mt-1" onClick={onFit}>
          {tx("Fit to storey / 貼合樓層")}
        </button>
      )}
    </div>
  );
}
