import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildFullReportPdf, REPORT_FONT, REPORT_FONT_CJK, reportPdfPlainText } from "./index";
import {
  collectReportUserText,
  reportNeededCjkText,
  reportNeedsCjkFont,
  subsetTtf,
  textNeedsCjkFont,
  ttfCoversText,
  ttfMissingChars,
  vfsToBytes,
} from "./report-cjk-subset";
import { reportChromeCjkText } from "./report-lang";
import type { ProjectSceneV2, ResultsV2 } from "./types";

const scene: ProjectSceneV2 = {
  version: 2,
  storeys: [{ id: "s1", name: "Storey 1", elevationM: 0, heightM: 2.8 }],
  rooms: [
    {
      id: "r1",
      storeyId: "s1",
      name: "Office",
      polygon: [
        { x: 0, y: 0 },
        { x: 4, y: 0 },
        { x: 4, y: 4 },
        { x: 0, y: 4 },
      ],
      heightM: 2.8,
      workplaneHeightM: 0.75,
      reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
      calc: { gridSpacing: 0.5, interreflection: false, bounces: 0, computeUgr: false },
    },
  ],
  underlays: [],
  fixtureLibraryIds: ["lum1"],
  instances: [
    {
      instanceId: "i1",
      luminaireId: "lum1",
      storeyId: "s1",
      roomId: "r1",
      name: "L1 1",
      position: { x: 1.2, y: 2.3, z: 2.6 },
      rotationDeg: 0,
    },
  ],
  ui: { activeStoreyId: "s1", activeRoomId: "r1", viewMode: "top", tool: "select" },
};

const results: ResultsV2 = { version: 2, byRoomId: {} };

const chineseNames = {
  projectName: "灣仔鱲魚辦公室",
  orgName: "鑫囍燈飾",
  storeyName: "一樓",
  roomName: "會議室",
  fixtureName: "吊燈 A",
};

function namedScene(): ProjectSceneV2 {
  return {
    ...scene,
    storeys: [{ ...scene.storeys[0]!, name: chineseNames.storeyName }],
    rooms: [{ ...scene.rooms[0]!, name: chineseNames.roomName }],
    instances: [{ ...scene.instances[0]!, name: chineseNames.fixtureName }],
  };
}

const namedInput = {
  projectName: chineseNames.projectName,
  orgName: chineseNames.orgName,
  scene: namedScene(),
  results,
  photometry: {},
};

function sourceFont(): Uint8Array {
  const dirs = [
    path.resolve(__dirname, "../fonts/DroidSansFallback.ttf"),
    path.resolve(process.cwd(), "packages/project-io/fonts/DroidSansFallback.ttf"),
    path.resolve(process.cwd(), "public/fonts/DroidSansFallback.ttf"),
  ];
  for (const file of dirs) {
    try {
      return new Uint8Array(readFileSync(file));
    } catch {
      /* try next */
    }
  }
  throw new Error("DroidSansFallback.ttf is not available for tests");
}

function embeddedCjk(doc: ReturnType<typeof buildFullReportPdf>): Uint8Array {
  const vfs = doc.getFileFromVFS("DroidSansFallbackReport-Regular.ttf");
  expect(vfs).toBeTruthy();
  return vfsToBytes(vfs);
}

