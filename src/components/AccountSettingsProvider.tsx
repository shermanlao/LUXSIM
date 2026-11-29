"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import {
  DEFAULT_AUTOSAVE_MS,
  DEFAULT_SHARE_LINKS_ENABLED,
  parseAutosaveMs,
  parsePreferredLang,
  parseShareLinksEnabled,
} from "@/lib/account-settings";
import { APP_LANG_EVENT, isAppLang, writeStoredAppLang, type AppLang } from "@/lib/app-lang";

type AccountSettingsValue = {
  email: string | null;
  name: string | null;
  autosaveMs: number;
  shareLinksEnabled: boolean;
  preferredLang: AppLang | null;
  loaded: boolean;
  saveAutosaveMs: (ms: number) => Promise<boolean>;
  saveShareLinksEnabled: (enabled: boolean) => Promise<boolean>;
  savePreferredLang: (lang: AppLang) => Promise<boolean>;
  refresh: () => Promise<void>;
};

const AccountSettingsContext = createContext<AccountSettingsValue | null>(null);

export function AccountSettingsProvider({ children }: { children: React.ReactNode }) {
  const { status } = useSession();
  const [email, setEmail] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [autosaveMs, setAutosaveMs] = useState(DEFAULT_AUTOSAVE_MS);
  const [shareLinksEnabled, setShareLinksEnabled] = useState(DEFAULT_SHARE_LINKS_ENABLED);
  const [preferredLang, setPreferredLang] = useState<AppLang | null>(null);
  const [loaded, setLoaded] = useState(false);
  const lastPersistedLang = useRef<AppLang | null>(null);

  const refresh = useCallback(async () => {
    if (status !== "authenticated") {
      lastPersistedLang.current = null;
      setPreferredLang(null);
      setLoaded(status !== "loading");
      return;
    }
    const res = await fetch("/api/account");
    if (!res.ok) {
      setLoaded(true);
      return;
    }
    const data = (await res.json()) as {
      email?: string | null;
      name?: string | null;
      autosaveMs?: unknown;
      shareLinksEnabled?: unknown;
      preferredLang?: unknown;
    };
    setEmail(data.email ?? null);
    setName(data.name ?? null);
    setAutosaveMs(parseAutosaveMs(data.autosaveMs) ?? DEFAULT_AUTOSAVE_MS);
    setShareLinksEnabled(parseShareLinksEnabled(data.shareLinksEnabled) ?? DEFAULT_SHARE_LINKS_ENABLED);
    const accountLang = parsePreferredLang(data.preferredLang);
    setPreferredLang(accountLang);
    if (accountLang) {
      lastPersistedLang.current = accountLang;
      writeStoredAppLang(accountLang);
    }
    setLoaded(true);
  }, [status]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const saveAutosaveMs = useCallback(async (ms: number) => {
    const parsed = parseAutosaveMs(ms);
    if (parsed == null) return false;
    const res = await fetch("/api/account", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ autosaveMs: parsed }),
    });
    if (!res.ok) return false;
    setAutosaveMs(parsed);
    return true;
  }, []);

  const saveShareLinksEnabled = useCallback(async (enabled: boolean) => {
    const res = await fetch("/api/account", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shareLinksEnabled: enabled }),
    });
    if (!res.ok) return false;
    setShareLinksEnabled(enabled);
    return true;
  }, []);

  const savePreferredLang = useCallback(async (lang: AppLang) => {
    const parsed = parsePreferredLang(lang);
    if (parsed == null) return false;
    const res = await fetch("/api/account", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preferredLang: parsed }),
    });
    if (!res.ok) return false;
    lastPersistedLang.current = parsed;
    setPreferredLang(parsed);
    return true;
  }, []);

  useEffect(() => {
    if (status !== "authenticated") return;
    const onCustom = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (!isAppLang(detail)) return;
      if (lastPersistedLang.current === detail) return;
      void savePreferredLang(detail);
    };
    window.addEventListener(APP_LANG_EVENT, onCustom);
    return () => window.removeEventListener(APP_LANG_EVENT, onCustom);
  }, [status, savePreferredLang]);

  const value = useMemo(
    () => ({
      email,
      name,
      autosaveMs,
      shareLinksEnabled,
      preferredLang,
      loaded,
      saveAutosaveMs,
      saveShareLinksEnabled,
      savePreferredLang,
      refresh,
    }),
    [
      email,
      name,
      autosaveMs,
      shareLinksEnabled,
      preferredLang,
      loaded,
      saveAutosaveMs,
      saveShareLinksEnabled,
      savePreferredLang,
      refresh,
    ]
  );

  return (
    <AccountSettingsContext.Provider value={value}>{children}</AccountSettingsContext.Provider>
  );
}

export function useAccountSettings(): AccountSettingsValue {
  const ctx = useContext(AccountSettingsContext);
  if (!ctx) {
    return {
      email: null,
      name: null,
      autosaveMs: DEFAULT_AUTOSAVE_MS,
      shareLinksEnabled: DEFAULT_SHARE_LINKS_ENABLED,
      preferredLang: null,
      loaded: false,
      saveAutosaveMs: async () => false,
      saveShareLinksEnabled: async () => false,
      savePreferredLang: async () => false,
      refresh: async () => {},
    };
  }
  return ctx;
}
