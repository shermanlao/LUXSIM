/**
 * Save an exported file with the browser's "Save as" path dialog when available.
 * Prefer obtaining the file handle while a user gesture is still valid (for example
 * on Export click, before a long async build). If the user cancels a picker that
 * appeared, nothing is written and no silent download starts. If the picker is
 * unavailable, blocked, never appears, or rejects with AbortError without having
 * shown a dialog, fall back to a regular download so a finished export still
 * reaches the user.
 */

export type OfficialSaveResult = "saved" | "cancelled" | "downloaded";

export type OfficialSaveType = {
  description: string;
  accept: Record<string, string[]>;
};

export const OFFICIAL_SAVE_TYPES = {
  pdf: { description: "PDF", accept: { "application/pdf": [".pdf"] } },
  lxm: { description: "LUXSIM project", accept: { "application/json": [".lxm"] } },
  zip: { description: "ZIP archive", accept: { "application/zip": [".zip"] } },
  ldt: { description: "EULUMDAT", accept: { "text/plain": [".ldt"] } },
  ifc: { description: "IFC building", accept: { "application/x-step": [".ifc"] } },
  dxf: { description: "DXF drawing", accept: { "image/vnd.dxf": [".dxf"], "application/dxf": [".dxf"] } },
  dwg: { description: "DWG drawing", accept: { "application/acad": [".dwg"], "image/vnd.dwg": [".dwg"] } },
} as const satisfies Record<string, OfficialSaveType>;

export type OfficialSaveHandle = {
  createWritable: () => Promise<{
    write: (data: Blob) => Promise<void>;
    close: () => Promise<void>;
  }>;
};

export type OfficialSavePicker = (options: {
  suggestedName?: string;
  types?: OfficialSaveType[];
  excludeAcceptAllOption?: boolean;
}) => Promise<OfficialSaveHandle>;

export type OfficialSaveDestination =
  | { mode: "handle"; handle: OfficialSaveHandle }
  | { mode: "download" };

export type OfficialPickSaveResult =
  | { kind: "cancelled" }
  | { kind: "destination"; destination: OfficialSaveDestination };

export type OfficialSaveHost = {
  showSaveFilePicker?: OfficialSavePicker;
  download?: (blob: Blob, filename: string) => void;
  /** Test seam for navigator.userActivation.isActive. */
  userActivationActive?: boolean;
  /**
   * Test seam: whether the system Save As dialog was visibly shown.
   * When set, overrides window blur / visibility listeners.
   */
  pickerWasVisible?: boolean;
  /** Test seam for elapsed-time checks (Date.now by default). */
  nowMs?: () => number;
};

/** AbortError that returns this fast with no visibility evidence is treated as blocked. */
export const OFFICIAL_SAVE_PICKER_INSTANT_ABORT_MS = 120;

export function officialDownloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  a.click();
  URL.revokeObjectURL(url);
}

export function canUseOfficialSavePicker(picker?: OfficialSavePicker | undefined): boolean {
  return typeof picker === "function";
}

function defaultPicker(): OfficialSavePicker | undefined {
  if (typeof window === "undefined") return undefined;
  const fn = (window as Window & { showSaveFilePicker?: OfficialSavePicker }).showSaveFilePicker;
  return typeof fn === "function" ? fn.bind(window) : undefined;
}

function errorName(error: unknown): string {
  if (!error || typeof error !== "object") return "";
  return "name" in error ? String((error as { name?: string }).name) : "";
}

function isAbortError(error: unknown): boolean {
  return errorName(error) === "AbortError";
}

/** Picker could not be shown (lost gesture, insecure context, already open, …). */
export function isOfficialSavePickerBlockedError(error: unknown): boolean {
  const name = errorName(error);
  return name === "SecurityError" || name === "NotAllowedError" || name === "NotSupportedError";
}

/**
 * Whether a transient user activation is active.
 * Returns undefined when the host / browser does not expose the signal.
 */
export function officialUserActivationActive(host?: OfficialSaveHost): boolean | undefined {
  if (typeof host?.userActivationActive === "boolean") return host.userActivationActive;
  if (typeof navigator === "undefined") return undefined;
  const ua = (navigator as Navigator & { userActivation?: { isActive?: boolean } }).userActivation;
  if (!ua || typeof ua.isActive !== "boolean") return undefined;
  return ua.isActive;
}

function hostNowMs(host?: OfficialSaveHost): number {
  if (typeof host?.nowMs === "function") return host.nowMs();
  return Date.now();
}

type PickerVisibilityWatch = {
  /** True when blur / visibilitychange / pagehide fired while the picker was open. */
  sawAppearance: boolean;
  stop: () => void;
};

/**
 * Watch for evidence that a system Save As dialog took focus away from the page.
 * Some Chromium hosts reject with AbortError without ever showing a dialog; those
 * cases never fire these events.
 */
