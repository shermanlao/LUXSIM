/** Shared app / user-guide language. English and Traditional Chinese only. */

export type AppLang = "zh" | "en";
export type GuideLang = AppLang;

/** Persisted in localStorage and shared with the in-app user guide toggle. */
export const APP_LANG_STORAGE_KEY = "luxsim-guide-lang";
/** @deprecated Use APP_LANG_STORAGE_KEY — kept so existing guide imports stay valid. */
export const GUIDE_LANG_STORAGE_KEY = APP_LANG_STORAGE_KEY;

export const APP_LANG_EVENT = "luxsim-app-lang";

export const APP_LANG_OPTION_EN = "English";
export const APP_LANG_OPTION_ZH = "繁體中文";

export function isAppLang(value: unknown): value is AppLang {
  return value === "zh" || value === "en";
}

export function htmlLangFor(lang: AppLang): "en" | "zh-Hant" {
  return lang === "zh" ? "zh-Hant" : "en";
}

export function defaultAppLang(browserLanguage?: string | null): AppLang {
  const language = (browserLanguage ?? "").toLowerCase();
  return language.startsWith("zh") ? "zh" : language ? "en" : "zh";
}

export function resolveAppLang(
  stored: string | null | undefined,
  browserLanguage?: string | null
): AppLang {
  if (isAppLang(stored)) return stored;
  return defaultAppLang(browserLanguage);
}

export function readStoredAppLang(): AppLang | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = window.localStorage.getItem(APP_LANG_STORAGE_KEY);
    return isAppLang(stored) ? stored : null;
  } catch {
    return null;
  }
}

export function writeStoredAppLang(lang: AppLang): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(APP_LANG_STORAGE_KEY, lang);
  } catch {
    /* ignore quota / private mode */
  }
  window.dispatchEvent(new CustomEvent(APP_LANG_EVENT, { detail: lang }));
}

export function pickLang<T>(lang: AppLang, en: T, zh: T): T {
  return lang === "zh" ? zh : en;
}

/**
 * If `text` is an official English / Traditional Chinese pair separated by
 * " / " or "／", return only the selected language. Otherwise return `text`.
 * Number lists such as "100 / 200 / 300" are left unchanged.
 */
export function localizeBilingualText(lang: AppLang, text: string): string {
  if (!text) return text;
  const seps = [" / ", "／"] as const;
  for (const sep of seps) {
    const parts: string[] = [];
    let rest = text;
    let index = rest.indexOf(sep);
    if (index < 0) continue;
    while (index >= 0) {
      parts.push(rest.slice(0, index));
      rest = rest.slice(index + sep.length);
      index = rest.indexOf(sep);
    }
    parts.push(rest);
    if (parts.length < 2) continue;
    for (let i = parts.length - 1; i >= 1; i -= 1) {
      const left = parts.slice(0, i).join(sep);
      const right = parts.slice(i).join(sep);
      const pair = classifyBilingualPair(left, right);
      if (!pair) continue;
      return lang === "zh" ? pair.zh : pair.en;
    }
  }
  return text;
}

function classifyBilingualPair(
  left: string,
  right: string
): { en: string; zh: string } | null {
  const leftCjk = (left.match(/[\u3400-\u9FFF]/g) ?? []).length;
  const rightCjk = (right.match(/[\u3400-\u9FFF]/g) ?? []).length;
  const leftLatin = (left.match(/[A-Za-z]/g) ?? []).length;
  const rightLatin = (right.match(/[A-Za-z]/g) ?? []).length;
  if (rightCjk >= 1 && leftCjk === 0 && (leftLatin > 0 || left.trim().length > 0)) {
    return { en: left, zh: right };
  }
  if (leftCjk >= 1 && rightCjk === 0 && (rightLatin > 0 || right.trim().length > 0)) {
    return { zh: left, en: right };
  }
  return null;
}
