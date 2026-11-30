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

/**
 * Portal for official floating tips and menus. Used only after a client
 * click (the layer is not rendered during SSR), so it can attach to
 * document.body on the first paint and avoid a clipped in-place flash.
 */
export function OfficialFloating({ children }: { children: ReactNode }) {
  const [target] = useState<HTMLElement | null>(() =>
    typeof document !== "undefined" ? document.body : null,
  );
  if (!target) return null;
  return createPortal(children, target);
}
