import { describe, expect, it } from "vitest";
import {
  buildFullReportPdf,
  REPORT_FONT,
  REPORT_FONT_CJK,
  reportPdfPlainText,
} from "./index";
import { REPORT_CHROME, reportChrome, reportText } from "./report-lang";
import type { ProjectSceneV2, ResultsV2 } from "./types";

function pdfText(doc: ReturnType<typeof buildFullReportPdf>): string {
  return reportPdfPlainText(doc);
}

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

const input = {
  projectName: "Studio 5",
  scene,
  results,
  photometry: {},
  shareUrl: "https://example.test/view/token-abc",
};

describe("official Full PDF language", () => {
  it("keeps English chrome when lang is omitted or English", () => {
    const text = pdfText(buildFullReportPdf(input));
    expect(text).toContain("Lighting Report");
    expect(text).toContain("Contents");
    expect(text).toContain("Project summary");
    expect(text).toContain("Annual lighting energy:");
    expect(text).toContain("Simplified LENI:");
    expect(text).toContain("Annual operating hours:");
    expect(text).toContain("Occupancy factor Fo:");
    expect(text).toContain("Constant-illuminance factor Fc:");
    expect(text).toContain("Daylight dependency factor Fd:");
    expect(text).toContain("Luminaire list");
    expect(text).toContain("Room list");
    expect(text).toContain("Calculation objects");
    expect(text).toContain("Lighting Plan");
    expect(text).toContain("Product sheets");
    expect(text).toContain("Luminaire schedule");
    expect(text).toContain("Legend");
    expect(text).toContain("Scale 1:");
    expect(text).toContain("View this project");
    expect(text).not.toContain("照明報告");
    expect(text).not.toContain("燈光平面圖");
    const fonts = Object.keys(buildFullReportPdf(input).getFontList());
    expect(fonts).toContain(REPORT_FONT);
  });

  it("prints Traditional Chinese chrome only when lang is zh", () => {
    const doc = buildFullReportPdf({ ...input, lang: "zh" });
    const text = pdfText(doc);
    expect(text).toContain("照明報告");
    expect(text).toContain("目錄");
    expect(text).toContain("專案摘要");
    expect(text).toContain("年照明能耗：");
    expect(text).toContain("簡化 LENI：");
    expect(text).toContain("年運行時數：");
    expect(text).toContain("在室係數 Fo：");
    expect(text).toContain("恆照度係數 Fc：");
    expect(text).toContain("日光依存係數 Fd：");
    expect(text).toContain("燈具列表");
    expect(text).toContain("房間列表");
    expect(text).toContain("計算物件");
    expect(text).toContain("燈光平面圖");
    expect(text).toContain("產品頁");
    expect(text).toContain("燈具明細表");
    expect(text).toContain("圖例");
    expect(text).toContain("比例 1:");
    expect(text).toContain("檢視此專案");
    expect(text).toContain("安裝高度");
    expect(text).not.toContain("Lighting Report");
    expect(text).not.toContain("Lighting Plan");
    expect(text).not.toContain("Luminaire schedule");
    expect(text).not.toContain("View this project");
    expect(text.split("\n")).not.toContain("Legend");
    expect(text).not.toContain("Scale 1:");
    const fonts = Object.keys(doc.getFontList());
    expect(fonts).toContain(REPORT_FONT_CJK);
    expect(fonts).toContain(REPORT_FONT);
  });

  it("resolves one language at a time for each chrome pair", () => {
    expect(reportText("en", "Cover", "封面")).toBe("Cover");
    expect(reportText("zh", "Cover", "封面")).toBe("封面");
    expect(reportChrome("en", "legend")).toBe("Legend");
    expect(reportChrome("zh", "legend")).toBe("圖例");
    expect(reportChrome("en", "illuminance")).toBe("Illuminance");
    expect(reportChrome("zh", "illuminance")).toBe("照度");
    expect(REPORT_CHROME.lightingPlan).toEqual(["Lighting Plan", "燈光平面圖"]);
  });
});
