import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function read(rel: string): string {
  return readFileSync(path.join(process.cwd(), rel), "utf8");
}

describe("account and project lighting standard wiring", () => {
  it("persists the account default on the session user only, with a repo-only Prisma migration", () => {
    const schema = read("prisma/schema.prisma");
    const migration = read(
      "prisma/migrations/20261201080000_user_default_lighting_standard/migration.sql"
    );
    const api = read("src/app/api/account/route.ts");
    const settings = read("src/lib/account-settings.ts");
    expect(schema).toContain('defaultLightingStandard String @default("en-12464-1-2021")');
    expect(migration).toContain('ADD COLUMN "defaultLightingStandard" TEXT NOT NULL DEFAULT');
    expect(migration).toContain("en-12464-1-2021");
    expect(api).toContain("defaultLightingStandard: true");
    expect(api).toContain("defaultLightingStandard: user.defaultLightingStandard");
    expect(api).toContain("accountPatchForSessionUser(sessionUser.id, raw)");
    expect(settings).toContain("parseLightingStandardId");
    expect(settings).toContain('error: "Invalid lighting standard"');
  });

  it("stamps the account default onto new projects only", () => {
    const projects = read("src/app/api/projects/route.ts");
    const migrate = read("packages/project-io/src/migrate.ts");
    const types = read("packages/project-io/src/types.ts");
    expect(projects).toContain("withProjectLightingStandard");
    expect(projects).toContain("defaultLightingStandard: true");
    expect(projects).toContain("withProjectLightingStandard(defaultScene(), account?.defaultLightingStandard)");
    expect(migrate).toContain("lightingStandard: scene.ui?.lightingStandard");
    expect(types).toContain("lightingStandard?: string");
    const imported = read("src/app/api/projects/import-luxsim/route.ts");
    expect(imported).not.toContain("withProjectLightingStandard");
  });

  it("places the official bilingual setting in Account settings and keeps the popover scrollable", () => {
    const nav = read("src/components/NavAuth.tsx");
    const provider = read("src/components/AccountSettingsProvider.tsx");
    const css = read("src/app/globals.css");
    expect(nav).toContain('tx("Default lighting standard / 預設照明標準")');
    expect(nav).toContain("LIGHTING_STANDARD_OPTIONS");
    expect(nav).toContain("saveDefaultLightingStandard");
    expect(nav).toContain("Assist only — not certification");
    expect(nav).not.toMatch(/Relux|DIALux/i);
    expect(provider).toContain('body: JSON.stringify({ defaultLightingStandard: parsed })');
    expect(css).toMatch(/\.account-popover\s*\{[^}]*overflow-y:\s*auto;/);
    expect(css).toMatch(/\.account-popover\s*\{[^}]*max-height:/);
    expect(nav).toContain("maxHeight: placement?.maxHeight");
  });

  it("makes Calculation assist follow the project's standard", () => {
    const editor = read("src/components/editor/BuildingEditor.tsx");
    expect(editor).toContain("lightingStandardFromUi");
    expect(editor).toContain("assistTemplatesForStandard");
    expect(editor).toContain("assistTemplateBilingualLabel");
    expect(editor).toContain("lightingStandardAssistHeading");
    expect(editor).toContain("standardId: lightingStandardFromUi(scene.ui)");
    expect(editor).toContain('tx("Assist only — not certification. / 僅為輔助，不是認證。")');
    expect(editor).not.toContain("EN12464_TEMPLATES.map");
    expect(editor).not.toMatch(/Relux/);
  });

  it("documents the account default, new-project application, and assist-only stance in the user guide", () => {
    const guide = read("docs/USER_GUIDE.md");
    expect(guide).toContain("Default lighting standard");
    expect(guide).toContain("預設照明標準");
    expect(guide).toContain("EN 12464-1:2021");
    expect(guide).toMatch(/建立新專案時寫入該專案/);
    expect(guide).toMatch(/written into each new project/);
    expect(guide).toMatch(/不會改寫已建立的專案/);
    expect(guide).toMatch(/does not rewrite already-created projects/);
    expect(guide).toMatch(/沒有寫入標準的既有專案，仍使用今日的 EN 12464-1:2021 輔助/);
    expect(guide).toMatch(/Existing projects with no stored standard keep/);
    expect(guide).toMatch(/計算分頁的輔助範本、標籤與評核跟從該專案的標準/);
    expect(guide).toMatch(/Calculation assist templates, labels, and evaluation follow/);
    expect(guide).toMatch(/僅為輔助，不是認證/);
    expect(guide).toMatch(/assist only — not certification|Assist only — not certification|design assist only — not certification/);
    expect(guide).not.toMatch(/Relux/i);
  });
});
