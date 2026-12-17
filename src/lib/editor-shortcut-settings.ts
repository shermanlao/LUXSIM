/** Browser-local editor shortcut settings (not stored in the project file). */

export const EDITOR_SHORTCUT_STORAGE_KEY = "luxsim.editorShortcuts.v1";

export type EditorRemappableShortcutId = "zoomToSelection" | "repeatLastTool";

export type EditorShortcutBinding = {
  key: string;
  ctrl?: boolean;
  meta?: boolean;
  shift?: boolean;
  alt?: boolean;
};

export type EditorShortcutSettings = {
  zoomToSelection: EditorShortcutBinding;
  repeatLastTool: EditorShortcutBinding;
};

export const DEFAULT_EDITOR_SHORTCUTS: EditorShortcutSettings = {
  zoomToSelection: { key: "f", shift: true },
  repeatLastTool: { key: "Enter" },
};

function normalizeKey(key: string): string {
  if (key === " ") return "Space";
  if (key.length === 1) return key.toLowerCase();
  return key;
}

export function bindingFromKeyboardEvent(e: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}): EditorShortcutBinding | null {
  const key = normalizeKey(e.key);
  if (
    key === "Control" ||
    key === "Shift" ||
    key === "Alt" ||
    key === "Meta" ||
    key === "Dead"
  ) {
    return null;
  }
  return {
    key,
    ctrl: e.ctrlKey || undefined,
    meta: e.metaKey || undefined,
    shift: e.shiftKey || undefined,
    alt: e.altKey || undefined,
  };
}

export function shortcutBindingMatches(
  e: {
    key: string;
    ctrlKey: boolean;
    metaKey: boolean;
    shiftKey: boolean;
    altKey: boolean;
  },
  binding: EditorShortcutBinding
): boolean {
  if (normalizeKey(e.key) !== normalizeKey(binding.key)) return false;
  if (!!binding.ctrl !== e.ctrlKey) return false;
  if (!!binding.meta !== e.metaKey) return false;
  if (!!binding.shift !== e.shiftKey) return false;
  if (!!binding.alt !== e.altKey) return false;
  return true;
}

export function formatShortcutBinding(binding: EditorShortcutBinding): string {
  const parts: string[] = [];
  if (binding.ctrl) parts.push("Ctrl");
  if (binding.meta) parts.push("Cmd");
  if (binding.alt) parts.push("Alt");
  if (binding.shift) parts.push("Shift");
  const key = binding.key.length === 1 ? binding.key.toUpperCase() : binding.key;
  parts.push(key);
  return parts.join("+");
}

function parseBinding(raw: unknown): EditorShortcutBinding | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.key !== "string" || !o.key) return null;
  return {
    key: normalizeKey(o.key),
    ctrl: o.ctrl === true ? true : undefined,
    meta: o.meta === true ? true : undefined,
    shift: o.shift === true ? true : undefined,
    alt: o.alt === true ? true : undefined,
  };
}

export function normalizeEditorShortcutSettings(
  raw: unknown
): EditorShortcutSettings {
  const base = { ...DEFAULT_EDITOR_SHORTCUTS };
  if (!raw || typeof raw !== "object") return base;
  const o = raw as Record<string, unknown>;
  const zoom = parseBinding(o.zoomToSelection);
  const repeat = parseBinding(o.repeatLastTool);
  if (zoom) base.zoomToSelection = zoom;
  if (repeat) base.repeatLastTool = repeat;
  return base;
}

export function loadEditorShortcutSettings(): EditorShortcutSettings {
  if (typeof window === "undefined") return { ...DEFAULT_EDITOR_SHORTCUTS };
  try {
    const raw = window.localStorage.getItem(EDITOR_SHORTCUT_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_EDITOR_SHORTCUTS };
    return normalizeEditorShortcutSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_EDITOR_SHORTCUTS };
  }
}

export function saveEditorShortcutSettings(settings: EditorShortcutSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      EDITOR_SHORTCUT_STORAGE_KEY,
      JSON.stringify(normalizeEditorShortcutSettings(settings))
    );
  } catch {
    // ignore quota / private mode
  }
}

/** Fixed shortcuts shown in the settings dialog (not remappable in this slice). */
export const FIXED_EDITOR_SHORTCUT_ROWS: { id: string; en: string; zh: string; keysEn: string; keysZh: string }[] = [
  {
    id: "undo",
    en: "Undo",
    zh: "復原",
    keysEn: "Ctrl+Z / Ctrl+X (Cmd+Z on Mac)",
    keysZh: "Ctrl+Z／Ctrl+X（Mac 為 Cmd+Z）",
  },
  {
    id: "redo",
    en: "Redo",
    zh: "重做",
    keysEn: "Ctrl+Y or Ctrl+Shift+Z",
    keysZh: "Ctrl+Y 或 Ctrl+Shift+Z",
  },
  {
    id: "cancel",
    en: "Cancel draft / tool",
    zh: "取消草稿／工具",
    keysEn: "Esc",
    keysZh: "Esc",
  },
  {
    id: "finishPolygon",
    en: "Finish open polygon path",
    zh: "完成開放多邊形",
    keysEn: "Enter (while drawing)",
    keysZh: "Enter（繪製中）",
  },
];
