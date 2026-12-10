"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useLocalizedText } from "@/components/AppLangProvider";
import { OfficialFloating } from "@/components/OfficialOverlay";
import { useOfficialFloatingPlacement } from "@/components/useOfficialFloatingPlacement";
import {
  OFFICIAL_FLOATING_GAP_PX,
  OFFICIAL_ACCOUNT_POPOVER_WIDTH_PX,
} from "@/lib/official-floating-box";

export type EditorViewPopoverKind = "display" | "snap" | null;

/**
 * Compact Display / Snap triggers for the Top-left viewbar. Popovers portal
 * above the plan (official stacking) and only one may be open at a time.
 * Snap never auto-opens while drawing — the dashed "畫圖中" cue is visual only.
 */
export function EditorDisplaySnapButtons({
  showDisplay,
  showSnap,
  snapDraftActive,
  displayContent,
  snapContent,
  open,
  onOpenChange,
}: {
  showDisplay: boolean;
  showSnap: boolean;
  /** Drawing draft tool active: Snap button may look dashed and show 畫圖中. */
  snapDraftActive: boolean;
  displayContent: ReactNode;
  snapContent: ReactNode;
  open: EditorViewPopoverKind;
  onOpenChange: (next: EditorViewPopoverKind) => void;
}) {
  const { tx } = useLocalizedText();
  if (!showDisplay && !showSnap) return null;

  return (
    <div
      className="editor-viewbar__pop-triggers"
      role="group"
      aria-label={tx("Display and snap / 顯示與捕捉")}
      data-editor-display-snap=""
    >
      {showDisplay && (
        <ViewbarPopoverTrigger
          kind="display"
          label={tx("Display / 顯示")}
          open={open === "display"}
          onOpenChange={(next) => onOpenChange(next ? "display" : null)}
          dataAttr="data-editor-display-trigger"
        >
          {displayContent}
        </ViewbarPopoverTrigger>
      )}
      {showSnap && (
        <ViewbarPopoverTrigger
          kind="snap"
          label={
            snapDraftActive
              ? tx("Snap · drawing / 捕捉 · 畫圖中")
              : tx("Snap / 捕捉")
          }
          open={open === "snap"}
          onOpenChange={(next) => onOpenChange(next ? "snap" : null)}
          dataAttr="data-editor-snap-trigger"
          draftCue={snapDraftActive}
        >
          {snapContent}
        </ViewbarPopoverTrigger>
      )}
    </div>
  );
}

function ViewbarPopoverTrigger({
  kind,
  label,
  open,
  onOpenChange,
  dataAttr,
  draftCue = false,
  children,
}: {
  kind: "display" | "snap";
  label: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dataAttr: string;
  draftCue?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const getAnchor = useCallback(() => buttonRef.current, []);
  const close = useCallback(() => onOpenChange(false), [onOpenChange]);
  const placement = useOfficialFloatingPlacement(open, getAnchor, popoverRef, {
    gap: OFFICIAL_FLOATING_GAP_PX,
    fallbackWidth: OFFICIAL_ACCOUNT_POPOVER_WIDTH_PX,
    onAnchorHidden: close,
  });

  useEffect(() => {
    if (!open) return;
    const onDoc = (event: MouseEvent) => {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
      onOpenChange(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onOpenChange(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onOpenChange]);

  const attrs = { [dataAttr]: "" };

  return (
    <span className="relative inline-flex">
      <button
        ref={buttonRef}
        type="button"
        className={`btn !py-1.5 !px-3 !text-xs editor-viewbar__pop-btn ${
          open
            ? "btn-accent !text-[#f5f7f8] !border-[#c45c26]"
            : "!bg-[#162630]/90 !text-[#e8eef2] !border-[#4a6270] hover:!bg-[#1f3542]"
        }${draftCue ? " is-draft-cue" : ""}`}
        aria-expanded={open}
        aria-controls={id}
        aria-haspopup="dialog"
        data-popover-kind={kind}
        {...attrs}
        onClick={() => onOpenChange(!open)}
      >
        {label}
      </button>
      {open && (
        <OfficialFloating>
          <div
            ref={popoverRef}
            id={id}
            role="dialog"
            className="editor-view-popover"
            aria-label={label}
            data-editor-view-popover={kind}
            style={{
              top: placement?.top ?? 0,
              left: placement?.left ?? 0,
              maxHeight: placement?.maxHeight,
              visibility: placement ? "visible" : "hidden",
            }}
          >
            {children}
          </div>
        </OfficialFloating>
      )}
    </span>
  );
}