describe("report CJK subset", () => {
  it("subsets the source face to the requested characters without the rest of the typeface", () => {
    const needed = "灣仔鱲魚辦公室鑫囍燈飾ABCabc0123";
    const subset = subsetTtf(sourceFont(), needed);
    expect(subset.byteLength).toBeLessThan(120_000);
    expect(subset.byteLength).toBeLessThan(sourceFont().byteLength / 10);
    expect(ttfCoversText(subset, "灣仔鱲魚辦公室鑫囍燈飾")).toBe(true);
    expect(ttfMissingChars(subset, "照明報告")).toEqual(["照", "明", "報", "告"]);
  });

  it("collects official name fields and only asks for a CJK face when they need it", () => {
    expect(textNeedsCjkFont("Studio 5")).toBe(false);
    expect(textNeedsCjkFont(chineseNames.projectName)).toBe(true);
    expect(collectReportUserText(namedInput)).toContain("灣仔鱲魚辦公室");
    expect(collectReportUserText(namedInput)).toContain("鑫囍燈飾");
    expect(collectReportUserText(namedInput)).toContain("會議室");
    expect(reportNeedsCjkFont({ projectName: "Studio 5", scene, photometry: {} }, "en")).toBe(false);
    expect(reportNeedsCjkFont(namedInput, "en")).toBe(true);
    expect(reportNeedsCjkFont({ projectName: "Studio 5", scene, photometry: {} }, "zh")).toBe(true);
    const zhNeeded = reportNeededCjkText(namedInput, "zh");
    expect(zhNeeded).toContain("鱲");
    expect(zhNeeded).toContain("照");
    expect(zhNeeded).toContain("能耗");
    expect(zhNeeded).toContain("簡化");
    expect(reportChromeCjkText()).toContain("照");
    expect(reportChromeCjkText()).toContain("年照明能耗");
    expect(reportChromeCjkText()).toContain("簡化 LENI");
    expect(reportChromeCjkText()).toContain("裝置照明功率");
  });

  it("includes every official ZH Energy/LENI chrome character in the needed subset text", () => {
    const chrome = reportChromeCjkText();
    for (const part of [
      "年照明能耗",
      "簡化",
      "裝置照明功率",
      "總光通量",
      "絕對配光",
      "整體光效",
      "年運行時數",
      "在室係數",
      "恆照度係數",
      "日光依存係數",
      "在室控制",
      "手動開關",
      "恆照度控制",
      "無（關閉）",
      "按房間不同",
      "日光 Em",
      "平均 DF",
      "合併 Em",
      "電燈＋日光",
    ]) {
      expect(chrome).toContain(part);
    }
    const zhNeeded = reportNeededCjkText(
      { projectName: "Studio 5", scene, results, photometry: {} },
      "zh"
    );
    for (const ch of "年照明能耗簡化裝置") {
      expect(zhNeeded).toContain(ch);
    }
    const source = sourceFont();
    const cjkOnly = [...chrome].filter((ch) => /[\u2e80-\u9fff\uf900-\ufaff]/.test(ch)).join("");
    expect(ttfMissingChars(source, cjkOnly)).toEqual([]);
    expect(ttfCoversText(source, "年照明能耗簡化")).toBe(true);
  });
});

describe("official Full PDF name glyph coverage", () => {
  it("embeds user-entered Chinese names in a Traditional Chinese report", () => {
    const doc = buildFullReportPdf({ ...namedInput, lang: "zh" });
    const fonts = Object.keys(doc.getFontList());
    expect(fonts).toContain(REPORT_FONT_CJK);
    expect(fonts).toContain(REPORT_FONT);
    const cjk = embeddedCjk(doc);
    expect(ttfCoversText(cjk, "灣仔鱲魚辦公室鑫囍燈飾一樓會議室吊燈")).toBe(true);
    expect(ttfCoversText(cjk, "照明報告")).toBe(true);
    expect(ttfCoversText(cjk, "年照明能耗")).toBe(true);
    expect(ttfCoversText(cjk, "簡化")).toBe(true);
    expect(ttfCoversText(cjk, "裝置照明功率")).toBe(true);
    expect(cjk.byteLength).toBeLessThan(200_000);
    expect(cjk.byteLength).toBeLessThan(sourceFont().byteLength / 10);
  });

  it("embeds user-entered Chinese names in an English report without dropping those glyphs", () => {
    const doc = buildFullReportPdf({ ...namedInput, lang: "en" });
    const fonts = Object.keys(doc.getFontList());
    expect(fonts).toContain(REPORT_FONT);
    expect(fonts).toContain(REPORT_FONT_CJK);
    const cjk = embeddedCjk(doc);
    expect(ttfCoversText(cjk, "灣仔鱲魚辦公室鑫囍燈飾一樓會議室吊燈")).toBe(true);
    expect(cjk.byteLength).toBeLessThan(120_000);
    const text = reportPdfPlainText(doc);
    expect(text).toContain("Lighting Report");
    expect(text).toContain("灣仔鱲魚辦公室");
    expect(text).not.toContain("照明報告");
  });

  it("does not embed a CJK face in an English report when no name needs those glyphs", () => {
    const doc = buildFullReportPdf({
      projectName: "Studio 5",
      scene,
      results,
      photometry: {},
    });
    const fonts = Object.keys(doc.getFontList());
    expect(fonts).toContain(REPORT_FONT);
    expect(fonts).not.toContain(REPORT_FONT_CJK);
  });
});
