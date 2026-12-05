"use client";

import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import {
  officialAnchorIntersectsViewport,
  officialPlaceFloatingBox,
  officialRectFromDom,
  officialViewportSize,
  type OfficialFloatingPlacement,
} from "@/lib/official-floating-box";

/**
 * Keep a portaled official popover lined up with its anchor, including when
 * a docked rail or the window scrolls or resizes. Closes via onAnchorHidden
 * when the anchor has scrolled fully out of the viewport.
 */
export function useOfficialFloatingPlacement(
  open: boolean,
  getAnchor: () => HTMLElement | null,
  boxRef: RefObject<HTMLElement | null>,
  options?: {
    gap?: number;
    margin?: number;
    fallbackWidth?: number;
    fallbackHeight?: number;
    onAnchorHidden?: () => void;
  },
): OfficialFloatingPlacement | null {
  const [placement, setPlacement] = useState<OfficialFloatingPlacement | null>(null);
  const getAnchorRef = useRef(getAnchor);
  getAnchorRef.current = getAnchor;
  const onHiddenRef = useRef(options?.onAnchorHidden);
  onHiddenRef.current = options?.onAnchorHidden;
  const gap = options?.gap;
  const margin = options?.margin;
  const fallbackWidth = options?.fallbackWidth ?? 0;
  const fallbackHeight = options?.fallbackHeight ?? 0;

  useLayoutEffect(() => {
    if (!open) {
      setPlacement(null);
      return;
    }

    const update = () => {
      const anchor = getAnchorRef.current();
      if (!anchor) return;
      const rect = officialRectFromDom(anchor.getBoundingClientRect());
      const viewport = officialViewportSize();
      if (!officialAnchorIntersectsViewport(rect, viewport)) {
        onHiddenRef.current?.();
        return;
      }
      const boxEl = boxRef.current;
      // Prefer scrollHeight so a max-height clamp does not hide the true content
      // size when deciding below vs above and the remaining-space maxHeight.
      const measuredHeight = boxEl
        ? Math.max(boxEl.offsetHeight, boxEl.scrollHeight)
        : 0;
      const size = {
        width: boxEl?.offsetWidth || fallbackWidth,
        height: measuredHeight || fallbackHeight,
      };
      setPlacement(officialPlaceFloatingBox(rect, size, viewport, { gap, margin }));
    };

    update();
    window.addEventListener("resize", update);
    document.addEventListener("scroll", update, true);
    const boxEl = boxRef.current;
    const observer = boxEl && typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    if (boxEl && observer) observer.observe(boxEl);
    return () => {
      window.removeEventListener("resize", update);
      document.removeEventListener("scroll", update, true);
      observer?.disconnect();
    };
  }, [open, boxRef, gap, margin, fallbackWidth, fallbackHeight]);

  return open ? placement : null;
}
