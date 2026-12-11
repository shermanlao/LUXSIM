/** Gap under a HelpTip button, matching the previous `mt-1` (0.25rem). */
export const OFFICIAL_FLOATING_GAP_PX = 4;
/** Gap under the Account button, matching the previous `calc(100% + 0.45rem)`. */
export const OFFICIAL_ACCOUNT_GAP_PX = 7;
/** Inset from the viewport edges when clamping a floating box. */
export const OFFICIAL_FLOATING_MARGIN_PX = 8;
/** Fallback width for official HelpTips (`w-56` / 14rem). */
export const OFFICIAL_HELP_TIP_WIDTH_PX = 224;
/** Fallback width for the Account popover (`17.5rem`). */
export const OFFICIAL_ACCOUNT_POPOVER_WIDTH_PX = 280;

export type OfficialAnchorRect = {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
};

export type OfficialViewportSize = { width: number; height: number };

export type OfficialFloatingBoxSize = { width: number; height: number };

export type OfficialFloatingPlacement = {
  top: number;
  left: number;
  placed: "below" | "above";
  /**
   * Remaining viewport space in the chosen direction after the official gap
   * and edge margin. Consumers set this as CSS max-height so a tall panel
   * scrolls inside itself instead of running off-screen.
   */
  maxHeight: number;
};

export function officialRectFromDom(
  el: Pick<DOMRect, "top" | "left" | "right" | "bottom" | "width" | "height">,
): OfficialAnchorRect {
  return {
    top: el.top,
    left: el.left,
    right: el.right,
    bottom: el.bottom,
    width: el.width,
    height: el.height,
  };
}

export function officialViewportSize(): OfficialViewportSize {
  return { width: window.innerWidth, height: window.innerHeight };
}

/** True when the anchor has any area inside the viewport (not fully scrolled away). */
export function officialAnchorIntersectsViewport(
  anchor: OfficialAnchorRect,
  viewport: OfficialViewportSize,
): boolean {
  return (
    anchor.width > 0 &&
    anchor.height > 0 &&
    anchor.bottom > 0 &&
    anchor.top < viewport.height &&
    anchor.right > 0 &&
    anchor.left < viewport.width
  );
}

/**
 * Place a floating box relative to an anchor. Prefers below and right-aligned
 * (the previous HelpTip / Account menu). Flips above when it would overflow
 * the viewport bottom and there is more room above. Flips to left-align when
 * right-align would start past the left margin (left-side toolbar HelpTips).
 * Always clamps into the official edge margin. Returns maxHeight equal to the
 * remaining space in the chosen vertical direction so tall panels can scroll
 * inside the viewport instead of being clipped.
 */
export function officialPlaceFloatingBox(
  anchor: OfficialAnchorRect,
  box: OfficialFloatingBoxSize,
  viewport: OfficialViewportSize,
  options?: { gap?: number; margin?: number },
): OfficialFloatingPlacement {
  const gap = options?.gap ?? OFFICIAL_FLOATING_GAP_PX;
  const margin = options?.margin ?? OFFICIAL_FLOATING_MARGIN_PX;
  const width = Math.max(0, box.width);
  const height = Math.max(0, box.height);
  const vw = Math.max(0, viewport.width);
  const vh = Math.max(0, viewport.height);

  const belowTop = anchor.bottom + gap;
  const spaceBelow = Math.max(0, vh - margin - belowTop);
  const spaceAbove = Math.max(0, anchor.top - gap - margin);
  const fitsBelow = height <= spaceBelow;
  const fitsAbove = height <= spaceAbove;

  let placed: "below" | "above" = "below";
  let maxHeight = spaceBelow;
  let top = belowTop;
  if (!fitsBelow && (fitsAbove || spaceAbove > spaceBelow)) {
    placed = "above";
    maxHeight = spaceAbove;
    const usedHeight = Math.min(height, maxHeight);
    top = anchor.top - gap - usedHeight;
  } else {
    maxHeight = spaceBelow;
    top = belowTop;
  }

  // Keep the box inside the official edge margin even if space math rounds oddly.
  if (top < margin) top = margin;
  const maxTop = Math.max(margin, vh - margin - Math.min(height, maxHeight));
  if (top > maxTop) top = maxTop;

  // Prefer right-align (legacy HelpTip / Account menu). If that would start
  // past the left margin, flip to left-align so left-side toolbar tips stay
  // fully on screen instead of opening off the left edge.
  const rightAligned = anchor.right - width;
  const leftAligned = anchor.left;
  let left: number;
  if (rightAligned >= margin) {
    left = rightAligned;
  } else if (leftAligned + width <= vw - margin) {
    left = leftAligned;
  } else {
    left = margin;
  }
  if (vw - 2 * margin >= width) {
    const maxLeft = Math.max(margin, vw - margin - width);
    left = Math.min(Math.max(left, margin), maxLeft);
  } else {
    left = margin;
  }

  return { top, left, placed, maxHeight };
}
