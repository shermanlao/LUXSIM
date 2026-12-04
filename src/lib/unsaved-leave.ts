/** Close-tab and in-app leave warnings for unsaved persistable editor work. Not silent autosave. */

import {
  OFFICIAL_SYNC_LAST_EDITOR_LEAVE_EN,
  OFFICIAL_SYNC_LAST_EDITOR_LEAVE_ZH,
} from "@/lib/official-scene-sync";

export const SAVE_LEAVE_STAY_LABEL_EN = "Stay";
export const SAVE_LEAVE_STAY_LABEL_ZH = "留在本頁";
export const SAVE_LEAVE_LEAVE_LABEL_EN = "Leave without saving";
export const SAVE_LEAVE_LEAVE_LABEL_ZH = "不儲存並離開";

export const LAST_EDITOR_LIVE_LEAVE_EN = OFFICIAL_SYNC_LAST_EDITOR_LEAVE_EN;
export const LAST_EDITOR_LIVE_LEAVE_ZH = OFFICIAL_SYNC_LAST_EDITOR_LEAVE_ZH;

/** Warn only for persistable unsaved edits in the official editor — not view-only or held persist. */
export function shouldWarnBeforeLeaving(input: {
  persistableDirty: boolean;
  readOnly?: boolean;
  holdServerPersist?: boolean;
  lastEditorLiveUnsaved?: boolean;
}): boolean {
  if (input.readOnly || input.holdServerPersist) return false;
  return Boolean(input.persistableDirty || input.lastEditorLiveUnsaved);
}

/**
 * Request the browser's native leave-page prompt. Do not set a custom message —
 * modern browsers ignore it and show their own wording.
 */
export function applyBeforeUnloadWarning(
  shouldWarn: boolean,
  event: { preventDefault: () => void; returnValue: string }
): boolean {
  if (!shouldWarn) return false;
  event.preventDefault();
  event.returnValue = "";
  return true;
}

export type LeaveClickFlags = {
  defaultPrevented?: boolean;
  button?: number;
  metaKey?: boolean;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  href?: string | null;
  download?: boolean;
  target?: string | null;
  rel?: string | null;
};

/**
 * Same-origin in-app link that would leave the current editor URL.
 * Modifier-clicks, new tabs, downloads, and external URLs are left to the browser
 * (external full-page loads still go through beforeunload).
 */
export function officialInternalLeaveUrl(
  click: LeaveClickFlags,
  current: { origin: string; pathname: string; search: string }
): string | null {
  if (click.defaultPrevented) return null;
  if ((click.button ?? 0) !== 0) return null;
  if (click.metaKey || click.ctrlKey || click.shiftKey || click.altKey) return null;
  if (!click.href || click.download) return null;
  if (click.target && click.target !== "_self") return null;
  if (click.rel?.includes("external")) return null;
  let url: URL;
  try {
    url = new URL(click.href, current.origin);
  } catch {
    return null;
  }
  if (url.origin !== current.origin) return null;
  const currentKey = `${current.pathname}${current.search}`;
  const nextKey = `${url.pathname}${url.search}`;
  if (nextKey === currentKey) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}

export type LeaveClickLike = {
  defaultPrevented?: boolean;
  button?: number;
  metaKey?: boolean;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  target: EventTarget | null;
};

export function officialInternalLeaveHref(
  event: LeaveClickLike,
  current: { origin: string; pathname: string; search: string }
): string | null {
  const el = event.target;
  if (!(el instanceof Element)) return null;
  const anchor = el.closest("a[href]");
  if (!(anchor instanceof HTMLAnchorElement)) return null;
  return officialInternalLeaveUrl(
    {
      defaultPrevented: event.defaultPrevented,
      button: event.button,
      metaKey: event.metaKey,
      ctrlKey: event.ctrlKey,
      shiftKey: event.shiftKey,
      altKey: event.altKey,
      href: anchor.href,
      download: anchor.hasAttribute("download"),
      target: anchor.getAttribute("target"),
      rel: anchor.getAttribute("rel"),
    },
    current
  );
}
