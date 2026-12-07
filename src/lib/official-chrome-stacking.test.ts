import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const repoRoot = path.resolve(__dirname, "../..");

function read(rel: string): string {
  return readFileSync(path.join(repoRoot, rel), "utf8");
}

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function skipBlock(css: string, openBrace: number): number {
  let depth = 0;
  for (let i = openBrace; i < css.length; i++) {
    const ch = css[i];
    if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return css.length - 1;
}

function parseDeclarations(body: string): Record<string, string> {
  const decls: Record<string, string> = {};
  for (const chunk of body.split(";")) {
    const trimmed = chunk.trim();
    if (!trimmed) continue;
    const colon = trimmed.indexOf(":");
    if (colon < 0) continue;
    decls[trimmed.slice(0, colon).trim().toLowerCase()] = trimmed.slice(colon + 1).trim();
  }
  return decls;
}

function splitSelectors(selectorText: string): string[] {
  const parts: string[] = [];
  let current = "";
  let depth = 0;
  for (const ch of selectorText) {
    if (ch === "(") depth += 1;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function parseTopLevelRules(cssText: string): { selectors: string[]; declarations: Record<string, string> }[] {
  const css = stripComments(cssText);
  const rules: { selectors: string[]; declarations: Record<string, string> }[] = [];
  let i = 0;
  while (i < css.length) {
    const start = css.slice(i).search(/\S/);
    if (start < 0) break;
    i += start;
    if (css.startsWith("@", i)) {
      const brace = css.indexOf("{", i);
      if (brace < 0) break;
      i = skipBlock(css, brace) + 1;
      continue;
    }
    const brace = css.indexOf("{", i);
    if (brace < 0) break;
    const selectorText = css.slice(i, brace).trim();
    const end = skipBlock(css, brace);
    const body = css.slice(brace + 1, end);
    if (!body.includes("{")) {
      rules.push({
        selectors: splitSelectors(selectorText),
        declarations: parseDeclarations(body),
      });
    }
    i = end + 1;
  }
  return rules;
}

function mergedDecls(
  rules: { selectors: string[]; declarations: Record<string, string> }[],
  selector: string,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const rule of rules) {
    if (rule.selectors.includes(selector)) Object.assign(out, rule.declarations);
  }
  return out;
}

function parseRootVars(cssText: string): Record<string, string> {
  const css = stripComments(cssText);
  const match = css.match(/:root\s*\{/);
  if (!match || match.index == null) return {};
  const open = css.indexOf("{", match.index);
  const end = skipBlock(css, open);
  return parseDeclarations(css.slice(open + 1, end));
}

function cssNumber(value: string | undefined): number {
  expect(value, "expected a numeric CSS value").toBeDefined();
  const n = Number(String(value).trim());
  expect(Number.isFinite(n), `not a number: ${value}`).toBe(true);
  return n;
}

function zIndexValue(decls: Record<string, string>, vars: Record<string, string>): number {
  const raw = decls["z-index"];
  expect(raw, `missing z-index in ${JSON.stringify(decls)}`).toBeDefined();
  const trimmed = raw.trim();
  const varMatch = trimmed.match(/^var\((--official-stack-(?:editor|chrome|header|popover|fullscreen(?:-rails)?))\)$/);
  if (varMatch) return cssNumber(vars[varMatch[1]]);
  return cssNumber(trimmed);
}

const css = read("src/app/globals.css");
const rules = parseTopLevelRules(css);
const vars = parseRootVars(css);

describe("official popovers and dialogs stack above the plan and canvas", () => {
  it("defines a header-above-chrome stacking scale below official modal layers", () => {
    const editor = cssNumber(vars["--official-stack-editor"]);
    const chrome = cssNumber(vars["--official-stack-chrome"]);
    const header = cssNumber(vars["--official-stack-header"]);
    const fullscreen = cssNumber(vars["--official-stack-fullscreen"]);
    const rails = cssNumber(vars["--official-stack-fullscreen-rails"]);
    const popover = cssNumber(vars["--official-stack-popover"]);
    expect(editor).toBeLessThan(chrome);
    expect(chrome).toBeLessThan(header);
    expect(header).toBeLessThan(fullscreen);
    expect(fullscreen).toBeLessThan(rails);
    expect(rails).toBeLessThan(popover);
    expect(fullscreen).toBe(100);
    expect(rails).toBe(101);
    expect(popover).toBe(110);
    expect(header).toBeLessThan(100);
    expect(header).toBeLessThan(200);
    expect(fullscreen).toBeLessThan(200);
    expect(popover).toBeLessThan(200);
  });

  it("gives the app header a stacking context above the editor and visible overflow for the Account menu", () => {
    const header = mergedDecls(rules, ".app-shell > header");
    expect(header.position).toBe("relative");
    expect(header.overflow).toBe("visible");
    expect(zIndexValue(header, vars)).toBe(cssNumber(vars["--official-stack-header"]));

    const editorHeader = mergedDecls(rules, "body:has(.cad-editor-root) header");
    expect(editorHeader.position).toBe("relative");
    expect(editorHeader.overflow).toBe("visible");
    expect(zIndexValue(editorHeader, vars)).toBe(cssNumber(vars["--official-stack-header"]));

    const popover = mergedDecls(rules, ".account-popover");
    expect(popover.position).toBe("fixed");
    expect(zIndexValue(popover, vars)).toBe(cssNumber(vars["--official-stack-popover"]));
    expect(zIndexValue(popover, vars)).toBeGreaterThan(cssNumber(vars["--official-stack-header"]));
    expect(zIndexValue(popover, vars)).toBeLessThan(200);
    expect((popover["overflow-y"] ?? "").toLowerCase()).toBe("auto");
    expect(popover["max-height"]).toBeTruthy();

    const navAuth = read("src/components/NavAuth.tsx");
    expect(navAuth).toContain('className="account-popover"');
    expect(navAuth).toContain("OfficialFloating");
    expect(navAuth).toContain("useOfficialFloatingPlacement");
    expect(navAuth).toContain("maxHeight: placement?.maxHeight");
    expect(navAuth).not.toMatch(/absolute[^\n]*account-popover|account-popover[^\n]*absolute/);
    const shell = read("src/components/AppShell.tsx");
    expect(shell).toContain("<NavAuth");
    expect(shell).toMatch(/<header[\s\S]*<NavAuth/);
  });

  it("signed-in header opens Account settings from the email control only", () => {
    const navAuth = read("src/components/NavAuth.tsx");
    // One .nav-account-btn: the email. No separate Account / 帳戶 header button.
    expect(navAuth).toContain('className="nav-account-btn"');
    expect(navAuth).not.toContain("hidden sm:inline-flex");
    expect(navAuth).not.toContain("sm:hidden");
    expect(navAuth).not.toMatch(
      /className="nav-account-btn[^"]*"\s*[\s\S]*?\{\s*tx\("Account \/ 帳戶"\)\s*\}/,
    );
    expect(navAuth).toContain("{email}");
    expect(navAuth).toContain('tx("Sign out / 登出")');
    expect(navAuth).toContain('tx("Sign in / 登入")');
    expect(navAuth).toContain('tx("Get started / 開始使用")');
    // Placement still anchors on .nav-account-btn (single control is fine).
    expect(navAuth).toContain("officialVisibleAccountButton");
    expect(navAuth).toContain('.nav-account-btn');

    const guide = read("docs/USER_GUIDE.md");
    expect(guide).toMatch(/按你的電郵開啟 \*\*Account settings\*\*/);
    expect(guide).toMatch(/click your email in the header to open \*\*Account settings\*\*/);
    expect(guide).not.toMatch(/DIALux/i);
  });

  it("keeps editor chrome popovers above the plan and traps canvas z-index in the editor body", () => {
    const chrome = mergedDecls(rules, ".cad-chrome");
    expect(chrome.position).toBe("relative");
    expect(chrome.overflow).toBe("visible");
    expect(zIndexValue(chrome, vars)).toBe(cssNumber(vars["--official-stack-chrome"]));

    const body = mergedDecls(rules, ".cad-body");
    expect(body.position).toBe("relative");
    expect(body.overflow).toBe("hidden");
    expect(zIndexValue(body, vars)).toBe(cssNumber(vars["--official-stack-editor"]));
    expect(zIndexValue(body, vars)).toBeLessThan(zIndexValue(chrome, vars));
  });

  it("keeps official wait and modal backdrops above the header and fullscreen", () => {
    const headerZ = cssNumber(vars["--official-stack-header"]);
    const fullscreenZ = cssNumber(vars["--official-stack-fullscreen"]);
    const wait = mergedDecls(rules, ".official-wait-backdrop");
    const pdf = mergedDecls(rules, ".official-pdf-export-backdrop");
    const discard = mergedDecls(rules, ".discard-results-backdrop");
    const reminder = mergedDecls(rules, ".save-reminder-backdrop");
    const build = mergedDecls(rules, ".build-model-first-backdrop");
    const ldt = mergedDecls(rules, ".generate-ldt-backdrop");
    const scale = mergedDecls(rules, ".falsecolor-template-backdrop");
    const library = mergedDecls(rules, ".library-import-backdrop");

    for (const [name, decls] of Object.entries({
      wait,
      pdf,
      discard,
      reminder,
      build,
      ldt,
      scale,
      library,
    })) {
      expect(decls.position, name).toBe("fixed");
      const z = zIndexValue(decls, vars);
      expect(z, name).toBeGreaterThan(headerZ);
      expect(z, name).toBeGreaterThan(fullscreenZ);
      expect(z, name).toBeGreaterThanOrEqual(200);
    }
    expect(zIndexValue(wait, vars)).toBe(210);
    expect(zIndexValue(wait, vars)).toBeGreaterThan(zIndexValue(pdf, vars));

    const editor = read("src/components/editor/BuildingEditor.tsx");
    expect(editor).toContain("editor-fullscreen-viewport");
    expect(editor).toContain("official-editor-fullscreen");
    expect(editor).not.toMatch(/fixed inset-0 z-\[100\]/);

    const fullscreenViewport = mergedDecls(rules, ".editor-fullscreen-viewport");
    expect(fullscreenViewport.position).toBe("fixed");
    expect(zIndexValue(fullscreenViewport, vars)).toBe(fullscreenZ);

    const liftedBody = mergedDecls(rules, "body.official-editor-fullscreen .cad-body");
    expect(zIndexValue(liftedBody, vars)).toBe(fullscreenZ);
    expect(zIndexValue(liftedBody, vars)).toBeGreaterThan(headerZ);
    expect(cssNumber(vars["--official-stack-popover"])).toBeGreaterThan(zIndexValue(liftedBody, vars));
    expect(zIndexValue(liftedBody, vars)).toBeLessThan(200);

    const viewbarFs = mergedDecls(rules, ".editor-view-cluster .editor-viewbar__fullscreen");
    expect(viewbarFs.color).toBe("#eef3f6");
  });

  it("portals official wait and modal dialogs to document.body", () => {
    const overlay = read("src/components/OfficialOverlay.tsx");
    expect(overlay).toContain("createPortal");
    expect(overlay).toContain("document.body");
    expect(overlay).toContain("export function OfficialOverlay");

    const dialogs = [
      "src/components/OfficialWaitDialog.tsx",
      "src/components/LibraryImportNameDialog.tsx",
      "src/components/editor/DiscardResultsDialog.tsx",
      "src/components/editor/OfficialFullPdfExportDialog.tsx",
      "src/components/editor/BuildModelFirstDialog.tsx",
      "src/components/editor/AskBuildAfterPlanDialog.tsx",
      "src/components/editor/GenerateLdtDialog.tsx",
      "src/components/editor/SaveReminderDialog.tsx",
      "src/components/editor/FalseColorScaleTemplateDialogs.tsx",
    ];
    for (const rel of dialogs) {
      const src = read(rel);
      expect(src, rel).toContain("OfficialOverlay");
      expect(src, rel).toMatch(/<OfficialOverlay>/);
    }
    expect(read("src/components/OfficialWaitDialog.tsx")).toContain("official-wait-backdrop");
    // Wait dialog remains non-dismissible.
    const wait = read("src/components/OfficialWaitDialog.tsx");
    expect(wait).not.toMatch(/onClick/);
    expect(wait).not.toMatch(/<button/i);
  });

  it("lets Calculation property controls receive clicks in official fullscreen", () => {
    const fullscreenZ = cssNumber(vars["--official-stack-fullscreen"]);
    const railsZ = cssNumber(vars["--official-stack-fullscreen-rails"]);
    const popoverZ = cssNumber(vars["--official-stack-popover"]);

    const leftRail = mergedDecls(rules, "body.official-editor-fullscreen .cad-left");
    const rightRail = mergedDecls(rules, "body.official-editor-fullscreen .cad-right");
    expect(leftRail.position).toBe("relative");
    expect(rightRail.position).toBe("relative");
    expect(zIndexValue(leftRail, vars)).toBe(railsZ);
    expect(zIndexValue(rightRail, vars)).toBe(railsZ);
    expect(railsZ).toBeGreaterThan(fullscreenZ);
    expect((leftRail["pointer-events"] ?? "").toLowerCase()).toBe("auto");
    expect((rightRail["pointer-events"] ?? "").toLowerCase()).toBe("auto");

    // Desktop gutters keep the fixed plan inside the centre column so it does
    // not paint over Calculation property draw / name / height / tilt controls.
    expect(css).toMatch(
      /@media\s*\(\s*min-width:\s*1101px\s*\)\s*\{[\s\S]*?body\.official-editor-fullscreen \.cad-body:not\(\.cad-body--no-right\):not\(\.cad-body--min-right\) \.editor-fullscreen-viewport\s*\{[^}]*right:\s*288px/s,
    );
    expect(css).toMatch(
      /@media\s*\(\s*min-width:\s*1101px\s*\)\s*\{[\s\S]*?body\.official-editor-fullscreen \.cad-body:not\(\.cad-body--no-left\):not\(\.cad-body--min-left\) \.editor-fullscreen-viewport\s*\{[^}]*left:\s*248px/s,
    );
    expect(css).toMatch(
      /@media\s*\(\s*min-width:\s*1101px\s*\)\s*\{[\s\S]*?body\.official-editor-fullscreen \.cad-body\.cad-body--min-right \.editor-fullscreen-viewport\s*\{[^}]*right:\s*28px/s,
    );
    expect(css).toMatch(
      /@media\s*\(\s*min-width:\s*1101px\s*\)\s*\{[\s\S]*?body\.official-editor-fullscreen \.cad-body\.cad-body--min-left \.editor-fullscreen-viewport\s*\{[^}]*left:\s*28px/s,
    );

    // Narrow stacked layout: top/bottom gutters match stacked rail row caps so
    // Building / Calculation controls receive clicks (not covered by inset:0).
    expect(css).toMatch(
      /@media\s*\(\s*max-width:\s*1100px\s*\)\s*\{[\s\S]*?body\.official-editor-fullscreen \.cad-body:not\(\.cad-body--no-left\):not\(\.cad-body--min-left\) \.editor-fullscreen-viewport\s*\{[^}]*top:\s*11rem/s,
    );
    expect(css).toMatch(
      /@media\s*\(\s*max-width:\s*1100px\s*\)\s*\{[\s\S]*?body\.official-editor-fullscreen \.cad-body\.cad-body--min-left \.editor-fullscreen-viewport\s*\{[^}]*top:\s*28px/s,
    );
    expect(css).toMatch(
      /@media\s*\(\s*max-width:\s*1100px\s*\)\s*\{[\s\S]*?body\.official-editor-fullscreen \.cad-body:not\(\.cad-body--no-right\):not\(\.cad-body--min-right\) \.editor-fullscreen-viewport\s*\{[^}]*bottom:\s*14rem/s,
    );
    expect(css).toMatch(
      /@media\s*\(\s*max-width:\s*1100px\s*\)\s*\{[\s\S]*?body\.official-editor-fullscreen \.cad-body\.cad-body--min-right \.editor-fullscreen-viewport\s*\{[^}]*bottom:\s*28px/s,
    );
    // Isolate the narrow fullscreen gutter @media block and confirm it uses
    // top/bottom, not the desktop left/right gutters.
    const stackedMarker = "Narrow stacked layout";
    const stackedIdx = css.indexOf(stackedMarker);
    expect(stackedIdx).toBeGreaterThanOrEqual(0);
    const stackedMediaIdx = css.indexOf("@media", stackedIdx);
    expect(stackedMediaIdx).toBeGreaterThan(stackedIdx);
    const stackedOpen = css.indexOf("{", stackedMediaIdx);
    const stackedClose = skipBlock(css, stackedOpen);
    const stackedFsBody = css.slice(stackedOpen + 1, stackedClose);
    expect(stackedFsBody).toContain(".editor-fullscreen-viewport");
    expect(stackedFsBody).toMatch(
      /body\.official-editor-fullscreen[\s\S]*\.editor-fullscreen-viewport\s*\{[^}]*top:\s*11rem/s,
    );
    expect(stackedFsBody).toMatch(
      /body\.official-editor-fullscreen[\s\S]*\.editor-fullscreen-viewport\s*\{[^}]*bottom:\s*14rem/s,
    );
    expect(stackedFsBody).not.toMatch(
      /body\.official-editor-fullscreen[\s\S]*\.editor-fullscreen-viewport\s*\{[^}]*(?:left:\s*248px|right:\s*288px)/s,
    );

    // HelpTips / Account stay above the fullscreen plan so rail tips are not covered.
    expect(popoverZ).toBeGreaterThan(railsZ);
    expect(popoverZ).toBeGreaterThan(fullscreenZ);

    const editor = read("src/components/editor/BuildingEditor.tsx");
    expect(editor).toContain('data-cad-right-rail=""');
    expect(editor).toContain("editor-fullscreen-viewport");
    // Exit fullscreen stays inside the view cluster (centre column), not under the right rail.
    expect(editor).toContain('tx("Exit fullscreen / 退出全螢幕")');
    expect(editor).toContain("editor-viewbar__fullscreen");
  });

  it("portals official HelpTips so rail and viewport overflow cannot clip them", () => {
    const help = read("src/components/HelpTip.tsx");
    expect(help).toContain("OfficialFloating");
    expect(help).toContain("useOfficialFloatingPlacement");
    expect(help).toContain("official-help-tip");
    expect(help).toContain("resolveOfficialTip");
    expect(help).not.toMatch(/absolute z-20 right-0 top-full/);

    expect(help).toContain("maxHeight: placement?.maxHeight");
    const tip = mergedDecls(rules, ".official-help-tip");
    expect(tip.position).toBe("fixed");
    expect(zIndexValue(tip, vars)).toBe(cssNumber(vars["--official-stack-popover"]));
    expect(zIndexValue(tip, vars)).toBeLessThan(200);
    expect((tip["overflow-y"] ?? "").toLowerCase()).toBe("auto");

    const overlay = read("src/components/OfficialOverlay.tsx");
    expect(overlay).toContain("export function OfficialFloating");
    expect(overlay).toContain("document.body");

    const leftRight = {
      ...mergedDecls(rules, ".cad-left,.cad-right"),
      ...mergedDecls(rules, ".cad-left"),
      ...mergedDecls(rules, ".cad-right"),
    };
    const overflowY = (leftRight["overflow-y"] ?? leftRight.overflow ?? "").toLowerCase();
    expect(overflowY).toMatch(/auto|scroll/);

    const viewport = mergedDecls(rules, ".cad-viewport-wrap");
    expect((viewport.overflow ?? "").toLowerCase()).toBe("hidden");
  });
});
