import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "../..");

function read(rel: string) {
  return readFileSync(path.join(root, rel), "utf8");
}

describe("official dark-dialog secondary button contrast", () => {
  const css = read("src/app/globals.css");

  it("uses light secondary button text on official dark dialogs, not --ink", () => {
    const start = css.indexOf("Official dark dialogs: default .btn-secondary");
    expect(start).toBeGreaterThan(0);
    const block = css.slice(start, start + 1600);
    for (const sel of [
      ".save-reminder-dialog .btn-secondary",
      ".build-model-first-dialog .btn-secondary",
      ".official-wait-dialog .btn-secondary",
      ".official-pdf-export-dialog .btn-secondary",
      ".discard-results-dialog .btn-secondary",
      ".falsecolor-template-dialog .btn-secondary",
      ".library-import-dialog .btn-secondary",
      ".generate-ldt-dialog .btn-secondary",
    ]) {
      expect(block).toContain(sel);
    }
    expect(block).toContain("color: #e8eef2");
    expect(block).toContain("border-color: #8aa0ab");
    expect(block).not.toContain("color: var(--ink)");
  });

  it("does not restyle light admin modal secondary buttons as dark-dialog actions", () => {
    const start = css.indexOf("Official dark dialogs: default .btn-secondary");
    const block = css.slice(start, start + 1600);
    expect(block).not.toContain(".admin-modal .btn-secondary");
  });
});
