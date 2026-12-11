"use client";

import { OfficialOverlay } from "@/components/OfficialOverlay";
import { useEffect, useRef, useState } from "react";
import { useLocalizedText } from "@/components/AppLangProvider";
import {
  FALSE_COLOR_TEMPLATE_COPY,
  deleteTemplateBodyEn,
  deleteTemplateBodyZh,
  findFalseColorScaleTemplateByName,
  normalizeFalseColorTemplateName,
  type FalseColorScaleTemplate,
} from "@/lib/false-color-scale-templates";

function useStableCallback<T extends (...args: never[]) => unknown>(fn: T): T {
  const ref = useRef(fn);
  ref.current = fn;
  return useRef((...args: Parameters<T>) => ref.current(...args)).current as T;
}

export function FalseColorScaleSaveTemplateDialog({
  open,
  templates,
  onCancel,
  onSave,
}: {
  open: boolean;
  templates: readonly FalseColorScaleTemplate[];
  onCancel: () => void;
  onSave: (name: string) => void;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const wasOpenRef = useRef(false);
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;
  const onSaveStable = useStableCallback(onSave);
  const { lang, tx } = useLocalizedText();

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (!open) return;
    if (justOpened) {
      setName("");
      setError(null);
      setComposing(false);
    }
    const focusTimer = justOpened
      ? window.setTimeout(() => inputRef.current?.focus(), 0)
      : undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onCancelRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      if (focusTimer != null) window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!open) return null;

  const trimmed = name.trim();
  const willOverwrite = Boolean(trimmed && findFalseColorScaleTemplateByName(templates, trimmed));

  function submit() {
    if (composing) return;
    const parsed = normalizeFalseColorTemplateName(name);
    if (!parsed) {
      setError(FALSE_COLOR_TEMPLATE_COPY.emptyName);
      return;
    }
    onSaveStable(parsed);
  }

  return (
    <OfficialOverlay>
    <div className="falsecolor-template-backdrop" role="presentation" onClick={() => onCancelRef.current()}>
      <div
        className="falsecolor-template-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="falsecolor-template-save-title"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="falsecolor-template-save-title" className="display">
          {lang === "zh" ? FALSE_COLOR_TEMPLATE_COPY.saveTitleZh : FALSE_COLOR_TEMPLATE_COPY.saveTitleEn}
        </h2>
        <label className="label" htmlFor="falsecolor-template-name">
          {tx(FALSE_COLOR_TEMPLATE_COPY.nameLabel)}
        </label>
        <input
          ref={inputRef}
          id="falsecolor-template-name"
          className="input"
          value={name}
          placeholder={tx(FALSE_COLOR_TEMPLATE_COPY.namePlaceholder)}
          maxLength={80}
          autoComplete="off"
          onCompositionStart={() => setComposing(true)}
          onCompositionEnd={(e) => {
            setComposing(false);
            setName(e.currentTarget.value);
            setError(null);
          }}
          onChange={(e) => {
            setName(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.keyCode === 229) return;
            if (e.key === "Enter") {
              e.preventDefault();
              submit();
            }
          }}
        />
        <p className="falsecolor-template-hint">
          {willOverwrite
            ? lang === "zh"
              ? FALSE_COLOR_TEMPLATE_COPY.overwriteNowZh
              : FALSE_COLOR_TEMPLATE_COPY.overwriteNowEn
            : lang === "zh"
              ? FALSE_COLOR_TEMPLATE_COPY.overwriteHintZh
              : FALSE_COLOR_TEMPLATE_COPY.overwriteHintEn}
        </p>
        {error ? <p className="falsecolor-template-error">{tx(error)}</p> : null}
        <div className="falsecolor-template-actions">
          <button type="button" className="btn btn-secondary" onClick={() => onCancelRef.current()}>
            {tx(FALSE_COLOR_TEMPLATE_COPY.cancel)}
          </button>
          <button type="button" className="btn" onClick={submit}>
            {tx(FALSE_COLOR_TEMPLATE_COPY.save)}
          </button>
        </div>
      </div>
    </div>
    </OfficialOverlay>
  );
}

export function FalseColorScaleDeleteTemplateDialog({
  open,
  templateName,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  templateName: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;
  const onConfirmRef = useRef(onConfirm);
  onConfirmRef.current = onConfirm;
  const { lang, tx } = useLocalizedText();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onCancelRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open) return null;

  return (
    <OfficialOverlay>
    <div className="falsecolor-template-backdrop" role="presentation" onClick={() => onCancelRef.current()}>
      <div
        className="falsecolor-template-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="falsecolor-template-delete-title"
        aria-describedby="falsecolor-template-delete-message"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="falsecolor-template-delete-title" className="display">
          {lang === "zh" ? FALSE_COLOR_TEMPLATE_COPY.deleteTitleZh : FALSE_COLOR_TEMPLATE_COPY.deleteTitleEn}
        </h2>
        <div id="falsecolor-template-delete-message">
          <p>{lang === "zh" ? deleteTemplateBodyZh(templateName) : deleteTemplateBodyEn(templateName)}</p>
        </div>
        <div className="falsecolor-template-actions">
          <button type="button" className="btn btn-secondary" onClick={() => onCancelRef.current()}>
            {tx(FALSE_COLOR_TEMPLATE_COPY.cancel)}
          </button>
          <button type="button" className="btn btn-accent" onClick={() => onConfirmRef.current()}>
            {tx(FALSE_COLOR_TEMPLATE_COPY.confirmDelete)}
          </button>
        </div>
      </div>
    </div>
    </OfficialOverlay>
  );
}
