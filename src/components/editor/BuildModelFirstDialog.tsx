"use client";

import { OfficialOverlay } from "@/components/OfficialOverlay";
import { useEffect } from "react";
import { useAppLang } from "@/components/AppLangProvider";
import {
  BUILD_MODEL_FIRST_BODY_EN,
  BUILD_MODEL_FIRST_BODY_ZH,
  BUILD_MODEL_FIRST_OK_LABEL,
  BUILD_MODEL_FIRST_TITLE_EN,
  BUILD_MODEL_FIRST_TITLE_ZH,
} from "@/lib/official-needs-build-before-3d";

type Props = {
  open: boolean;
  onDismiss: () => void;
};

/** Explains that 3D needs a storey contour or at least one room; does not switch the view. */
export function BuildModelFirstDialog({ open, onDismiss }: Props) {
  const { lang } = useAppLang();
  const title = lang === "zh" ? BUILD_MODEL_FIRST_TITLE_ZH : BUILD_MODEL_FIRST_TITLE_EN;
  const body = lang === "zh" ? BUILD_MODEL_FIRST_BODY_ZH : BUILD_MODEL_FIRST_BODY_EN;
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onDismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onDismiss]);

  if (!open) return null;

  return (
    <OfficialOverlay>
    <div className="build-model-first-backdrop" role="presentation" onClick={onDismiss}>
      <div
        className="build-model-first-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="build-model-first-title"
        aria-describedby="build-model-first-message"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="build-model-first-title" className="display">
          {title}
        </h2>
                <div id="build-model-first-message">
          <p>{body}</p>
        </div>
        <div className="build-model-first-actions">
          <button type="button" className="btn btn-accent" onClick={onDismiss}>
            {lang === "zh" ? "確定" : BUILD_MODEL_FIRST_OK_LABEL}
          </button>
        </div>
      </div>
    </div>
    </OfficialOverlay>
  );
}
