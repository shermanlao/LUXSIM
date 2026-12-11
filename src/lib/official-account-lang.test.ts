import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function read(rel: string): string {
  return readFileSync(path.join(process.cwd(), rel), "utf8");
}

describe("account preferred language wiring", () => {
  it("returns and patches preferredLang on the session user only", () => {
    const api = read("src/app/api/account/route.ts");
    const schema = read("prisma/schema.prisma");
    const migration = read("prisma/migrations/20261129020000_user_preferred_lang/migration.sql");
    const settings = read("src/lib/account-settings.ts");
    expect(schema).toContain("preferredLang      String?");
    expect(migration).toContain('ADD COLUMN "preferredLang" TEXT');
    expect(api).toContain("preferredLang: true");
    expect(api).toContain("preferredLang: user.preferredLang");
    expect(api).toContain("accountPatchForSessionUser(sessionUser.id, raw)");
    expect(settings).toContain("parsePreferredLang");
    expect(settings).toContain('error: "Invalid language preference"');
  });

  it("applies a signed-in account preference and persists switcher changes", () => {
    const provider = read("src/components/AccountSettingsProvider.tsx");
    const switcher = read("src/components/LanguageSwitcher.tsx");
    const nav = read("src/components/NavAuth.tsx");
    const layout = read("src/app/layout.tsx");
    const guide = read("docs/USER_GUIDE.md");
    expect(provider).toContain("writeStoredAppLang(accountLang)");
    expect(provider).toContain("savePreferredLang");
    expect(provider).toContain("APP_LANG_EVENT");
    expect(provider).toContain('body: JSON.stringify({ preferredLang: parsed })');
    expect(switcher).toContain("APP_LANG_OPTION_EN");
    expect(switcher).toContain("APP_LANG_OPTION_ZH");
    expect(nav).toContain('<LanguageSwitcher id="account-language" />');
    expect(layout).toContain("luxsim-guide-lang");
    expect(layout).toContain("zh-Hant");
    expect(guide).toMatch(/已登入時，同一個選擇也會記在帳戶裡，換瀏覽器或裝置登入後會跟從帳戶的語言/);
    expect(guide).toMatch(/When you are signed in, it is also saved on your account and follows you on other browsers and devices/);
    expect(guide).not.toMatch(/DIALux/i);
  });
});
