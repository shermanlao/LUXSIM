"use client";

import { useLocalizedText } from "@/components/AppLangProvider";
import type { OfficialSyncOverlap } from "@/lib/official-scene-sync";

export function OfficialSyncOverlapNotice({
  overlaps,
  onReview,
}: {
  overlaps: OfficialSyncOverlap[];
  onReview: () => void;
}) {
  const { tx } = useLocalizedText();
  if (overlaps.length === 0) return null;
  const count = overlaps.length;
  return (
    <div className="cad-sync-overlap" role="status">
      <p className="cad-sync-overlap__title">{tx("Overlapping edits / 重疊的編輯")}</p>
      <p className="cad-sync-overlap__body">
        {tx(
          "Two people changed the same official object. Both versions are kept, and neither has been discarded. Resolve them before saving — Save will not pick a side for you. / 兩人同時改了同一個官方物件。兩個版本都已保留，沒有丟棄任何一方。請先解決再儲存——儲存不會代你選擇其中一方。"
        )}
        {count > 1 ? ` (${count})` : ""}
      </p>
      <div className="cad-sync-overlap__actions">
        <button type="button" className="btn btn-secondary !text-xs" onClick={onReview}>
          {tx("Review overlapping edits / 檢視重疊的編輯")}
        </button>
      </div>
    </div>
  );
}
