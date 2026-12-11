"use client";

import { OfficialOverlay } from "@/components/OfficialOverlay";
import type { OfficialWaitCopy } from "@/lib/official-wait-dialog";
import { clampOfficialWaitPercent } from "@/lib/official-wait-dialog";
import { useAppLang } from "@/components/AppLangProvider";

export type { OfficialWaitCopy };

/**
 * Official wait-state dialog. Reused by project open and any other slow work.
 * Not closed by a backdrop click, Esc, or a close button, and has no cancel action.
 * Shows only the selected app language. Optional real progress (stage + percent)
 * is used by long exports; other callers stay as title + spinner.
 */
export function OfficialWaitDialog({
  titleEn,
  titleZh,
  progress,
  titleId = "official-wait-title",
  messageId = "official-wait-message",
}: OfficialWaitCopy & { titleId?: string; messageId?: string }) {
  const { lang } = useAppLang();
  const title = lang === "zh" ? titleZh : titleEn;
  const stage = progress ? (lang === "zh" ? progress.stageZh : progress.stageEn) : "";
  const percent = progress ? clampOfficialWaitPercent(progress.percent) : null;
  const showProgress = percent != null;

  return (
    <OfficialOverlay>
    <div className="official-wait-backdrop" role="presentation">
      <div
        className={`official-wait-dialog${showProgress ? " official-wait-dialog--progress" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-busy="true"
        aria-labelledby={titleId}
        aria-describedby={showProgress ? messageId : undefined}
      >
        <div className="official-wait-spinner" aria-hidden="true" />
        <h2 id={titleId} className="display">
          {title}
        </h2>
        {showProgress && (
          <>
            <p id={messageId} className="official-wait-stage">
              {stage}
            </p>
            <div
              className="official-wait-progress"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              aria-valuetext={`${percent}%${stage ? ` — ${stage}` : ""}`}
            >
              <div className="official-wait-progress__bar" style={{ width: `${percent}%` }} />
            </div>
            <p className="official-wait-percent">{percent}%</p>
          </>
        )}
      </div>
    </div>
    </OfficialOverlay>
  );
}
