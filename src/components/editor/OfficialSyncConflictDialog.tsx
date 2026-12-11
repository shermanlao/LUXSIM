"use client";

import { OfficialOverlay } from "@/components/OfficialOverlay";
import { useLocalizedText } from "@/components/AppLangProvider";
import { useEffect, useState } from "react";
import {
  officialIsSyncDeleted,
  officialSafeMergeOverlap,
  officialSyncOverlapSubject,
  type OfficialSyncOverlap,
  type OfficialSyncResolveChoice,
} from "@/lib/official-scene-sync";

type Props = {
  open: boolean;
  overlaps: OfficialSyncOverlap[];
  onClose: () => void;
  onResolve: (overlap: OfficialSyncOverlap, choice: OfficialSyncResolveChoice) => Promise<boolean>;
};

function officialOverlapPreview(value: unknown): string {
  if (officialIsSyncDeleted(value)) return "Deleted / 已刪除";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

/**
 * Official resolver for overlapping live-session edits. The person chooses a
 * side or, when a simple official field merge is safe, Merge. Neither side is
 * dropped without a choice.
 */
export function OfficialSyncConflictDialog({ open, overlaps, onClose, onResolve }: Props) {
  const { tx } = useLocalizedText();
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (open && overlaps.length === 0) onClose();
  }, [open, overlaps.length, onClose]);

  if (!open) return null;

  async function resolve(overlap: OfficialSyncOverlap, choice: OfficialSyncResolveChoice) {
    const key = `${overlap.collection}:${overlap.id}:${choice}`;
    setPendingKey(key);
    setError("");
    const ok = await onResolve(overlap, choice);
    setPendingKey(null);
    if (!ok) {
      setError(
        tx(
          "Could not apply that choice. Try again, or choose the other side. / 無法套用該選擇。請再試一次，或改選另一方。"
        )
      );
    }
  }

  return (
    <OfficialOverlay>
      <div className="save-reminder-backdrop cad-sync-conflict-backdrop" role="presentation" onClick={onClose}>
        <div
          className="save-reminder-dialog cad-sync-conflict-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sync-conflict-title"
          aria-describedby="sync-conflict-message"
          data-official-sync-conflict-dialog=""
          onClick={(event) => event.stopPropagation()}
        >
          <h2 id="sync-conflict-title" className="display">
            {tx("Resolve overlapping edits / 解決重疊的編輯")}
          </h2>
          <div id="sync-conflict-message">
            <p>
              {tx(
                "Two people changed the same official object. Choose this editor, the other editor, or Merge when a simple official merge is safe. Save will not pick a side for you, and neither side is discarded without a choice. / 兩人同時改了同一個官方物件。請選擇此編輯器、對方，或在可安全合併時選擇合併。儲存不會代你選擇其中一方，也不會在未選擇前丟棄任何一方。"
              )}
            </p>
          </div>
          <ul className="cad-sync-conflict-list">
            {overlaps.map((overlap) => {
              const key = `${overlap.collection}:${overlap.id}`;
              const canMerge = officialSafeMergeOverlap(overlap).ok;
              const busy = pendingKey?.startsWith(`${key}:`) ?? false;
              return (
                <li key={key} className="cad-sync-conflict-item">
                  <p className="cad-sync-conflict-item__title">{officialSyncOverlapSubject(overlap)}</p>
                  {overlap.incomingLabel ? (
                    <p className="cad-sync-conflict-item__meta">
                      {tx("Other editor / 對方")}
                      {`: ${overlap.incomingLabel}`}
                    </p>
                  ) : null}
                  <div className="cad-sync-conflict-sides">
                    <div className="cad-sync-conflict-side">
                      <p className="cad-sync-conflict-side__label">{tx("This editor / 此編輯器")}</p>
                      <pre>{officialOverlapPreview(overlap.current)}</pre>
                    </div>
                    <div className="cad-sync-conflict-side">
                      <p className="cad-sync-conflict-side__label">{tx("Other editor / 對方")}</p>
                      <pre>{officialOverlapPreview(overlap.incoming)}</pre>
                    </div>
                  </div>
                  <div className="cad-sync-conflict-actions">
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={busy}
                      onClick={() => void resolve(overlap, "current")}
                    >
                      {tx("Use this editor / 使用此編輯器")}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={busy}
                      onClick={() => void resolve(overlap, "incoming")}
                    >
                      {tx("Use the other editor / 使用對方")}
                    </button>
                    <button
                      type="button"
                      className="btn btn-accent"
                      disabled={busy || !canMerge}
                      title={
                        canMerge
                          ? undefined
                          : tx(
                              "This overlap cannot be merged automatically. Choose a side. / 此重疊無法自動合併，請選擇其中一方。"
                            )
                      }
                      onClick={() => void resolve(overlap, "merge")}
                    >
                      {tx("Merge / 合併")}
                    </button>
                  </div>
                  {!canMerge ? (
                    <p className="cad-sync-conflict-item__hint">
                      {tx(
                        "This overlap cannot be merged automatically. Choose a side. / 此重疊無法自動合併，請選擇其中一方。"
                      )}
                    </p>
                  ) : (
                    <p className="cad-sync-conflict-item__hint">
                      {tx(
                        "Merge keeps fields that only one person changed, and does not invent a value where both changed the same field. / 合併會保留只有一方改過的欄位；若雙方改了同一欄位，則不會自動編造數值。"
                      )}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          {error ? (
            <p className="cad-sync-conflict-error" role="status">
              {error}
            </p>
          ) : null}
          <div className="save-reminder-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={Boolean(pendingKey)}>
              {tx("Close / 關閉")}
            </button>
          </div>
        </div>
      </div>
    </OfficialOverlay>
  );
}
