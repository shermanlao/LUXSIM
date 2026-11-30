"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * Mount official wait dialogs and modal chrome on document.body so they
 * stay in the viewport stacking context (z-index 200–210) and cannot be
 * covered or clipped by the editor plan, canvas, header, or other chrome.
 */
export function OfficialOverlay({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setTarget(document.body);
  }, []);
  if (!target) return <>{children}</>;
  return createPortal(children, target);
}
