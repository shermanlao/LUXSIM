"use client";

import { useLocalizedText } from "@/components/AppLangProvider";
import type { OfficialSyncOverlap } from "@/lib/official-scene-sync";

export function OfficialSyncOverlapNotice({ overlaps }: { overlaps: OfficialSyncOverlap[] }) {
  const { tx } = useLocalizedText();
  if (overlaps.length === 0) return null;
  return (
    <div className="cad-sync-overlap" role="status">
      <p className="cad-sync-overlap__title">{tx("Overlapping edits / 重疊的編輯")}</p>
      <p className="cad-sync-overlap__body">
        {tx(
          "Two people changed the same official object. Both versions are kept, and neither has been discarded. Official save and conflict rules will follow; this is not yet resolved. / 兩人同時改了同一個官方物件。兩個版本都已保留，沒有丟棄任何一方。正式的儲存與衝突規則稍後會提供；目前尚未解決。"
        )}
      </p>
    </div>
  );
}
