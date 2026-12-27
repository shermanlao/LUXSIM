/** Official Full PDF language. Follows the app language (`luxsim-guide-lang`); no second setting. */
export type ReportLang = "en" | "zh";

export function isReportLang(value: unknown): value is ReportLang {
  return value === "en" || value === "zh";
}

export function resolveReportLang(value: unknown): ReportLang {
  return value === "zh" ? "zh" : "en";
}

export function reportText(lang: ReportLang | undefined, en: string, zh: string): string {
  return lang === "zh" ? zh : en;
}

export function reportDate(lang: ReportLang | undefined, date = new Date()): string {
  return date.toLocaleDateString(lang === "zh" ? "zh-Hant-HK" : "en-HK", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function reportCalcType(lang: ReportLang | undefined): string {
  return reportText(lang, "Perpendicular illuminance", "垂直照度");
}

export function reportDesignAssistDisclaimer(lang: ReportLang | undefined): string {
  return reportText(
    lang,
    "Design-assist only. Not tender-certified. Verify critical projects in a certified lighting calculation tool.",
    "僅供設計輔助。不是標書認證計算。重要專案請以認證照明計算工具核對。"
  );
}

export function reportStoreyFallback(lang: ReportLang | undefined): string {
  return reportText(lang, "Storey", "樓層");
}

export function reportWorkingPlaneName(lang: ReportLang | undefined, roomName: string): string {
  return reportText(lang, `Working plane (${roomName})`, `工作面（${roomName}）`);
}

export function reportGeneratedWith(lang: ReportLang | undefined, version?: string): string {
  if (version) {
    return reportText(lang, `Generated with LUXSIM ${version}`, `由 LUXSIM ${version} 產生`);
  }
  return reportText(lang, "Generated with LUXSIM", "由 LUXSIM 產生");
}

export function reportScaleLabel(lang: ReportLang | undefined, scale: number): string {
  return reportText(lang, `Scale 1:${scale}`, `比例 1:${scale}`);
}

export function reportPlanSymbolCaption(lang: ReportLang | undefined, scaleDenom: number): string {
  return reportText(lang, `Plan symbol  1:${scaleDenom}`, `平面符號  1:${scaleDenom}`);
}

export function reportMountingHeightLabel(
  lang: ReportLang | undefined,
  min: number,
  max: number,
  typical: number
): string {
  if (max - min < 0.005) {
    return reportText(lang, `Mounting height ${min.toFixed(2)} m`, `安裝高度 ${min.toFixed(2)} m`);
  }
  return reportText(
    lang,
    `Mounting height ${min.toFixed(2)}–${max.toFixed(2)} m (typical ${typical.toFixed(2)} m)`,
    `安裝高度 ${min.toFixed(2)}–${max.toFixed(2)} m（典型 ${typical.toFixed(2)} m）`
  );
}

/** Visible Full PDF chrome only. Numeric values and unit symbols stay as they are. */
export const REPORT_CHROME = {
  lightingReport: ["Lighting Report", "照明報告"],
  organization: ["Organization", "機構"],
  client: ["Client", "客戶"],
  projectReference: ["Project no.", "項目編號"],
  preparedBy: ["Prepared by", "擬備"],
  checkedBy: ["Checked by", "覆核"],
  date: ["Date", "日期"],
  viewThisProject: ["View this project", "檢視此專案"],
  qrBrowseHint: [
    "Open the link or scan the QR code to browse. Editing is not allowed.",
    "開啟連結或掃描 QR 碼瀏覽。不可編輯。",
  ],
  cover: ["Cover", "封面"],
  contents: ["Contents", "目錄"],
  projectSummary: ["Project summary", "專案摘要"],
  luminaireList: ["Luminaire list", "燈具列表"],
  roomList: ["Room list", "房間列表"],
  calculationObjects: ["Calculation objects", "計算物件"],
  calculationObjectsSubtitle: ["Working planes, wall surfaces, ceiling grids, and calculation surfaces", "工作面、牆面、天花網格與計算面"],
  lightingPlan: ["Lighting Plan", "燈光平面圖"],
  threeDViews: ["3D views", "3D 視圖"],
  threeDIsolines: ["3D Isolines", "3D 等照度線"],
  perRoomSummary: ["Per-room summary and working plane", "各房間摘要與工作面"],
  productSheets: ["Product sheets", "產品頁"],
  productSheet: ["Product sheet", "產品頁"],
  luminaireSchedule: ["Luminaire schedule", "燈具明細表"],
  summary: ["Summary", "摘要"],
  summaryResults: ["Summary — Results", "摘要 — 結果"],
  workingPlane: ["Working plane", "工作面"],
  workplane: ["Workplane", "工作面"],
  assist: ["Assist Em/Uo", "輔助 Em／Uo"],
  type: ["Type", "類型"],
  height: ["Height", "高度"],
  wallZone: ["Wall zone", "牆區"],
  threeDGreyscale: ["3D greyscale", "3D 灰階"],
  threeDFalseColour: ["3D false colour", "3D 偽彩"],
  threeDIsolinesBody: ["3D isolines", "3D 等照度線"],
  isoluxDiagram: ["Working plane — isolux diagram", "工作面 — 等照度圖"],
  planView: ["Plan view", "平面圖"],
  notCalculated: ["Not calculated", "尚未計算"],
  results: ["Results", "結果"],
  wallSurfaces: ["Wall surfaces — vertical illuminance", "牆面 — 垂直照度"],
  taskAreas: ["Task areas — workplane illuminance", "作業區 — 工作面照度"],
  escapeRoutes: ["Escape routes — emergency direct illuminance (assist only)", "逃生路線 — 緊急直接照度（僅輔助）"],
  antiPanicAreas: ["Anti-panic areas — emergency direct illuminance (0.5 lx assist, not certification)", "防恐慌區域 — 緊急直接照度（0.5 lx 輔助，非認證）"],
  emergencyLighting: ["Emergency lighting (assist)", "緊急照明（輔助）"],
  calcSurfaces: ["Calculation surfaces — horizontal illuminance", "計算面 — 水平照度"],
  verticalCalcSurfaces: ["Vertical calculation surfaces — vertical illuminance", "垂直計算面 — 垂直照度"],
  tiltedCalcSurfaces: ["Tilted calculation surfaces — plane illuminance", "傾斜計算面 — 平面照度"],
  ugrUserObservers: ["UGR observers (user-placed)", "UGR 觀測點（使用者放置）"],
  ceilingSurfaces: ["Ceiling — horizontal illuminance", "天花 — 水平照度"],
  properties: ["Properties", "屬性"],
  luminousIntensity: ["Luminous intensity distribution", "光強分布"],
  legend: ["Legend", "圖例"],
  noRoomsOnStorey: ["No rooms on this storey.", "此樓層沒有房間。"],
  illuminance: ["Illuminance", "照度"],
  manufacturer: ["Manufacturer", "製造商"],
  articleNo: ["Article No.", "型號"],
  articleName: ["Article name", "產品名稱"],
  article: ["Article", "產品"],
  pcs: ["pcs.", "件數"],
  flux: ["Flux", "光通量"],
  p: ["P", "P"],
  lmW: ["lm/W", "lm/W"],
  surface: ["Surface", "表面"],
  width: ["Width", "寬度"],
  inset: ["Inset", "內縮"],
  name: ["Name", "名稱"],
  storey: ["Storey", "樓層"],
  room: ["Room", "房間"],
  rot: ["Rot", "旋轉"],
  luminaireFlux: ["Luminaire luminous flux", "燈具光通量"],
  connectedLoad: ["Connected load", "接入功率"],
  luminousEfficacy: ["Luminous efficacy", "光效"],
  dimensions: ["Dimensions", "尺寸"],
  colourTemperature: ["Colour temperature", "色溫"],
  catalogFlux: ["Catalog flux", "目錄光通量"],
  na: ["n/a", "不適用"],
} as const;

export type ReportChromeKey = keyof typeof REPORT_CHROME;

export function reportChrome(lang: ReportLang | undefined, key: ReportChromeKey): string {
  const [en, zh] = REPORT_CHROME[key];
  return reportText(lang, en, zh);
}

export function reportPhiTotal(lang: ReportLang | undefined, value: string): string {
  return reportText(lang, `Phi total: ${value}`, `總光通量：${value}`);
}

export function reportPtotal(lang: ReportLang | undefined, value: string): string {
  return reportText(lang, `Ptotal: ${value}`, `總功率：${value}`);
}

export function reportLuminousEfficacyValue(lang: ReportLang | undefined, value: string): string {
  return reportText(lang, `Luminous efficacy: ${value}`, `光效：${value}`);
}

export function reportEnergySettingsLines(
  lang: ReportLang | undefined,
  args: {
    annualOperatingHours: string;
    occupancyFactor: string;
    constantIlluminanceFactor: string;
    daylightDependencyFactor: string;
    /** Day/night hours split text when the split is in use. */
    hoursSplit?: string;
    /**
     * Daylight control type text (with its simplified FDC) when automatic
     * daylight-linked dimming is on; omitted when it is off.
     */
    daylightControlType?: string;
    /**
     * Display-only daylight supply class (strong/medium/weak/none or unavailable).
     * Omitted when automatic dimming is off or the room has no daylight.
     */
    daylightSupplyClass?: string;
    /**
     * Occupancy control text (type, and for automatic presence detection the
     * simplified FOC with user-set → effective Fo).
     */
    occupancyControl?: string;
    /**
     * Constant illuminance control text (choice, and when on the simplified
     * Fc = (1 + MF) / 2 derivation or the no-usable-MF fallback).
     */
    constantIlluminanceControl?: string;
  }
): string[] {
  const lines = [
    reportText(
      lang,
      `Annual operating hours: ${args.annualOperatingHours}`,
      `年運行時數：${args.annualOperatingHours}`
    ),
    reportText(
      lang,
      `Occupancy factor Fo: ${args.occupancyFactor}`,
      `在室係數 Fo：${args.occupancyFactor}`
    ),
    reportText(
      lang,
      `Constant-illuminance factor Fc: ${args.constantIlluminanceFactor}`,
      `恆照度係數 Fc：${args.constantIlluminanceFactor}`
    ),
    reportText(
      lang,
      `Daylight dependency factor Fd: ${args.daylightDependencyFactor}`,
      `日光依存係數 Fd：${args.daylightDependencyFactor}`
    ),
  ];
  if (args.daylightSupplyClass) {
    lines.push(
      reportText(
        lang,
        args.daylightSupplyClass,
        args.daylightSupplyClass
      )
    );
  }
  if (args.occupancyControl) {
    const idx = lines.findIndex((l) => /^(Occupancy factor Fo: |在室係數 Fo：)/.test(l));
    const occ = reportText(
      lang,
      `Occupancy control: ${args.occupancyControl}`,
      `在室控制：${args.occupancyControl}`
    );
    if (idx >= 0) lines.splice(idx + 1, 0, occ);
    else lines.push(occ);
  }
  if (args.constantIlluminanceControl) {
    const idx = lines.findIndex((l) =>
      /^(Constant-illuminance factor Fc: |恆照度係數 Fc：)/.test(l)
    );
    const fc = reportText(
      lang,
      `Constant illuminance control: ${args.constantIlluminanceControl}`,
      `恆照度控制：${args.constantIlluminanceControl}`
    );
    if (idx >= 0) lines.splice(idx + 1, 0, fc);
    else lines.push(fc);
  }
  if (args.daylightControlType) {
    lines.push(
      reportText(
        lang,
        `Daylight control type: ${args.daylightControlType}`,
        `日光控制類型：${args.daylightControlType}`
      )
    );
  }
  if (args.hoursSplit) {
    lines.splice(
      1,
      0,
      reportText(
        lang,
        `Daytime / nighttime hours: ${args.hoursSplit} (Fd applies to daytime hours only)`,
        `日間／夜間時數：${args.hoursSplit}（Fd 只作用於日間時數）`
      )
    );
  }
  return lines;
}

export function reportSkyTypeLabel(
  lang: ReportLang | undefined,
  skyType: "cie_overcast" | "cie_clear" | "cie_intermediate" | string
): string {
  if (skyType === "cie_clear") return reportText(lang, "CIE clear", "CIE 晴天");
  if (skyType === "cie_intermediate") return reportText(lang, "CIE intermediate", "CIE 中間天空");
  return reportText(lang, "CIE overcast", "CIE 陰天");
}

export function reportCombinedSourceLabel(
  lang: ReportLang | undefined,
  source: "electric+daylight" | "daylight" | string
): string {
  if (source === "daylight") return reportText(lang, "Daylight only", "僅日光");
  return reportText(lang, "Electric + daylight", "電燈＋日光");
}

export function reportDaylightResultRows(
  lang: ReportLang | undefined,
  args: {
    daylightEm: string;
    skyTypeLabel: string;
    dfAvg: string;
    eext: string;
    daylightUo?: string;
  }
): string[] {
  const rows = [
    reportText(
      lang,
      `Daylight Em: ${args.daylightEm} (${args.skyTypeLabel})`,
      `日光 Em：${args.daylightEm}（${args.skyTypeLabel}）`
    ),
    reportText(lang, `Average DF: ${args.dfAvg}`, `平均 DF：${args.dfAvg}`),
    reportText(
      lang,
      `Outdoor horizontal illuminance Eext: ${args.eext}`,
      `室外水平照度 Eext：${args.eext}`
    ),
  ];
  if (args.daylightUo) {
    rows.push(reportText(lang, `Daylight Uo: ${args.daylightUo}`, `日光 Uo：${args.daylightUo}`));
  }
  return rows;
}

export function reportCombinedResultRows(
  lang: ReportLang | undefined,
  args: {
    combinedEm: string;
    sourceLabel: string;
    combinedUo?: string;
  }
): string[] {
  const rows = [
    reportText(
      lang,
      `Combined Em: ${args.combinedEm} (${args.sourceLabel})`,
      `合併 Em：${args.combinedEm}（${args.sourceLabel}）`
    ),
  ];
  if (args.combinedUo) {
    rows.push(reportText(lang, `Combined Uo: ${args.combinedUo}`, `合併 Uo：${args.combinedUo}`));
  }
  return rows;
}

export function reportProjectSummaryLines(
  lang: ReportLang | undefined,
  args: {
    storeys: number;
    rooms: number;
    instances: number;
    products: number;
    floorArea: string;
    installedPower: string;
    annualEnergy?: string;
    leni?: string;
    annualOperatingHours?: string;
    occupancyFactor?: string;
    constantIlluminanceFactor?: string;
    daylightDependencyFactor?: string;
    hoursSplit?: string;
    /** Daylight control type text when automatic daylight-linked dimming is on. */
    daylightControlType?: string;
    /** Display-only daylight supply class line when automatic dimming is on. */
    daylightSupplyClass?: string;
    /** Occupancy control text. */
    occupancyControl?: string;
    /** Constant illuminance control text. */
    constantIlluminanceControl?: string;
    /** Parasitic / standby energy lines, only when parasitic energy > 0 is included. */
    parasiticLines?: string[];
    /** Readable energy breakdown (unadjusted / after factors / parasitic / total / LENI). */
    energyBreakdownLines?: string[];
    totalFlux: string | null;
    efficacy: string | null;
  }
): string[] {
  const flux =
    args.totalFlux != null
      ? reportText(lang, `Total luminous flux: ${args.totalFlux}`, `總光通量：${args.totalFlux}`)
      : reportText(
          lang,
          "Total luminous flux: — (absolute photometry in project)",
          "總光通量：—（專案為絕對配光）"
        );
  const efficacy =
    args.efficacy != null
      ? reportText(lang, `Overall luminous efficacy: ${args.efficacy}`, `整體光效：${args.efficacy}`)
      : reportText(lang, "Overall luminous efficacy: —", "整體光效：—");
  const lines = [
    reportText(lang, `Storeys: ${args.storeys}`, `樓層數：${args.storeys}`),
    reportText(lang, `Rooms: ${args.rooms}`, `房間數：${args.rooms}`),
    reportText(lang, `Fixture instances: ${args.instances}`, `燈具實例：${args.instances}`),
    reportText(lang, `Distinct products in library: ${args.products}`, `燈具庫內不同產品：${args.products}`),
    reportText(lang, `Total floor area (polygon): ${args.floorArea}`, `總樓面面積（多邊形）：${args.floorArea}`),
    reportText(lang, `Installed power: ${args.installedPower}`, `裝置功率：${args.installedPower}`),
  ];
  if (
    args.annualOperatingHours != null &&
    args.occupancyFactor != null &&
    args.constantIlluminanceFactor != null &&
    args.daylightDependencyFactor != null
  ) {
    lines.push(
      ...reportEnergySettingsLines(lang, {
        annualOperatingHours: args.annualOperatingHours,
        occupancyFactor: args.occupancyFactor,
        constantIlluminanceFactor: args.constantIlluminanceFactor,
        daylightDependencyFactor: args.daylightDependencyFactor,
        hoursSplit: args.hoursSplit,
        daylightControlType: args.daylightControlType,
        daylightSupplyClass: args.daylightSupplyClass,
        occupancyControl: args.occupancyControl,
        constantIlluminanceControl: args.constantIlluminanceControl,
      })
    );
  }
  if (args.energyBreakdownLines?.length) {
    lines.push(...args.energyBreakdownLines);
  } else {
    if (args.annualEnergy) {
      lines.push(
        reportText(lang, `Annual lighting energy: ${args.annualEnergy}`, `年照明能耗：${args.annualEnergy}`)
      );
    }
    if (args.leni) {
      lines.push(
        reportText(lang, `Simplified LENI: ${args.leni}`, `簡化 LENI：${args.leni}`)
      );
    }
  }
  if (args.parasiticLines?.length) {
    lines.push(...args.parasiticLines);
  }
  lines.push(flux, efficacy);
  return lines;
}


export function reportStoreyEnergyHeading(lang: ReportLang | undefined): string {
  return reportText(lang, "Storey energy totals", "樓層能源合計");
}

/**
 * Compact per-storey Energy/LENI block for the Full PDF project summary.
 * When totals are missing, print the official not-calculated wording — never invent figures.
 */
export function reportStoreyEnergyBlock(
  lang: ReportLang | undefined,
  args: {
    storeyName: string;
    installedPower?: string;
    lpd?: string;
    annualEnergy?: string;
    leni?: string;
    /** Parasitic / standby energy lines, only when parasitic energy > 0 is included. */
    parasiticLines?: string[];
    /** Readable energy breakdown (unadjusted / after factors / parasitic / total / LENI). */
    energyBreakdownLines?: string[];
    /** Occupancy / absence factor FA line, only when a room on the storey stores a room FA. */
    absenceFactorLines?: string[];
    /** Annual operating hours line, only when a room on the storey stores room hours. */
    operatingHoursLines?: string[];
    /** Daylight control type line, only when dimming is on and a room on the storey stores a room control type. */
    daylightControlTypeLines?: string[];
    /** Constant illuminance control line, only when a room on the storey stores a room choice. */
    constantIlluminanceControlLines?: string[];
    /** Fd line, only when a room on the storey stores a room Fd. */
    daylightDependencyFactorLines?: string[];
    calculated: boolean;
  }
): string[] {
  const name = args.storeyName.trim() || reportStoreyFallback(lang);
  if (!args.calculated) {
    return [name, reportChrome(lang, "notCalculated")];
  }
  const lines = [name];
  if (args.installedPower) {
    lines.push(
      reportText(lang, `Installed power: ${args.installedPower}`, `裝置功率：${args.installedPower}`)
    );
  }
  if (args.lpd) {
    lines.push(reportText(lang, `LPD: ${args.lpd}`, `LPD：${args.lpd}`));
  }
  if (args.energyBreakdownLines?.length) {
    lines.push(...args.energyBreakdownLines);
  } else {
    if (args.annualEnergy) {
      lines.push(
        reportText(lang, `Annual lighting energy: ${args.annualEnergy}`, `年照明能耗：${args.annualEnergy}`)
      );
    }
    if (args.leni) {
      lines.push(reportText(lang, `Simplified LENI: ${args.leni}`, `簡化 LENI：${args.leni}`));
    }
  }
  if (args.parasiticLines?.length) {
    lines.push(...args.parasiticLines);
  }
  if (args.absenceFactorLines?.length) {
    lines.push(...args.absenceFactorLines);
  }
  if (args.operatingHoursLines?.length) {
    lines.push(...args.operatingHoursLines);
  }
  if (args.daylightControlTypeLines?.length) {
    lines.push(...args.daylightControlTypeLines);
  }
  if (args.constantIlluminanceControlLines?.length) {
    lines.push(...args.constantIlluminanceControlLines);
  }
  if (args.daylightDependencyFactorLines?.length) {
    lines.push(...args.daylightDependencyFactorLines);
  }
  return lines;
}

export function reportStoreyEnergySectionLines(
  lang: ReportLang | undefined,
  storeys: Array<{
    storeyName: string;
    installedPower?: string;
    lpd?: string;
    annualEnergy?: string;
    leni?: string;
    /** Parasitic / standby energy lines, only when parasitic energy > 0 is included. */
    parasiticLines?: string[];
    /** Readable energy breakdown (unadjusted / after factors / parasitic / total / LENI). */
    energyBreakdownLines?: string[];
    /** Occupancy / absence factor FA line, only when a room on the storey stores a room FA. */
    absenceFactorLines?: string[];
    /** Annual operating hours line, only when a room on the storey stores room hours. */
    operatingHoursLines?: string[];
    /** Daylight control type line, only when dimming is on and a room on the storey stores a room control type. */
    daylightControlTypeLines?: string[];
    /** Constant illuminance control line, only when a room on the storey stores a room choice. */
    constantIlluminanceControlLines?: string[];
    /** Fd line, only when a room on the storey stores a room Fd. */
    daylightDependencyFactorLines?: string[];
    calculated: boolean;
  }>
): string[] {
  if (!storeys.length) return [];
  const lines = [reportStoreyEnergyHeading(lang)];
  for (const storey of storeys) {
    lines.push(...reportStoreyEnergyBlock(lang, storey));
  }
  return lines;
}

export function reportRoomListStats(
  lang: ReportLang | undefined,
  args: { pTotal: string; area: string; lpd: string; lpdPer100: string; ePerp: string }
): string[] {
  return [
    reportPtotal(lang, args.pTotal),
    reportText(lang, `ARoom: ${args.area}`, `房間面積：${args.area}`),
    reportText(lang, `LPD: ${args.lpd} (= ${args.lpdPer100} room)`, `LPD：${args.lpd}（= ${args.lpdPer100} 房間）`),
    reportText(lang, `E perpendicular: ${args.ePerp}`, `垂直照度：${args.ePerp}`),
  ];
}

export function reportWorkplaneTableHead(lang: ReportLang | undefined): string {
  return reportText(
    lang,
    "Workplane  Type  Height  Wall zone  Eavg  Emin  Emax  Uo (g1)  g2",
    "工作面  類型  高度  牆區  Eavg  Emin  Emax  Uo (g1)  g2"
  );
}

export function reportHeightAndWallZone(
  lang: ReportLang | undefined,
  height: string,
  wallZone: string
): string {
  return reportText(
    lang,
    `Height: ${height} m, Wall zone: ${wallZone} m`,
    `高度：${height} m，牆區：${wallZone} m`
  );
}

export function reportRoomSummaryLeft(
  lang: ReportLang | undefined,
  args: { area: string; ceiling: string; walls: string; floor: string; mf: string; maintainedEm?: string }
): string[] {
  const lines = [
    reportText(lang, `Ground area: ${args.area}`, `地面面積：${args.area}`),
    reportText(
      lang,
      `Reflection factors — Ceiling: ${args.ceiling} · Walls: ${args.walls} · Floor: ${args.floor}`,
      `反射係數 — 天花：${args.ceiling} · 牆面：${args.walls} · 地面：${args.floor}`
    ),
    reportText(lang, `Maintenance factor: ${args.mf}`, `維護係數：${args.mf}`),
  ];
  if (args.maintainedEm) {
    lines.push(reportText(lang, `Maintained Em: ${args.maintainedEm}`, `維持照度 Em：${args.maintainedEm}`));
  }
  return lines;
}

export function reportRoomSummaryRight(
  lang: ReportLang | undefined,
  args: { clearance: string; mount: string; wpHeight: string; wallZone: string }
): string[] {
  return [
    reportText(lang, `Clearance height: ${args.clearance}`, `淨高：${args.clearance}`),
    reportText(lang, `Mounting height (typical): ${args.mount}`, `安裝高度（典型）：${args.mount}`),
    reportText(lang, `Height (working plane): ${args.wpHeight}`, `高度（工作面）：${args.wpHeight}`),
    reportText(lang, `Wall zone (working plane): ${args.wallZone}`, `牆區（工作面）：${args.wallZone}`),
  ];
}

export function reportResultsRows(
  lang: ReportLang | undefined,
  args: {
    ePerp: string;
    maintainedEm: string;
    uo: string;
    lpd: string;
    lpdWp: string;
    lpdRoom: string;
    ugr?: string;
    /** Room UGR viewing mode / heading used for the stored UGR (assist). */
    ugrViewing?: string;
    installedPower?: string;
    annualEnergy?: string;
    leni?: string;
    annualOperatingHours?: string;
    occupancyFactor?: string;
    constantIlluminanceFactor?: string;
    daylightDependencyFactor?: string;
    hoursSplit?: string;
    /** Daylight control type text when automatic daylight-linked dimming is on. */
    daylightControlType?: string;
    /** Display-only daylight supply class line when automatic dimming is on. */
    daylightSupplyClass?: string;
    /** Occupancy control text. */
    occupancyControl?: string;
    /** Constant illuminance control text. */
    constantIlluminanceControl?: string;
    /** Parasitic / standby energy lines, only when parasitic energy > 0 is included. */
    parasiticLines?: string[];
    /** Readable energy breakdown (unadjusted / after factors / parasitic / total / LENI). */
    energyBreakdownLines?: string[];
  }
): string[] {
  const rows = [
    reportText(lang, `E perpendicular (working plane): ${args.ePerp}`, `垂直照度（工作面）：${args.ePerp}`),
    reportText(lang, `Maintained Em: ${args.maintainedEm}`, `維持照度 Em：${args.maintainedEm}`),
    reportText(lang, `Uo (g1): ${args.uo}`, `Uo (g1)：${args.uo}`),
    reportText(
      lang,
      `Lighting power density: ${args.lpd} (= ${args.lpdWp} working plane)`,
      `照明功率密度：${args.lpd}（= ${args.lpdWp} 工作面）`
    ),
    reportText(
      lang,
      `Room lighting power density: ${args.lpd} (= ${args.lpdRoom} room)`,
      `房間照明功率密度：${args.lpd}（= ${args.lpdRoom} 房間）`
    ),
  ];
  if (args.installedPower) {
    rows.push(
      reportText(lang, `Installed lighting power: ${args.installedPower}`, `裝置照明功率：${args.installedPower}`)
    );
  }
  if (
    args.annualOperatingHours != null &&
    args.occupancyFactor != null &&
    args.constantIlluminanceFactor != null &&
    args.daylightDependencyFactor != null
  ) {
    rows.push(
      ...reportEnergySettingsLines(lang, {
        annualOperatingHours: args.annualOperatingHours,
        occupancyFactor: args.occupancyFactor,
        constantIlluminanceFactor: args.constantIlluminanceFactor,
        daylightDependencyFactor: args.daylightDependencyFactor,
        hoursSplit: args.hoursSplit,
        daylightControlType: args.daylightControlType,
        daylightSupplyClass: args.daylightSupplyClass,
        occupancyControl: args.occupancyControl,
        constantIlluminanceControl: args.constantIlluminanceControl,
      })
    );
  }
  if (args.energyBreakdownLines?.length) {
    rows.push(...args.energyBreakdownLines);
  } else {
    if (args.annualEnergy) {
      rows.push(
        reportText(lang, `Annual lighting energy: ${args.annualEnergy}`, `年照明能耗：${args.annualEnergy}`)
      );
    }
    if (args.leni) {
      rows.push(
        reportText(lang, `Simplified LENI: ${args.leni}`, `簡化 LENI：${args.leni}`)
      );
    }
  }
  if (args.parasiticLines?.length) {
    rows.push(...args.parasiticLines);
  }
  if (args.ugr) {
    rows.push(`UGR: ${args.ugr}`);
  }
  if (args.ugrViewing) {
    rows.push(args.ugrViewing);
  }
  return rows;
}

export function reportRoomListColumnHead(lang: ReportLang | undefined): string {
  return reportText(lang, "pcs.  Manufacturer  Article  Flux  P", "件數  製造商  產品  光通量  P");
}

export function reportResultsColumnHead(lang: ReportLang | undefined): string {
  return reportText(
    lang,
    "pcs.  Manufacturer  Article name  Flux  P  Efficacy",
    "件數  製造商  產品名稱  光通量  P  光效"
  );
}

/** All Traditional Chinese glyphs used in official report chrome (for the embedded subset font). */
export function reportChromeCjkText(): string {
  const chunks: string[] = ["年月日"];
  const walk = (value: unknown) => {
    if (typeof value === "string") {
      chunks.push(value);
      return;
    }
    if (Array.isArray(value)) {
      value.forEach(walk);
      return;
    }
    if (value && typeof value === "object") {
      Object.values(value).forEach(walk);
    }
  };
  walk(REPORT_CHROME);
  chunks.push(
    reportDesignAssistDisclaimer("zh"),
    reportCalcType("zh"),
    reportGeneratedWith("zh", "0.0.0"),
    reportScaleLabel("zh", 100),
    reportPlanSymbolCaption("zh", 5),
    reportMountingHeightLabel("zh", 2.6, 2.8, 2.7),
    reportStoreyFallback("zh"),
    reportWorkingPlaneName("zh", "房"),
    reportDate("zh", new Date("2026-11-28T00:00:00+08:00")),
    // Call the same builders the Full PDF draws, with every optional branch
    // filled, so Energy / LENI / installed-power (and similar) enter the subset.
    ...reportProjectSummaryLines("zh", {
      storeys: 1,
      rooms: 1,
      instances: 1,
      products: 1,
      floorArea: "1",
      installedPower: "1",
      annualEnergy: "1",
      leni: "1",
      annualOperatingHours: "按房間不同（見各房間結果）；合計能耗為各房間能耗（專案年運行時數 h／a）",
      occupancyFactor: "1",
      constantIlluminanceFactor: "1",
      daylightDependencyFactor: "按房間不同（見各房間結果）；合計能耗為各房間能耗",
      occupancyControl: "手動開關",
      constantIlluminanceControl: "無（關閉）",
      daylightControlType: "按房間不同（見各房間結果）；合計能耗為各房間能耗",
      energyBreakdownLines: [
        "未調整運行能耗：1（裝置功率 × 年運行時數 ÷ 1000）",
        "調整後運行能耗（有效 Fo · Fc · Fd）：1",
        "寄生／待機能耗：1",
        "年照明能耗（合計）：1",
        "簡化 LENI：1",
      ],
      totalFlux: null,
      efficacy: null,
    }),
    // Extra occupancy / constant-illuminance labels so subset covers every control choice.
    "在室控制：手動開關",
    "在室控制：自動在室偵測：自動開啟／調暗或關閉",
    "在室控制：自動在室偵測：自動開啟／自動關閉",
    "恆照度控制：無（關閉）",
    "恆照度控制：恆照度控制",
    "缺席係數 FA 按房間不同（見各房間結果）；合計能耗為各房間能耗",
    "房間缺席係數 FA",
    "房間在室控制類型",
    "房間恆照度控制",
    "房間日光控制類型",
    "房間年運行時數",
    "房間 Fd",
    // Per-room day/night split report lines and room energy table ‡ footnote.
    "tD 1500 h/a · tN 1000 h/a（房間分配；tD＋tN＝2500 h/a；專案分配 tD 2250／tN 250 不適用於本房間）",
    "部分房間使用房間日間／夜間分配（見各房間結果）",
    "‡ 房間日間／夜間時數（房間分配）：B tD 1500 h · tN 1000 h",
    "房間日間運行時數",
    "房間夜間運行時數",
    "房間分配",
    "專案日間比例",
    "tD／tN 按房間不同",
    "日間／夜間時數",
    "分 配 適 部 見 各 ‡ 晝 夜 比例",
    // Per-room parasitic Pci / Pem report lines and room energy table footnote.
    "控制待機功率 Pci／應急照明充電功率 Pem：按房間不同（見各房間結果；專案 Pci 1.00 W/m² · Pem 1.00 W/m²）",
    "控制待機功率 Pci：1.00 W/m² · 應急照明充電功率 Pem：1.00 W/m²（各房間相同；部分房間使用房間 Pci／Pem）",
    "控制待機功率 Pci：4.00 W/m²（房間 Pci；專案 Pci 1.00 不適用於本房間） · 應急照明充電功率 Pem：1.00 W/m²（專案 Pem）",
    "控制待機功率 Pci：1.00 W/m²（專案 Pci） · 應急照明充電功率 Pem：1.00 W/m²（房間 Pem；專案 Pem 1.00 不適用於本房間）",
    "寄生能耗按房間計算後相加：每個房間用該房間的 Pci、Pem 及樓面面積（房間未設定 Pci／Pem 時用專案值）× tp",
    "寄生能耗按房間計算後相加：每個房間用該房間的 Pci、Pem、樓面面積及 tp＝8760 − 該房間年運行時數（房間未設定時用專案值）",
    "房間寄生能耗：（Pci ＋ Pem）× 樓面面積 × tp ÷ 1000 ＝ 1 kWh/a",
    "† 房間寄生功率（房間 Pci／Pem）：B Pci 3.00 · Pem 1.00 W/m²",
    "房間控制待機功率 Pci",
    "房間應急充電功率 Pem",
    "寄生功率按房間不同",
    "日光供應：混合（按房間）",
    "Fd 只作用於日間時數",
    "根據",
    "應急充相加每個該的及定值於本＝部†只據混",
    // Outdoor areas, sports areas, roads, obtrusive observers, and lighting-sensor planning marks in the calculation-objects chapter.
    "運動場區（設計輔助）",
    "運動場區數值只計直接水平照度。目標 Ēm 檢查僅設計輔助，非認證運動場標準結果。",
    "目標 Ēm",
    "輔助通過",
    "輔助未達",
    "道路（設計輔助）",
    "道路數值只計車道直接水平照度。Lavg（估算）≈ q0 × Ēm，只是簡化估算，非 EN 13201 認證，不含觀測者亮度、濕路或 IPEA／IPEI。",
    "寬度 m",
    "維持 Ēm",
    "Lavg（估算）",
    "照明感測點（規劃標記）",
    "感測點只是規劃標記，不改動計算照度，亦沒有感測計算。",
    "種類",
    "房間",
    "在場感測",
    "日光感測",
    "高度 m",
    "覆蓋半徑 m",
    "樓層",
    // Windows / doors / skylights inventory tables in the calculation-objects chapter.
    "窗",
    "本報告場景內已儲存的官方窗。只是清單 — 日光結果仍在已計算的房間頁。",
    "宿主",
    "牆",
    "寬×高 m",
    "窗台 m",
    "挑簷 m",
    "側翼 m",
    "樓層外廓",
    "門",
    "本報告場景內已儲存的官方門。只是清單 — 非認證開口表。",
    "門檻 m",
    "天窗",
    "本報告房間內已儲存的官方天花天窗。只是清單 — 日光結果仍在已計算的房間頁。",
    "寬×深 m",
    "遮簷 m",
    ...reportProjectSummaryLines("zh", {
      storeys: 1,
      rooms: 1,
      instances: 1,
      products: 1,
      floorArea: "1",
      installedPower: "1",
      annualEnergy: "1",
      leni: "1",
      annualOperatingHours: "1",
      occupancyFactor: "1",
      constantIlluminanceFactor: "1",
      daylightDependencyFactor: "1",
      totalFlux: "1",
      efficacy: "1",
    }),
    reportPhiTotal("zh", "1"),
    reportPtotal("zh", "1"),
    reportLuminousEfficacyValue("zh", "1"),
    ...reportRoomListStats("zh", { pTotal: "1", area: "1", lpd: "1", lpdPer100: "1", ePerp: "1" }),
    reportWorkplaneTableHead("zh"),
    reportHeightAndWallZone("zh", "1", "1"),
    reportMountingHeightLabel("zh", 2.7, 2.7, 2.7),
    ...reportRoomSummaryLeft("zh", {
      area: "1",
      ceiling: "1",
      walls: "1",
      floor: "1",
      mf: "1",
      maintainedEm: "1",
    }),
    ...reportRoomSummaryRight("zh", { clearance: "1", mount: "1", wpHeight: "1", wallZone: "1" }),
    ...reportResultsRows("zh", {
      ePerp: "1",
      maintainedEm: "1",
      uo: "1",
      lpd: "1",
      lpdWp: "1",
      lpdRoom: "1",
      installedPower: "1",
      annualEnergy: "1",
      leni: "1",
      annualOperatingHours: "1",
      occupancyFactor: "1",
      constantIlluminanceFactor: "1",
      daylightDependencyFactor: "1",
      occupancyControl: "手動開關",
      constantIlluminanceControl: "無（關閉）",
      daylightControlType: "自動連續調光",
      ugr: "1",
      energyBreakdownLines: [
        "未調整運行能耗：1（裝置功率 × 年運行時數 ÷ 1000）",
        "調整後運行能耗（有效 Fo · Fc · Fd）：1",
        "調整後運行能耗（有效 Fo · Fc · Fd，日間／夜間）：1",
        "寄生／待機能耗：1",
        "年照明能耗（合計）：1",
        "簡化 LENI：1",
      ],
    }),
    ...reportDaylightResultRows("zh", {
      daylightEm: "1",
      skyTypeLabel: reportSkyTypeLabel("zh", "cie_overcast"),
      dfAvg: "1",
      eext: "1",
      daylightUo: "1",
    }),
    ...reportDaylightResultRows("zh", {
      daylightEm: "1",
      skyTypeLabel: reportSkyTypeLabel("zh", "cie_clear"),
      dfAvg: "—",
      eext: "1",
      daylightUo: "1",
    }),
    ...reportDaylightResultRows("zh", {
      daylightEm: "1",
      skyTypeLabel: reportSkyTypeLabel("zh", "cie_intermediate"),
      dfAvg: "—",
      eext: "1",
    }),
    ...reportCombinedResultRows("zh", {
      combinedEm: "1",
      sourceLabel: reportCombinedSourceLabel("zh", "electric+daylight"),
      combinedUo: "1",
    }),
    ...reportCombinedResultRows("zh", {
      combinedEm: "1",
      sourceLabel: reportCombinedSourceLabel("zh", "daylight"),
    }),
    ...reportStoreyEnergySectionLines("zh", [
      {
        storeyName: "樓層",
        calculated: true,
        installedPower: "1",
        lpd: "1",
        annualEnergy: "1",
        leni: "1",
        operatingHoursLines: [
          "年運行時數：按房間不同（見各房間結果）；合計能耗為各房間能耗（專案年運行時數 h／a）",
        ],
        daylightDependencyFactorLines: [
          "日光依存係數 Fd：按房間不同（見各房間結果）；合計能耗為各房間能耗",
        ],
        absenceFactorLines: ["在室控制：手動開關"],
        constantIlluminanceControlLines: ["恆照度控制：無（關閉）"],
        daylightControlTypeLines: [
          "日光控制類型：按房間不同（見各房間結果）；合計能耗為各房間能耗",
        ],
      },
      { storeyName: "樓層", calculated: false },
    ]),
    reportRoomListColumnHead("zh"),
    reportResultsColumnHead("zh")
  );
  return chunks.join("");
}
