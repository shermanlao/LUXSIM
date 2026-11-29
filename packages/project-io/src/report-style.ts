/** Official Full PDF typography and colour — one typeface, fixed sizes per role. */

import type { jsPDF } from "jspdf";
import { bytesToVfs as subsetBytesToVfs, subsetTtf, vfsToBytes } from "./report-cjk-subset";

export const REPORT_FONT = "SourceSans3";
export const REPORT_FONT_FILE_REGULAR = "SourceSans3-Regular.ttf";
export const REPORT_FONT_FILE_BOLD = "SourceSans3-Bold.ttf";
/** CJK face registered in the Full PDF (a per-report subset of Droid Sans Fallback). */
export const REPORT_FONT_CJK = "DroidSansFallbackReport";
export const REPORT_FONT_CJK_FILE = "DroidSansFallbackReport-Regular.ttf";
/** Full Droid Sans Fallback, used only as the source for a per-report glyph subset. */
export const REPORT_FONT_CJK_SOURCE_FILE = "DroidSansFallback.ttf";

/** Point sizes. Same role always uses the same size across the report. */
export const TYPE = {
  coverKicker: 10,
  coverTitle: 22,
  coverProject: 18,
  section: 16,
  subhead: 12,
  body: 10,
  table: 8,
  caption: 8,
  headerMeta: 8,
  footer: 8,
} as const;

export const INK = { r: 18, g: 32, b: 42 };
export const ACCENT = { r: 196, g: 92, b: 38 };
export const ACCENT2 = { r: 31, g: 111, b: 139 };
export const MUTED = { r: 90, g: 104, b: 112 };
export const RULE = { r: 190, g: 200, b: 206 };
export const TABLE_HEAD = { r: 226, g: 236, b: 240 };
export const TABLE_ALT = { r: 247, g: 250, b: 251 };
export const HEADER_LINE = { r: 196, g: 92, b: 38 };

export type ReportFontBinaries = {
  regular: string;
  bold: string;
  /** Full (or fallback) Droid Sans Fallback, not the per-report subset. */
  cjkSource?: string;
  /** Prepared subset for the current report, when already built. */
  cjkRegular?: string;
  cjkBold?: string;
};

let cached: ReportFontBinaries | null = null;

function bytesToVfs(bytes: Uint8Array): string {
  let s = "";
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    s += String.fromCharCode(...bytes.subarray(i, Math.min(i + step, bytes.length)));
  }
  return s;
}

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof document !== "undefined";
}

function readFontPairFromDisk(): ReportFontBinaries | null {
  if (isBrowser()) return null;
  try {
    // Loaded only in Node (tests / sync PDF). Avoid a static import so the
    // editor bundle does not pull in `fs`.
    const fs = require("node:fs") as typeof import("node:fs");
    const path = require("node:path") as typeof import("node:path");
    const dirs: string[] = [];
    if (typeof __dirname !== "undefined") {
      dirs.push(path.resolve(__dirname, "../fonts"));
    }
    try {
      dirs.push(path.resolve(path.dirname(new URL(import.meta.url).pathname), "../fonts"));
    } catch {
      /* import.meta may be unavailable */
    }
    if (typeof process !== "undefined" && process.cwd) {
      dirs.push(path.resolve(process.cwd(), "packages/project-io/fonts"));
      dirs.push(path.resolve(process.cwd(), "public/fonts"));
    }
    for (const dir of dirs) {
      const regularPath = path.join(dir, REPORT_FONT_FILE_REGULAR);
      const boldPath = path.join(dir, REPORT_FONT_FILE_BOLD);
      if (!fs.existsSync(regularPath) || !fs.existsSync(boldPath)) continue;
      const sourcePath = path.join(dir, REPORT_FONT_CJK_SOURCE_FILE);
      const subsetPath = path.join(dir, REPORT_FONT_CJK_FILE);
      const cjkPath = fs.existsSync(sourcePath) ? sourcePath : fs.existsSync(subsetPath) ? subsetPath : "";
      const cjk = cjkPath ? bytesToVfs(new Uint8Array(fs.readFileSync(cjkPath))) : undefined;
      return {
        regular: bytesToVfs(new Uint8Array(fs.readFileSync(regularPath))),
        bold: bytesToVfs(new Uint8Array(fs.readFileSync(boldPath))),
        ...(cjk ? { cjkSource: cjk } : {}),
      };
    }
  } catch {
    return null;
  }
  return null;
}

/** Node / tests: load Source Sans 3 and the CJK source face from the repo fonts folder. */
export function loadReportFontsSync(): ReportFontBinaries | null {
  if (cached?.regular && cached.bold) {
    if (cached.cjkSource) return cached;
    const fromDisk = readFontPairFromDisk();
    if (fromDisk?.cjkSource) {
      cached = { ...cached, cjkSource: fromDisk.cjkSource };
    }
    return cached;
  }
  const fromDisk = readFontPairFromDisk();
  if (fromDisk) cached = fromDisk;
  return cached;
}

