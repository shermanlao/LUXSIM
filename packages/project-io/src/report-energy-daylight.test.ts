import { describe, expect, it } from "vitest";
import type { CalcResults, DaylightResults, CombinedIlluminanceResults } from "../../solver/src/types";
import { buildFullReportPdf, reportPdfPlainText } from "./index";
import {
  reportChromeCjkText,
  reportCombinedResultRows,
  reportCombinedSourceLabel,
  reportDaylightResultRows,
  reportEnergySettingsLines,
  reportProjectSummaryLines,
  reportResultsRows,
  reportSkyTypeLabel,
} from "./report-lang";
import type { ProjectSceneV2, ResultsV2 } from "./types";

function pdfText(doc: ReturnType<typeof buildFullReportPdf>): string {
  return reportPdfPlainText(doc);
}

const baseScene: ProjectSceneV2 = {
  version: 2,
  storeys: [{ id: "s1", name: "Storey 1", elevationM: 0, heightM: 2.8 }],
  rooms: [
    {
      id: "r1",
      storeyId: "s1",
      name: "Office",
      polygon: [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
        { x: 0, y: 10 },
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
      name: "L1",
      position: { x: 5, y: 5, z: 2.6 },
      rotationDeg: 0,
    },
  ],
  energy: {
    annualOperatingHours: 2500,
    occupancyFactor: 0.9,
    constantIlluminanceFactor: 0.8,
    daylightDependencyFactor: 0.7,
  },
  ui: { activeStoreyId: "s1", activeRoomId: "r1", viewMode: "top", tool: "select" },
};

function electricResults(): CalcResults {
  return {
    version: 1,
    grid: {
      originX: 0.25,
      originY: 0.25,
      spacing: 0.5,
      nx: 2,
      ny: 2,
      z: 0.75,
      lux: [400, 420, 410, 430],
    },
    summary: {
      eave: 415,
      emin: 400,
      emax: 430,
      uo: 0.93,
      ugr: null,
      lpd: 4.8,
      totalWatts: 480,
      areaM2: 100,
    },
    meta: {
      interreflection: false,
      bounces: 0,
      calculatedAt: "2026-12-05T00:00:00.000Z",
      disclaimer: "electric",
    },
  };
}

function overcastDaylight(): DaylightResults {
  return {
    version: 1,
    skyType: "cie_overcast",
    designOutdoorHorizontalLux: 10000,
    outdoorHorizontalLux: 10000,
    grid: {
      originX: 0.25,
      originY: 0.25,
      spacing: 0.5,
      nx: 2,
      ny: 2,
      z: 0.75,
      lux: [200, 210, 205, 215],
      df: [0.02, 0.021, 0.0205, 0.0215],
    },
    summary: {
      eave: 207.5,
      emin: 200,
      emax: 215,
      uo: 0.96,
      dfAve: 0.02075,
      dfMin: 0.02,
      dfMax: 0.0215,
    },
    meta: {
      method: "direct_sky_cie_overcast",
      calculatedAt: "2026-12-05T00:00:00.000Z",
      disclaimer: "daylight",
    },
  };
}

function combinedResults(): CombinedIlluminanceResults {
  return {
    version: 1,
    source: "electric+daylight",
    grid: {
      originX: 0.25,
      originY: 0.25,
      spacing: 0.5,
      nx: 2,
      ny: 2,
      z: 0.75,
      lux: [600, 630, 615, 645],
    },
    summary: { eave: 622.5, emin: 600, emax: 645, uo: 0.96 },
    meta: {
      calculatedAt: "2026-12-05T00:00:00.000Z",
      disclaimer: "combined",
    },
  };
}

describe("report energy settings and daylight language builders", () => {
  it("prints hours, Fo, Fc, and Fd in EN and ZH project-summary and room-results builders", () => {
    const settings = {
      annualOperatingHours: "2500 h/a",
      occupancyFactor: "0.90",
      constantIlluminanceFactor: "0.80",
      daylightDependencyFactor: "0.70",
    };
    const enSettings = reportEnergySettingsLines("en", settings);
    const zhSettings = reportEnergySettingsLines("zh", settings);
    expect(enSettings.join("\n")).toContain("Annual operating hours: 2500 h/a");
    expect(enSettings.join("\n")).toContain("Occupancy factor Fo: 0.90");
    expect(enSettings.join("\n")).toContain("Constant-illuminance factor Fc: 0.80");
    expect(enSettings.join("\n")).toContain("Daylight dependency factor Fd: 0.70");
    expect(zhSettings.join("\n")).toContain("年運行時數：2500 h/a");
    expect(zhSettings.join("\n")).toContain("在室係數 Fo：0.90");
    expect(zhSettings.join("\n")).toContain("恆照度係數 Fc：0.80");
    expect(zhSettings.join("\n")).toContain("日光依存係數 Fd：0.70");

    const enSummary = reportProjectSummaryLines("en", {
      storeys: 1,
      rooms: 1,
      instances: 1,
      products: 1,
      floorArea: "100.00 m²",
      installedPower: "480.0 W",
      annualEnergy: "672.0 kWh/a",
      leni: "6.72 kWh/m²·a",
      ...settings,
      totalFlux: null,
      efficacy: null,
    }).join("\n");
    expect(enSummary).toContain("Annual operating hours: 2500 h/a");
    expect(enSummary).toContain("Daylight dependency factor Fd: 0.70");

    const zhRows = reportResultsRows("zh", {
      ePerp: "415 lx",
      maintainedEm: "332 lx",
      uo: "0.93",
      lpd: "4.80 W/m²",
      lpdWp: "1.16 W/m²/100 lx",
      lpdRoom: "1.16 W/m²/100 lx",
      installedPower: "480.0 W",
      annualEnergy: "672.0 kWh/a",
      leni: "6.72 kWh/m²·a",
      ...settings,
    }).join("\n");
    expect(zhRows).toContain("年運行時數：2500 h/a");
    expect(zhRows).toContain("在室係數 Fo：0.90");
    expect(zhRows).toContain("恆照度係數 Fc：0.80");
    expect(zhRows).toContain("日光依存係數 Fd：0.70");
  });

  it("prints daylight and combined figures only when supplied", () => {
    const daylight = reportDaylightResultRows("en", {
      daylightEm: "208 lx",
      skyTypeLabel: reportSkyTypeLabel("en", "cie_overcast"),
      dfAvg: "2.08 %",
      eext: "10000 lx",
      daylightUo: "0.96",
    }).join("\n");
    expect(daylight).toContain("Daylight Em: 208 lx (CIE overcast)");
    expect(daylight).toContain("Average DF: 2.08 %");
    expect(daylight).toContain("Outdoor horizontal illuminance Eext: 10000 lx");

    const zhCombined = reportCombinedResultRows("zh", {
      combinedEm: "623 lx",
      sourceLabel: reportCombinedSourceLabel("zh", "electric+daylight"),
      combinedUo: "0.96",
    }).join("\n");
    expect(zhCombined).toContain("合併 Em：623 lx（電燈＋日光）");
    expect(zhCombined).toContain("合併 Uo：0.96");

    expect(reportSkyTypeLabel("zh", "cie_clear")).toBe("CIE 晴天");
    expect(reportCombinedSourceLabel("en", "daylight")).toBe("Daylight only");
  });

  it("includes new official ZH energy and daylight chrome in reportChromeCjkText", () => {
    const chrome = reportChromeCjkText();
    for (const part of [
      "年運行時數",
      "在室係數",
      "恆照度係數",
      "日光依存係數",
      "日光 Em",
      "平均 DF",
      "室外水平照度",
      "合併 Em",
      "電燈＋日光",
      "僅日光",
      "CIE 晴天",
      "CIE 中間天空",
      "CIE 陰天",
    ]) {
      expect(chrome).toContain(part);
    }
  });
});

describe("Full PDF energy settings and daylight results", () => {
  it("prints hours, Fo, Fc, and Fd with Energy/LENI in EN and ZH", () => {
    const results: ResultsV2 = { version: 2, byRoomId: { r1: electricResults() } };
    const en = pdfText(
      buildFullReportPdf({
        projectName: "Energy settings",
        scene: baseScene,
        results,
        photometry: {},
        wattsById: { lum1: 480 },
        lang: "en",
        sections: ["projectSummary", "perRoomSummary"],
      })
    );
    expect(en).toContain("Annual operating hours: 2500 h/a");
    expect(en).toContain("Occupancy factor Fo: 0.90");
    expect(en).toContain("Constant-illuminance factor Fc: 0.80");
    expect(en).toContain("Daylight dependency factor Fd: 0.70");
    expect(en).toContain("Annual lighting energy:");
    expect(en).toContain("Simplified LENI:");

    const zh = pdfText(
      buildFullReportPdf({
        projectName: "能源設定",
        scene: baseScene,
        results,
        photometry: {},
        wattsById: { lum1: 480 },
        lang: "zh",
        sections: ["projectSummary", "perRoomSummary"],
      })
    );
    expect(zh).toContain("年運行時數：2500 h/a");
    expect(zh).toContain("在室係數 Fo：0.90");
    expect(zh).toContain("恆照度係數 Fc：0.80");
    expect(zh).toContain("日光依存係數 Fd：0.70");
    expect(zh).toContain("年照明能耗：");
    expect(zh).toContain("簡化 LENI：");
  });

  it("prints official daylight and combined figures when present and omits them when absent", () => {
    const withDaylight: ResultsV2 = {
      version: 2,
      byRoomId: { r1: electricResults() },
      daylightByRoomId: { r1: overcastDaylight() },
      combinedByRoomId: { r1: combinedResults() },
    };
    const present = pdfText(
      buildFullReportPdf({
        projectName: "Daylight present",
        scene: baseScene,
        results: withDaylight,
        photometry: {},
        wattsById: { lum1: 480 },
        lang: "en",
        sections: ["perRoomSummary"],
      })
    );
    expect(present).toContain("Daylight Em:");
    expect(present).toContain("CIE overcast");
    expect(present).toContain("Average DF:");
    expect(present).toContain("Outdoor horizontal illuminance Eext:");
    expect(present).toContain("Combined Em:");
    expect(present).toContain("Electric + daylight");

    const absent = pdfText(
      buildFullReportPdf({
        projectName: "Daylight absent",
        scene: baseScene,
        results: { version: 2, byRoomId: { r1: electricResults() } },
        photometry: {},
        wattsById: { lum1: 480 },
        lang: "en",
        sections: ["perRoomSummary"],
      })
    );
    expect(absent).not.toContain("Daylight Em:");
    expect(absent).not.toContain("Average DF:");
    expect(absent).not.toContain("Combined Em:");
    expect(absent).not.toContain("Electric + daylight");
  });

  it("prints daylight-only room results without inventing electric numbers", () => {
    const daylightOnly: ResultsV2 = {
      version: 2,
      byRoomId: {},
      daylightByRoomId: { r1: overcastDaylight() },
      combinedByRoomId: {
        r1: { ...combinedResults(), source: "daylight", summary: { eave: 207.5, emin: 200, emax: 215, uo: 0.96 } },
      },
    };
    const text = pdfText(
      buildFullReportPdf({
        projectName: "Daylight only",
        scene: { ...baseScene, instances: [], fixtureLibraryIds: [] },
        results: daylightOnly,
        photometry: {},
        lang: "en",
        sections: ["perRoomSummary"],
      })
    );
    expect(text).toContain("Not calculated");
    expect(text).toContain("Daylight Em:");
    expect(text).toContain("Daylight only");
    expect(text).not.toContain("E perpendicular (working plane):");
  });
});
