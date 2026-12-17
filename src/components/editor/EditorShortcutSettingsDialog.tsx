"use client";

import { useEffect, useState } from "react";
import { OfficialOverlay } from "@/components/OfficialOverlay";
import { useLocalizedText } from "@/components/AppLangProvider";
import {
  DEFAULT_EDITOR_SHORTCUTS,
  FIXED_EDITOR_SHORTCUT_ROWS,
  bindingFromKeyboardEvent,
  formatShortcutBinding,
  type EditorRemappableShortcutId,
  type EditorShortcutBinding,
  type EditorShortcutSettings,
} from "@/lib/editor-shortcut-settings";

function sameBinding(a: EditorShortcutBinding, b: EditorShortcutBinding): boolean {
  return (
    a.key.toLowerCase() === b.key.toLowerCase() &&
    !!a.ctrl === !!b.ctrl &&
    !!a.meta === !!b.meta &&
    !!a.shift === !!b.shift &&
    !!a.alt === !!b.alt
  );
}

export function EditorShortcutSettingsDialog({
  open,
  settings,
  onClose,
  onSave,
}: {
  open: boolean;
  settings: EditorShortcutSettings;
  onClose: () => void;
  onSave: (next: EditorShortcutSettings) => void;
}) {
  const { tx, lang } = useLocalizedText();
  const [draft, setDraft] = useState<EditorShortcutSettings>(settings);
  const [listening, setListening] = useState<EditorRemappableShortcutId | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setDraft(settings);
    setListening(null);
    setError(null);
  }, [open, settings]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (listening) {
          setListening(null);
          return;
        }
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, listening, onClose]);

  useEffect(() => {
    if (!open || !listening) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      const next = bindingFromKeyboardEvent(e);
      if (!next) return;
      const otherId: EditorRemappableShortcutId =
        listening === "zoomToSelection" ? "repeatLastTool" : "zoomToSelection";
      if (sameBinding(next, draft[otherId])) {
        setError(
          tx(
            "That key is already used by the other shortcut. / 該按鍵已被另一個快捷鍵使用。"
          )
        );
        setListening(null);
        return;
      }
      setError(null);
      setDraft((d) => ({ ...d, [listening]: next }));
      setListening(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, listening, draft, tx]);

  if (!open) return null;

  const rows: {
    id: EditorRemappableShortcutId;
    label: string;
  }[] = [
    {
      id: "zoomToSelection",
      label: tx("Zoom to selection / 縮放到所選物件"),
    },
    {
      id: "repeatLastTool",
      label: tx("Repeat last tool / 重複上一個工具"),
    },
  ];

  return (
    <OfficialOverlay>
      <div
        className="save-reminder-backdrop"
        role="presentation"
        onClick={onClose}
      >
        <div
          className="save-reminder-dialog max-w-lg"
          role="dialog"
          aria-modal="true"
          aria-labelledby="editor-shortcut-settings-title"
          onClick={(event) => event.stopPropagation()}
        >
          <h2 id="editor-shortcut-settings-title" className="display">
            {tx("Keyboard shortcuts / 鍵盤快捷鍵")}
          </h2>
          <p className="text-sm text-[var(--muted)] mb-3">
            {tx(
              "These two shortcuts are stored in this browser only, not in the project file. Undo, Redo, Esc, and drawing keys stay fixed. / 這兩個快捷鍵只存在此瀏覽器，不會寫入專案檔。復原、重做、Esc 與繪圖按鍵維持固定。"
            )}
          </p>
          <div className="flex flex-col gap-2 mb-4">
            {rows.map((row) => (
              <div
                key={row.id}
                className="flex items-center justify-between gap-3 text-sm border border-[#2a3842] rounded px-2 py-1.5"
              >
                <span>{row.label}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <kbd className="text-xs px-1.5 py-0.5 rounded bg-[#1a2832]">
                    {listening === row.id
                      ? tx("Press a key… / 請按鍵…")
                      : formatShortcutBinding(draft[row.id])}
                  </kbd>
                  <button
                    type="button"
                    className="btn btn-secondary !text-xs"
                    onClick={() => {
                      setError(null);
                      setListening(row.id);
                    }}
                  >
                    {tx("Change / 更改")}
                  </button>
                </div>
              </div>
            ))}
          </div>
          {error && <p className="text-xs text-[#f0a0a0] mb-2">{error}</p>}
          <p className="text-xs text-[var(--muted)] mb-1">
            {tx("Fixed shortcuts / 固定快捷鍵")}
          </p>
          <ul className="text-xs text-[var(--muted)] mb-4 space-y-1">
            {FIXED_EDITOR_SHORTCUT_ROWS.map((row) => (
              <li key={row.id} className="flex justify-between gap-3">
                <span>{lang === "zh" ? row.zh : row.en}</span>
                <span className="shrink-0">{lang === "zh" ? row.keysZh : row.keysEn}</span>
              </li>
            ))}
          </ul>
          <div className="save-reminder-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setDraft({ ...DEFAULT_EDITOR_SHORTCUTS });
                setError(null);
                setListening(null);
              }}
            >
              {tx("Reset defaults / 重設預設")}
            </button>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              {tx("Cancel / 取消")}
            </button>
            <button
              type="button"
              className="btn btn-accent"
              onClick={() => {
                onSave(draft);
                onClose();
              }}
            >
              {tx("Save / 儲存")}
            </button>
          </div>
        </div>
      </div>
    </OfficialOverlay>
  );
}
