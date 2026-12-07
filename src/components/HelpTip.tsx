"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { OfficialFloating } from "@/components/OfficialOverlay";
import { useOfficialFloatingPlacement } from "@/components/useOfficialFloatingPlacement";
import { useAppLang } from "@/components/AppLangProvider";
import {
  OFFICIAL_FLOATING_GAP_PX,
  OFFICIAL_HELP_TIP_WIDTH_PX,
} from "@/lib/official-floating-box";
import {
  resolveOfficialTip,
  type OfficialTipCopy,
  type OfficialTipOverride,
} from "@/lib/ui-tips";

export function HelpTip({ helpKey }: { helpKey: string }) {
  const id = useId();
  const { lang } = useAppLang();
  const [open, setOpen] = useState(false);
  const [override, setOverride] = useState<OfficialTipOverride | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const tip: OfficialTipCopy | null = resolveOfficialTip(helpKey, lang, override);
  const getAnchor = useCallback(() => buttonRef.current, []);
  const close = useCallback(() => setOpen(false), []);
  const placement = useOfficialFloatingPlacement(open, getAnchor, tipRef, {
    gap: OFFICIAL_FLOATING_GAP_PX,
    fallbackWidth: OFFICIAL_HELP_TIP_WIDTH_PX,
    onAnchorHidden: close,
  });

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/tips/${encodeURIComponent(helpKey)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data?.helpKey) return;
        setOverride({
          title: String(data.title ?? ""),
          body: String(data.body ?? ""),
          titleZh: typeof data.titleZh === "string" ? data.titleZh : undefined,
          bodyZh: typeof data.bodyZh === "string" ? data.bodyZh : undefined,
        });
      })
      .catch(() => {
        /* keep seed fallback */
      });
    return () => {
      cancelled = true;
    };
  }, [helpKey]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (event: MouseEvent) => {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target) || tipRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!tip) return null;

  return (
    <span className="inline-flex shrink-0">
      <button
        ref={buttonRef}
        type="button"
        className="btn btn-secondary !px-2 !py-1 !text-xs"
        aria-expanded={open}
        aria-controls={id}
        title={tip.title}
        onClick={() => setOpen((v) => !v)}
      >
        ?
      </button>
      {open && (
        <OfficialFloating>
          <div
            ref={tipRef}
            id={id}
            role="tooltip"
            className="official-help-tip panel p-2 text-xs shadow-none"
            style={{
              top: placement ? `${placement.top}px` : 0,
              left: placement ? `${placement.left}px` : 0,
              right: "auto",
              maxHeight: placement?.maxHeight,
              visibility: placement ? "visible" : "hidden",
            }}
          >
            <p className="font-semibold mb-1">{tip.title}</p>
            <p className="text-[var(--muted)] leading-snug">{tip.body}</p>
          </div>
        </OfficialFloating>
      )}
    </span>
  );
}
