import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  APP_LANG_EVENT,
  APP_LANG_OPTION_EN,
  APP_LANG_OPTION_ZH,
  APP_LANG_STORAGE_KEY,
  GUIDE_LANG_STORAGE_KEY,
  defaultAppLang,
  htmlLangFor,
  isAppLang,
  localizeBilingualText,
  readStoredAppLang,
  resolveAppLang,
  writeStoredAppLang,
} from "./app-lang";

const root = path.resolve(__dirname, "../..");
function read(rel: string) {
  return readFileSync(path.join(root, rel), "utf8");
}

describe("app language pack", () => {
  it("accepts only English and Traditional Chinese codes", () => {
    expect(isAppLang("en")).toBe(true);
    expect(isAppLang("zh")).toBe(true);
    expect(isAppLang("zh-Hant")).toBe(false);
    expect(isAppLang("fr")).toBe(false);
    expect(APP_LANG_OPTION_EN).toBe("English");
    expect(APP_LANG_OPTION_ZH).toBe("繁體中文");
  });

  it("defaults to zh unless the browser language does not start with zh", () => {
    expect(defaultAppLang(undefined)).toBe("zh");
    expect(defaultAppLang("")).toBe("zh");
    expect(defaultAppLang("zh-HK")).toBe("zh");
    expect(defaultAppLang("zh-TW")).toBe("zh");
    expect(defaultAppLang("en-US")).toBe("en");
    expect(defaultAppLang("ja")).toBe("en");
  });

  it("prefers a stored choice over the browser default", () => {
    expect(resolveAppLang("en", "zh-HK")).toBe("en");
    expect(resolveAppLang("zh", "en-US")).toBe("zh");
    expect(resolveAppLang(null, "en-GB")).toBe("en");
    expect(resolveAppLang("nope", "zh-CN")).toBe("zh");
  });

  it("maps the document language to en or zh-Hant", () => {
    expect(htmlLangFor("en")).toBe("en");
    expect(htmlLangFor("zh")).toBe("zh-Hant");
  });

  it("shows only one language for official bilingual copy", () => {
    expect(localizeBilingualText("en", "Discard results / 捨棄結果")).toBe("Discard results");
    expect(localizeBilingualText("zh", "Discard results / 捨棄結果")).toBe("捨棄結果");
    expect(localizeBilingualText("en", "Select / move / 選取／移動")).toBe("Select / move");
    expect(localizeBilingualText("zh", "Select / move / 選取／移動")).toBe("選取／移動");
    expect(localizeBilingualText("zh", "IES / LDT. / 中文")).toBe("中文");
    expect(localizeBilingualText("en", "IES / LDT. / 中文")).toBe("IES / LDT.");
  });

  it("leaves number lists and English mid-slashes unchanged", () => {
    expect(localizeBilingualText("zh", "100 / 200 / 300")).toBe("100 / 200 / 300");
    expect(
      localizeBilingualText(
        "zh",
        "Click Save to keep your work · Undo / Redo (Ctrl+Z, Ctrl+Y or Ctrl+Shift+Z) · Top view: drop fixtures into rooms"
      )
    ).toBe(
      "Click Save to keep your work · Undo / Redo (Ctrl+Z, Ctrl+Y or Ctrl+Shift+Z) · Top view: drop fixtures into rooms"
    );
  });
});

describe("app language persistence", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shares the user-guide storage key and survives a reload", () => {
    expect(APP_LANG_STORAGE_KEY).toBe("luxsim-guide-lang");
    expect(GUIDE_LANG_STORAGE_KEY).toBe(APP_LANG_STORAGE_KEY);

    const store = new Map<string, string>();
    const localStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    };
    const dispatchEvent = vi.fn();
    vi.stubGlobal("window", { localStorage, dispatchEvent });

    expect(readStoredAppLang()).toBeNull();
    writeStoredAppLang("en");
    expect(store.get(APP_LANG_STORAGE_KEY)).toBe("en");
    expect(readStoredAppLang()).toBe("en");
    expect(dispatchEvent).toHaveBeenCalledWith(
      expect.objectContaining({ type: APP_LANG_EVENT, detail: "en" })
    );

    writeStoredAppLang("zh");
    expect(readStoredAppLang()).toBe("zh");
  });
});

