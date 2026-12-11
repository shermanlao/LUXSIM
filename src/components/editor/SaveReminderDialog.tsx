"use client";

import { OfficialOverlay } from "@/components/OfficialOverlay";
import { useEffect } from "react";
import { useAppLang } from "@/components/AppLangProvider";
import {
  SAVE_REMINDER_BODY_EN,
  SAVE_REMINDER_BODY_ZH,
  SAVE_REMINDER_LATER_LABEL,
  SAVE_REMINDER_SAVE_LABEL,
  SAVE_REMINDER_TITLE_EN,
  SAVE_REMINDER_TITLE_ZH,
} from "@/lib/save-reminder";

type Props = {
  open: boolean;
  saving?: boolean;
  onSave: () => void;
  onLater: () => void;
};

/** Dismissible reminder to save unsaved persistable edits after the account interval. */
export function SaveReminderDialog({ open, saving = false, onSave, onLater }: Props) {
  const { lang } = useAppLang();
  const title = lang === "zh" ? SAVE_REMINDER_TITLE_ZH : SAVE_REMINDER_TITLE_EN;
  const body = lang === "zh" ? SAVE_REMINDER_BODY_ZH : SAVE_REMINDER_BODY_EN;
  const laterLabel = lang === "zh" ? "稍後" : SAVE_REMINDER_LATER_LABEL;
  const saveLabel = lang === "zh" ? "儲存" : SAVE_REMINDER_SAVE_LABEL;
  const savingLabel = lang === "zh" ? "正在儲存…" : "Saving…";
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onLater();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onLater]);

  if (!open) return null;

  return (
    <OfficialOverlay>
    <div className="save-reminder-backdrop" role="presentation" onClick={onLater}>
      <div
        className="save-reminder-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="save-reminder-title"
        aria-describedby="save-reminder-message"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="save-reminder-title" className="display">
          {title}
        </h2>
                <div id="save-reminder-message">
          <p>{body}</p>
        </div>
        <div className="save-reminder-actions">
          <button type="button" className="btn btn-secondary" onClick={onLater} disabled={saving}>
            {laterLabel}
          </button>
          <button type="button" className="btn btn-accent" onClick={onSave} disabled={saving}>
            {saving ? savingLabel : saveLabel}
          </button>
        </div>
      </div>
    </div>
    </OfficialOverlay>
  );
}
