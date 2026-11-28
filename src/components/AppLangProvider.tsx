"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  APP_LANG_EVENT,
  APP_LANG_STORAGE_KEY,
  htmlLangFor,
  isAppLang,
  localizeBilingualText,
  readStoredAppLang,
  resolveAppLang,
  writeStoredAppLang,
  type AppLang,
} from "@/lib/app-lang";

type AppLangContextValue = {
  lang: AppLang;
  setLang: (lang: AppLang) => void;
};

const AppLangContext = createContext<AppLangContextValue | null>(null);

function applyDocumentLang(lang: AppLang) {
  if (typeof document === "undefined") return;
  document.documentElement.lang = htmlLangFor(lang);
}

export function AppLangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<AppLang>("zh");

  useEffect(() => {
    const initial = resolveAppLang(readStoredAppLang(), window.navigator.language);
    setLangState(initial);
    applyDocumentLang(initial);
  }, []);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== APP_LANG_STORAGE_KEY) return;
      const next = resolveAppLang(event.newValue, window.navigator.language);
      setLangState(next);
      applyDocumentLang(next);
    };
    const onCustom = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (!isAppLang(detail)) return;
      setLangState(detail);
      applyDocumentLang(detail);
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(APP_LANG_EVENT, onCustom);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(APP_LANG_EVENT, onCustom);
    };
  }, []);

  const setLang = useCallback((next: AppLang) => {
    setLangState(next);
    applyDocumentLang(next);
    writeStoredAppLang(next);
  }, []);

  const value = useMemo(() => ({ lang, setLang }), [lang, setLang]);
  return <AppLangContext.Provider value={value}>{children}</AppLangContext.Provider>;
}

export function useAppLang(): AppLangContextValue {
  const context = useContext(AppLangContext);
  if (!context) {
    throw new Error("useAppLang must be used within AppLangProvider");
  }
  return context;
}

export function useLocalizedText() {
  const { lang } = useAppLang();
  const tx = useCallback((text: string) => localizeBilingualText(lang, text), [lang]);
  return { lang, tx };
}
