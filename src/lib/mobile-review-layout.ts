import { useSyncExternalStore } from "react";

/**
 * Official phone-width review layout for view-only shares.
 * Portrait phones (≈390–430px class, up to 767px) and short coarse-pointer
 * viewports (landscape phones) use the dedicated review chrome.
 */
export const MOBILE_REVIEW_MAX_WIDTH_PX = 767;
export const MOBILE_REVIEW_LANDSCAPE_MAX_HEIGHT_PX = 500;

export const MOBILE_REVIEW_MEDIA_QUERY =
  `(max-width: ${MOBILE_REVIEW_MAX_WIDTH_PX}px), (max-height: ${MOBILE_REVIEW_LANDSCAPE_MAX_HEIGHT_PX}px) and (pointer: coarse)`;

export function isMobileReviewViewport(opts: {
  width: number;
  height: number;
  pointerCoarse?: boolean;
}): boolean {
  if (!(opts.width > 0) || !(opts.height > 0)) return false;
  if (opts.width <= MOBILE_REVIEW_MAX_WIDTH_PX) return true;
  return Boolean(opts.pointerCoarse && opts.height <= MOBILE_REVIEW_LANDSCAPE_MAX_HEIGHT_PX);
}

function subscribeMobileReview(onStoreChange: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mq = window.matchMedia(MOBILE_REVIEW_MEDIA_QUERY);
  mq.addEventListener("change", onStoreChange);
  return () => mq.removeEventListener("change", onStoreChange);
}

function getMobileReviewSnapshot(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia(MOBILE_REVIEW_MEDIA_QUERY).matches;
}

function getMobileReviewServerSnapshot(): boolean {
  return false;
}

/** True on a narrow / short phone-class viewport. Safe during SSR (false). */
export function useMobileReviewLayout(): boolean {
  return useSyncExternalStore(
    subscribeMobileReview,
    getMobileReviewSnapshot,
    getMobileReviewServerSnapshot
  );
}