export function watchOfficialSavePickerAppearance(host?: OfficialSaveHost): PickerVisibilityWatch {
  if (typeof host?.pickerWasVisible === "boolean") {
    return { sawAppearance: host.pickerWasVisible, stop: () => {} };
  }
  let sawAppearance = false;
  const mark = () => {
    sawAppearance = true;
  };
  const onVisibility = () => {
    if (typeof document !== "undefined" && document.visibilityState === "hidden") mark();
  };
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("blur", mark);
    window.addEventListener("pagehide", mark);
  }
  if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
    document.addEventListener("visibilitychange", onVisibility);
  }
  return {
    get sawAppearance() {
      return sawAppearance;
    },
    stop() {
      if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
        window.removeEventListener("blur", mark);
        window.removeEventListener("pagehide", mark);
      }
      if (typeof document !== "undefined" && typeof document.removeEventListener === "function") {
        document.removeEventListener("visibilitychange", onVisibility);
      }
    },
  };
}

/**
 * Decide whether an AbortError means the user cancelled a visible dialog, or the
 * picker never appeared / auto-aborted (treat as download fallback).
 */
export function officialAbortMeansUserCancel(
  host: OfficialSaveHost | undefined,
  watch: { sawAppearance: boolean },
  elapsedMs: number
): boolean {
  if (typeof host?.pickerWasVisible === "boolean") return host.pickerWasVisible;
  if (watch.sawAppearance) return true;
  // Instant AbortError with no visibility evidence: blocked / non-appearing picker.
  if (elapsedMs < OFFICIAL_SAVE_PICKER_INSTANT_ABORT_MS) return false;
  // Long enough that a dialog could have been shown (some hosts omit blur) → cancel.
  return true;
}

async function writeOfficialSaveHandle(handle: OfficialSaveHandle, blob: Blob): Promise<"saved"> {
  const writable = await handle.createWritable();
  await writable.write(blob);
  await writable.close();
  return "saved";
}

/**
 * Open the system save picker while a user gesture is still valid, or decide to
 * download later. Does not write bytes yet.
 */
export async function officialPickSaveDestination(options: {
  suggestedName: string;
  types: OfficialSaveType[];
  host?: OfficialSaveHost;
}): Promise<OfficialPickSaveResult> {
  const picker = options.host?.showSaveFilePicker ?? defaultPicker();
  if (!canUseOfficialSavePicker(picker) || !picker) {
    return { kind: "destination", destination: { mode: "download" } };
  }
  // Lost gesture: do not call the picker (some engines reject with AbortError,
  // which must not be treated as a user cancel of a visible dialog).
  if (officialUserActivationActive(options.host) === false) {
    return { kind: "destination", destination: { mode: "download" } };
  }
  const watch = watchOfficialSavePickerAppearance(options.host);
  const startedAt = hostNowMs(options.host);
  try {
    const handle = await picker({
      suggestedName: options.suggestedName,
      types: options.types,
      excludeAcceptAllOption: false,
    });
    return { kind: "destination", destination: { mode: "handle", handle } };
  } catch (error) {
    if (isAbortError(error)) {
      const elapsedMs = hostNowMs(options.host) - startedAt;
      if (officialAbortMeansUserCancel(options.host, watch, elapsedMs)) {
        return { kind: "cancelled" };
      }
      // Non-appearing / auto-aborted picker → plan a download, do not silent-cancel.
      return { kind: "destination", destination: { mode: "download" } };
    }
    // SecurityError / NotAllowedError / other blocked cases → download later.
    return { kind: "destination", destination: { mode: "download" } };
  } finally {
    watch.stop();
  }
}

/** Show a save-path dialog and write the blob, or fall back to a download. */
export async function officialSaveBlob(
  blob: Blob,
  options: {
    suggestedName: string;
    types: OfficialSaveType[];
    host?: OfficialSaveHost;
    /** Pre-chosen destination from officialPickSaveDestination (Full PDF, .lxm, zip). */
    destination?: OfficialSaveDestination;
  }
): Promise<OfficialSaveResult> {
  const download = options.host?.download ?? officialDownloadBlob;

  if (options.destination) {
    if (options.destination.mode === "handle") {
      return writeOfficialSaveHandle(options.destination.handle, blob);
    }
    download(blob, options.suggestedName);
    return "downloaded";
  }

  const picker = options.host?.showSaveFilePicker ?? defaultPicker();
  if (!canUseOfficialSavePicker(picker) || !picker) {
    download(blob, options.suggestedName);
    return "downloaded";
  }

  // After a long async build the gesture is often gone — skip the picker and
  // download so the finished file still reaches the user.
  if (officialUserActivationActive(options.host) === false) {
    download(blob, options.suggestedName);
    return "downloaded";
  }

  const watch = watchOfficialSavePickerAppearance(options.host);
  const startedAt = hostNowMs(options.host);
  try {
    const handle = await picker({
      suggestedName: options.suggestedName,
      types: options.types,
      excludeAcceptAllOption: false,
    });
    return writeOfficialSaveHandle(handle, blob);
  } catch (error) {
    if (isAbortError(error)) {
      const elapsedMs = hostNowMs(options.host) - startedAt;
      if (officialAbortMeansUserCancel(options.host, watch, elapsedMs)) {
        return "cancelled";
      }
      download(blob, options.suggestedName);
      return "downloaded";
    }
    if (isOfficialSavePickerBlockedError(error)) {
      download(blob, options.suggestedName);
      return "downloaded";
    }
    download(blob, options.suggestedName);
    return "downloaded";
  } finally {
    watch.stop();
  }
}
