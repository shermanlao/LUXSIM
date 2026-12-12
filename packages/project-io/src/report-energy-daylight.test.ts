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
  reportStoreyEnergyHeading,
  reportStoreyEnergySectionLines,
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
      "在室控制",
      "手動開關",
      "恆照度控制",
      "無（關閉）",
      "按房間不同",
      "見各房間結果",
      "日光 Em",
      "平均 DF",
      "室外水平照度",
      "合併 Em",
      "電燈＋日光",
      "僅日光",
      "CIE 晴天",
      "CIE 中間天空",
      "CIE 陰天",
      "樓層能源合計",
      "尚未計算",
    ]) {
      expect(chrome).toContain(part);
    }
  });

  it("builds storey energy section lines for calculated and uncalculated storeys", () => {
    expect(reportStoreyEnergyHeading("en")).toBe("Storey energy totals");
    expect(reportStoreyEnergyHeading("zh")).toBe("樓層能源合計");
    const en = reportStoreyEnergySectionLines("en", [
      {
        storeyName: "GF",
        calculated: true,
        installedPower: "480.0 W",
        lpd: "4.80 W/m²",
        annualEnergy: "1200.0 kWh/a",
        leni: "12.00 kWh/m²·a",
      },
      { storeyName: "1F", calculated: false },
    ]).join("\n");
    expect(en).toContain("Storey energy totals");
    expect(en).toContain("GF");
    expect(en).toContain("Installed power: 480.0 W");
    expect(en).toContain("Annual lighting energy: 1200.0 kWh/a");
    expect(en).toContain("Simplified LENI: 12.00 kWh/m²·a");
    expect(en).toContain("1F");
    expect(en).toContain("Not calculated");
    expect(en).not.toMatch(/1F\nInstalled power:/);

    const zh = reportStoreyEnergySectionLines("zh", [
      {
        storeyName: "GF",
        calculated: true,
        installedPower: "480.0 W",
        lpd: "4.80 W/m²",
        annualEnergy: "1200.0 kWh/a",
        leni: "12.00 kWh/m²·a",
      },
      { storeyName: "1F", calculated: false },
    ]).join("\n");
    expect(zh).toContain("樓層能源合計");
    expect(zh).toContain("裝置功率：480.0 W");
    expect(zh).toContain("年照明能耗：1200.0 kWh/a");
    expect(zh).toContain("簡化 LENI：12.00 kWh/m²·a");
    expect(zh).toContain("尚未計算");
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
    expect(en).toContain("Annual operating hours: 2500\u00a0h/a");
    expect(en).toContain("Occupancy factor Fo: 0.90");
    expect(en).toContain("Constant-illuminance factor Fc: 0.80");
    expect(en).toContain("Daylight dependency factor Fd: 0.70");
    expect(en).toContain("Annual lighting energy (total):");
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
    expect(zh).toContain("年運行時數：2500\u00a0h/a");
    expect(zh).toContain("在室係數 Fo：0.90");
    expect(zh).toContain("恆照度係數 Fc：0.80");
    expect(zh).toContain("日光依存係數 Fd：0.70");
    expect(zh).toContain("年照明能耗（合計）：");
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

describe("Full PDF storey energy totals in project summary", () => {
  function multiStoreyScene(): ProjectSceneV2 {
    return {
      ...baseScene,
      storeys: [
        { id: "s1", name: "GF", elevationM: 0, heightM: 2.8 },
        { id: "s2", name: "1F", elevationM: 2.8, heightM: 2.8 },
      ],
      rooms: [
        {
          ...baseScene.rooms[0]!,
          id: "r-office",
          storeyId: "s1",
          name: "Open Office",
          polygon: [
            { x: 0, y: 0 },
            { x: 10, y: 0 },
            { x: 10, y: 8 },
            { x: 0, y: 8 },
          ],
        },
        {
          ...baseScene.rooms[0]!,
          id: "r-meet",
          storeyId: "s1",
          name: "Meeting",
          polygon: [
            { x: 0, y: 0 },
            { x: 5, y: 0 },
            { x: 5, y: 4 },
            { x: 0, y: 4 },
          ],
        },
        {
          ...baseScene.rooms[0]!,
          id: "r-empty",
          storeyId: "s2",
          name: "Empty",
          polygon: [
            { x: 0, y: 0 },
            { x: 6, y: 0 },
            { x: 6, y: 6 },
            { x: 0, y: 6 },
          ],
        },
      ],
      instances: [
        {
          instanceId: "i-office",
          luminaireId: "lum1",
          storeyId: "s1",
          roomId: "r-office",
          name: "L1",
          position: { x: 5, y: 4, z: 2.6 },
          rotationDeg: 0,
        },
        {
          instanceId: "i-meet",
          luminaireId: "lum1",
          storeyId: "s1",
          roomId: "r-meet",
          name: "L2",
          position: { x: 2.5, y: 2, z: 2.6 },
          rotationDeg: 0,
        },
      ],
      energy: {
        annualOperatingHours: 2500,
        occupancyFactor: 1,
        constantIlluminanceFactor: 1,
        daylightDependencyFactor: 1,
      },
      ui: { activeStoreyId: "s1", activeRoomId: null, viewMode: "top", tool: "select" },
    };
  }

  function storeyTotalsResults(): ResultsV2 {
    return {
      version: 2,
      byRoomId: {
        "r-office": {
          ...electricResults(),
          summary: {
            eave: 500,
            emin: 400,
            emax: 600,
            uo: 0.8,
            ugr: 16,
            lpd: 5,
            totalWatts: 400,
            areaM2: 80,
            annualEnergyKwh: 1000,
            leni: 12.5,
          },
          meta: {
            interreflection: false,
            bounces: 0,
            calculatedAt: "2026-12-05T00:00:00.000Z",
            disclaimer: "electric",
            annualOperatingHours: 2500,
            occupancyFactor: 1,
            constantIlluminanceFactor: 1,
            daylightDependencyFactor: 1,
          },
        },
        "r-meet": {
          ...electricResults(),
          summary: {
            eave: 300,
            emin: 180,
            emax: 420,
            uo: 0.6,
            ugr: 19,
            lpd: 4,
            totalWatts: 80,
            areaM2: 20,
            annualEnergyKwh: 200,
            leni: 10,
          },
          meta: {
            interreflection: false,
            bounces: 0,
            calculatedAt: "2026-12-05T00:00:00.000Z",
            disclaimer: "electric",
            annualOperatingHours: 2500,
            occupancyFactor: 1,
            constantIlluminanceFactor: 1,
            daylightDependencyFactor: 1,
          },
        },
      },
    };
  }

  it("prints GF 480 W / 1200.0 kWh/a / LENI 12.00 in EN and ZH project summary and leaves 1F uncalculated", () => {
    const scene = multiStoreyScene();
    const results = storeyTotalsResults();
    const en = pdfText(
      buildFullReportPdf({
        projectName: "Storey energy",
        scene,
        results,
        photometry: {},
        wattsById: { lum1: 240 },
        lang: "en",
        sections: ["projectSummary"],
      })
    );
    expect(en).toContain("Storey energy totals");
    expect(en).toContain("GF");
    expect(en).toContain("Installed power: 480.0 W");
    expect(en).toContain("LPD: 4.80\u00a0W/m²");
    expect(en).toContain("Annual lighting energy (total): 1200.0 kWh/a");
    expect(en).toContain("Simplified LENI: 12.00\u00a0kWh/m²·a");
    expect(en).toContain("1F");
    expect(en).toContain("Not calculated");
    // Project-level totals remain (same arithmetic over all fixtures in the project).
    expect(en).toMatch(/Installed power: 480\.0 W/);
    expect(en).toContain("Annual operating hours: 2500\u00a0h/a");

    const zh = pdfText(
      buildFullReportPdf({
        projectName: "樓層能源",
        scene,
        results,
        photometry: {},
        wattsById: { lum1: 240 },
        lang: "zh",
        sections: ["projectSummary"],
      })
    );
    expect(zh).toContain("樓層能源合計");
    expect(zh).toContain("GF");
    expect(zh).toContain("裝置功率：480.0 W");
    expect(zh).toContain("LPD：4.80\u00a0W/m²");
    expect(zh).toContain("年照明能耗（合計）：1200.0 kWh/a");
    expect(zh).toContain("簡化 LENI：12.00\u00a0kWh/m²·a");
    expect(zh).toContain("1F");
    expect(zh).toContain("尚未計算");
    expect(zh).toContain("年運行時數：2500\u00a0h/a");
  });
});

describe("Full PDF room energy table in project summary", () => {
  it("prints one row per calculated room with storey total and marks room hours in EN and ZH", () => {
    const scene = {
      ...baseScene,
      storeys: [
        { id: "s1", name: "GF", elevationM: 0, heightM: 2.8 },
        { id: "s2", name: "1F", elevationM: 2.8, heightM: 2.8 },
      ],
      rooms: [
        {
          ...baseScene.rooms[0]!,
          id: "r-office",
          storeyId: "s1",
          name: "Open Office Very Long Name That Should Wrap",
          polygon: [
            { x: 0, y: 0 },
            { x: 10, y: 0 },
            { x: 10, y: 8 },
            { x: 0, y: 8 },
          ],
        },
        {
          ...baseScene.rooms[0]!,
          id: "r-meet",
          storeyId: "s1",
          name: "Meeting",
          polygon: [
            { x: 0, y: 0 },
            { x: 5, y: 0 },
            { x: 5, y: 4 },
            { x: 0, y: 4 },
          ],
          energy: { annualOperatingHours: 1000 },
        },
        {
          ...baseScene.rooms[0]!,
          id: "r-empty",
          storeyId: "s2",
          name: "Empty",
          polygon: [
            { x: 0, y: 0 },
            { x: 6, y: 0 },
            { x: 6, y: 6 },
            { x: 0, y: 6 },
          ],
        },
      ],
      instances: [
        {
          instanceId: "i-office",
          luminaireId: "lum1",
          storeyId: "s1",
          roomId: "r-office",
          name: "L1",
          position: { x: 5, y: 4, z: 2.6 },
          rotationDeg: 0,
        },
        {
          instanceId: "i-meet",
          luminaireId: "lum1",
          storeyId: "s1",
          roomId: "r-meet",
          name: "L2",
          position: { x: 2.5, y: 2, z: 2.6 },
          rotationDeg: 0,
        },
      ],
      energy: {
        annualOperatingHours: 2500,
        occupancyFactor: 1,
        constantIlluminanceFactor: 1,
        daylightDependencyFactor: 1,
      },
      ui: { activeStoreyId: "s1", activeRoomId: null, viewMode: "top" as const, tool: "select" as const },
    };
    const results: ResultsV2 = {
      version: 2,
      byRoomId: {
        "r-office": {
          ...electricResults(),
          summary: {
            eave: 500,
            emin: 400,
            emax: 600,
            uo: 0.8,
            ugr: 16,
            lpd: 5,
            totalWatts: 400,
            areaM2: 80,
            annualEnergyKwh: 1000,
            leni: 12.5,
          },
          meta: {
            interreflection: false,
            bounces: 0,
            calculatedAt: "2026-12-05T00:00:00.000Z",
            disclaimer: "electric",
            annualOperatingHours: 2500,
            occupancyFactor: 1,
            constantIlluminanceFactor: 1,
            daylightDependencyFactor: 1,
          },
        },
        "r-meet": {
          ...electricResults(),
          summary: {
            eave: 300,
            emin: 180,
            emax: 420,
            uo: 0.6,
            ugr: 19,
            lpd: 4,
            totalWatts: 80,
            areaM2: 20,
            annualEnergyKwh: 80,
            leni: 4,
          },
          meta: {
            interreflection: false,
            bounces: 0,
            calculatedAt: "2026-12-05T00:00:00.000Z",
            disclaimer: "electric",
            annualOperatingHours: 1000,
            occupancyFactor: 1,
            constantIlluminanceFactor: 1,
            daylightDependencyFactor: 1,
          },
        },
      },
    };

    const en = pdfText(
      buildFullReportPdf({
        projectName: "Room energy table",
        scene,
        results,
        photometry: {},
        wattsById: { lum1: 240 },
        lang: "en",
        sections: ["projectSummary"],
      })
    );
    expect(en).toContain("Room energy — GF");
    // Long names wrap across PDF text operators; match fragments.
    expect(en).toContain("Open Office");
    expect(en).toContain("Wrap");
    expect(en).toContain("Meeting");
    expect(en).toContain("1000*");
    expect(en).toContain("* Room annual operating hours");
    expect(en).toContain("Total");
    expect(en).toContain("Project total:");
    // Room B 80 W × 1000 h = 80.0; Room A 400 W × 2500 h = 1000.0; total 1080.0
    expect(en).toContain("1080.0");
    // Omitting projectSummary omits the table.
    const noSummary = pdfText(
      buildFullReportPdf({
        projectName: "No summary",
        scene,
        results,
        photometry: {},
        wattsById: { lum1: 240 },
        lang: "en",
        sections: ["cover"],
      })
    );
    expect(noSummary).not.toContain("Room energy — GF");

    const zh = pdfText(
      buildFullReportPdf({
        projectName: "房間能源表",
        scene,
        results,
        photometry: {},
        wattsById: { lum1: 240 },
        lang: "zh",
        sections: ["projectSummary"],
      })
    );
    expect(zh).toContain("房間能源 — GF");
    expect(zh).toContain("合計");
    expect(zh).toContain("專案合計：");
    expect(zh).toContain("1000*");
    expect(zh).toContain("* 房間年運行時數");
  });
});