/** Browser export fetches /fonts; Node falls back to the repo copies. */
export async function loadReportFonts(lang: "en" | "zh" = "en", needCjk = lang === "zh"): Promise<ReportFontBinaries | null> {
  if (cached?.regular && cached.bold && (!needCjk || cached.cjkSource)) return cached;
  if (isBrowser() && typeof fetch === "function") {
    try {
      const latinReady = Boolean(cached?.regular && cached.bold);
      const jobs: Promise<void>[] = [];
      if (!latinReady) {
        jobs.push(
          (async () => {
            const [regularRes, boldRes] = await Promise.all([
              fetch(`/fonts/${REPORT_FONT_FILE_REGULAR}`),
              fetch(`/fonts/${REPORT_FONT_FILE_BOLD}`),
            ]);
            if (regularRes.ok && boldRes.ok) {
              const regular = bytesToVfs(new Uint8Array(await regularRes.arrayBuffer()));
              const bold = bytesToVfs(new Uint8Array(await boldRes.arrayBuffer()));
              cached = { ...(cached ?? { regular, bold }), regular, bold };
            }
          })()
        );
      }
      if (needCjk && !cached?.cjkSource) {
        jobs.push(
          (async () => {
            const cjkRes = await fetch(`/fonts/${REPORT_FONT_CJK_SOURCE_FILE}`);
            const fallback = cjkRes.ok ? cjkRes : await fetch(`/fonts/${REPORT_FONT_CJK_FILE}`);
            if (fallback.ok) {
              const cjk = bytesToVfs(new Uint8Array(await fallback.arrayBuffer()));
              if (cached) cached = { ...cached, cjkSource: cjk };
            }
          })()
        );
      }
      await Promise.all(jobs);
      if (cached?.regular && cached.bold && (!needCjk || cached.cjkSource)) return cached;
    } catch {
      /* fall through */
    }
  }
  return loadReportFontsSync();
}

export function prepareReportFontBinaries(
  fonts: ReportFontBinaries | null,
  neededText: string,
  useCjk: boolean
): ReportFontBinaries | null {
  if (!fonts || !useCjk || !fonts.cjkSource) return fonts;
  try {
    const subset = subsetBytesToVfs(subsetTtf(vfsToBytes(fonts.cjkSource), neededText));
    return { ...fonts, cjkRegular: subset, cjkBold: subset };
  } catch {
    // Do not embed the complete CJK source face. Official chrome typography
    // still uses Source Sans 3; name glyphs would be missing until subsetting works.
    return fonts;
  }
}

export function registerReportFonts(
  doc: jsPDF,
  fonts: ReportFontBinaries | null,
  lang: "en" | "zh" = "en",
  useCjk = lang === "zh"
): boolean {
  if (!fonts) {
    doc.setFont("helvetica", "normal");
    return false;
  }
  try {
    doc.addFileToVFS(REPORT_FONT_FILE_REGULAR, fonts.regular);
    doc.addFont(REPORT_FONT_FILE_REGULAR, REPORT_FONT, "normal");
    doc.addFileToVFS(REPORT_FONT_FILE_BOLD, fonts.bold);
    doc.addFont(REPORT_FONT_FILE_BOLD, REPORT_FONT, "bold");
    const embedCjk = useCjk && Boolean(fonts.cjkRegular);
    if (embedCjk) {
      const cjk = fonts.cjkRegular!;
      const cjkBold = fonts.cjkBold ?? cjk;
      doc.addFileToVFS(REPORT_FONT_CJK_FILE, cjk);
      doc.addFont(REPORT_FONT_CJK_FILE, REPORT_FONT_CJK, "normal");
      doc.addFileToVFS(`bold-${REPORT_FONT_CJK_FILE}`, cjkBold);
      doc.addFont(`bold-${REPORT_FONT_CJK_FILE}`, REPORT_FONT_CJK, "bold");
      doc.setFont(REPORT_FONT_CJK, "normal");
    } else {
      doc.setFont(REPORT_FONT, "normal");
    }
    return true;
  } catch {
    doc.setFont("helvetica", "normal");
    return false;
  }
}

export function reportFontFamily(registered: boolean, lang: "en" | "zh" = "en", hasCjk = false): string {
  if (registered && lang === "zh" && hasCjk) return REPORT_FONT_CJK;
  return registered ? REPORT_FONT : "helvetica";
}

export function setReportRgb(
  doc: jsPDF,
  which: "text" | "draw" | "fill",
  color: { r: number; g: number; b: number }
) {
  if (which === "text") doc.setTextColor(color.r, color.g, color.b);
  else if (which === "draw") doc.setDrawColor(color.r, color.g, color.b);
  else doc.setFillColor(color.r, color.g, color.b);
}
