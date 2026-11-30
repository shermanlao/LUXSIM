"use client";

import { OfficialOverlay } from "@/components/OfficialOverlay";
import { useEffect } from "react";
import { useLocalizedText } from "@/components/AppLangProvider";
import type { PendingPhotometryFile } from "@/lib/library-photometry-upload";

type Props = {
  open: boolean;
  items: PendingPhotometryFile[];
  onChangeName: (index: number, displayName: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
};

/** Cancellable display-name prompt shown after IES, LDT, or GLDF files are chosen or dropped. */
export function LibraryImportNameDialog({
  open,
  items,
  onChangeName,
  onCancel,
  onConfirm,
}: Props) {
  const { tx } = useLocalizedText();
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel]);

  if (!open || items.length === 0) return null;

  const multi = items.length > 1;
  const titleId = "library-import-name-title";
  const messageId = "library-import-name-message";

  return (
    <OfficialOverlay>
    <div className="library-import-backdrop" role="presentation" onClick={onCancel}>
      <div
        className="library-import-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={messageId}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id={titleId} className="display">
          {multi ? tx("Display names / 顯示名稱") : tx("Display name / 顯示名稱")}
        </h2>
        <p id={messageId}>
          {multi
            ? tx("Optionally name each IES, LDT, or GLDF file. Leave a field empty to use the product name, photometry description, catalog number, or file name. / 可為每個 IES、LDT 或 GLDF 檔命名。欄位留空則使用產品名稱、配光說明、型號或檔名。")
            : tx("Optionally name this luminaire. Leave the field empty to use the photometry description, catalog number, or file name. / 可為此燈具命名。欄位留空則使用配光說明、型號或檔名。")}
        </p>
        <div className="library-import-list">
          {items.map((item, index) => (
            <div key={`${item.fileName}-${index}`}>
              <p className="library-import-filename">{item.fileName}</p>
              <label className="label" htmlFor={`library-import-name-${index}`}>
                {tx("Display name (optional) / 顯示名稱（選填）")}
              </label>
              <input
                className="input"
                id={`library-import-name-${index}`}
                value={item.displayName}
                onChange={(event) => onChangeName(index, event.target.value)}
                placeholder={tx("Office downlight 30W / 辦公室筒燈 30W")}
                autoFocus={index === 0}
              />
            </div>
          ))}
        </div>
        <div className="library-import-actions">
          <button type="button" className="btn btn-secondary" onClick={onCancel}>
            {tx("Cancel / 取消")}
          </button>
          <button type="button" className="btn" onClick={onConfirm}>
            {tx("Import / 匯入")}
          </button>
        </div>
      </div>
    </div>
    </OfficialOverlay>
  );
}