describe("language pack wiring", () => {
  it("keeps the guide toggle, account setting, and header switcher on the same key", () => {
    const guide = read("src/lib/user-guide-markdown.tsx");
    const switcher = read("src/components/LanguageSwitcher.tsx");
    const nav = read("src/components/NavAuth.tsx");
    const shell = read("src/components/AppShell.tsx");
    const layout = read("src/app/layout.tsx");
    const provider = read("src/components/Providers.tsx");
    const docs = read("docs/USER_GUIDE.md");

    expect(guide).toContain("useAppLang");
    expect(guide).toContain("繁體中文");
    expect(switcher).toContain("APP_LANG_OPTION_EN");
    expect(switcher).toContain("APP_LANG_OPTION_ZH");
    expect(nav).toContain('id="account-language"');
    expect(nav).toContain("LanguageSwitcher");
    expect(shell).toContain("LanguageSwitcher compact");
    expect(shell).toContain('status === "unauthenticated"');
    expect(shell).toContain("showHeaderLanguage");
    expect(shell).toMatch(/showHeaderLanguage \? <LanguageSwitcher compact \/> : null\}/);
    expect(provider).toContain("AppLangProvider");
    expect(layout).toContain("luxsim-guide-lang");
    expect(layout).toContain("zh-Hant");
    expect(docs).toContain("## 語言 / Language");
    expect(docs).toContain("Account settings");
    expect(docs).toContain("Save reminder");
    expect(docs).toMatch(/open \*\*Account settings\*\*|開啟 \*\*Account settings\*\*/);
    expect(docs).not.toMatch(/標題列有 \*\*Language\*\*/);
    expect(docs).not.toMatch(/The header has a \*\*Language\*\*/);
    expect(docs).toMatch(/shared|共用同一項設定|updates the other|跟著變/);
  });

  it("keeps language in Account settings and drops the signed-in top-bar duplicate", () => {
    const nav = read("src/components/NavAuth.tsx");
    const shell = read("src/components/AppShell.tsx");
    expect(nav).toContain('<LanguageSwitcher id="account-language" />');
    // Embed / unsigned chrome may still show a compact header switcher.
    expect(shell).toContain("LanguageSwitcher compact");
    expect(shell).toContain('officialIsEmbedPath');
    // Signed-in editor chrome must not always render the compact switch beside NavAuth.
    expect(shell).not.toMatch(
      /<nav className="flex items-center gap-4 text-sm">\s*<LanguageSwitcher compact \/>\s*<NavAuth \/>/
    );
    expect(shell).toMatch(
      /showHeaderLanguage \? <LanguageSwitcher compact \/> : null\}\s*<NavAuth \/>/
    );
  });

  it("official wait and confirm dialogs render only the selected language", () => {
    const wait = read("src/components/OfficialWaitDialog.tsx");
    const discard = read("src/components/editor/DiscardResultsDialog.tsx");
    const reminder = read("src/components/editor/SaveReminderDialog.tsx");
    const templates = read("src/components/editor/FalseColorScaleTemplateDialogs.tsx");
    expect(wait).toContain('lang === "zh" ? titleZh : titleEn');
    expect(wait).toContain("titleEn");
    expect(wait).toContain("titleZh");
    expect(discard).toContain('lang === "zh" ? titleZh : titleEn');
    expect(discard).not.toContain("discard-results-zh");
    expect(reminder).toContain('lang === "zh" ? SAVE_REMINDER_TITLE_ZH : SAVE_REMINDER_TITLE_EN');
    expect(reminder).not.toContain("save-reminder-zh");
    expect(templates).toContain("useLocalizedText");
    expect(templates).toContain('lang === "zh" ? FALSE_COLOR_TEMPLATE_COPY.saveTitleZh : FALSE_COLOR_TEMPLATE_COPY.saveTitleEn');
    expect(templates).toContain("deleteTemplateBodyZh(templateName) : deleteTemplateBodyEn(templateName)");
    expect(templates).not.toContain("falsecolor-template-zh");
  });
});
