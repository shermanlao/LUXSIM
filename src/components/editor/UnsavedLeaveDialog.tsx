"use client";

import { OfficialOverlay } from "@/components/OfficialOverlay";
import { useEffect } from "react";
import { useAppLang } from "@/components/AppLangProvider";
import {
  SAVE_REMINDER_BODY_EN,
  SAVE_REMINDER_BODY_ZH,
  SAVE_REMINDER_SAVE_LABEL,
  SAVE_REMINDER_TITLE_EN,
  SAVE_REMINDER_TITLE_ZH,
} from "@/lib/save-reminder";
import {
  LAST_EDITOR_LIVE_LEAVE_EN,
  LAST_EDITOR_LIVE_LEAVE_ZH,
  SAVE_LEAVE_LEAVE_LABEL_EN,
  SAVE_LEAVE_LEAVE_LABEL_ZH,
  SAVE_LEAVE_STAY_LABEL_EN,
  SAVE_LEAVE_STAY_LABEL_ZH,
} from "@/lib/unsaved-leave";

type Props = {
  open: boolean;
  saving?: boolean;
  lastEditorLiveUnsaved?: boolean;
  onStay: () => void;
  onLeave: () => void;
  onSave: () => void;
};

/**
 * Official leave warning for in-app navigation away from a dirty editor.
 * Stay is the safe default (Esc / backdrop). Does not autosave.
 */
export function UnsavedLeaveDialog({
  open,
  saving = false,
  lastEditorLiveUnsaved = false,
  onStay,
  onLeave,
  onSave,
}: Props) {
  const { lang } = useAppLang();
  const title = lang === "zh" ? SAVE_REMINDER_TITLE_ZH : SAVE_REMINDER_TITLE_EN;
  const body = lang === "zh" ? SAVE_REMINDER_BODY_ZH : SAVE_REMINDER_BODY_EN;
  const lastEditorBody = lang === "zh" ? LAST_EDITOR_LIVE_LEAVE_ZH : LAST_EDITOR_LIVE_LEAVE_EN;
  const stayLabel = lang === "zh" ? SAVE_LEAVE_STAY_LABEL_ZH : SAVE_LEAVE_STAY_LABEL_EN;
  const leaveLabel = lang === "zh" ? SAVE_LEAVE_LEAVE_LABEL_ZH : SAVE_LEAVE_LEAVE_LABEL_EN;
  const saveLabel = lang === "zh" ? "儲存" : SAVE_REMINDER_SAVE_LABEL;
  const savingLabel = lang === "zh" ? "正在儲存…" : "Saving…";

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onStay();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onStay]);

  if (!open) return null;

  return (
    <OfficialOverlay>
      <div className="save-reminder-backdrop" role="presentation" onClick={onStay}>
        <div
          className="save-reminder-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="unsaved-leave-title"
          aria-describedby="unsaved-leave-message"
          data-unsaved-leave-dialog=""
          onClick={(event) => event.stopPropagation()}
        >
          <h2 id="unsaved-leave-title" className="display">
            {title}
          </h2>
          <div id="unsaved-leave-message">
            <p>{body}</p>
            {lastEditorLiveUnsaved ? <p data-last-editor-live-leave="">{lastEditorBody}</p> : null}
          </div>
          <div className="save-reminder-actions">
            <button type="button" className="btn btn-secondary" onClick={onLeave} disabled={saving}>
              {leaveLabel}
            </button>
            <button type="button" className="btn btn-secondary" onClick={onStay} disabled={saving}>
              {stayLabel}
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
