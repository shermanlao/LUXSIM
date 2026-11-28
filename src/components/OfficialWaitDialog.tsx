"use client";

import type { OfficialWaitCopy } from "@/lib/official-wait-dialog";
import { useAppLang } from "@/components/AppLangProvider";

export type { OfficialWaitCopy };

/**
 * Official wait-state dialog. Reused by project open and any other slow work.
 * Not closed by a backdrop click, Esc, or a close button, and has no cancel action.
 * Shows only the selected app language.
 */
export function OfficialWaitDialog({
  titleEn,
  titleZh,
  titleId = "official-wait-title",
  messageId = "official-wait-message",
}: OfficialWaitCopy & { titleId?: string; messageId?: string }) {
  const { lang } = useAppLang();
  void messageId;
  const title = lang === "zh" ? titleZh : titleEn;

  return (
    <div className="official-wait-backdrop" role="presentation">
      <div
        className="official-wait-dialog"
        role="dialog"
        aria-modal="true"
        aria-busy="true"
        aria-labelledby={titleId}
      >
        <div className="official-wait-spinner" aria-hidden="true" />
        <h2 id={titleId} className="display">
          {title}
        </h2>
      </div>
    </div>
  );
}
