import { jsPDF } from "jspdf";
import type { PhotometricData } from "../../photometry/src/types";
import { polarPlane, polarToXY } from "../../photometry/src/interpolate";
import { formatCct, formatDimensions, luminaireBody, resolvedFlux } from "../../photometry/src/flux";
import type { ProjectSceneV2, ResultsV2, RoomV2 } from "./types";
import { roomAreaM2 } from "./geometry";
import {
  formatAnnualEnergyKwh,
  formatInstalledPowerW,
  formatLeni,
  formatOfficialOperatingHours,
  officialOccupancyControlReportText,
  officialOccupancyControlRoomReportText,
  officialOccupancyControlScopeReportText,
  officialEnergySettingsForRoom,
  officialRoomsHaveAbsenceFactorOverride,
  officialRoomAnnualOperatingHours,
  officialRoomsHaveAnnualOperatingHoursOverride,
  officialRoomsHaveParasiticPowerOverride,
  officialRoomParasiticPowerReportLines,
  officialParasiticPowerScopeReportLines,
  officialRoomOperatingHoursReportText,
  officialRoomHasHoursSplitOverride,
  officialRoomsHaveHoursSplitOverride,
  officialRoomHoursSplitReportText,
  officialHoursSplitScopeReportNote,
  officialOperatingHoursScopeReportText,
  officialOperatingHoursScopeSummary,
  officialEnergySettingsForRoomHours,
  officialRoomsHaveDaylightControlTypeOverride,
  officialDaylightControlTypeRoomReportText,
  officialDaylightControlTypeScopeReportText,
  officialRoomsHaveOccupancyControlTypeOverride,
  officialOccupancyControlTypeRoomReportText,
  officialOccupancyControlTypeScopeReportText,
  officialRoomConstantIlluminanceControl,
  officialConstantIlluminanceControlRoomReportText,
  officialRoomsHaveConstantIlluminanceControlOverride,
  officialConstantIlluminanceControlScopeReportText,
  officialRoomsHaveDaylightDependencyFactorOverride,
  officialDaylightDependencyFactorRoomReportText,
  officialDaylightDependencyFactorScopeReportText,
  officialNormalizeEnergySettings,
  officialParasiticEnergy,
  type OfficialLightingEnergyMetrics,
  type OfficialEnergySettings,
  officialConstantIlluminanceControlOn,
  officialEffectiveConstantIlluminanceFactorForRoom,
  officialConstantIlluminanceRoomReportText,
  officialConstantIlluminanceProjectReportText,
  officialEnergyOf,
  officialLightingEnergyMetricsForSettings,
  officialOperatingHoursSplit,
  officialParasiticEnergyReportLines,
  officialEnergyBreakdownReportLines,
  officialEnergyMetricsForBreakdownPresentation,
  officialProjectLightingEnergyMetrics,
  officialResolveDaylightDependencyForRoom,
  officialProjectDaylightDependencyBasis,
  officialDaylightDependencyBasisReportText,
  officialProjectDaylightSupplyClassDisplay,
  officialDaylightSupplyClassDisplayForRoom,
  officialDaylightSupplyClassReportText,
} from "./official-energy";
import { aggregateStoreyResults } from "./storey-results";
import { falseColorBarTicks, luxToGrey, luxToRgb, normalizeFalseColorMapping, OFFICIAL_FALSE_COLOR_SCALE, type FalseColorScale } from "./isolux-map";
import { choosePlanLayout, drawLightingPlan, storeysWithRooms, unionRoomBounds } from "./lighting-plan";
import {
  aggregateProjectLuminaires,
  enrichSummaryWithPolygonArea,
  formatAreaM2,
  formatEfficacy,
  formatLpd,
  formatLpdPer100Lx,
  formatLux,
  formatLuminousFlux,
  formatReflectancePct,
  formatWatts,
  luminairesInRoom,
  maintainedAverageLux,
  projectTotals,
  reportPageContextLabel,
  roomInstalledWatts,
  roomLpdFromPolygon,
  roomMaintenanceFactor,
  roomPolygonArea,
  typicalMountingHeightM,
  uniformitiesFromResults,
  wallZoneM,
  workplaneHeightM,
} from "./report-model";
import {
  TYPE,
  INK,
  ACCENT,
  MUTED,
  RULE,
  TABLE_HEAD,
  TABLE_ALT,
  HEADER_LINE,
  loadReportFonts,
  loadReportFontsSync,
  prepareReportFontBinaries,
  registerReportFonts,
  reportFontFamily,
  setReportRgb,
  REPORT_FONT,
  REPORT_FONT_CJK,
} from "./report-style";
import {
  attachReportCjkTextFallback,
  reportNeededCjkText,
  reportNeedsCjkFont,
  textNeedsCjkFont,
} from "./report-cjk-subset";
import {
  reportCalcType,
  reportChrome,
  reportCombinedResultRows,
  reportCombinedSourceLabel,
  reportDate,
  reportDaylightResultRows,
  reportDesignAssistDisclaimer,
  reportGeneratedWith,
  reportHeightAndWallZone,
  reportLuminousEfficacyValue,
  reportPhiTotal,
  reportPlanSymbolCaption,
  reportProjectSummaryLines,
  reportPtotal,
  reportResultsRows,
  reportStoreyEnergySectionLines,
  reportRoomListStats,
  reportRoomSummaryLeft,
  reportRoomSummaryRight,
  reportSkyTypeLabel,
  reportStoreyFallback,
  reportText,
  reportWorkingPlaneName,
  resolveReportLang,
  type ReportLang,
} from "./report-lang";
import { attachReportTextLog, reportPdfPlainText } from "./report-text-log";
import {
  buildOfficialStoreyRoomEnergyTables,
  reportRoomEnergyTableParasiticFootnote,
  reportRoomEnergyTableHoursSplitFootnote,
  reportRoomEnergyProjectTotalLine,
  reportRoomEnergyTableCellValues,
  reportRoomEnergyTableColumns,
  reportRoomEnergyTableHeading,
  reportRoomEnergyTableHoursFootnote,
} from "./report-room-energy-table";
import { wrapOfficialPdfText } from "./official-table-wrap";
import { drawQrCode } from "./qr-code";
import { evaluateEn12464 } from "./en12464";
import { lightingStandardFromUi } from "./lighting-standards";
import { officialDaylightSensorControlAssist } from "./official-lighting-sensors";
import { officialFurnitureOf } from "./official-furniture";
import {
  officialReportImagesOf,
  type OfficialReportImage,
  type OfficialReportImageAnchor,
  type OfficialReportImageSide,
} from "./official-report-images";
import { officialFixtureAimTiltDeg } from "./official-aim-tilt";
import { officialFixtureEmergencyMode, officialFixtureEmergencyFluxFactor } from "./emergency-fixtures";
import {
  normalizeUgrViewHeadingDeg,
  officialUgrViewMode,
} from "./ugr-observers";
import { officialUgrUserObserversOf } from "./official-ugr-user-observers";
import {
  officialActiveLightingSceneId,
  officialLightingScenesOf,
} from "./official-lighting-scenes";
import { officialWindowsOf, OFFICIAL_DEFAULT_WINDOW_TAU } from "./official-windows";
import { officialDoorsOf } from "./official-doors";
import { officialSkylightsOf, OFFICIAL_DEFAULT_SKYLIGHT_TAU } from "./official-skylights";
import {
  officialFullPdfIncludes,
  type OfficialFullPdfSectionId,
} from "./official-full-pdf-options";
import {
  officialReportCompanyName,
  officialReportLayoutText,
  officialReportLogo,
} from "./official-report-identity";

export interface ReportInput {
  projectName: string;
  orgName?: string;
  luxsimVersion?: string;
  scene: ProjectSceneV2;
  results: ResultsV2;
  photometry: Record<string, PhotometricData>;
  wattsById?: Record<string, number | null | undefined>;
  /** data URLs keyed by roomId */
  falseColorSnapshots?: Record<string, string>;
  /** Applied editor colour window. Official 0–2500 palette, clamped to this range. */
  colorScale?: FalseColorScale;
  /** Isolux line drawing (white background) for Summary pages */
  isoluxSnapshots?: Record<string, string>;
  planSnapshots?: Record<string, string>;
  /** Project-wide 3D greyscale (JPEG/PNG data URL). */
  projectPerspectiveGreyscale?: string;
  /** Project-wide 3D false-colour (JPEG/PNG data URL). Legend is drawn in the PDF. */
  projectPerspectiveFalseColor?: string;
  /** Per-room 3D greyscale, keyed by roomId. */
  persp3dGreyscale?: Record<string, string>;
  /** Per-room 3D false-colour, keyed by roomId. */
  persp3dFalseColor?: Record<string, string>;
  /** Project-wide 3D isolines (JPEG/PNG data URL). */
  projectPerspectiveIsolines?: string;
  /** Per-room 3D isolines, keyed by roomId. */
  persp3dIsolines?: Record<string, string>;
  /** @deprecated Prefer projectPerspectiveGreyscale. No longer drawn on the cover. */
  projectPerspectiveSnapshot?: string;
  /** @deprecated Prefer persp3dGreyscale. */
  persp3dSnapshots?: Record<string, string>;
  /** Plain-text site address for the report footer. Omitted when missing or blank. */
  website?: string;
  /** View-only project URL. When set, the cover shows a QR code and this link. */
  shareUrl?: string;
  /** App language at export (`luxsim-guide-lang`). Defaults to English. */
  lang?: ReportLang;
  /**
   * Official chapters to include. Omitted or undefined keeps today's full report.
   * Unselected chapters are not generated.
   */
  sections?: OfficialFullPdfSectionId[];
}

const MARGIN = 20;
const PAGE_W = 210;
const PAGE_H = 297;
const FOOTER_Y = 290;
const CONTENT_W = PAGE_W - MARGIN * 2;

/** Product-sheet table and plan-symbol boxes: the symbol never overlaps the table. */
export function officialProductSheetColumns(contentWidth = CONTENT_W): {
  tableX: number;
  tableW: number;
  symbolX: number;
  symbolW: number;
  gap: number;
} {
  const gap = 8;
  const symbolW = 48;
  const tableW = contentWidth - symbolW - gap;
  return { tableX: MARGIN, tableW, symbolX: MARGIN + tableW + gap, symbolW, gap };
}



/** Line height and padding so a table row can grow with wrapped cell text. */
export const REPORT_TABLE_LINE_H = 4.2;
export const REPORT_TABLE_ROW_PAD = 3;
export const REPORT_TABLE_ROW_MIN_H = 7;

/** Wrap one table cell so the full value is kept; the row height should follow this. */
export function officialTableCellLines(doc: jsPDF, text: string, widthMm: number): string[] {
  return wrapOfficialPdfText((value) => doc.getTextWidth(value), String(text || "—"), widthMm);
}

export function officialTableRowHeight(lineCount: number): number {
  return Math.max(REPORT_TABLE_ROW_MIN_H, lineCount * REPORT_TABLE_LINE_H + REPORT_TABLE_ROW_PAD);
}

/** Visible footer label: trimmed, trailing slashes stripped. Blank input is omitted. */
export function formatReportWebsite(raw?: string | null): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  return trimmed.replace(/\/+$/, "");
}

function decodeBase64(b64: string): Uint8Array {
  if (typeof Buffer !== "undefined") return Uint8Array.from(Buffer.from(b64, "base64"));
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function readU32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset]! << 24) | (bytes[offset + 1]! << 16) | (bytes[offset + 2]! << 8) | bytes[offset + 3]!) >>> 0
  );
}

function rasterInfo(dataUrl: string): { format: "PNG" | "JPEG"; width: number; height: number } | null {
  const comma = dataUrl.indexOf(",");
  if (comma < 0) return null;
  const header = dataUrl.slice(0, comma).toLowerCase();
  const buf = decodeBase64(dataUrl.slice(comma + 1));
  const isJpeg =
    header.includes("jpeg") || header.includes("jpg") || (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8);
  if (isJpeg) {
    let i = 2;
    while (i < buf.length - 8) {
      if (buf[i] !== 0xff) break;
      const marker = buf[i + 1]!;
      const size = (buf[i + 2]! << 8) + buf[i + 3]!;
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        const height = (buf[i + 5]! << 8) + buf[i + 6]!;
        const width = (buf[i + 7]! << 8) + buf[i + 8]!;
        return { format: "JPEG", width, height };
      }
      i += 2 + size;
    }
    return null;
  }
  if (buf.length >= 24 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { format: "PNG", width: readU32BE(buf, 16), height: readU32BE(buf, 20) };
  }
  return null;
}


/** "tD 2250 h/a · tN 250 h/a" when the day/night split is in use; otherwise undefined. */
function reportOccupancyControlText(
  settings: ReturnType<typeof officialEnergyOf>,
  lang: ReportLang | undefined
): string {
  return officialOccupancyControlReportText(settings, lang);
}

function reportConstantIlluminanceRoomText(
  settings: ReturnType<typeof officialEnergyOf>,
  room: RoomV2,
  lang: ReportLang | undefined
): string {
  return officialConstantIlluminanceControlRoomReportText(settings, room, lang);
}


/**
 * Full PDF parasitic input lines for a storey / project total when some rooms store
 * their own annual operating hours: parasitic energy is then summed per room with
 * each room's own tp = 8760 − room annual hours. [] when parasitic is not included.
 */
function officialRoomHoursParasiticReportLines(
  metrics: OfficialLightingEnergyMetrics,
  settings: OfficialEnergySettings,
  lang: ReportLang | undefined
): string[] {
  if (metrics.parasiticInUse !== true || !((metrics.parasiticEnergyKwh ?? 0) > 0)) return [];
  const p = officialParasiticEnergy(settings, 0);
  const pci = p.controlStandbyPowerDensity.toFixed(2);
  const pem = p.emergencyChargingPowerDensity.toFixed(2);
  if (lang === "zh") {
    return [
      `控制待機功率 Pci：${pci} W/m² · 應急照明充電功率 Pem：${pem} W/m²`,
      `寄生能耗按房間計算後相加：每個房間 tp＝8760 − 該房間年運行時數（房間未設定時用專案年運行時數）`,
    ];
  }
  return [
    `Control standby power Pci: ${pci} W/m² · Emergency-lighting charging power Pem: ${pem} W/m²`,
    `Parasitic energy is calculated per room and summed: each room tp = 8760 − that room's annual operating hours (project annual operating hours when the room has none)`,
  ];
}

/**
 * Full PDF annual operating hours text for a storey / project when some rooms store
 * their own annual operating hours: when the rooms differ, "operating hours differ by
 * room (...)" with the project hours for reference; when every room uses the same
 * hours, those hours (with the shared room tD / tN when the day/night split is in use).
 */
function officialScopeOperatingHoursLineText(
  settings: OfficialEnergySettings,
  rooms: RoomV2[],
  lang: ReportLang | undefined
): string {
  const summary = officialOperatingHoursScopeSummary(settings, rooms);
  const projectHours = formatReportOperatingHours(
    officialNormalizeEnergySettings(settings).annualOperatingHours,
    lang
  );
  if (summary.differs || summary.sharedAnnualOperatingHours == null) {
    const note =
      officialOperatingHoursScopeReportText(settings, rooms, lang) ??
      (lang === "zh" ? "按房間不同" : "operating hours differ by room");
    return lang === "zh"
      ? `${note}（專案年運行時數 ${projectHours}）`
      : `${note} (project annual operating hours ${projectHours})`;
  }
  const shared = summary.sharedAnnualOperatingHours;
  const rep = rooms.find((room) => officialRoomAnnualOperatingHours(room) != null);
  const splitText = rep
    ? reportHoursSplitText(officialEnergySettingsForRoomHours(settings, rep), lang)
    : undefined;
  const note = officialOperatingHoursScopeReportText(settings, rooms, lang);
  return `${formatReportOperatingHours(shared, lang)}${splitText ? ` · ${splitText}` : ""}${
    note ? ` · ${note}` : ""
  }`;
}

/** Project scope split text; notes rooms that store their own day/night split. */
function reportScopeHoursSplitText(
  settings: ReturnType<typeof officialEnergyOf>,
  rooms: Parameters<typeof officialRoomsHaveHoursSplitOverride>[0],
  lang: ReportLang | undefined
): string | undefined {
  const base = reportHoursSplitText(settings, lang);
  if (!base) return base;
  const note = officialHoursSplitScopeReportNote(settings, rooms, lang);
  return note ? `${base} · ${note}` : base;
}

function reportHoursSplitText(
  settings: ReturnType<typeof officialEnergyOf>,
  lang?: ReportLang
): string | undefined {
  const split = officialOperatingHoursSplit(settings);
  if (!split.inUse) return undefined;
  const unit = lang === "zh" ? "小時／年" : "h/a";
  return `tD ${formatOfficialOperatingHours(split.daytimeOperatingHours)} ${unit} · tN ${formatOfficialOperatingHours(split.nighttimeOperatingHours)} ${unit}`;
}

function formatReportOperatingHours(hours: number, lang?: ReportLang): string {
  const unit = lang === "zh" ? "小時／年" : "h/a";
  return `${hours.toFixed(0)} ${unit}`;
}

/** Effective Fd with the daylight basis used to derive it, when there is one. */
function formatReportFdWithBasis(
  fd: string,
  basis: Parameters<typeof officialDaylightDependencyBasisReportText>[0],
  lang: ReportLang | undefined
): string {
  const text = officialDaylightDependencyBasisReportText(basis, lang);
  if (!text) return fd;
  return lang === "zh" ? `${fd}（依據：${text}）` : `${fd} (basis: ${text})`;
}

function formatReportEnergyFactor(factor: number): string {
  return factor.toFixed(2);
}

function formatReportDfAvg(dfAve: number | null | undefined): string {
  if (dfAve == null || !Number.isFinite(dfAve)) return "—";
  return `${(dfAve * 100).toFixed(2)} %`;
}

type OfficialPdfTableCol = { label: string; w: number; align?: "left" | "right" };

class ReportPdfBuilder {
  readonly doc: jsPDF;
  readonly input: ReportInput;
  page = 0;
  private fontName = "helvetica";
  private sectionFirstPage = new Map<OfficialFullPdfSectionId, number>();
  private contentsPage = 0;
  private contentsRows: { id: OfficialFullPdfSectionId; y: number }[] = [];

  constructor(input: ReportInput, extraCjkText = "") {
    this.doc = new jsPDF({ compress: true });
    this.input = input;
    this.extraCjkText = extraCjkText;
  }

  private extraCjkText: string;

  private markSectionStart(id: OfficialFullPdfSectionId) {
    if (!this.sectionFirstPage.has(id)) this.sectionFirstPage.set(id, Math.max(1, this.page));
  }

  private reportLang(): ReportLang {
    return resolveReportLang(this.input.lang);
  }

  private chrome(key: Parameters<typeof reportChrome>[1]): string {
    return reportChrome(this.reportLang(), key);
  }

  private includes(id: OfficialFullPdfSectionId): boolean {
    return officialFullPdfIncludes(this.input.sections, id);
  }

  /** Use the initial jsPDF page for the first chapter when Cover is omitted. */
  private beginSectionPage(orientation: "portrait" | "landscape" = "portrait") {
    if (this.page === 0) {
      if (orientation === "landscape") {
        this.doc.deletePage(1);
        this.doc.addPage("a4", "landscape");
        this.font("normal");
      }
      this.page = 1;
      return;
    }
    this.addReportPage(orientation);
    this.page += 1;
  }

  private applyFonts(fonts: Parameters<typeof registerReportFonts>[1]) {
    const lang = this.reportLang();
    const useCjk = reportNeedsCjkFont(this.input, lang);
    const needed = useCjk ? reportNeededCjkText(this.input, lang) + this.extraCjkText : "";
    const prepared = prepareReportFontBinaries(fonts, needed, useCjk);
    const ok = registerReportFonts(this.doc, prepared, lang, useCjk);
    const hasCjk = Boolean(prepared?.cjkRegular);
    this.fontName = reportFontFamily(ok, lang, hasCjk);
    if (ok && useCjk && hasCjk) {
      attachReportCjkTextFallback(this.doc, REPORT_FONT, REPORT_FONT_CJK);
    }
    attachReportTextLog(this.doc);
    this.font("normal");
  }

  private font(style: "normal" | "bold" = "normal", size?: number) {
    this.doc.setFont(this.fontName, style);
    if (size != null) this.doc.setFontSize(size);
  }

  private pageWidth(): number {
    return this.doc.internal.pageSize.getWidth();
  }

  private pageHeight(): number {
    return this.doc.internal.pageSize.getHeight();
  }

  private footerY(): number {
    // Reserve a third footer line when a website is shown so it does not
    // collide with the project name, section title, or page number.
    return this.pageHeight() - (formatReportWebsite(this.input.website) ? 12 : 7);
  }

  private contentWidth(): number {
    return this.pageWidth() - MARGIN * 2;
  }

  private addReportPage(orientation: "portrait" | "landscape" = "portrait") {
    this.doc.addPage("a4", orientation);
    this.font("normal");
  }

  /** Draw an image fitted inside a box, preserving aspect ratio. Returns the bottom y. */
  private drawFittedImage(dataUrl: string, x: number, y: number, maxW: number, maxH: number): number {
    const info = rasterInfo(dataUrl);
    const iw = info?.width ?? 1200;
    const ih = info?.height ?? 800;
    const s = Math.min(maxW / Math.max(iw, 1), maxH / Math.max(ih, 1));
    const dw = iw * s;
    const dh = ih * s;
    try {
      this.doc.addImage(dataUrl, info?.format ?? "PNG", x, y, dw, dh);
    } catch {
      return y;
    }
    return y + dh;
  }

  private drawLuxLegend(
    y: number,
    _emin?: number,
    _emax?: number,
    opts?: { x?: number; width?: number; mode?: "color" | "greyscale" }
  ): number {
    const range = normalizeFalseColorMapping(this.input.colorScale ?? OFFICIAL_FALSE_COLOR_SCALE);
    const ticks = falseColorBarTicks(range.minLux, range.maxLux);
    if (ticks.length < 2) return y;
    const originX = opts?.x ?? MARGIN;
    const barW = Math.min(opts?.width ?? this.contentWidth() * 0.62, 18 + ticks.length * 16);
    const barH = 4.2;
    const slices = Math.max(96, Math.round(barW * 8));
    const lastSlice = Math.max(1, slices - 1);
    const span = range.maxLux - range.minLux;
    const mode = opts?.mode ?? "color";
    for (let i = 0; i < slices; i += 1) {
      const t = i / lastSlice;
      const lux = range.minLux + t * span;
      const [r, g, b] = mode === "greyscale" ? luxToGrey(lux, range) : luxToRgb(lux, range);
      this.doc.setFillColor(Math.round(r * 255), Math.round(g * 255), Math.round(b * 255));
      const x = originX + (i / slices) * barW;
      const w = barW / slices + 0.08;
      this.doc.rect(x, y, w, barH, "F");
    }
    this.doc.setDrawColor(180);
    this.doc.rect(originX, y, barW, barH, "S");
    this.font("normal", TYPE.caption);
    setReportRgb(this.doc, "text", MUTED);
    const last = ticks.length - 1;
    ticks.forEach((lux, i) => {
      const label = i === last ? `${lux} [lx]` : String(lux);
      const x = span > 0 ? originX + ((lux - range.minLux) / span) * barW : originX;
      const align = i === 0 ? "left" : i === last ? "right" : "center";
      this.doc.text(label, x, y + barH + 4.6, { align });
    });
    const caption = this.chrome("illuminance");
    const capX = originX + barW + 4;
    if (capX + 8 < (opts?.x ?? MARGIN) + (opts?.width ?? this.contentWidth())) {
      this.doc.text(caption, capX, y + barH);
    }
    this.doc.setTextColor(0);
    this.font("normal", TYPE.body);
    return y + barH + 14;
  }

  private finishPage(sectionTitle?: string, contextLine?: string) {
    const { doc } = this;
    const pageW = this.pageWidth();
    const footerY = this.footerY();
    const contentW = this.contentWidth();
    const website = formatReportWebsite(this.input.website);
    setReportRgb(doc, "draw", RULE);
    doc.setLineWidth(0.25);
    doc.line(MARGIN, footerY - 6, pageW - MARGIN, footerY - 6);
    this.font("normal", TYPE.footer);
    setReportRgb(doc, "text", MUTED);
    if (contextLine) {
      doc.text(contextLine, MARGIN, footerY + 3, { maxWidth: contentW * 0.72 });
    }
    if (sectionTitle) {
      doc.text(sectionTitle, pageW - MARGIN, footerY + 3, { align: "right" });
    }
    doc.text(String(this.page), pageW - MARGIN, footerY - 2, { align: "right" });
    if (website) {
      // Plain visible text only — no link annotation that could hide the address.
      doc.text(website, pageW / 2, footerY + 8, { align: "center", maxWidth: contentW });
    }
    this.drawFooterCompanyIdentity(footerY);
    this.drawFooterNote(footerY);
    setReportRgb(doc, "text", INK);
    this.font("normal", TYPE.body);
  }

  /** Company identity (logo and / or name) centred on the footer rule line, when set. */
  private drawFooterCompanyIdentity(footerY: number) {
    const { doc } = this;
    const company = officialReportCompanyName(this.input.scene);
    const logo = officialReportLogo(this.input.scene);
    if (!company && !logo) return;
    const pageW = this.pageWidth();
    const logoH = 4.2;
    let logoW = 0;
    if (logo) {
      const info = rasterInfo(logo);
      const iw = info?.width ?? 1;
      const ih = info?.height ?? 1;
      logoW = Math.min(18, (logoH * iw) / Math.max(ih, 1));
    }
    this.font("normal", TYPE.footer);
    const nameW = company ? Math.min(doc.getTextWidth(company), 60) : 0;
    const gap = logo && company ? 1.5 : 0;
    const total = logoW + gap + nameW;
    let x = pageW / 2 - total / 2;
    const midY = footerY - 6;
    if (logo) {
      try {
        const info = rasterInfo(logo);
        doc.addImage(logo, info?.format ?? "PNG", x, midY - logoH / 2, logoW, logoH);
      } catch {
        /* unreadable logo: name only */
      }
      x += logoW + gap;
    }
    if (company) {
      setReportRgb(doc, "text", MUTED);
      doc.text(company, x, midY + 1, { maxWidth: 60 });
    }
  }

  /**
   * Custom footer note, centred just above the footer rule, when set. It stays
   * below the content limit (footerY - 14) and above the rule, so it does not
   * overlap the page number, section title, context line, website, or the
   * centred company identity on the rule. Long notes are shortened with an ellipsis.
   */
  private drawFooterNote(footerY: number) {
    const { doc } = this;
    const note = officialReportLayoutText(this.input.scene, "reportFooterNote");
    if (!note) return;
    const pageW = this.pageWidth();
    // Leave room at the right for a page number drawn above the rule.
    const maxW = pageW - MARGIN * 2 - 24;
    this.font("normal", TYPE.footer);
    let text = note;
    if (doc.getTextWidth(text) > maxW) {
      const chars = Array.from(note);
      while (chars.length > 1 && doc.getTextWidth(chars.join("") + "…") > maxW) chars.pop();
      text = chars.join("").trimEnd() + "…";
    }
    setReportRgb(doc, "text", MUTED);
    doc.text(text, pageW / 2, footerY - 9, { align: "center" });
  }

  private pageHeader(sectionTitle: string, contextLine?: string) {
    const { doc } = this;
    const contentW = this.contentWidth();
    const pageW = this.pageWidth();
    this.font("normal", TYPE.headerMeta);
    setReportRgb(doc, "text", MUTED);
    doc.text(this.input.projectName, MARGIN, 12);
    doc.text("LUXSIM", pageW - MARGIN, 12, { align: "right" });
    if (contextLine) {
      doc.text(contextLine, MARGIN, 17, { maxWidth: contentW * 0.85 });
    }
    const titleY = contextLine ? 28 : 23;
    this.font("bold", TYPE.section);
    setReportRgb(doc, "text", INK);
    doc.text(sectionTitle, MARGIN, titleY);
    setReportRgb(doc, "draw", HEADER_LINE);
    doc.setLineWidth(0.6);
    doc.line(MARGIN, titleY + 3, pageW - MARGIN, titleY + 3);
    doc.setLineWidth(0.2);
    setReportRgb(doc, "text", INK);
    this.font("normal", TYPE.body);
    return titleY + 10;
  }

  newPage(sectionTitle?: string, contextLine?: string): number {
    if (this.page > 0) {
      this.finishPage(sectionTitle, contextLine);
      const landscape = this.pageWidth() > this.pageHeight();
      this.addReportPage(landscape ? "landscape" : "portrait");
      this.page += 1;
    }
    return sectionTitle ? this.pageHeader(sectionTitle, contextLine) : MARGIN;
  }

  ensureY(y: number, need: number, section: string, context?: string): number {
    if (y + need > this.footerY() - 14) {
      return this.newPage(section, context);
    }
    return y;
  }

  /**
   * Draw one logical report line, wrapping as needed. Keep the whole wrapped
   * paragraph together when it fits on a page, so a short orphan fragment is
   * not left alone at the top of the next page.
   */
  private drawWrappedParagraph(
    y: number,
    text: string,
    section: string,
    context?: string,
    lineH = 6
  ): number {
    this.font("normal", TYPE.body);
    const wrapped = wrapOfficialPdfText(
      (value) => this.doc.getTextWidth(value),
      text,
      this.contentWidth()
    );
    const paraH = wrapped.length * lineH + 1;
    // Move the whole paragraph when it fits on an empty page but not here.
    const maxKeep = Math.max(lineH + 2, this.footerY() - 14 - 40);
    y = this.ensureY(y, Math.min(paraH, maxKeep), section, context);
    for (const line of wrapped) {
      y = this.ensureY(y, lineH + 2, section, context);
      this.doc.text(line, MARGIN, y);
      y += lineH;
    }
    return y + 1;
  }

  private drawOfficialTable(
    y: number,
    cols: OfficialPdfTableCol[],
    rows: string[][],
    sectionTitle: string,
    contextLine?: string
  ): number {
    const tableW = cols.reduce((sum, col) => sum + col.w, 0);
    const paintHead = (top: number) => {
      this.font("bold", TYPE.table);
      const lines = cols.map((col) => officialTableCellLines(this.doc, col.label, col.w - 3));
      const headH = officialTableRowHeight(Math.max(...lines.map((line) => line.length)));
      setReportRgb(this.doc, "fill", TABLE_HEAD);
      setReportRgb(this.doc, "draw", RULE);
      this.doc.rect(MARGIN, top - 4.4, tableW, headH, "FD");
      setReportRgb(this.doc, "text", INK);
      let x = MARGIN;
      cols.forEach((col, i) => {
        const tx = col.align === "right" ? x + col.w - 1.5 : x + 1.5;
        const align = col.align === "right" ? "right" : "left";
        lines[i]!.forEach((line, li) => {
          this.doc.text(line, tx, top + li * REPORT_TABLE_LINE_H, { align });
        });
        x += col.w;
      });
      this.font("normal", TYPE.table);
      return top + headH;
    };
    this.font("normal", TYPE.table);
    const headProbe = cols.map((col) => officialTableCellLines(this.doc, col.label, col.w - 3));
    const headH = officialTableRowHeight(Math.max(...headProbe.map((line) => line.length)));
    const rowHeights = rows.map((row) =>
      officialTableRowHeight(
        Math.max(
          ...row.map((value, i) => officialTableCellLines(this.doc, value, cols[i]!.w - 3).length),
          1
        )
      )
    );
    const bodyH = rowHeights.reduce((sum, h) => sum + h, 0);
    const tableH = headH + bodyH;
    // Prefer keeping a small table on one page: move the whole table when it
    // fits on a fresh page but not in the remaining space.
    const maxKeep = Math.max(headH + (rowHeights[0] ?? 0) + 2, this.footerY() - 14 - 40);
    if (tableH + 2 <= maxKeep) {
      y = this.ensureY(y, tableH + 2, sectionTitle, contextLine);
    } else {
      // Long table: keep header with at least two data rows when possible so a
      // header + single row is not left alone at the bottom of a page.
      const keepRows = Math.min(2, rows.length);
      const keepH =
        headH + rowHeights.slice(0, keepRows).reduce((sum, h) => sum + h, 0);
      y = this.ensureY(y, keepH + 2, sectionTitle, contextLine);
    }
    y = paintHead(y);
    const limit = () => this.footerY() - 14;
    rows.forEach((row, idx) => {
      this.font("normal", TYPE.table);
      const wrapped = row.map((value, i) => officialTableCellLines(this.doc, value, cols[i]!.w - 3));
      const needed = rowHeights[idx]!;
      const before = y;
      // Widow control: never leave only the final row for the next page.
      let needNow = needed + 2;
      if (idx < rows.length - 1) {
        const heightFromHere = rowHeights.slice(idx).reduce((sum, h) => sum + h, 0);
        const heightWithoutLast = rowHeights.slice(idx, -1).reduce((sum, h) => sum + h, 0);
        if (y + heightWithoutLast + 2 <= limit() && y + heightFromHere + 2 > limit()) {
          needNow = heightFromHere + headH + 4;
        }
      }
      // Later rows: if the row (or remaining block) does not fit, move page and
      // repaint the header. Prefer taking at least two remaining rows onto the
      // continued page when they fit there together.
      if (idx < rows.length && y + needNow > limit() && rows.length - idx >= 2) {
        const twoH = rowHeights[idx]! + (rowHeights[idx + 1] ?? 0);
        needNow = Math.max(needNow, headH + twoH + 4);
      }
      y = this.ensureY(y, needNow, sectionTitle, contextLine);
      if (y !== before) y = paintHead(y);
      if (idx % 2 === 0) {
        setReportRgb(this.doc, "fill", TABLE_ALT);
        this.doc.rect(MARGIN, y - 4.4, tableW, needed, "F");
      }
      setReportRgb(this.doc, "draw", RULE);
      this.doc.rect(MARGIN, y - 4.4, tableW, needed);
      setReportRgb(this.doc, "text", INK);
      this.font("normal", TYPE.table);
      let x = MARGIN;
      wrapped.forEach((lines, i) => {
        const col = cols[i]!;
        const tx = col.align === "right" ? x + col.w - 1.5 : x + 1.5;
        const align = col.align === "right" ? "right" : "left";
        lines.forEach((line, li) => {
          this.doc.text(line, tx, y + li * REPORT_TABLE_LINE_H, { align });
        });
        x += col.w;
      });
      y += needed;
    });
    return y;
  }

  private fillContentsPageNumbers() {
    if (!this.contentsPage || this.contentsRows.length === 0) return;
    const right = this.pageWidth() - MARGIN;
    this.doc.setPage(this.contentsPage);
    this.font("normal", TYPE.body);
    setReportRgb(this.doc, "text", INK);
    for (const row of this.contentsRows) {
      const page = this.sectionFirstPage.get(row.id);
      if (page == null) continue;
      this.doc.text(String(page), right, row.y, { align: "right" });
    }
  }

  private reportImagesInserted = new Set<string>();

  private reportImageTitle(): string {
    return this.reportLang() === "zh" ? "圖片" : "Image";
  }

  /** User images placed directly before / after a report chapter, each on its own page. */
  private insertReportImages(anchor: OfficialReportImageAnchor, side: OfficialReportImageSide) {
    const images = officialReportImagesOf(this.input.scene).filter(
      (img) => img.anchor === anchor && img.side === side && !(anchor === "perRoomSummary" && side === "after" && img.roomId)
    );
    for (const img of images) this.drawReportImagePage(img);
  }

  /** User images placed after one room's pages. Images whose room is not in this report go after all room pages. */
  private insertReportImagesAfterRoom(roomId: string) {
    const rooms = new Set(this.input.scene.rooms.map((r) => r.id));
    const lastRoomId = this.input.scene.rooms[this.input.scene.rooms.length - 1]?.id;
    const images = officialReportImagesOf(this.input.scene).filter((img) => {
      if (img.anchor !== "perRoomSummary" || img.side !== "after" || !img.roomId) return false;
      if (img.roomId === roomId) return true;
      return !rooms.has(img.roomId) && roomId === lastRoomId;
    });
    for (const img of images) this.drawReportImagePage(img);
  }

  private drawReportImagePage(img: OfficialReportImage) {
    if (this.reportImagesInserted.has(img.id)) return;
    this.reportImagesInserted.add(img.id);
    this.beginSectionPage("portrait");
    const title = img.name?.trim() || this.reportImageTitle();
    let y = this.pageHeader(this.reportImageTitle());
    const maxH = this.footerY() - 14 - y - (img.caption?.trim() ? 12 : 0);
    y = this.drawFittedImage(img.dataUrl, MARGIN, y, this.contentWidth(), Math.max(20, maxH));
    if (img.caption?.trim()) {
      this.font("normal", TYPE.caption);
      this.doc.text(img.caption.trim(), MARGIN, y + 6, { maxWidth: this.contentWidth() });
    }
    this.finishPage(title);
    this.font("normal", TYPE.body);
  }

  build(): jsPDF {
    return this.buildSync();
  }

  async buildAsync(
    yieldTo: () => Promise<void> = () => Promise.resolve(),
    onProgress?: (update: { stageEn: string; stageZh: string }) => void | Promise<void>
  ): Promise<jsPDF> {
    const lang = this.reportLang();
    const stage = async (en: string, zh: string) => {
      await onProgress?.({ stageEn: en, stageZh: zh });
    };
    await stage("Preparing fonts…", "正在準備字型…");
    this.applyFonts(await loadReportFonts(lang, reportNeedsCjkFont(this.input, lang)));
    await yieldTo();
    this.insertReportImages("cover", "before");
    if (this.includes("cover")) {
      await stage("Writing the cover…", "正在寫入封面…");
      this.cover();
      await yieldTo();
    }
    this.insertReportImages("cover", "after");
    this.insertReportImages("contents", "before");
    await stage("Writing the contents…", "正在寫入目錄…");
    this.contents();
    await yieldTo();
    this.insertReportImages("contents", "after");
    this.insertReportImages("projectSummary", "before");
    if (this.includes("projectSummary")) {
      await stage("Writing the project summary…", "正在寫入專案摘要…");
      this.projectSummary();
      await yieldTo();
    }
    this.insertReportImages("projectSummary", "after");
    this.insertReportImages("luminaireList", "before");
    if (this.includes("luminaireList")) {
      await stage("Writing the luminaire list…", "正在寫入燈具列表…");
      this.luminaireList();
      await yieldTo();
    }
    this.insertReportImages("luminaireList", "after");
    this.insertReportImages("roomList", "before");
    if (this.includes("roomList")) {
      await stage("Writing the room list…", "正在寫入房間列表…");
      this.roomList();
      await yieldTo();
    }
    this.insertReportImages("roomList", "after");
    this.insertReportImages("calculationObjects", "before");
    if (this.includes("calculationObjects")) {
      await stage("Writing calculation objects…", "正在寫入計算物件…");
      this.calculationObjects();
      await yieldTo();
    }
    this.insertReportImages("calculationObjects", "after");
    this.insertReportImages("lightingPlan", "before");
    if (this.includes("lightingPlan")) {
      await stage("Writing the lighting plan…", "正在寫入燈光平面圖…");
      this.lightingPlan();
      await yieldTo();
    }
    this.insertReportImages("lightingPlan", "after");
    this.insertReportImages("threeDViews", "before");
    if (this.includes("threeDViews")) {
      await stage("Writing 3D views…", "正在寫入 3D 視圖…");
      this.threeDViews();
      await yieldTo();
    }
    this.insertReportImages("threeDViews", "after");
    this.insertReportImages("threeDIsolines", "before");
    if (this.includes("threeDIsolines")) {
      await stage("Writing 3D isolines…", "正在寫入 3D 等照度線…");
      this.threeDIsolines();
      await yieldTo();
    }
    this.insertReportImages("threeDIsolines", "after");
    this.insertReportImages("perRoomSummary", "before");
    if (this.includes("perRoomSummary")) {
      for (const room of this.input.scene.rooms) {
        await stage(
          `Writing the summary for ${room.name}…`,
          `正在寫入「${room.name}」的摘要…`
        );
        this.roomSummaryProperties(room);
        this.roomSummaryResults(room);
        this.roomWorkingPlane(room);
        this.insertReportImagesAfterRoom(room.id);
        await yieldTo();
      }
    }
    this.insertReportImages("perRoomSummary", "after");
    this.insertReportImages("productSheets", "before");
    if (this.includes("productSheets")) {
      await stage("Writing product sheets…", "正在寫入產品頁…");
      this.productSheets();
      await yieldTo();
    }
    this.insertReportImages("productSheets", "after");
    this.insertReportImages("luminaireSchedule", "before");
    if (this.includes("luminaireSchedule")) {
      await stage("Writing the luminaire schedule…", "正在寫入燈具明細表…");
      this.scheduleAppendix();
      this.finishPage(this.chrome("luminaireSchedule"));
    } else if (this.page > 0) {
      this.finishPage();
    }
    this.insertReportImages("luminaireSchedule", "after");
    this.fillContentsPageNumbers();
    return this.doc;
  }

  private buildSync(): jsPDF {
    this.applyFonts(loadReportFontsSync());
    this.insertReportImages("cover", "before");
    if (this.includes("cover")) this.cover();
    this.insertReportImages("cover", "after");
    this.insertReportImages("contents", "before");
    this.contents();
    this.insertReportImages("contents", "after");
    this.insertReportImages("projectSummary", "before");
    if (this.includes("projectSummary")) this.projectSummary();
    this.insertReportImages("projectSummary", "after");
    this.insertReportImages("luminaireList", "before");
    if (this.includes("luminaireList")) this.luminaireList();
    this.insertReportImages("luminaireList", "after");
    this.insertReportImages("roomList", "before");
    if (this.includes("roomList")) this.roomList();
    this.insertReportImages("roomList", "after");
    this.insertReportImages("calculationObjects", "before");
    if (this.includes("calculationObjects")) this.calculationObjects();
    this.insertReportImages("calculationObjects", "after");
    this.insertReportImages("lightingPlan", "before");
    if (this.includes("lightingPlan")) this.lightingPlan();
    this.insertReportImages("lightingPlan", "after");
    this.insertReportImages("threeDViews", "before");
    if (this.includes("threeDViews")) this.threeDViews();
    this.insertReportImages("threeDViews", "after");
    this.insertReportImages("threeDIsolines", "before");
    if (this.includes("threeDIsolines")) this.threeDIsolines();
    this.insertReportImages("threeDIsolines", "after");
    this.insertReportImages("perRoomSummary", "before");
    if (this.includes("perRoomSummary")) {
      for (const room of this.input.scene.rooms) {
        this.roomSummaryProperties(room);
        this.roomSummaryResults(room);
        this.roomWorkingPlane(room);
        this.insertReportImagesAfterRoom(room.id);
      }
    }
    this.insertReportImages("perRoomSummary", "after");
    this.insertReportImages("productSheets", "before");
    if (this.includes("productSheets")) this.productSheets();
    this.insertReportImages("productSheets", "after");
    this.insertReportImages("luminaireSchedule", "before");
    if (this.includes("luminaireSchedule")) {
      this.scheduleAppendix();
      this.finishPage(this.chrome("luminaireSchedule"));
    } else if (this.page > 0) {
      this.finishPage();
    }
    this.insertReportImages("luminaireSchedule", "after");
    this.fillContentsPageNumbers();
    return this.doc;
  }

  private cover() {
    // User images placed before the cover already use the initial page.
    if (this.page > 0) this.addReportPage("portrait");
    const coverPage = this.page + 1;
    const { doc, input } = this;
    const date = reportDate(this.reportLang());
    const pageW = this.pageWidth();
    setReportRgb(doc, "fill", ACCENT);
    doc.rect(0, 0, pageW, 8, "F");
    const coverLogo = officialReportLogo(input.scene);
    if (coverLogo) {
      // Company logo at the top right of the cover, fitted in a 50 x 22 mm box.
      const info = rasterInfo(coverLogo);
      const iw = info?.width ?? 1;
      const ih = info?.height ?? 1;
      const sc = Math.min(50 / Math.max(iw, 1), 22 / Math.max(ih, 1));
      const dw = iw * sc;
      const dh = ih * sc;
      try {
        doc.addImage(coverLogo, info?.format ?? "PNG", pageW - MARGIN - dw, 14 + (22 - dh) / 2, dw, dh);
      } catch {
        /* unreadable logo: skip */
      }
    }
    this.font("bold", TYPE.coverKicker);
    setReportRgb(doc, "text", ACCENT);
    doc.text("LUXSIM", MARGIN, 28);
    this.font("bold", TYPE.coverTitle);
    setReportRgb(doc, "text", INK);
    doc.text(this.chrome("lightingReport"), MARGIN, 48);
    this.font("normal", TYPE.coverProject);
    doc.text(input.projectName, MARGIN, 64, { maxWidth: CONTENT_W });
    setReportRgb(doc, "draw", HEADER_LINE);
    doc.setLineWidth(0.6);
    doc.line(MARGIN, 72, pageW - MARGIN, 72);
    doc.setLineWidth(0.2);
    this.font("normal", TYPE.body);
    setReportRgb(doc, "text", INK);
    let y = 86;
    const coverCompany = officialReportCompanyName(input.scene);
    if (coverCompany) {
      this.font("bold", TYPE.body);
      doc.text(coverCompany, MARGIN, y, { maxWidth: CONTENT_W });
      this.font("normal", TYPE.body);
      y += 7;
    }
    if (input.orgName?.trim() && input.orgName.trim() !== coverCompany) {
      doc.text(`${this.chrome("organization")}  ${input.orgName.trim()}`, MARGIN, y);
      y += 7;
    }
    doc.text(`${this.chrome("date")}  ${date}`, MARGIN, y);
    y += 7;
    if (input.luxsimVersion) {
      doc.text(reportGeneratedWith(this.reportLang(), input.luxsimVersion), MARGIN, y);
      y += 7;
    } else {
      doc.text(reportGeneratedWith(this.reportLang()), MARGIN, y);
      y += 7;
    }
    y = this.drawCoverLayoutFields(y);
    const shareUrl = input.shareUrl?.trim();
    if (shareUrl) {
      y += 14;
      const qrSize = 42;
      drawQrCode(doc, shareUrl, MARGIN, y, qrSize);
      this.font("bold", TYPE.body);
      doc.text(this.chrome("viewThisProject"), MARGIN + qrSize + 8, y + 8);
      this.font("normal", TYPE.caption);
      setReportRgb(doc, "text", MUTED);
      doc.text(this.chrome("qrBrowseHint"), MARGIN + qrSize + 8, y + 16, {
        maxWidth: CONTENT_W - qrSize - 8,
      });
      this.font("normal", TYPE.body);
      setReportRgb(doc, "text", INK);
      const urlLines = doc.splitTextToSize(shareUrl, CONTENT_W - qrSize - 8) as string[];
      doc.text(urlLines, MARGIN + qrSize + 8, y + 26);
      y += Math.max(qrSize, 26 + urlLines.length * 5) + 8;
    }
    this.font("normal", TYPE.caption);
    setReportRgb(doc, "text", MUTED);
    doc.text(reportDesignAssistDisclaimer(this.reportLang()), MARGIN, Math.max(y + 10, 200), { maxWidth: CONTENT_W });
    setReportRgb(doc, "text", INK);
    this.font("normal", TYPE.body);
    this.page = coverPage;
    this.markSectionStart("cover");
    this.finishPage(this.chrome("cover"));
  }

  /**
   * Optional report layout rows on the cover: client, project reference,
   * prepared by, and checked by. Only rows that are set are drawn, with the
   * values aligned in one column. Nothing set leaves the cover unchanged.
   */
  private drawCoverLayoutFields(y: number): number {
    const { doc } = this;
    const scene = this.input.scene;
    const rows: { label: string; value: string }[] = [];
    const add = (label: string, value: string | undefined) => {
      if (value) rows.push({ label, value });
    };
    add(this.chrome("client"), officialReportLayoutText(scene, "reportClientName"));
    add(this.chrome("projectReference"), officialReportLayoutText(scene, "reportProjectReference"));
    add(this.chrome("preparedBy"), officialReportLayoutText(scene, "reportPreparedBy"));
    add(this.chrome("checkedBy"), officialReportLayoutText(scene, "reportCheckedBy"));
    if (!rows.length) return y;
    this.font("normal", TYPE.body);
    setReportRgb(doc, "text", INK);
    const labelW = Math.max(...rows.map((row) => doc.getTextWidth(row.label)));
    const valueX = MARGIN + Math.max(labelW, 28) + 6;
    for (const row of rows) {
      setReportRgb(doc, "text", MUTED);
      doc.text(row.label, MARGIN, y);
      setReportRgb(doc, "text", INK);
      const lines = doc.splitTextToSize(row.value, MARGIN + CONTENT_W - valueX) as string[];
      doc.text(lines, valueX, y);
      y += 7 + Math.max(0, lines.length - 1) * 5;
    }
    return y;
  }

  private contents() {
    const items: { id: OfficialFullPdfSectionId; label: string }[] = [
      ...(this.includes("projectSummary") ? [{ id: "projectSummary" as const, label: this.chrome("projectSummary") }] : []),
      ...(this.includes("luminaireList") ? [{ id: "luminaireList" as const, label: this.chrome("luminaireList") }] : []),
      ...(this.includes("roomList") ? [{ id: "roomList" as const, label: this.chrome("roomList") }] : []),
      ...(this.includes("calculationObjects")
        ? [{ id: "calculationObjects" as const, label: this.chrome("calculationObjects") }]
        : []),
      ...(this.includes("lightingPlan") ? [{ id: "lightingPlan" as const, label: this.chrome("lightingPlan") }] : []),
      ...(this.includes("threeDViews") && this.hasProject3dViews()
        ? [{ id: "threeDViews" as const, label: this.chrome("threeDViews") }]
        : []),
      ...(this.includes("threeDIsolines") && this.hasProject3dIsolines()
        ? [{ id: "threeDIsolines" as const, label: this.chrome("threeDIsolines") }]
        : []),
      ...(this.includes("perRoomSummary") ? [{ id: "perRoomSummary" as const, label: this.chrome("perRoomSummary") }] : []),
      ...(this.includes("productSheets") ? [{ id: "productSheets" as const, label: this.chrome("productSheets") }] : []),
      ...(this.includes("luminaireSchedule")
        ? [{ id: "luminaireSchedule" as const, label: this.chrome("luminaireSchedule") }]
        : []),
    ];
    if (items.length === 0 && this.includes("cover") && this.page > 0) return;
    this.beginSectionPage();
    this.contentsPage = this.page;
    this.contentsRows = [];
    let y = this.pageHeader(this.chrome("contents"));
    this.font("normal", TYPE.body);
    setReportRgb(this.doc, "text", INK);
    items.forEach((item, i) => {
      const rowY = y + i * 8;
      this.doc.text(`${i + 1}. ${item.label}`, MARGIN, rowY);
      this.contentsRows.push({ id: item.id, y: rowY });
    });
    this.finishPage(this.chrome("contents"));
  }

  private projectSummary() {
    this.beginSectionPage();
    this.markSectionStart("projectSummary");
    let y = this.pageHeader(this.chrome("projectSummary"));
    const { scene, results, photometry, wattsById } = this.input;
    const totalArea = scene.rooms.reduce((s, r) => s + roomAreaM2(r), 0);
    const agg = aggregateProjectLuminaires(scene, photometry, wattsById);
    const totals = projectTotals(agg);
    const energySettings = officialEnergyOf(scene);
    const energy = officialProjectLightingEnergyMetrics(
      scene,
      results,
      totals.totalWatts,
      totalArea
    );
    const lang = this.reportLang();
    const lines = reportProjectSummaryLines(lang, {
      storeys: scene.storeys.length,
      rooms: scene.rooms.length,
      instances: scene.instances.length,
      products: scene.fixtureLibraryIds.length,
      floorArea: `${totalArea.toFixed(2)} m²`,
      installedPower: formatInstalledPowerW(
        energy.installedPowerW > 0 ? energy.installedPowerW : null
      ),
      annualOperatingHours: (() => {
        if (officialRoomsHaveAnnualOperatingHoursOverride(scene.rooms)) {
          const text = officialScopeOperatingHoursLineText(energySettings, scene.rooms, lang);
          const note = officialHoursSplitScopeReportNote(energySettings, scene.rooms, lang);
          return note ? `${text} · ${note}` : text;
        }
        return formatReportOperatingHours(energy.annualOperatingHours, lang);
      })(),
      occupancyFactor: formatReportEnergyFactor(energy.occupancyFactor),
      constantIlluminanceFactor: formatReportEnergyFactor(energy.constantIlluminanceFactor),
      daylightDependencyFactor: (() => {
        const fdText = formatReportFdWithBasis(
          formatReportEnergyFactor(energy.daylightDependencyFactor),
          officialProjectDaylightDependencyBasis(scene, results),
          lang
        );
        if (!officialRoomsHaveDaylightDependencyFactorOverride(scene.rooms)) return fdText;
        return (
          officialDaylightDependencyFactorScopeReportText(
            scene.rooms,
            results,
            energySettings,
            lang,
            fdText,
            { lightingStandardId: scene.ui?.lightingStandard }
          ) ?? fdText
        );
      })(),
      daylightSupplyClass: (() => {
        const t = officialDaylightSupplyClassReportText(
          officialProjectDaylightSupplyClassDisplay(scene, results),
          lang
        );
        return t || undefined;
      })(),
      hoursSplit: officialRoomsHaveAnnualOperatingHoursOverride(scene.rooms)
        ? undefined
        : reportScopeHoursSplitText(energySettings, scene.rooms, lang),
      daylightControlType: energySettings.automaticDaylightDimming
        ? officialDaylightControlTypeScopeReportText(energySettings, scene.rooms, lang)
        : undefined,
      occupancyControl: officialOccupancyControlTypeScopeReportText(energySettings, scene.rooms, lang),
      constantIlluminanceControl: officialConstantIlluminanceProjectReportText(
        scene.rooms,
        results,
        energySettings,
        lang
      ),
      annualEnergy: formatAnnualEnergyKwh(energy.annualEnergyKwh),
      leni: formatLeni(energy.leni),
      energyBreakdownLines: officialEnergyBreakdownReportLines(energy, lang),
      parasiticLines: officialRoomsHaveParasiticPowerOverride(scene.rooms)
        ? officialParasiticPowerScopeReportLines(
            energy,
            energySettings,
            scene.rooms,
            lang,
            officialRoomsHaveAnnualOperatingHoursOverride(scene.rooms)
          ) ?? []
        : officialRoomsHaveAnnualOperatingHoursOverride(scene.rooms)
          ? officialRoomHoursParasiticReportLines(energy, energySettings, lang)
          : officialParasiticEnergyReportLines(energy, energySettings, totalArea, lang),
      totalFlux: totals.totalFlux != null ? `${Math.round(totals.totalFlux)} lm` : null,
      efficacy: totals.efficacy != null ? `${totals.efficacy.toFixed(1)} lm/W` : null,
    });
    const storeyEnergy = reportStoreyEnergySectionLines(
      lang,
      scene.storeys.map((storey) => {
        const storeyAgg = aggregateStoreyResults(scene.rooms, results, storey.id, {
          settings: energySettings,
          lightingStandardId: scene.ui?.lightingStandard,
        });
        if (!storeyAgg) {
          return { storeyName: storey.name || reportStoreyFallback(lang), calculated: false };
        }
        const summary = storeyAgg.results.summary;
        return {
          storeyName: storey.name || reportStoreyFallback(lang),
          calculated: true,
          installedPower: formatInstalledPowerW(
            summary.totalWatts > 0 ? summary.totalWatts : null
          ),
          lpd: formatLpd(summary.lpd),
          annualEnergy: formatAnnualEnergyKwh(summary.annualEnergyKwh),
          leni: formatLeni(summary.leni),
          energyBreakdownLines: officialEnergyBreakdownReportLines(
            officialEnergyMetricsForBreakdownPresentation(
              summary,
              storeyAgg.results.meta,
              storeyAgg.energyMetrics ?? storeyAgg.parasiticMetrics,
              (() => {
                const split = officialOperatingHoursSplit(energySettings);
                return split.inUse
                  ? {
                      daytimeOperatingHours: split.daytimeOperatingHours,
                      nighttimeOperatingHours: split.nighttimeOperatingHours,
                      inUse: true,
                    }
                  : null;
              })()
            ),
            lang
          ),
          parasiticLines: storeyAgg.parasiticMetrics
            ? officialRoomsHaveParasiticPowerOverride(
                scene.rooms.filter((room) => room.storeyId === storey.id)
              )
              ? officialParasiticPowerScopeReportLines(
                  storeyAgg.parasiticMetrics,
                  energySettings,
                  scene.rooms.filter((room) => room.storeyId === storey.id),
                  lang,
                  officialRoomsHaveAnnualOperatingHoursOverride(
                    scene.rooms.filter((room) => room.storeyId === storey.id)
                  )
                ) ?? []
              : officialRoomsHaveAnnualOperatingHoursOverride(
                  scene.rooms.filter((room) => room.storeyId === storey.id)
                )
                ? officialRoomHoursParasiticReportLines(
                    storeyAgg.parasiticMetrics,
                    energySettings,
                    lang
                  )
                : officialParasiticEnergyReportLines(
                    storeyAgg.parasiticMetrics,
                    energySettings,
                    summary.areaM2,
                    lang
                  )
            : [],
          operatingHoursLines: (() => {
            const storeyRooms = scene.rooms.filter((room) => room.storeyId === storey.id);
            const splitNote = officialHoursSplitScopeReportNote(energySettings, storeyRooms, lang);
            if (!officialRoomsHaveAnnualOperatingHoursOverride(storeyRooms)) {
              if (!splitNote) return [];
              const split = officialOperatingHoursSplit(energySettings);
              const unit = lang === "zh" ? "小時／年" : "h/a";
              const base = `tD ${formatOfficialOperatingHours(split.daytimeOperatingHours)} ${unit} · tN ${formatOfficialOperatingHours(split.nighttimeOperatingHours)} ${unit}`;
              return [
                lang === "zh"
                  ? `日間／夜間時數：${base} · ${splitNote}`
                  : `Daytime / nighttime hours: ${base} · ${splitNote}`,
              ];
            }
            const text = officialScopeOperatingHoursLineText(energySettings, storeyRooms, lang);
            return [
              lang === "zh"
                ? `年運行時數：${text}${splitNote ? ` · ${splitNote}` : ""}`
                : `Annual operating hours: ${text}${splitNote ? ` · ${splitNote}` : ""}`,
            ];
          })(),
          daylightControlTypeLines: (() => {
            const storeyRooms = scene.rooms.filter((room) => room.storeyId === storey.id);
            if (
              !energySettings.automaticDaylightDimming ||
              !officialRoomsHaveDaylightControlTypeOverride(storeyRooms)
            ) {
              return [];
            }
            const text = officialDaylightControlTypeScopeReportText(energySettings, storeyRooms, lang);
            return [lang === "zh" ? `日光控制類型：${text}` : `Daylight control type: ${text}`];
          })(),
          daylightDependencyFactorLines: (() => {
            const storeyRooms = scene.rooms.filter((room) => room.storeyId === storey.id);
            if (!officialRoomsHaveDaylightDependencyFactorOverride(storeyRooms)) return [];
            const text = officialDaylightDependencyFactorScopeReportText(
              scene.rooms,
              results,
              energySettings,
              lang,
              formatReportEnergyFactor(storeyAgg.results.meta.daylightDependencyFactor ?? energySettings.daylightDependencyFactor),
              { storeyId: storey.id, lightingStandardId: scene.ui?.lightingStandard }
            );
            if (!text) return [];
            return [lang === "zh" ? `日光依存係數 Fd：${text}` : `Daylight dependency factor Fd: ${text}`];
          })(),
          constantIlluminanceControlLines: (() => {
            const storeyRooms = scene.rooms.filter((room) => room.storeyId === storey.id);
            if (!officialRoomsHaveConstantIlluminanceControlOverride(storeyRooms)) return [];
            const text = officialConstantIlluminanceControlScopeReportText(
              energySettings,
              scene.rooms,
              results,
              lang,
              { storeyId: storey.id }
            );
            return [lang === "zh" ? `恆照度控制：${text}` : `Constant illuminance control: ${text}`];
          })(),
          absenceFactorLines: officialRoomsHaveAbsenceFactorOverride(
            scene.rooms.filter((room) => room.storeyId === storey.id)
          ) ||
          officialRoomsHaveOccupancyControlTypeOverride(
            scene.rooms.filter((room) => room.storeyId === storey.id)
          )
            ? [
                lang === "zh"
                  ? `在室控制：${officialOccupancyControlTypeScopeReportText(
                      energySettings,
                      scene.rooms.filter((room) => room.storeyId === storey.id),
                      lang
                    )}`
                  : `Occupancy control: ${officialOccupancyControlTypeScopeReportText(
                      energySettings,
                      scene.rooms.filter((room) => room.storeyId === storey.id),
                      lang
                    )}`,
              ]
            : [],
        };
      })
    );
    const allLines = [...lines, ...storeyEnergy];
    this.doc.setFontSize(TYPE.body);
    for (const t of allLines) {
      y = this.drawWrappedParagraph(y, t, this.chrome("projectSummary"));
    }

    // Room energy tables (presentation only): one per calculated storey, only in
    // the project-summary / energy content. Values match room-results energy.
    const roomEnergyTables = buildOfficialStoreyRoomEnergyTables(
      scene,
      results,
      energySettings,
      photometry,
      wattsById
    );
    if (roomEnergyTables.length) {
      y += 4;
      for (const table of roomEnergyTables) {
        const heading = reportRoomEnergyTableHeading(lang, table.storeyName);
        const cols = reportRoomEnergyTableColumns(lang, table.includeParasitic);
        // Fit exactly to content width so nothing clips the page edge.
        const colSum = cols.reduce((s, c) => s + c.w, 0);
        const contentW = this.contentWidth();
        if (Math.abs(colSum - contentW) > 0.01 && colSum > 0) {
          const scale = contentW / colSum;
          for (const col of cols) col.w = Math.round(col.w * scale * 10) / 10;
          const drift = contentW - cols.reduce((s, c) => s + c.w, 0);
          cols[0]!.w = Math.round((cols[0]!.w + drift) * 10) / 10;
        }
        const tableRows = table.rows.map((row) =>
          reportRoomEnergyTableCellValues(lang, row, table.includeParasitic)
        );
        // Prefer keeping heading + whole table + footnotes on one page when they fit.
        this.font("normal", TYPE.table);
        const headProbe = cols.map((col) => officialTableCellLines(this.doc, col.label, col.w - 3));
        const headH = officialTableRowHeight(Math.max(...headProbe.map((line) => line.length)));
        const rowHeights = tableRows.map((row) =>
          officialTableRowHeight(
            Math.max(
              ...row.map((value, i) =>
                officialTableCellLines(this.doc, value, cols[i]!.w - 3).length
              ),
              1
            )
          )
        );
        const tableBodyH = headH + rowHeights.reduce((sum, h) => sum + h, 0);
        let notesH = 0;
        const hoursNote = table.hasRoomHoursMark
          ? reportRoomEnergyTableHoursFootnote(lang)
          : null;
        const splitNote = table.hasRoomHoursSplitMark
          ? reportRoomEnergyTableHoursSplitFootnote(lang, table.rows)
          : null;
        const parasiticNote = table.hasRoomParasiticPowerMark
          ? reportRoomEnergyTableParasiticFootnote(lang, table.rows)
          : null;
        this.font("normal", TYPE.caption);
        if (hoursNote) notesH += 7;
        const splitNoteLines = splitNote
          ? (this.doc.splitTextToSize(splitNote, this.contentWidth()) as string[])
          : [];
        if (splitNote) notesH += 3 + 4 * splitNoteLines.length;
        const parasiticNoteLines = parasiticNote
          ? (this.doc.splitTextToSize(parasiticNote, this.contentWidth()) as string[])
          : [];
        if (parasiticNote) notesH += 3 + 4 * parasiticNoteLines.length;
        this.font("normal", TYPE.table);
        const headingH = 8;
        const blockH = headingH + tableBodyH + notesH;
        const maxKeep = Math.max(
          headingH + headH + (rowHeights[0] ?? 0) + 4,
          this.footerY() - 14 - 40
        );
        if (blockH + 4 <= maxKeep) {
          y = this.ensureY(y, blockH + 4, this.chrome("projectSummary"));
        } else {
          y = this.ensureY(
            y,
            headingH + headH + (rowHeights[0] ?? 0) + (rowHeights[1] ?? 0) + 4,
            this.chrome("projectSummary")
          );
        }
        this.font("bold", TYPE.body);
        setReportRgb(this.doc, "text", INK);
        this.doc.text(heading, MARGIN, y);
        this.font("normal", TYPE.body);
        y += 8;
        y = this.drawOfficialTable(y, cols, tableRows, this.chrome("projectSummary"));
        if (hoursNote) {
          y = this.ensureY(y, 8, this.chrome("projectSummary"));
          this.font("normal", TYPE.caption);
          setReportRgb(this.doc, "text", MUTED);
          this.doc.text(hoursNote, MARGIN, y + 2);
          setReportRgb(this.doc, "text", INK);
          this.font("normal", TYPE.body);
          y += 7;
        }
        if (splitNote) {
          y = this.ensureY(y, 3 + 4 * Math.max(splitNoteLines.length, 1), this.chrome("projectSummary"));
          this.font("normal", TYPE.caption);
          setReportRgb(this.doc, "text", MUTED);
          this.doc.text(splitNoteLines, MARGIN, y + 2);
          setReportRgb(this.doc, "text", INK);
          this.font("normal", TYPE.body);
          y += 3 + 4 * splitNoteLines.length;
        }
        if (parasiticNote) {
          y = this.ensureY(
            y,
            3 + 4 * Math.max(parasiticNoteLines.length, 1),
            this.chrome("projectSummary")
          );
          this.font("normal", TYPE.caption);
          setReportRgb(this.doc, "text", MUTED);
          this.doc.text(parasiticNoteLines, MARGIN, y + 2);
          setReportRgb(this.doc, "text", INK);
          this.font("normal", TYPE.body);
          y += 3 + 4 * parasiticNoteLines.length;
        }
        if (!hoursNote && !splitNote && !parasiticNote) {
          y += 4;
        }
      }
      if (scene.storeys.length > 1) {
        const totalLine = reportRoomEnergyProjectTotalLine(
          lang,
          energy.annualEnergyKwh ?? null,
          energy.leni ?? null
        );
        y = this.ensureY(y, 10, this.chrome("projectSummary"));
        this.font("bold", TYPE.body);
        setReportRgb(this.doc, "text", INK);
        this.doc.text(totalLine, MARGIN, y);
        this.font("normal", TYPE.body);
        y += 7;
      }
    }

    this.finishPage(this.chrome("projectSummary"));
  }

  private luminaireList() {
    this.beginSectionPage();
    this.markSectionStart("luminaireList");
    let y = this.pageHeader(this.chrome("luminaireList"));
    const { scene, photometry, wattsById } = this.input;
    const rows = aggregateProjectLuminaires(scene, photometry, wattsById);
    const totals = projectTotals(rows);
    this.doc.setFontSize(TYPE.body);
    const boxes = [
      reportPhiTotal(this.reportLang(), totals.totalFlux != null ? `${Math.round(totals.totalFlux)} lm` : "—"),
      reportPtotal(this.reportLang(), `${totals.totalWatts.toFixed(1)} W`),
      reportLuminousEfficacyValue(
        this.reportLang(),
        totals.efficacy != null ? `${totals.efficacy.toFixed(1)} lm/W` : "—"
      ),
    ];
    boxes.forEach((b, i) => {
      const x = MARGIN + i * 58;
      this.doc.setDrawColor(210);
      this.doc.setFillColor(245, 245, 245);
      this.doc.rect(x, y, 54, 14, "FD");
      this.doc.setFontSize(TYPE.table);
      this.doc.text(b, x + 3, y + 9, { maxWidth: 48 });
    });
    y += 22;
    const lang = this.reportLang();
    const contentW = this.contentWidth();
    const lumFixed = 10 + 22 + 16 + 14 + 14;
    const lumRest = Math.max(40, contentW - lumFixed);
    const catW = Math.round(lumRest * 0.42);
    const nameW = lumRest - catW;
    const cols: OfficialPdfTableCol[] = [
      { label: reportChrome(lang, "pcs"), w: 10, align: "right" },
      { label: reportChrome(lang, "manufacturer"), w: 22 },
      { label: reportChrome(lang, "articleNo"), w: catW },
      { label: reportChrome(lang, "articleName"), w: nameW },
      { label: reportChrome(lang, "flux"), w: 16, align: "right" },
      { label: reportChrome(lang, "p"), w: 14, align: "right" },
      { label: reportChrome(lang, "lmW"), w: 14, align: "right" },
    ];
    const tableRows = rows.map((row) => [
      String(row.count),
      row.manufacturer || "—",
      row.catalogNumber || "—",
      row.articleName || "—",
      row.flux != null ? `${Math.round(row.flux)} lm` : "—",
      formatWatts(row.watts),
      row.efficacy != null ? row.efficacy.toFixed(1) : "—",
    ]);
    this.drawOfficialTable(y, cols, tableRows, this.chrome("luminaireList"));
    this.finishPage(this.chrome("luminaireList"));
  }

  private roomList() {
    this.beginSectionPage();
    this.markSectionStart("roomList");
    let y = this.pageHeader(this.chrome("roomList"));
    const { scene, results, photometry, wattsById, projectName } = this.input;
    for (const room of scene.rooms) {
      y = this.ensureY(y, 42, this.chrome("roomList"));
      const res = results.byRoomId[room.id];
      const area = roomPolygonArea(room);
      const pTotal = roomInstalledWatts(room.id, scene, photometry, wattsById);
      const lpd = roomLpdFromPolygon(room, scene, photometry, wattsById);
      const eave = res?.summary.eave ?? 0;
      this.doc.setFontSize(TYPE.body);
      this.font("bold");
      this.doc.text(room.name.toUpperCase(), MARGIN, y);
      this.font("normal");
      y += 7;
      this.doc.setFontSize(TYPE.caption);
      const stats = reportRoomListStats(this.reportLang(), {
        pTotal: `${pTotal.toFixed(1)} W`,
        area: formatAreaM2(area),
        lpd: formatLpd(lpd),
        lpdPer100: formatLpdPer100Lx(lpd, eave),
        ePerp: res ? formatLux(eave) : "—",
      });
      stats.forEach((s, i) => {
        const x = MARGIN + (i % 2) * 88;
        const yy = y + Math.floor(i / 2) * 10;
        this.doc.setFillColor(245, 245, 245);
        this.doc.rect(x, yy - 5, 82, 9, "F");
        this.doc.text(s, x + 2, yy);
      });
      y += 24;
      const roomContentW = this.contentWidth();
      const articleW = Math.max(40, roomContentW - (10 + 28 + 18 + 16));
      const roomCols: OfficialPdfTableCol[] = [
        { label: reportChrome(this.reportLang(), "pcs"), w: 10, align: "right" },
        { label: reportChrome(this.reportLang(), "manufacturer"), w: 28 },
        { label: reportChrome(this.reportLang(), "articleName"), w: articleW },
        { label: reportChrome(this.reportLang(), "flux"), w: 18, align: "right" },
        { label: reportChrome(this.reportLang(), "p"), w: 16, align: "right" },
      ];
      const lumRows = luminairesInRoom(room.id, scene, photometry, wattsById).map((row) => [
        String(row.count),
        row.manufacturer || "—",
        row.articleName || "—",
        row.flux != null ? `${Math.round(row.flux)} lm` : this.chrome("na"),
        formatWatts(row.watts),
      ]);
      y = this.drawOfficialTable(y, roomCols, lumRows, this.chrome("roomList"));
      y += 6;
      void projectName;
    }
    this.finishPage(this.chrome("roomList"));
  }

  private calculationObjects() {
    this.beginSectionPage();
    this.markSectionStart("calculationObjects");
    let y = this.pageHeader(this.chrome("calculationObjects"), this.chrome("calculationObjectsSubtitle"));
    const { scene, results } = this.input;
    const lang = this.reportLang();
    const calcW = this.contentWidth();
    const calcCols: OfficialPdfTableCol[] = [
      { label: reportChrome(lang, "workplane"), w: 34 },
      { label: reportChrome(lang, "type"), w: 26 },
      { label: reportChrome(lang, "height"), w: 18, align: "right" },
      { label: reportChrome(lang, "wallZone"), w: 18, align: "right" },
      { label: "Eavg", w: 15, align: "right" },
      { label: "Emin", w: 15, align: "right" },
      { label: "Emax", w: 16, align: "right" },
      { label: "Uo (g1)", w: 18, align: "right" },
      { label: "g2", w: 10, align: "right" },
    ];
    const colSum = calcCols.reduce((s, c) => s + c.w, 0);
    if (colSum !== calcW) calcCols[0]!.w += calcW - colSum;
    const calcRows: string[][] = [];
    for (const room of scene.rooms) {
      const res = results.byRoomId[room.id];
      if (!res) continue;
      const summary = enrichSummaryWithPolygonArea(
        room,
        res,
        scene,
        this.input.photometry,
        this.input.wattsById
      );
      const { g2 } = uniformitiesFromResults({ ...res, summary });
      calcRows.push([
        reportWorkingPlaneName(lang, room.name),
        reportCalcType(lang),
        `${workplaneHeightM(room).toFixed(3)} m`,
        `${wallZoneM(room).toFixed(3)} m`,
        formatLux(summary.eave),
        formatLux(summary.emin),
        formatLux(summary.emax),
        summary.uo.toFixed(2),
        g2.toFixed(2),
      ]);
    }
    y = this.drawOfficialTable(y, calcCols, calcRows, this.chrome("calculationObjects"));

    const hasWalls = scene.rooms.some((room) => (results.wallsByRoomId?.[room.id] ?? []).length > 0);
    if (hasWalls) {
      y += 6;
      y = this.ensureY(y, 20, this.chrome("calculationObjects"));
      this.doc.setFontSize(TYPE.body);
      this.font("bold");
      this.doc.text(this.chrome("wallSurfaces"), MARGIN, y);
      this.font("normal");
      y += 8;
      const wallW = this.contentWidth();
      const wallCols: OfficialPdfTableCol[] = [
        { label: this.chrome("surface"), w: 52 },
        { label: this.chrome("width"), w: 18, align: "right" },
        { label: this.chrome("height"), w: 18, align: "right" },
        { label: this.chrome("inset"), w: 16, align: "right" },
        { label: "Eavg", w: 17, align: "right" },
        { label: "Emin", w: 16, align: "right" },
        { label: "Emax", w: 17, align: "right" },
        { label: "Uo", w: 16, align: "right" },
      ];
      wallCols[0]!.w += wallW - wallCols.reduce((s, c) => s + c.w, 0);
      const wallRows: string[][] = [];
      for (const room of scene.rooms) {
        for (const w of results.wallsByRoomId?.[room.id] ?? []) {
          wallRows.push([
            w.name,
            `${w.widthM.toFixed(2)} m`,
            `${w.heightM.toFixed(2)} m`,
            `${w.insetM.toFixed(2)} m`,
            formatLux(w.summary.eave),
            formatLux(w.summary.emin),
            formatLux(w.summary.emax),
            w.summary.uo.toFixed(2),
          ]);
        }
      }
      y = this.drawOfficialTable(y, wallCols, wallRows, this.chrome("calculationObjects"));
    }

    const hasTaskAreas = scene.rooms.some(
      (room) => (results.taskAreasByRoomId?.[room.id] ?? []).length > 0
    );
    if (hasTaskAreas) {
      y += 6;
      y = this.ensureY(y, 20, this.chrome("calculationObjects"));
      this.doc.setFontSize(TYPE.body);
      this.font("bold");
      this.doc.text(this.chrome("taskAreas"), MARGIN, y);
      this.font("normal");
      y += 8;
      const taskW = this.contentWidth();
      const taskCols: OfficialPdfTableCol[] = [
        { label: this.chrome("name"), w: 55 },
        { label: this.chrome("workplane"), w: 20, align: "right" },
        { label: "Eavg", w: 16, align: "right" },
        { label: "Emin", w: 16, align: "right" },
        { label: "Emax", w: 16, align: "right" },
        { label: "Uo", w: 14, align: "right" },
        { label: this.chrome("assist"), w: 28, align: "right" },
      ];
      taskCols[0]!.w += taskW - taskCols.reduce((s, c) => s + c.w, 0);
      const taskRows: string[][] = [];
      for (const room of scene.rooms) {
        for (const t of results.taskAreasByRoomId?.[room.id] ?? []) {
          const a = t.assistCheck;
          taskRows.push([
            t.name,
            `${t.workplaneHeightM.toFixed(2)} m`,
            formatLux(t.summary.eave),
            formatLux(t.summary.emin),
            formatLux(t.summary.emax),
            t.summary.uo.toFixed(2),
            a?.applied
              ? a.pass
                ? reportText(lang, "Pass", "輔助通過")
                : reportText(lang, "Fail", "輔助未達")
              : "—",
          ]);
        }
      }
      y = this.drawOfficialTable(y, taskCols, taskRows, this.chrome("calculationObjects"));
    }

    const hasCalcSurfaces = scene.rooms.some(
      (room) => (results.calcSurfacesByRoomId?.[room.id] ?? []).length > 0
    );
    if (hasCalcSurfaces) {
      y += 6;
      y = this.ensureY(y, 20, this.chrome("calculationObjects"));
      this.doc.setFontSize(TYPE.body);
      this.font("bold");
      this.doc.text(this.chrome("calcSurfaces"), MARGIN, y);
      this.font("normal");
      y += 8;
      const surfW = this.contentWidth();
      const surfCols: OfficialPdfTableCol[] = [
        { label: this.chrome("name"), w: 55 },
        { label: this.chrome("height"), w: 20, align: "right" },
        { label: "Eavg", w: 16, align: "right" },
        { label: "Emin", w: 16, align: "right" },
        { label: "Emax", w: 16, align: "right" },
        { label: "Uo", w: 14, align: "right" },
        { label: this.chrome("assist"), w: 28, align: "right" },
      ];
      surfCols[0]!.w += surfW - surfCols.reduce((s, c) => s + c.w, 0);
      const surfRows: string[][] = [];
      for (const room of scene.rooms) {
        for (const s of results.calcSurfacesByRoomId?.[room.id] ?? []) {
          const a = s.assistCheck;
          surfRows.push([
            s.name,
            `${s.heightM.toFixed(2)} m`,
            formatLux(s.summary.eave),
            formatLux(s.summary.emin),
            formatLux(s.summary.emax),
            s.summary.uo.toFixed(2),
            a?.applied
              ? a.pass
                ? reportText(lang, "Pass", "輔助通過")
                : reportText(lang, "Fail", "輔助未達")
              : "—",
          ]);
        }
      }
      y = this.drawOfficialTable(y, surfCols, surfRows, this.chrome("calculationObjects"));
    }

    const hasVerticalCalcSurfaces = scene.rooms.some(
      (room) => (results.verticalCalcSurfacesByRoomId?.[room.id] ?? []).length > 0
    );
    if (hasVerticalCalcSurfaces) {
      y += 6;
      y = this.ensureY(y, 20, this.chrome("calculationObjects"));
      this.doc.setFontSize(TYPE.body);
      this.font("bold");
      this.doc.text(this.chrome("verticalCalcSurfaces"), MARGIN, y);
      this.font("normal");
      y += 8;
      const vSurfW = this.contentWidth();
      const vSurfCols: OfficialPdfTableCol[] = [
        { label: this.chrome("name"), w: 70 },
        { label: this.chrome("height"), w: 28, align: "right" },
        { label: "Eavg", w: 18, align: "right" },
        { label: "Emin", w: 18, align: "right" },
        { label: "Emax", w: 18, align: "right" },
        { label: "Uo", w: 16, align: "right" },
      ];
      vSurfCols[0]!.w += vSurfW - vSurfCols.reduce((s, c) => s + c.w, 0);
      const vSurfRows: string[][] = [];
      for (const room of scene.rooms) {
        for (const s of results.verticalCalcSurfacesByRoomId?.[room.id] ?? []) {
          vSurfRows.push([
            s.name,
            `${s.bottomM.toFixed(2)}–${s.topM.toFixed(2)} m`,
            formatLux(s.summary.eave),
            formatLux(s.summary.emin),
            formatLux(s.summary.emax),
            s.summary.uo.toFixed(2),
          ]);
        }
      }
      y = this.drawOfficialTable(y, vSurfCols, vSurfRows, this.chrome("calculationObjects"));
    }

    const hasTiltedCalcSurfaces = scene.rooms.some(
      (room) => (results.tiltedCalcSurfacesByRoomId?.[room.id] ?? []).length > 0
    );
    if (hasTiltedCalcSurfaces) {
      y += 6;
      y = this.ensureY(y, 20, this.chrome("calculationObjects"));
      this.doc.setFontSize(TYPE.body);
      this.font("bold");
      this.doc.text(this.chrome("tiltedCalcSurfaces"), MARGIN, y);
      this.font("normal");
      y += 8;
      const tSurfW = this.contentWidth();
      const tSurfCols: OfficialPdfTableCol[] = [
        { label: this.chrome("name"), w: 54 },
        { label: this.chrome("height"), w: 26, align: "right" },
        { label: reportText(this.reportLang(), "Heading", "方位"), w: 18, align: "right" },
        { label: "Eavg", w: 18, align: "right" },
        { label: "Emin", w: 18, align: "right" },
        { label: "Emax", w: 18, align: "right" },
        { label: "Uo", w: 16, align: "right" },
      ];
      tSurfCols[0]!.w += tSurfW - tSurfCols.reduce((s, c) => s + c.w, 0);
      const tSurfRows: string[][] = [];
      for (const room of scene.rooms) {
        for (const s of results.tiltedCalcSurfacesByRoomId?.[room.id] ?? []) {
          tSurfRows.push([
            s.name,
            `${s.heightM.toFixed(2)} m · ${s.tiltDeg.toFixed(0)}°`,
            Number.isFinite(s.headingDeg) ? `${Math.round(s.headingDeg)}°` : "—",
            formatLux(s.summary.eave),
            formatLux(s.summary.emin),
            formatLux(s.summary.emax),
            s.summary.uo.toFixed(2),
          ]);
        }
      }
      y = this.drawOfficialTable(y, tSurfCols, tSurfRows, this.chrome("calculationObjects"));
    }

    const hasCeilings = scene.rooms.some((room) => results.ceilingsByRoomId?.[room.id] != null);
    if (hasCeilings) {
      y += 6;
      y = this.ensureY(y, 20, this.chrome("calculationObjects"));
      this.doc.setFontSize(TYPE.body);
      this.font("bold");
      this.doc.text(this.chrome("ceilingSurfaces"), MARGIN, y);
      this.font("normal");
      y += 8;
      const ceilW = this.contentWidth();
      const ceilCols: OfficialPdfTableCol[] = [
        { label: this.chrome("surface"), w: 70 },
        { label: this.chrome("height"), w: 22, align: "right" },
        { label: this.chrome("inset"), w: 18, align: "right" },
        { label: "Eavg", w: 18, align: "right" },
        { label: "Emin", w: 18, align: "right" },
        { label: "Emax", w: 18, align: "right" },
        { label: "Uo", w: 16, align: "right" },
      ];
      ceilCols[0]!.w += ceilW - ceilCols.reduce((s, c) => s + c.w, 0);
      const ceilRows: string[][] = [];
      for (const room of scene.rooms) {
        const c = results.ceilingsByRoomId?.[room.id];
        if (!c) continue;
        ceilRows.push([
          c.name,
          `${c.heightM.toFixed(2)} m`,
          `${c.insetM.toFixed(2)} m`,
          formatLux(c.summary.eave),
          formatLux(c.summary.emin),
          formatLux(c.summary.emax),
          c.summary.uo.toFixed(2),
        ]);
      }
      y = this.drawOfficialTable(y, ceilCols, ceilRows, this.chrome("calculationObjects"));
    }

    const escapeRows: string[][] = [];
    for (const storey of scene.storeys) {
      for (const a of results.escapeRoutesByStoreyId?.[storey.id] ?? []) {
        const assist =
          a.assistCheck.applied && a.assistCheck.pass != null
            ? a.assistCheck.pass
              ? reportText(lang, "assist pass", "輔助通過")
              : reportText(lang, "assist fail", "輔助未達")
            : a.assistCheck.applied
              ? "—"
              : reportText(lang, "assist N/A", "輔助不適用");
        escapeRows.push([
          a.name,
          Number.isFinite(a.widthM) ? a.widthM.toFixed(2) : "—",
          formatLux(a.summary.emin),
          formatLux(a.summary.emax),
          a.summary.eminOverEmax.toFixed(2),
          assist,
        ]);
      }
    }
    const antiRows: string[][] = [];
    for (const storey of scene.storeys) {
      for (const a of results.antiPanicAreasByStoreyId?.[storey.id] ?? []) {
        antiRows.push([
          a.name,
          formatLux(a.summary.eave),
          formatLux(a.summary.emin),
          formatLux(a.summary.emax),
          a.summary.uo.toFixed(2),
          a.assistCheck.pass
            ? reportText(lang, "0.5 lx assist pass", "0.5 lx 輔助通過")
            : reportText(lang, "0.5 lx assist fail", "0.5 lx 輔助未達"),
        ]);
      }
    }
    if (escapeRows.length || antiRows.length) {
      y += 6;
      y = this.ensureY(y, 20, this.chrome("calculationObjects"));
      this.doc.setFontSize(TYPE.body);
      this.font("bold");
      this.doc.text(this.chrome("emergencyLighting"), MARGIN, y);
      this.font("normal");
      y += 6;
      y = this.drawWrappedParagraph(
        y,
        reportText(
          lang,
          "Emergency figures are direct illuminance only. Assist checks are design assist — not certification.",
          "緊急數值只計直接照度。輔助檢查僅設計輔助，非認證。"
        ),
        this.chrome("calculationObjects")
      );
      if (escapeRows.length) {
        y += 4;
        y = this.ensureY(y, 16, this.chrome("calculationObjects"));
        this.font("bold");
        this.doc.text(this.chrome("escapeRoutes"), MARGIN, y);
        this.font("normal");
        y += 8;
        const escW = this.contentWidth();
        const escCols: OfficialPdfTableCol[] = [
          { label: this.chrome("name"), w: 54 },
          { label: reportText(this.reportLang(), "Width m", "寬度 m"), w: 16, align: "right" },
          { label: "Emin", w: 22, align: "right" },
          { label: "Emax", w: 22, align: "right" },
          { label: "Emin/Emax", w: 28, align: "right" },
          { label: reportText(lang, "Assist", "輔助"), w: 36 },
        ];
        escCols[0]!.w += escW - escCols.reduce((s, c) => s + c.w, 0);
        y = this.drawOfficialTable(y, escCols, escapeRows, this.chrome("calculationObjects"));
      }
      if (antiRows.length) {
        y += 4;
        y = this.ensureY(y, 16, this.chrome("calculationObjects"));
        this.font("bold");
        this.doc.text(this.chrome("antiPanicAreas"), MARGIN, y);
        this.font("normal");
        y += 8;
        const antiW = this.contentWidth();
        const antiCols: OfficialPdfTableCol[] = [
          { label: this.chrome("name"), w: 64 },
          { label: "Eavg", w: 18, align: "right" },
          { label: "Emin", w: 18, align: "right" },
          { label: "Emax", w: 18, align: "right" },
          { label: "Uo", w: 16, align: "right" },
          { label: reportText(lang, "Assist", "輔助"), w: 40 },
        ];
        antiCols[0]!.w += antiW - antiCols.reduce((s, c) => s + c.w, 0);
        y = this.drawOfficialTable(y, antiCols, antiRows, this.chrome("calculationObjects"));
      }
    }

    // Outdoor areas: stored Calc results (direct horizontal illuminance).
    const outdoorRows: string[][] = [];
    for (const storey of scene.storeys) {
      for (const a of results.outdoorAreasByStoreyId?.[storey.id] ?? []) {
        const mf = a.maintenanceFactor ?? 0.8;
        outdoorRows.push([
          storey.name,
          a.name,
          a.heightM.toFixed(2),
          formatLux(a.summary.eave),
          formatLux(a.summary.emin),
          formatLux(a.summary.emax),
          a.summary.uo.toFixed(2),
          formatLux(a.summary.eave * mf),
          a.summary.areaM2.toFixed(2),
        ]);
      }
    }
    if (outdoorRows.length) {
      y += 6;
      y = this.ensureY(y, 20, this.chrome("calculationObjects"));
      this.doc.setFontSize(TYPE.body);
      this.font("bold");
      this.doc.text(reportText(lang, "Outdoor areas", "室外區域"), MARGIN, y);
      this.font("normal");
      y += 6;
      y = this.drawWrappedParagraph(
        y,
        reportText(
          lang,
          "Outdoor-area figures are direct horizontal illuminance only (no enclosure interreflection). Maint. Ēm = Ēm × maintenance factor.",
          "室外區域數值只計直接水平照度（無圍護互反射）。維持 Ēm＝Ēm × 維護係數。"
        ),
        this.chrome("calculationObjects")
      );
      y += 4;
      const oaW = this.contentWidth();
      const oaCols: OfficialPdfTableCol[] = [
        { label: reportText(lang, "Storey", "樓層"), w: 24 },
        { label: this.chrome("name"), w: 36 },
        { label: reportText(lang, "Height m", "高度 m"), w: 16, align: "right" },
        { label: "Ēm", w: 16, align: "right" },
        { label: "Emin", w: 16, align: "right" },
        { label: "Emax", w: 16, align: "right" },
        { label: "Uo", w: 12, align: "right" },
        { label: reportText(lang, "Maint. Ēm", "維持 Ēm"), w: 18, align: "right" },
        { label: reportText(lang, "Area m²", "面積 m²"), w: 16, align: "right" },
      ];
      oaCols[1]!.w += oaW - oaCols.reduce((sum, c) => sum + c.w, 0);
      y = this.drawOfficialTable(y, oaCols, outdoorRows, this.chrome("calculationObjects"));
    }

    // Sports areas: stored Calc results (direct horizontal illuminance), design assist.
    const sportsRows: string[][] = [];
    for (const storey of scene.storeys) {
      for (const a of results.sportsAreasByStoreyId?.[storey.id] ?? []) {
        sportsRows.push([
          storey.name,
          a.name,
          formatLux(a.summary.eave),
          formatLux(a.summary.emin),
          formatLux(a.summary.emax),
          a.summary.uo.toFixed(2),
          a.targetEmLx.toFixed(0) + " lx",
          a.assistPass
            ? reportText(lang, "assist pass", "輔助通過")
            : reportText(lang, "assist fail", "輔助未達"),
        ]);
      }
    }
    if (sportsRows.length) {
      y += 6;
      y = this.ensureY(y, 20, this.chrome("calculationObjects"));
      this.doc.setFontSize(TYPE.body);
      this.font("bold");
      this.doc.text(reportText(lang, "Sports areas (design assist)", "運動場區（設計輔助）"), MARGIN, y);
      this.font("normal");
      y += 6;
      y = this.drawWrappedParagraph(
        y,
        reportText(
          lang,
          "Sports-area figures are direct horizontal illuminance only. The target Ēm check is design assist — not a certified sports-standard result.",
          "運動場區數值只計直接水平照度。目標 Ēm 檢查僅設計輔助，非認證運動場標準結果。"
        ),
        this.chrome("calculationObjects")
      );
      y += 4;
      const spW = this.contentWidth();
      const spCols: OfficialPdfTableCol[] = [
        { label: reportText(lang, "Storey", "樓層"), w: 26 },
        { label: this.chrome("name"), w: 40 },
        { label: "Ēm", w: 18, align: "right" },
        { label: "Emin", w: 18, align: "right" },
        { label: "Emax", w: 18, align: "right" },
        { label: "Uo", w: 12, align: "right" },
        { label: reportText(lang, "Target Ēm", "目標 Ēm"), w: 18, align: "right" },
        { label: reportText(lang, "Assist", "輔助"), w: 20 },
      ];
      spCols[1]!.w += spW - spCols.reduce((s, c) => s + c.w, 0);
      y = this.drawOfficialTable(y, spCols, sportsRows, this.chrome("calculationObjects"));
    }

    // Roads: stored Calc results (direct horizontal illuminance) and simplified Lavg estimate.
    const roadRows: string[][] = [];
    for (const storey of scene.storeys) {
      for (const a of results.roadsByStoreyId?.[storey.id] ?? []) {
        const mf = a.maintenanceFactor ?? 0.8;
        const L = a.luminanceEstimate;
        const laneBit =
          a.laneSummaries?.length
            ? a.laneSummaries
                .map((lane) => `L${lane.laneIndex} ${formatLux(lane.eave)}`)
                .join("; ")
            : String(a.laneCount ?? "—");
        roadRows.push([
          storey.name,
          a.name,
          a.widthM.toFixed(2),
          String(a.laneCount ?? "—"),
          formatLux(a.summary.eave),
          formatLux(a.summary.emin),
          formatLux(a.summary.emax),
          a.summary.uo.toFixed(2),
          formatLux(a.summary.eave * mf),
          L ? L.q0.toFixed(3) : "—",
          L ? L.lavg.toFixed(2) : "—",
          laneBit,
        ]);
      }
    }
    if (roadRows.length) {
      y += 6;
      y = this.ensureY(y, 20, this.chrome("calculationObjects"));
      this.doc.setFontSize(TYPE.body);
      this.font("bold");
      this.doc.text(reportText(lang, "Roads (design assist)", "道路（設計輔助）"), MARGIN, y);
      this.font("normal");
      y += 6;
      y = this.drawWrappedParagraph(
        y,
        reportText(
          lang,
          "Road figures are direct horizontal illuminance on the carriageway only. Maint. Ēm = Ēm × maintenance factor. Per-lane Ēm splits that same grid evenly across the lane count (design assist). Lavg (est.) ≈ q0 × Ēm is a simplified estimate — not EN 13201 certified; no observer luminance, wet road, or IPEA / IPEI.",
          "道路數值只計車道直接水平照度。維持 Ēm＝Ēm × 維護係數。每車道 Ēm 把同一網格按車道數等分（設計輔助）。Lavg（估算）≈ q0 × Ēm，只是簡化估算，非 EN 13201 認證，不含觀測者亮度、濕路或 IPEA／IPEI。"
        ),
        this.chrome("calculationObjects")
      );
      y += 4;
      const rdW = this.contentWidth();
      const rdCols: OfficialPdfTableCol[] = [
        { label: reportText(lang, "Storey", "樓層"), w: 18 },
        { label: this.chrome("name"), w: 24 },
        { label: reportText(lang, "Width m", "寬度 m"), w: 12, align: "right" },
        { label: reportText(lang, "Lanes", "車道"), w: 10, align: "right" },
        { label: "Ēm", w: 12, align: "right" },
        { label: "Emin", w: 12, align: "right" },
        { label: "Emax", w: 12, align: "right" },
        { label: "Uo", w: 10, align: "right" },
        { label: reportText(lang, "Maint. Ēm", "維持 Ēm"), w: 14, align: "right" },
        { label: "q0", w: 10, align: "right" },
        { label: reportText(lang, "Lavg est.", "Lavg（估算）"), w: 22, align: "right" },
        { label: reportText(lang, "Per-lane Ēm", "每車道 Ēm"), w: 20 },
      ];
      rdCols[1]!.w += rdW - rdCols.reduce((s, c) => s + c.w, 0);
      y = this.drawOfficialTable(y, rdCols, roadRows, this.chrome("calculationObjects"));
    }

    // Obtrusive-light observers: calculated vertical Ev (design assist, not CIE 150).
    const obtrusiveRows: string[][] = [];
    for (const storey of scene.storeys) {
      for (const a of results.obtrusiveObserversByStoreyId?.[storey.id] ?? []) {
        if (!Number.isFinite(a.ev)) continue;
        obtrusiveRows.push([
          storey.name,
          a.name,
          a.heightM.toFixed(2),
          a.facingDeg.toFixed(0),
          formatLux(a.ev),
          a.assistCheck.pass
            ? reportText(lang, "assist pass", "輔助通過")
            : reportText(lang, "assist fail", "輔助未達"),
          a.position.x.toFixed(2) + " / " + a.position.y.toFixed(2),
        ]);
      }
    }
    if (obtrusiveRows.length) {
      y += 6;
      y = this.ensureY(y, 20, this.chrome("calculationObjects"));
      this.doc.setFontSize(TYPE.body);
      this.font("bold");
      this.doc.text(
        reportText(lang, "Obtrusive observers (design assist)", "溢光觀測點（設計輔助）"),
        MARGIN,
        y
      );
      this.font("normal");
      y += 6;
      y = this.drawWrappedParagraph(
        y,
        reportText(
          lang,
          "Obtrusive-observer Ev is direct vertical illuminance at the check point. The assist pass/fail uses 25 lx — design assist only, not CIE 150 / EN certification.",
          "溢光觀測點 Ev 為檢查點的直接垂直照度。輔助通過／未達以 25 lx 為準，只屬設計輔助，非 CIE 150／EN 認證。"
        ),
        this.chrome("calculationObjects")
      );
      y += 4;
      const obW = this.contentWidth();
      const obCols: OfficialPdfTableCol[] = [
        { label: reportText(lang, "Storey", "樓層"), w: 22 },
        { label: this.chrome("name"), w: 34 },
        { label: reportText(lang, "Height m", "高度 m"), w: 16, align: "right" },
        { label: reportText(lang, "Facing deg", "朝向 °"), w: 16, align: "right" },
        { label: "Ev", w: 18, align: "right" },
        { label: reportText(lang, "Assist", "輔助"), w: 22 },
        { label: "X / Y m", w: 24, align: "right" },
      ];
      obCols[1]!.w += obW - obCols.reduce((sum, c) => sum + c.w, 0);
      y = this.drawOfficialTable(y, obCols, obtrusiveRows, this.chrome("calculationObjects"));
    }

    // Lighting sensors: planning marks, plus daylight-control assist when daylight sensors exist.
    const sensorRows: string[][] = [];
    const daylightAssistRows: string[][] = [];
    for (const sensor of scene.lightingSensors ?? []) {
      const room = scene.rooms.find((r) => r.id === sensor.roomId);
      if (!room) continue;
      const storey = scene.storeys.find((st) => st.id === room.storeyId);
      sensorRows.push([
        storey?.name ?? "",
        room.name,
        sensor.name,
        sensor.kind === "daylight"
          ? reportText(lang, "Daylight", "日光感測")
          : reportText(lang, "Occupancy", "在場感測"),
        sensor.heightM.toFixed(2),
        (sensor.coverageRadiusM ?? 3).toFixed(2),
        sensor.position.x.toFixed(2) + " / " + sensor.position.y.toFixed(2),
      ]);
      if (sensor.kind !== "daylight") continue;
      const electric = results.byRoomId[room.id] ?? null;
      const daylight = results.daylightByRoomId?.[room.id] ?? null;
      const target = electric
        ? evaluateEn12464({
            templateId: room.calc.en12464TemplateId,
            contextModifierSteps: room.calc.contextModifierSteps,
            standardId: lightingStandardFromUi(scene.ui),
            maintenanceFactor: room.calc.maintenanceFactor,
            mfBreakdown: room.calc.mfBreakdown,
            taskResults: electric,
          })?.checks.taskEm.target ?? null
        : null;
      const assist = officialDaylightSensorControlAssist(
        scene,
        sensor.id,
        daylight,
        electric,
        target
      );
      let dLux = "—";
      let eLux = "—";
      let tLux = "—";
      let dimPct = "—";
      let statusText: string;
      if (!assist) {
        statusText = reportText(lang, "unavailable", "無法計算");
      } else if (assist.status === "ok") {
        dLux = formatLux(assist.daylightLux);
        eLux = formatLux(assist.electricMaintainedLux);
        tLux = formatLux(assist.targetLux);
        dimPct = Math.round(assist.dimLevel * 100) + "%";
        statusText = reportText(lang, "design assist", "設計輔助");
      } else if (assist.status === "no-daylight") {
        statusText = reportText(lang, "no daylight results", "無日光結果");
      } else if (assist.status === "no-electric") {
        statusText = reportText(lang, "no electric results", "無電照結果");
      } else if (assist.status === "no-target") {
        statusText = reportText(lang, "no EN target", "無 EN 目標");
      } else {
        statusText = reportText(lang, "no sample under sensor", "感測點下方無取樣");
      }
      daylightAssistRows.push([
        storey?.name ?? "",
        room.name,
        sensor.name,
        dLux,
        eLux,
        tLux,
        dimPct,
        statusText,
      ]);
    }
    if (sensorRows.length) {
      y += 6;
      y = this.ensureY(y, 20, this.chrome("calculationObjects"));
      this.doc.setFontSize(TYPE.body);
      this.font("bold");
      this.doc.text(
        reportText(lang, "Lighting sensors (planning marks)", "照明感測點（規劃標記）"),
        MARGIN,
        y
      );
      this.font("normal");
      y += 6;
      y = this.drawWrappedParagraph(
        y,
        reportText(
          lang,
          "Sensors are planning marks only. They do not change calculated illuminance, and there is no sensor calculation. Not EN 15193.",
          "感測點只是規劃標記，不改動計算照度，亦沒有感測計算。非 EN 15193。"
        ),
        this.chrome("calculationObjects")
      );
      y += 4;
      const seW = this.contentWidth();
      const seCols: OfficialPdfTableCol[] = [
        { label: reportText(lang, "Storey", "樓層"), w: 22 },
        { label: reportText(lang, "Room", "房間"), w: 30 },
        { label: this.chrome("name"), w: 34 },
        { label: reportText(lang, "Kind", "種類"), w: 22 },
        { label: reportText(lang, "Height m", "高度 m"), w: 16, align: "right" },
        { label: reportText(lang, "Coverage radius m", "覆蓋半徑 m"), w: 22, align: "right" },
        { label: "X / Y m", w: 24, align: "right" },
      ];
      seCols[2]!.w += seW - seCols.reduce((s, c) => s + c.w, 0);
      y = this.drawOfficialTable(y, seCols, sensorRows, this.chrome("calculationObjects"));
    }
    if (daylightAssistRows.length) {
      y += 6;
      y = this.ensureY(y, 20, this.chrome("calculationObjects"));
      this.doc.setFontSize(TYPE.body);
      this.font("bold");
      this.doc.text(
        reportText(lang, "Daylight-control assist (design assist)", "日光控制輔助（設計輔助）"),
        MARGIN,
        y
      );
      this.font("normal");
      y += 6;
      y = this.drawWrappedParagraph(
        y,
        reportText(
          lang,
          "Workplane under each daylight sensor for the calculated sky and time: daylight lx, maintained electric lx (× room MF), EN assist maintained target, and estimated dim level of daylight-controlled fixtures. Design assist only — does not change calculated illuminance or energy. Not EN 15193.",
          "各日光感測點下方工作面（按已計算天空與時間）：日光 lx、維持電照度 lx（× 房間 MF）、EN 輔助維持目標，以及日光控制燈具估計調光程度。只是設計輔助，不改動計算照度或能耗。非 EN 15193。"
        ),
        this.chrome("calculationObjects")
      );
      y += 4;
      const daW = this.contentWidth();
      const daCols: OfficialPdfTableCol[] = [
        { label: reportText(lang, "Storey", "樓層"), w: 18 },
        { label: reportText(lang, "Room", "房間"), w: 24 },
        { label: this.chrome("name"), w: 26 },
        { label: reportText(lang, "Daylight lx", "日光 lx"), w: 18, align: "right" },
        { label: reportText(lang, "Maint. E lx", "維持電照 lx"), w: 20, align: "right" },
        { label: reportText(lang, "Target lx", "目標 lx"), w: 16, align: "right" },
        { label: reportText(lang, "Est. dim", "估計調光"), w: 16, align: "right" },
        { label: reportText(lang, "Note", "備註"), w: 22 },
      ];
      daCols[2]!.w += daW - daCols.reduce((s, c) => s + c.w, 0);
      y = this.drawOfficialTable(y, daCols, daylightAssistRows, this.chrome("calculationObjects"));
    }

    // Furniture / objects: inventory of placed boxes (no invented calculation).
    const furnitureRows: string[][] = [];
    for (const item of officialFurnitureOf(scene)) {
      const room = scene.rooms.find((r) => r.id === item.roomId);
      if (!room) continue;
      const storey =
        scene.storeys.find((st) => st.id === item.storeyId) ??
        scene.storeys.find((st) => st.id === room.storeyId);
      const kindLabel =
        item.kind === "table"
          ? reportText(lang, "Table", "桌子")
          : item.kind === "chair"
            ? reportText(lang, "Chair", "椅子")
            : item.kind === "cabinet"
              ? reportText(lang, "Cabinet", "櫃")
              : reportText(lang, "Box", "方塊");
      furnitureRows.push([
        storey?.name ?? "",
        room.name,
        item.name,
        kindLabel,
        item.widthM.toFixed(2) + " × " + item.depthM.toFixed(2) + " × " + item.heightM.toFixed(2),
        item.rotationDeg.toFixed(0),
        formatReflectancePct(item.reflectance),
        item.center.x.toFixed(2) + " / " + item.center.y.toFixed(2),
      ]);
    }
    if (furnitureRows.length) {
      y += 6;
      y = this.ensureY(y, 20, this.chrome("calculationObjects"));
      this.doc.setFontSize(TYPE.body);
      this.font("bold");
      this.doc.text(
        reportText(lang, "Furniture / objects", "家具／物件"),
        MARGIN,
        y
      );
      this.font("normal");
      y += 6;
      y = this.drawWrappedParagraph(
        y,
        reportText(
          lang,
          "Placed furniture boxes in rooms included in this report. Simple boxes that can block direct light (and indirect light when interreflection is on). Listing only — not a furniture mesh or certified calculation.",
          "本報告所含房間內已放置的家具方塊。簡單方塊可阻擋直接光（開啟互反射時亦可阻擋間接光）。只是清單，不是完整家具網格或認證計算。"
        ),
        this.chrome("calculationObjects")
      );
      y += 4;
      const fuW = this.contentWidth();
      const fuCols: OfficialPdfTableCol[] = [
        { label: reportText(lang, "Storey", "樓層"), w: 18 },
        { label: reportText(lang, "Room", "房間"), w: 24 },
        { label: this.chrome("name"), w: 28 },
        { label: reportText(lang, "Kind", "種類"), w: 16 },
        { label: reportText(lang, "W × D × H m", "寬×深×高 m"), w: 28, align: "right" },
        { label: reportText(lang, "Rot °", "旋轉 °"), w: 14, align: "right" },
        { label: "ρ", w: 12, align: "right" },
        { label: "X / Y m", w: 20, align: "right" },
      ];
      fuCols[2]!.w += fuW - fuCols.reduce((s, c) => s + c.w, 0);
      y = this.drawOfficialTable(y, fuCols, furnitureRows, this.chrome("calculationObjects"));
    }

    // Lighting scenes: inventory of saved dim schedules (no invented calculation).
    const lightingScenesList = officialLightingScenesOf(scene);
    const activeSceneId = officialActiveLightingSceneId(scene);
    const sceneSummaryRows: string[][] = [];
    const sceneDimRows: string[][] = [];
    const instanceById = new Map(scene.instances.map((inst) => [inst.instanceId, inst]));
    for (const ls of lightingScenesList) {
      const dims = ls.dimByInstanceId ?? {};
      const explicitIds = Object.keys(dims);
      const isActive = activeSceneId != null && ls.id === activeSceneId;
      sceneSummaryRows.push([
        ls.name,
        isActive
          ? reportText(lang, "Active", "啟用中")
          : reportText(lang, "—", "—"),
        String(explicitIds.length),
      ]);
      for (const instanceId of explicitIds) {
        const inst = instanceById.get(instanceId);
        const raw = dims[instanceId];
        const dim =
          typeof raw === "number" && Number.isFinite(raw)
            ? Math.min(1, Math.max(0, raw)).toFixed(2)
            : "—";
        if (!inst) {
          sceneDimRows.push([
            ls.name,
            instanceId,
            "—",
            "—",
            dim,
          ]);
          continue;
        }
        const storey = scene.storeys.find((st) => st.id === inst.storeyId);
        const room = inst.roomId
          ? scene.rooms.find((r) => r.id === inst.roomId)
          : undefined;
        sceneDimRows.push([
          ls.name,
          inst.name || instanceId,
          storey?.name ?? "—",
          room?.name ?? "—",
          dim,
        ]);
      }
    }
    if (sceneSummaryRows.length) {
      y += 6;
      y = this.ensureY(y, 20, this.chrome("calculationObjects"));
      this.doc.setFontSize(TYPE.body);
      this.font("bold");
      this.doc.text(
        reportText(lang, "Lighting scenes", "照明情境"),
        MARGIN,
        y
      );
      this.font("normal");
      y += 6;
      const activeNote =
        activeSceneId == null
          ? reportText(
              lang,
              "No scene active (full output). Listing is the saved dim schedule only — not a new calculation.",
              "目前無啟用情境（全輸出）。以下只列出已儲存的調光表，不是新的計算結果。"
            )
          : reportText(
              lang,
              "Active scene is marked below. Explicit dim entries are stored factors 0–1 (omitted fixtures = 1). Listing only — not a new calculation.",
              "啟用中的情境已標示如下。明確調光項目為已儲存的 0–1 係數（省略的燈具 = 1）。只是清單，不是新的計算結果。"
            );
      y = this.drawWrappedParagraph(y, activeNote, this.chrome("calculationObjects"));
      y += 4;
      const ssW = this.contentWidth();
      const ssCols: OfficialPdfTableCol[] = [
        { label: this.chrome("name"), w: 90 },
        { label: reportText(lang, "Active", "啟用"), w: 28 },
        { label: reportText(lang, "Explicit dims", "明確調光數"), w: 32, align: "right" },
      ];
      ssCols[0]!.w += ssW - ssCols.reduce((s, c) => s + c.w, 0);
      y = this.drawOfficialTable(y, ssCols, sceneSummaryRows, this.chrome("calculationObjects"));
      if (sceneDimRows.length) {
        y += 6;
        y = this.ensureY(y, 20, this.chrome("calculationObjects"));
        this.doc.setFontSize(TYPE.body);
        this.font("bold");
        this.doc.text(
          reportText(lang, "Lighting scene dims", "照明情境調光"),
          MARGIN,
          y
        );
        this.font("normal");
        y += 6;
        y = this.drawWrappedParagraph(
          y,
          reportText(
            lang,
            "Per-fixture dim factors stored on each lighting scene. Fixtures without an entry stay at 1 (full).",
            "各照明情境中已儲存的每燈調光係數。沒有條目的燈具維持 1（全輸出）。"
          ),
          this.chrome("calculationObjects")
        );
        y += 4;
        const sdW = this.contentWidth();
        const sdCols: OfficialPdfTableCol[] = [
          { label: reportText(lang, "Scene", "情境"), w: 36 },
          { label: reportText(lang, "Fixture", "燈具"), w: 40 },
          { label: reportText(lang, "Storey", "樓層"), w: 28 },
          { label: reportText(lang, "Room", "房間"), w: 28 },
          { label: reportText(lang, "Dim 0–1", "調光 0–1"), w: 22, align: "right" },
        ];
        sdCols[1]!.w += sdW - sdCols.reduce((s, c) => s + c.w, 0);
        y = this.drawOfficialTable(y, sdCols, sceneDimRows, this.chrome("calculationObjects"));
      }
    }


    // Windows / doors / skylights: inventory of stored openings (listing only).
    const roomById = new Map(scene.rooms.map((r) => [r.id, r]));
    const storeyById = new Map(scene.storeys.map((st) => [st.id, st]));
    const windowRows: string[][] = [];
    for (const w of officialWindowsOf(scene)) {
      const storey = storeyById.get(w.storeyId);
      let hostName = "—";
      if (w.hostKind === "room") {
        const room = roomById.get(w.hostId);
        if (!room) continue;
        hostName = room.name;
      } else {
        const hostStorey = storeyById.get(w.hostId) ?? storey;
        hostName = hostStorey
          ? reportText(lang, "Storey outline", "樓層外廓") + " / " + hostStorey.name
          : reportText(lang, "Storey outline", "樓層外廓");
      }
      const tau = w.visibleLightTransmittance ?? OFFICIAL_DEFAULT_WINDOW_TAU;
      const overhang =
        typeof w.overhangDepthM === "number" && Number.isFinite(w.overhangDepthM) && w.overhangDepthM > 0
          ? w.overhangDepthM.toFixed(2)
          : "—";
      const fins =
        typeof w.finDepthM === "number" && Number.isFinite(w.finDepthM) && w.finDepthM > 0
          ? w.finDepthM.toFixed(2)
          : "—";
      windowRows.push([
        storey?.name ?? "",
        hostName,
        String(w.wallIndex + 1),
        w.widthM.toFixed(2) + " × " + w.heightM.toFixed(2),
        w.sillHeightM.toFixed(2),
        tau.toFixed(2),
        overhang,
        fins,
      ]);
    }
    if (windowRows.length) {
      y += 6;
      y = this.ensureY(y, 20, this.chrome("calculationObjects"));
      this.doc.setFontSize(TYPE.body);
      this.font("bold");
      this.doc.text(reportText(lang, "Windows", "窗"), MARGIN, y);
      this.font("normal");
      y += 6;
      y = this.drawWrappedParagraph(
        y,
        reportText(
          lang,
          "Stored official windows in this report’s scene. Listing only — daylight results stay in room pages when calculated.",
          "本報告場景內已儲存的官方窗。只是清單 — 日光結果仍在已計算的房間頁。"
        ),
        this.chrome("calculationObjects")
      );
      y += 4;
      const winW = this.contentWidth();
      const winCols: OfficialPdfTableCol[] = [
        { label: reportText(lang, "Storey", "樓層"), w: 18 },
        { label: reportText(lang, "Host", "宿主"), w: 34 },
        { label: reportText(lang, "Wall", "牆"), w: 12, align: "right" },
        { label: reportText(lang, "W × H m", "寬×高 m"), w: 24, align: "right" },
        { label: reportText(lang, "Sill m", "窗台 m"), w: 16, align: "right" },
        { label: "τ", w: 12, align: "right" },
        { label: reportText(lang, "Overhang m", "挑簷 m"), w: 20, align: "right" },
        { label: reportText(lang, "Fins m", "側翼 m"), w: 16, align: "right" },
      ];
      winCols[1]!.w += winW - winCols.reduce((s, c) => s + c.w, 0);
      y = this.drawOfficialTable(y, winCols, windowRows, this.chrome("calculationObjects"));
    }

    const doorRows: string[][] = [];
    for (const d of officialDoorsOf(scene)) {
      const storey = storeyById.get(d.storeyId);
      let hostName = "—";
      if (d.hostKind === "room") {
        const room = roomById.get(d.hostId);
        if (!room) continue;
        hostName = room.name;
      } else {
        const hostStorey = storeyById.get(d.hostId) ?? storey;
        hostName = hostStorey
          ? reportText(lang, "Storey outline", "樓層外廓") + " / " + hostStorey.name
          : reportText(lang, "Storey outline", "樓層外廓");
      }
      doorRows.push([
        storey?.name ?? "",
        hostName,
        String(d.wallIndex + 1),
        d.widthM.toFixed(2) + " × " + d.heightM.toFixed(2),
        d.sillHeightM.toFixed(2),
      ]);
    }
    if (doorRows.length) {
      y += 6;
      y = this.ensureY(y, 20, this.chrome("calculationObjects"));
      this.doc.setFontSize(TYPE.body);
      this.font("bold");
      this.doc.text(reportText(lang, "Doors", "門"), MARGIN, y);
      this.font("normal");
      y += 6;
      y = this.drawWrappedParagraph(
        y,
        reportText(
          lang,
          "Stored official doors in this report’s scene. Listing only — not a certified opening schedule.",
          "本報告場景內已儲存的官方門。只是清單 — 非認證開口表。"
        ),
        this.chrome("calculationObjects")
      );
      y += 4;
      const doorW = this.contentWidth();
      const doorCols: OfficialPdfTableCol[] = [
        { label: reportText(lang, "Storey", "樓層"), w: 22 },
        { label: reportText(lang, "Host", "宿主"), w: 48 },
        { label: reportText(lang, "Wall", "牆"), w: 14, align: "right" },
        { label: reportText(lang, "W × H m", "寬×高 m"), w: 28, align: "right" },
        { label: reportText(lang, "Threshold m", "門檻 m"), w: 24, align: "right" },
      ];
      doorCols[1]!.w += doorW - doorCols.reduce((s, c) => s + c.w, 0);
      y = this.drawOfficialTable(y, doorCols, doorRows, this.chrome("calculationObjects"));
    }

    const skylightRows: string[][] = [];
    for (const s of officialSkylightsOf(scene)) {
      const room = roomById.get(s.roomId);
      if (!room) continue;
      const storey = storeyById.get(s.storeyId) ?? storeyById.get(room.storeyId);
      const tau = s.visibleLightTransmittance ?? OFFICIAL_DEFAULT_SKYLIGHT_TAU;
      const reveal =
        typeof s.revealDepthM === "number" && Number.isFinite(s.revealDepthM) && s.revealDepthM > 0
          ? s.revealDepthM.toFixed(2)
          : "—";
      skylightRows.push([
        storey?.name ?? "",
        room.name,
        s.widthM.toFixed(2) + " × " + s.depthM.toFixed(2),
        s.center.x.toFixed(2) + " / " + s.center.y.toFixed(2),
        tau.toFixed(2),
        reveal,
      ]);
    }
    if (skylightRows.length) {
      y += 6;
      y = this.ensureY(y, 20, this.chrome("calculationObjects"));
      this.doc.setFontSize(TYPE.body);
      this.font("bold");
      this.doc.text(reportText(lang, "Skylights", "天窗"), MARGIN, y);
      this.font("normal");
      y += 6;
      y = this.drawWrappedParagraph(
        y,
        reportText(
          lang,
          "Stored official ceiling skylights in rooms in this report. Listing only — daylight results stay in room pages when calculated.",
          "本報告房間內已儲存的官方天花天窗。只是清單 — 日光結果仍在已計算的房間頁。"
        ),
        this.chrome("calculationObjects")
      );
      y += 4;
      const skyW = this.contentWidth();
      const skyCols: OfficialPdfTableCol[] = [
        { label: reportText(lang, "Storey", "樓層"), w: 22 },
        { label: reportText(lang, "Room", "房間"), w: 36 },
        { label: reportText(lang, "W × D m", "寬×深 m"), w: 28, align: "right" },
        { label: "X / Y m", w: 28, align: "right" },
        { label: "τ", w: 14, align: "right" },
        { label: reportText(lang, "Reveal m", "遮簷 m"), w: 20, align: "right" },
      ];
      skyCols[1]!.w += skyW - skyCols.reduce((s, c) => s + c.w, 0);
      y = this.drawOfficialTable(y, skyCols, skylightRows, this.chrome("calculationObjects"));
    }

    this.finishPage(this.chrome("calculationObjects"));
  }

  private lightingPlan() {
    const groups = storeysWithRooms(this.input.scene);
    const targets = groups.length
      ? groups
      : [{ storey: { id: "none", name: reportStoreyFallback(this.reportLang()), elevationM: 0, heightM: 0 }, rooms: [] }];
    for (const { storey, rooms } of targets) {
      const portraitBox = { w: 210 - MARGIN * 2 - 12, h: 297 - 40 - 24 - 8 };
      const landscapeBox = { w: 297 - MARGIN * 2 - 12, h: 210 - 40 - 24 - 8 };
      const bounds = unionRoomBounds(rooms);
      const worldW = bounds?.width ?? 10;
      const worldD = bounds?.depth ?? 10;
      const layout = choosePlanLayout(worldW, worldD, portraitBox, landscapeBox);
      this.beginSectionPage(layout.orientation);
      this.markSectionStart("lightingPlan");
      const ctx = storey.name;
      const y = this.pageHeader(this.chrome("lightingPlan"), ctx);
      const footerTop = this.footerY() - 12;
      drawLightingPlan(this.doc, {
        scene: this.input.scene,
        photometry: this.input.photometry,
        wattsById: this.input.wattsById,
        rooms,
        storeyName: storey.name,
        content: {
          x: MARGIN,
          y,
          w: this.contentWidth(),
          h: Math.max(40, footerTop - y),
        },
        lang: this.reportLang(),
        fontName: this.fontName,
      });
      this.finishPage(this.chrome("lightingPlan"), ctx);
    }
  }

  private projectGreyscale(): string | undefined {
    return this.input.projectPerspectiveGreyscale ?? this.input.projectPerspectiveSnapshot;
  }

  private projectFalseColor(): string | undefined {
    return this.input.projectPerspectiveFalseColor;
  }

  private hasProject3dViews(): boolean {
    return Boolean(this.projectGreyscale() || this.projectFalseColor());
  }

  private roomGreyscale(roomId: string): string | undefined {
    return this.input.persp3dGreyscale?.[roomId] ?? this.input.persp3dSnapshots?.[roomId];
  }

  private roomFalseColor(roomId: string): string | undefined {
    return this.input.persp3dFalseColor?.[roomId];
  }

  private threeDViews() {
    const grey = this.projectGreyscale();
    const color = this.projectFalseColor();
    if (!grey && !color) return;
    this.beginSectionPage("landscape");
    this.markSectionStart("threeDViews");
    let y = this.pageHeader(this.chrome("threeDViews"));
    const contentW = this.contentWidth();
    const gap = 6;
    const colW = (contentW - gap) / 2;
    const footerTop = this.footerY() - 12;
    const { emin, emax } = this.projectRange();
    const legendH = 20;
    const labelH = 6;
    const imgMaxH = Math.max(40, footerTop - y - labelH - legendH - 8);
    this.doc.setFontSize(TYPE.body);
    this.font("bold");
    let greyBottom = y + 3;
    let colorBottom = y + 3;
    if (grey) {
      this.doc.text(this.chrome("threeDGreyscale"), MARGIN, y);
      greyBottom = this.drawFittedImage(grey, MARGIN, y + 3, colW, imgMaxH);
    }
    if (color) {
      const x = MARGIN + colW + gap;
      this.doc.text(this.chrome("threeDFalseColour"), x, y);
      colorBottom = this.drawFittedImage(color, x, y + 3, colW, imgMaxH);
    }
    this.font("normal");
    if (grey) {
      this.drawLuxLegend(greyBottom + 5, emin, emax, { x: MARGIN, width: colW, mode: "greyscale" });
    }
    if (color) {
      this.drawLuxLegend(colorBottom + 5, emin, emax, {
        x: MARGIN + colW + gap,
        width: colW,
        mode: "color",
      });
    }
    this.finishPage(this.chrome("threeDViews"));
  }

  private projectIsolines(): string | undefined {
    return this.input.projectPerspectiveIsolines;
  }

  private hasProject3dIsolines(): boolean {
    return Boolean(this.projectIsolines());
  }

  private roomIsolines(roomId: string): string | undefined {
    return this.input.persp3dIsolines?.[roomId];
  }

  private threeDIsolines() {
    const isolines = this.projectIsolines();
    if (!isolines) return;
    this.beginSectionPage("landscape");
    this.markSectionStart("threeDIsolines");
    const y = this.pageHeader(this.chrome("threeDIsolines"));
    const contentW = this.contentWidth();
    const footerTop = this.footerY() - 12;
    const labelH = 6;
    const imgMaxH = Math.max(40, footerTop - y - labelH - 8);
    this.doc.setFontSize(TYPE.body);
    this.font("bold");
    this.doc.text(this.chrome("threeDIsolinesBody"), MARGIN, y);
    this.font("normal");
    this.drawFittedImage(isolines, MARGIN, y + 3, contentW, imgMaxH);
    this.finishPage(this.chrome("threeDIsolines"));
  }

  private projectRange(): { emin: number; emax: number } {
    let emin = Infinity;
    let emax = -Infinity;
    for (const res of Object.values(this.input.results.byRoomId)) {
      if (!res) continue;
      emin = Math.min(emin, res.summary.emin);
      emax = Math.max(emax, res.summary.emax);
    }
    if (!Number.isFinite(emin) || !Number.isFinite(emax)) return { emin: 56, emax: 500 };
    return { emin, emax };
  }

  private roomSummaryProperties(room: RoomV2) {
    const ctx = reportPageContextLabel(this.input.scene, room, this.reportLang());
    this.beginSectionPage("portrait");
    this.markSectionStart("perRoomSummary");
    let y = this.pageHeader(this.chrome("summary"), ctx);
    const area = roomPolygonArea(room);
    const mount = typicalMountingHeightM(room.id, this.input.scene);
    const mf = roomMaintenanceFactor(room);
    const res = this.input.results.byRoomId[room.id];
    this.doc.setFontSize(TYPE.body);
    const left = reportRoomSummaryLeft(this.reportLang(), {
      area: formatAreaM2(area),
      ceiling: formatReflectancePct(room.reflectance.ceiling),
      walls: formatReflectancePct(room.reflectance.walls),
      floor: formatReflectancePct(room.reflectance.floor),
      mf: mf.toFixed(2),
      maintainedEm: res ? formatLux(maintainedAverageLux(res.summary.eave, mf)) : undefined,
    });
    const right = reportRoomSummaryRight(this.reportLang(), {
      clearance: `${room.heightM.toFixed(3)} m`,
      mount: mount != null ? `${mount.toFixed(3)} m` : "—",
      wpHeight: `${room.workplaneHeightM.toFixed(3)} m`,
      wallZone: `${wallZoneM(room).toFixed(3)} m`,
    });
    this.doc.text(left[0]!, MARGIN, y);
    this.doc.text(right[0]!, MARGIN + 95, y);
    y += 7;
    this.doc.text(left[1]!, MARGIN, y, { maxWidth: CONTENT_W });
    y += 7;
    this.doc.text(left[2]!, MARGIN, y);
    this.doc.text(right[1]!, MARGIN + 95, y);
    y += 7;
    if (left[3]) {
      this.doc.text(left[3]!, MARGIN, y);
    }
    this.doc.text(right[2]!, MARGIN + 95, y);
    y += 7;
    this.doc.text(right[3]!, MARGIN + 95, y);
    y += 10;

    const isolux = this.input.isoluxSnapshots?.[room.id];
    const grey = this.roomGreyscale(room.id);
    const color = this.roomFalseColor(room.id);
    const isolines = this.roomIsolines(room.id);
    const has3d = Boolean(grey || color);
    const has3dIsolines = Boolean(isolines);
    if (isolux) {
      this.doc.setFontSize(TYPE.body);
      this.doc.text(this.chrome("isoluxDiagram"), MARGIN, y);
      const isoluxH = has3d || has3dIsolines ? 92 : 150;
      y = this.drawFittedImage(isolux, MARGIN, y + 3, CONTENT_W, isoluxH) + 4;
    }

    if (has3d) {
      y = this.ensureY(y, 70, this.chrome("summary"), ctx);
      this.doc.setFontSize(TYPE.body);
      this.font("bold");
      const colW = 82;
      if (grey) {
        this.doc.text(this.chrome("threeDGreyscale"), MARGIN, y);
        this.drawFittedImage(grey, MARGIN, y + 3, colW, 56);
      }
      if (color) {
        this.doc.text(this.chrome("threeDFalseColour"), MARGIN + 90, y);
        this.drawFittedImage(color, MARGIN + 90, y + 3, colW, 56);
      }
      this.font("normal");
      y += 62;
    }

    if (isolines) {
      const footerTop = this.footerY() - 12;
      const fitsHere = y + 80 <= footerTop;
      if (!fitsHere) y = this.ensureY(y, 80, this.chrome("summary"), ctx);
      this.doc.setFontSize(TYPE.body);
      this.font("bold");
      this.doc.text(this.chrome("threeDIsolinesBody"), MARGIN, y);
      this.font("normal");
      const imgMaxH = Math.max(fitsHere ? 70 : 120, footerTop - y - 8);
      const imgMaxW = fitsHere ? Math.min(this.contentWidth(), 170) : this.contentWidth();
      y = this.drawFittedImage(isolines, MARGIN, y + 3, imgMaxW, imgMaxH) + 4;
    }

    const plan = this.input.planSnapshots?.[room.id];
    if (plan) {
      y = this.ensureY(y, 70, this.chrome("summary"), ctx);
      this.doc.setFontSize(TYPE.body);
      this.doc.text(this.chrome("planView"), MARGIN, y);
      y = this.drawFittedImage(plan, MARGIN, y + 3, 80, 55) + 4;
    }
    this.finishPage(this.chrome("summary"), ctx);
  }

  private roomSummaryResults(room: RoomV2) {
    const ctx = reportPageContextLabel(this.input.scene, room, this.reportLang());
    this.beginSectionPage();
    let y = this.pageHeader(this.chrome("summaryResults"), ctx);
    const res = this.input.results.byRoomId[room.id];
    const daylight = this.input.results.daylightByRoomId?.[room.id];
    const combined = this.input.results.combinedByRoomId?.[room.id];
    this.doc.setFontSize(TYPE.body);
    if (!res && !daylight && !combined) {
      this.doc.text(this.chrome("notCalculated"), MARGIN, y);
      this.finishPage(this.chrome("summaryResults"), ctx);
      return;
    }
    const lang = this.reportLang();
    const rows: string[] = [];
    if (res) {
      const summary = enrichSummaryWithPolygonArea(
        room,
        res,
        this.input.scene,
        this.input.photometry,
        this.input.wattsById
      );
      const lpd = summary.lpd;
      const mf = roomMaintenanceFactor(room);
      const energySettings = officialEnergyOf(this.input.scene);
      const resolvedFd = officialResolveDaylightDependencyForRoom(
        energySettings,
        room,
        daylight,
        this.input.scene.ui?.lightingStandard
      );
      const energy = officialLightingEnergyMetricsForSettings(
        summary.totalWatts,
        summary.areaM2,
        officialEnergySettingsForRoom(energySettings, room),
        resolvedFd.daylightDependencyFactor,
        officialConstantIlluminanceControlOn(energySettings) ||
        officialRoomConstantIlluminanceControl(room) === "constant-illuminance"
          ? officialEffectiveConstantIlluminanceFactorForRoom(energySettings, room)
          : undefined
      );
      rows.push(
        ...reportResultsRows(lang, {
          ePerp: formatLux(summary.eave),
          maintainedEm: formatLux(maintainedAverageLux(summary.eave, mf)),
          uo: summary.uo.toFixed(2),
          lpd: formatLpd(lpd),
          lpdWp: formatLpdPer100Lx(lpd, summary.eave),
          lpdRoom: formatLpdPer100Lx(lpd, summary.eave),
          installedPower: formatInstalledPowerW(
            energy.installedPowerW > 0 ? energy.installedPowerW : null
          ),
          annualOperatingHours:
            officialRoomOperatingHoursReportText(energySettings, room, lang) ??
            formatReportOperatingHours(energy.annualOperatingHours, lang),
          occupancyFactor: formatReportEnergyFactor(energy.occupancyFactor),
          constantIlluminanceFactor: formatReportEnergyFactor(energy.constantIlluminanceFactor),
          daylightDependencyFactor:
            officialDaylightDependencyFactorRoomReportText(energySettings, room, resolvedFd, lang) ??
            formatReportFdWithBasis(
              formatReportEnergyFactor(energy.daylightDependencyFactor),
              resolvedFd.source === "automatic-daylight" ? resolvedFd.daylightBasis : null,
              lang
            ),
          daylightSupplyClass: (() => {
            const t = officialDaylightSupplyClassReportText(
              officialDaylightSupplyClassDisplayForRoom(
                energySettings,
                room,
                daylight,
                this.input.scene.ui?.lightingStandard
              ),
              lang
            );
            return t || undefined;
          })(),
          hoursSplit:
            officialRoomHoursSplitReportText(energySettings, room, lang) ??
            (officialRoomAnnualOperatingHours(room) != null
              ? reportHoursSplitText(officialEnergySettingsForRoomHours(energySettings, room), lang)
              : reportHoursSplitText(energySettings, lang)),
          daylightControlType: energySettings.automaticDaylightDimming
            ? officialDaylightControlTypeRoomReportText(energySettings, room, lang)
            : undefined,
      occupancyControl: officialOccupancyControlTypeRoomReportText(energySettings, room, lang),
          constantIlluminanceControl: reportConstantIlluminanceRoomText(energySettings, room, lang),
          annualEnergy: formatAnnualEnergyKwh(energy.annualEnergyKwh),
          leni: formatLeni(energy.leni),
          energyBreakdownLines: officialEnergyBreakdownReportLines(energy, lang),
          parasiticLines:
            officialRoomParasiticPowerReportLines(energy, energySettings, room, summary.areaM2, lang) ??
            officialParasiticEnergyReportLines(
              energy,
              officialRoomAnnualOperatingHours(room) != null
                ? officialEnergySettingsForRoomHours(energySettings, room)
                : energySettings,
              summary.areaM2,
              lang
            ),
          ugr: summary.ugr != null ? summary.ugr.toFixed(1) : undefined,
          ugrViewing:
            summary.ugr != null
              ? officialUgrViewMode(room) === "heading"
                ? reportText(
                    lang,
                    `UGR viewing: plan heading ${normalizeUgrViewHeadingDeg(room.calc.ugrViewHeadingDeg, 0).toFixed(0)}°`,
                    `UGR 視向：平面方位 ${normalizeUgrViewHeadingDeg(room.calc.ugrViewHeadingDeg, 0).toFixed(0)}°`
                  )
                : reportText(lang, "UGR viewing: toward room centre", "UGR 視向：望向房間中心")
              : undefined,
        })
      );
    } else {
      rows.push(this.chrome("notCalculated"));
    }
    if (daylight) {
      const eextLux = daylight.outdoorHorizontalLux ?? daylight.designOutdoorHorizontalLux;
      rows.push(
        ...reportDaylightResultRows(lang, {
          daylightEm: formatLux(daylight.summary.eave),
          skyTypeLabel: reportSkyTypeLabel(lang, daylight.skyType),
          dfAvg: formatReportDfAvg(daylight.summary.dfAve),
          eext: formatLux(eextLux),
          daylightUo: daylight.summary.uo.toFixed(2),
        })
      );
    }
    if (combined) {
      rows.push(
        ...reportCombinedResultRows(lang, {
          combinedEm: formatLux(combined.summary.eave),
          sourceLabel: reportCombinedSourceLabel(lang, combined.source),
          combinedUo: combined.summary.uo.toFixed(2),
        })
      );
    }
    this.font("bold");
    this.doc.text(this.chrome("results"), MARGIN, y);
    this.font("normal");
    y += 8;
    for (const t of rows) {
      y = this.drawWrappedParagraph(y, t, this.chrome("summaryResults"), ctx);
    }
    y += 5;
    const walls = this.input.results.wallsByRoomId?.[room.id] ?? [];
    if (walls.length) {
      y = this.ensureY(y, 16, this.chrome("summaryResults"), ctx);
      this.font("bold");
      this.doc.setFontSize(TYPE.body);
      this.doc.text(this.chrome("wallSurfaces"), MARGIN, y);
      y += 6;
      const wallW = this.contentWidth();
      const wallCols: OfficialPdfTableCol[] = [
        { label: this.chrome("surface"), w: 70 },
        { label: "Eavg", w: 25, align: "right" },
        { label: "Emin", w: 25, align: "right" },
        { label: "Emax", w: 25, align: "right" },
        { label: "Uo", w: 25, align: "right" },
      ];
      wallCols[0]!.w += wallW - wallCols.reduce((s, c) => s + c.w, 0);
      const wallRows = walls.map((w) => [
        w.name.replace(` (${room.name})`, ""),
        formatLux(w.summary.eave),
        formatLux(w.summary.emin),
        formatLux(w.summary.emax),
        w.summary.uo.toFixed(2),
      ]);
      y = this.drawOfficialTable(y, wallCols, wallRows, this.chrome("summaryResults"), ctx);
      y += 4;
    }
    const taskAreas = this.input.results.taskAreasByRoomId?.[room.id] ?? [];
    if (taskAreas.length) {
      y = this.ensureY(y, 16, this.chrome("summaryResults"), ctx);
      this.font("bold");
      this.doc.setFontSize(TYPE.body);
      this.doc.text(this.chrome("taskAreas"), MARGIN, y);
      y += 6;
      const taskW = this.contentWidth();
      const taskCols: OfficialPdfTableCol[] = [
        { label: this.chrome("name"), w: 55 },
        { label: "Eavg", w: 22, align: "right" },
        { label: "Emin", w: 22, align: "right" },
        { label: "Emax", w: 22, align: "right" },
        { label: "Uo", w: 18, align: "right" },
        { label: this.chrome("assist"), w: 28, align: "right" },
      ];
      taskCols[0]!.w += taskW - taskCols.reduce((s, c) => s + c.w, 0);
      const taskRows = taskAreas.map((t) => {
        const a = t.assistCheck;
        return [
          t.name,
          formatLux(t.summary.eave),
          formatLux(t.summary.emin),
          formatLux(t.summary.emax),
          t.summary.uo.toFixed(2),
          a?.applied
              ? a.pass
                ? reportText(lang, "Pass", "輔助通過")
                : reportText(lang, "Fail", "輔助未達")
              : "—",
        ];
      });
      y = this.drawOfficialTable(y, taskCols, taskRows, this.chrome("summaryResults"), ctx);
      y += 4;
    }
    const calcSurfaces = this.input.results.calcSurfacesByRoomId?.[room.id] ?? [];
    if (calcSurfaces.length) {
      y = this.ensureY(y, 16, this.chrome("summaryResults"), ctx);
      this.font("bold");
      this.doc.setFontSize(TYPE.body);
      this.doc.text(this.chrome("calcSurfaces"), MARGIN, y);
      y += 6;
      const surfW = this.contentWidth();
      const surfCols: OfficialPdfTableCol[] = [
        { label: this.chrome("name"), w: 45 },
        { label: this.chrome("height"), w: 18, align: "right" },
        { label: "Eavg", w: 18, align: "right" },
        { label: "Emin", w: 18, align: "right" },
        { label: "Emax", w: 18, align: "right" },
        { label: "Uo", w: 16, align: "right" },
        { label: this.chrome("assist"), w: 28, align: "right" },
      ];
      surfCols[0]!.w += surfW - surfCols.reduce((s, c) => s + c.w, 0);
      const surfRows = calcSurfaces.map((s) => {
        const a = s.assistCheck;
        return [
          s.name,
          `${s.heightM.toFixed(2)} m`,
          formatLux(s.summary.eave),
          formatLux(s.summary.emin),
          formatLux(s.summary.emax),
          s.summary.uo.toFixed(2),
          a?.applied
              ? a.pass
                ? reportText(lang, "Pass", "輔助通過")
                : reportText(lang, "Fail", "輔助未達")
              : "—",
        ];
      });
      y = this.drawOfficialTable(y, surfCols, surfRows, this.chrome("summaryResults"), ctx);
      y += 4;
    }

    const verticalCalcSurfaces = this.input.results.verticalCalcSurfacesByRoomId?.[room.id] ?? [];
    if (verticalCalcSurfaces.length) {
      y = this.ensureY(y, 16, this.chrome("summaryResults"), ctx);
      this.font("bold");
      this.doc.setFontSize(TYPE.body);
      this.doc.text(this.chrome("verticalCalcSurfaces"), MARGIN, y);
      y += 6;
      const vSurfW = this.contentWidth();
      const vSurfCols: OfficialPdfTableCol[] = [
        { label: this.chrome("name"), w: 55 },
        { label: this.chrome("height"), w: 28, align: "right" },
        { label: "Eavg", w: 20, align: "right" },
        { label: "Emin", w: 20, align: "right" },
        { label: "Emax", w: 20, align: "right" },
        { label: "Uo", w: 17, align: "right" },
      ];
      vSurfCols[0]!.w += vSurfW - vSurfCols.reduce((s, c) => s + c.w, 0);
      const vSurfRows = verticalCalcSurfaces.map((s) => [
        s.name,
        `${s.bottomM.toFixed(2)}–${s.topM.toFixed(2)} m`,
        formatLux(s.summary.eave),
        formatLux(s.summary.emin),
        formatLux(s.summary.emax),
        s.summary.uo.toFixed(2),
      ]);
      y = this.drawOfficialTable(y, vSurfCols, vSurfRows, this.chrome("summaryResults"), ctx);
      y += 4;
    }

    const tiltedCalcSurfaces = this.input.results.tiltedCalcSurfacesByRoomId?.[room.id] ?? [];
    if (tiltedCalcSurfaces.length) {
      y = this.ensureY(y, 16, this.chrome("summaryResults"), ctx);
      this.font("bold");
      this.doc.setFontSize(TYPE.body);
      this.doc.text(this.chrome("tiltedCalcSurfaces"), MARGIN, y);
      y += 6;
      const tSurfW = this.contentWidth();
      const tSurfCols: OfficialPdfTableCol[] = [
        { label: this.chrome("name"), w: 45 },
        { label: this.chrome("height"), w: 22, align: "right" },
        { label: reportText(this.reportLang(), "Heading", "方位"), w: 16, align: "right" },
        { label: "Eavg", w: 20, align: "right" },
        { label: "Emin", w: 20, align: "right" },
        { label: "Emax", w: 20, align: "right" },
        { label: "Uo", w: 17, align: "right" },
      ];
      tSurfCols[0]!.w += tSurfW - tSurfCols.reduce((s, c) => s + c.w, 0);
      const tSurfRows = tiltedCalcSurfaces.map((s) => [
        s.name,
        `${s.heightM.toFixed(2)} m · ${s.tiltDeg.toFixed(0)}°`,
        Number.isFinite(s.headingDeg) ? `${Math.round(s.headingDeg)}°` : "—",
        formatLux(s.summary.eave),
        formatLux(s.summary.emin),
        formatLux(s.summary.emax),
        s.summary.uo.toFixed(2),
      ]);
      y = this.drawOfficialTable(y, tSurfCols, tSurfRows, this.chrome("summaryResults"), ctx);
      y += 4;
    }

    const ugrObservers = this.input.results.byRoomId?.[room.id]?.ugrObservers ?? [];
    const ugrUserObservers = ugrObservers.filter((o) => o.kind === "user");
    if (ugrUserObservers.length) {
      y = this.ensureY(y, 16, this.chrome("summaryResults"), ctx);
      this.font("bold");
      this.doc.setFontSize(TYPE.body);
      this.doc.text(this.chrome("ugrUserObservers"), MARGIN, y);
      y += 6;
      const ugrW = this.contentWidth();
      const ugrCols: OfficialPdfTableCol[] = [
        { label: this.chrome("name"), w: 60 },
        { label: this.chrome("height"), w: 26, align: "right" },
        { label: reportText(lang, "Heading", "方位"), w: 34, align: "right" },
        { label: "UGR", w: 22, align: "right" },
      ];
      ugrCols[0]!.w += ugrW - ugrCols.reduce((s, c) => s + c.w, 0);
      const placedUgrObservers = officialUgrUserObserversOf(room);
      const ugrRows = ugrUserObservers.map((o) => {
        const placed = placedUgrObservers.find((u) => u.id === o.id);
        const heading =
          placed?.headingDeg != null && Number.isFinite(placed.headingDeg)
            ? `${normalizeUgrViewHeadingDeg(placed.headingDeg, 0).toFixed(0)}°`
            : reportText(lang, "room", "跟隨房間");
        return [o.name ?? o.id ?? "—", `${o.z.toFixed(2)} m`, heading, o.ugr.toFixed(1)];
      });
      y = this.drawOfficialTable(y, ugrCols, ugrRows, this.chrome("summaryResults"), ctx);
      y += 4;
    }

    const ceiling = this.input.results.ceilingsByRoomId?.[room.id];
    if (ceiling) {
      y = this.ensureY(y, 16, this.chrome("summaryResults"), ctx);
      this.font("bold");
      this.doc.setFontSize(TYPE.body);
      this.doc.text(this.chrome("ceilingSurfaces"), MARGIN, y);
      y += 6;
      const ceilW = this.contentWidth();
      const ceilCols: OfficialPdfTableCol[] = [
        { label: this.chrome("surface"), w: 70 },
        { label: "Eavg", w: 25, align: "right" },
        { label: "Emin", w: 25, align: "right" },
        { label: "Emax", w: 25, align: "right" },
        { label: "Uo", w: 25, align: "right" },
      ];
      ceilCols[0]!.w += ceilW - ceilCols.reduce((s, c) => s + c.w, 0);
      const ceilRows = [[
        ceiling.name.replace(` (${room.name})`, ""),
        formatLux(ceiling.summary.eave),
        formatLux(ceiling.summary.emin),
        formatLux(ceiling.summary.emax),
        ceiling.summary.uo.toFixed(2),
      ]];
      y = this.drawOfficialTable(y, ceilCols, ceilRows, this.chrome("summaryResults"), ctx);
      y += 4;
    }
    this.font("bold");
    this.doc.setFontSize(TYPE.body);
    this.doc.text(this.chrome("luminaireList"), MARGIN, y);
    this.font("normal");
    y += 8;
    const resLang = this.reportLang();
    const resW = this.contentWidth();
    const resArticleW = Math.max(36, resW - (10 + 24 + 16 + 14 + 18));
    const resCols: OfficialPdfTableCol[] = [
      { label: reportChrome(resLang, "pcs"), w: 10, align: "right" },
      { label: reportChrome(resLang, "manufacturer"), w: 24 },
      { label: reportChrome(resLang, "articleName"), w: resArticleW },
      { label: reportChrome(resLang, "flux"), w: 16, align: "right" },
      { label: reportChrome(resLang, "p"), w: 14, align: "right" },
      { label: reportChrome(resLang, "lmW"), w: 18, align: "right" },
    ];
    const resRows = luminairesInRoom(
      room.id,
      this.input.scene,
      this.input.photometry,
      this.input.wattsById
    ).map((row) => [
      String(row.count),
      row.manufacturer || "—",
      row.articleName || "—",
      row.flux != null ? `${Math.round(row.flux)} lm` : this.chrome("na"),
      formatWatts(row.watts),
      formatEfficacy(row.flux, row.watts),
    ]);
    y = this.drawOfficialTable(y, resCols, resRows, this.chrome("summaryResults"), ctx);
    this.finishPage(this.chrome("summaryResults"), ctx);
  }

  private roomWorkingPlane(room: RoomV2) {
    const ctx = reportPageContextLabel(this.input.scene, room, this.reportLang());
    this.beginSectionPage();
    let y = this.pageHeader(reportWorkingPlaneName(this.reportLang(), room.name), ctx);
    const res = this.input.results.byRoomId[room.id];
    if (!res) {
      this.doc.text(this.chrome("notCalculated"), MARGIN, y);
      this.finishPage(this.chrome("workingPlane"), ctx);
      return;
    }
    const summary = enrichSummaryWithPolygonArea(
      room,
      res,
      this.input.scene,
      this.input.photometry,
      this.input.wattsById
    );
    const { g2 } = uniformitiesFromResults({ ...res, summary });
    const snap = this.input.falseColorSnapshots?.[room.id];
    if (snap) {
      y = this.drawFittedImage(snap, MARGIN, y, CONTENT_W, 155) + 4;
    }
    y = this.drawLuxLegend(y, summary.emin, summary.emax);
    y += 4;

    this.font("bold", TYPE.body);
    setReportRgb(this.doc, "text", INK);
    this.doc.text(this.chrome("properties"), MARGIN, y);
    this.font("normal", TYPE.table);
    y += 8;
    const colW = [0, 32, 32, 32, 28, 22];
    const headers = ["Eavg", "Emin", "Emax", "Uo (g1)", "g2"];
    const values = [
      formatLux(summary.eave),
      formatLux(summary.emin),
      formatLux(summary.emax),
      summary.uo.toFixed(2),
      g2.toFixed(2),
    ];
    const startX = MARGIN + 8;
    setReportRgb(this.doc, "text", MUTED);
    let x = startX;
    headers.forEach((label, i) => {
      this.doc.text(label, x, y);
      x += colW[i + 1] ?? 28;
    });
    setReportRgb(this.doc, "text", INK);
    y += 2;
    setReportRgb(this.doc, "draw", RULE);
    this.doc.line(MARGIN, y, this.pageWidth() - MARGIN, y);
    y += 6;
    this.font("normal", TYPE.caption);
    x = startX;
    values.forEach((v, i) => {
      this.doc.text(v, x, y);
      x += colW[i + 1] ?? 28;
    });
    y += 10;
    this.font("normal", TYPE.caption);
    setReportRgb(this.doc, "text", MUTED);
    this.doc.text(
      `${reportCalcType(this.reportLang())}  ·  ${reportHeightAndWallZone(
        this.reportLang(),
        room.workplaneHeightM.toFixed(3),
        wallZoneM(room).toFixed(3)
      )}`,
      MARGIN,
      y
    );
    setReportRgb(this.doc, "text", INK);
    this.finishPage(this.chrome("workingPlane"), ctx);
  }

  private productSheets() {
    const usedIds = [...new Set(this.input.scene.instances.map((i) => i.luminaireId))];
    for (const lid of usedIds.length ? usedIds : this.input.scene.fixtureLibraryIds) {
      const photo = this.input.photometry[lid];
      if (!photo) continue;
      this.beginSectionPage();
      this.markSectionStart("productSheets");
      this.font("normal");
      let y = this.pageHeader(this.chrome("productSheet"));
      const body = luminaireBody(photo);
      const flux = resolvedFlux(photo);
      const watts = photo.watts;
      const efficacy = flux != null && watts != null && watts > 0 ? flux / watts : null;
      const cct = formatCct(photo);

      const title = photo.description || photo.catalogNumber || lid;
      const titleLines = this.doc.splitTextToSize(title, this.contentWidth()) as string[];
      this.font("bold", TYPE.subhead);
      setReportRgb(this.doc, "text", INK);
      this.doc.text(titleLines, MARGIN, y);
      y += Math.max(8, titleLines.length * 5.5) + 4;

      const lang = this.reportLang();
      const props: [string, string][] = [
        [reportChrome(lang, "manufacturer"), photo.manufacturer || "—"],
        [reportChrome(lang, "articleNo"), photo.catalogNumber || "—"],
        [reportChrome(lang, "luminaireFlux"), flux != null ? `${Math.round(flux)} lm` : "—"],
        [reportChrome(lang, "connectedLoad"), formatWatts(watts)],
        [reportChrome(lang, "luminousEfficacy"), efficacy != null ? `${efficacy.toFixed(1)} lm/W` : "—"],
        [reportChrome(lang, "dimensions"), formatDimensions(body)],
      ];
      if (cct) props.push([reportChrome(lang, "colourTemperature"), cct]);
      if (photo.catalogFluxLm && photo.catalogFluxLm > 0 && (flux == null || Math.abs(photo.catalogFluxLm - flux) > Math.max(50, flux * 0.1))) {
        props.push([reportChrome(lang, "catalogFlux"), `${Math.round(photo.catalogFluxLm)} lm`]);
      }

      const { gap, symbolW, tableW } = officialProductSheetColumns(this.contentWidth());
      const labelW = 62;
      const valueW = tableW - labelW - 4;
      this.font("normal", TYPE.table);
      const sheetRows = props.map(([k, v]) => {
        this.font("normal", TYPE.table);
        const keyLines = officialTableCellLines(this.doc, k, labelW - 4);
        this.font("bold", TYPE.table);
        const valueLines = officialTableCellLines(this.doc, v, valueW);
        return {
          keyLines,
          valueLines,
          h: officialTableRowHeight(Math.max(keyLines.length, valueLines.length)),
        };
      });
      const tableH = sheetRows.reduce((sum, row) => sum + row.h, 0);
      const symbolH = Math.max(tableH, 48);
      const tableRight = MARGIN + tableW;
      const symbolX = tableRight + gap;
      const symbolY = y - 4.5;
      let rowTop = symbolY;

      setReportRgb(this.doc, "draw", RULE);
      sheetRows.forEach((row, i) => {
        if (i % 2 === 0) {
          setReportRgb(this.doc, "fill", TABLE_ALT);
          this.doc.rect(MARGIN, rowTop, tableW, row.h, "F");
        }
        this.doc.rect(MARGIN, rowTop, tableW, row.h);
        const baseline = rowTop + 4.5;
        this.font("normal", TYPE.table);
        setReportRgb(this.doc, "text", MUTED);
        this.doc.text(row.keyLines, MARGIN + 2, baseline);
        this.font("bold", TYPE.table);
        setReportRgb(this.doc, "text", INK);
        this.doc.text(row.valueLines, MARGIN + labelW, baseline);
        rowTop += row.h;
      });

      const scaleLabel = drawPlanSymbol(this.doc, body, symbolX, symbolY, symbolW, symbolH, this.reportLang());
      this.font("normal", TYPE.caption);
      setReportRgb(this.doc, "text", MUTED);
      this.doc.text(scaleLabel, symbolX + symbolW / 2, symbolY + symbolH - 3, { align: "center" });
      setReportRgb(this.doc, "text", INK);

      y += symbolH + 10;
      this.font("bold", TYPE.subhead);
      this.doc.text(this.chrome("luminousIntensity"), MARGIN, y);
      y += 6;
      drawPolar(this.doc, photo, MARGIN + (this.contentWidth() - 120) / 2, y, 120, this.fontName);
      this.finishPage(this.chrome("productSheet"));
    }
  }

  private scheduleAppendix() {
    this.beginSectionPage();
    this.markSectionStart("luminaireSchedule");
    this.font("normal");
    let y = this.pageHeader(this.chrome("luminaireSchedule"));
    const lang = this.reportLang();
    const cols: { key: string; label: string; w: number; align?: "left" | "right" }[] = [
      { key: "n", label: "#", w: 7, align: "right" },
      { key: "name", label: reportChrome(lang, "name"), w: 22 },
      { key: "storey", label: reportChrome(lang, "storey"), w: 16 },
      { key: "room", label: reportChrome(lang, "room"), w: 21 },
      { key: "x", label: "X", w: 13, align: "right" },
      { key: "y", label: "Y", w: 13, align: "right" },
      { key: "z", label: "Z", w: 13, align: "right" },
      { key: "rot", label: reportChrome(lang, "rot"), w: 11, align: "right" },
      { key: "aim", label: reportText(lang, "Aim tilt", "瞄準傾角"), w: 16, align: "right" },
      { key: "emerg", label: reportText(lang, "Emergency use", "緊急用途"), w: 22 },
      { key: "eflux", label: reportText(lang, "Emerg. flux", "緊急係數"), w: 16, align: "right" },
    ];
    const tableW = cols.reduce((s, c) => s + c.w, 0);
    const rowH = 6.4;
    const drawHead = (top: number) => {
      setReportRgb(this.doc, "fill", TABLE_HEAD);
      setReportRgb(this.doc, "draw", RULE);
      this.doc.rect(MARGIN, top - 4.4, tableW, rowH, "FD");
      this.font("bold", TYPE.table);
      setReportRgb(this.doc, "text", INK);
      let x = MARGIN;
      for (const c of cols) {
        const tx = c.align === "right" ? x + c.w - 1.5 : x + 1.5;
        this.doc.text(c.label, tx, top, { align: c.align === "right" ? "right" : "left" });
        x += c.w;
      }
      return top + rowH;
    };
    y = drawHead(y);
    this.input.scene.instances.forEach((inst, idx) => {
      const storey = this.input.scene.storeys.find((s) => s.id === inst.storeyId)?.name ?? "—";
      const room = this.input.scene.rooms.find((r) => r.id === inst.roomId)?.name ?? "—";
      const values = [
        String(idx + 1),
        inst.name || "—",
        storey,
        room,
        inst.position.x.toFixed(2),
        inst.position.y.toFixed(2),
        inst.position.z.toFixed(2),
        inst.rotationDeg.toFixed(0),
        officialFixtureAimTiltDeg(inst).toFixed(0) + "°",
        officialFixtureEmergencyMode(inst) === "emergency"
          ? reportText(lang, "Emergency", "緊急")
          : officialFixtureEmergencyMode(inst) === "both"
            ? reportText(lang, "Both", "一般＋緊急")
            : reportText(lang, "Normal", "一般"),
        officialFixtureEmergencyFluxFactor(inst).toFixed(2),
      ];
      this.font("normal", TYPE.table);
      const wrapped = values.map((value, i) => officialTableCellLines(this.doc, value, cols[i]!.w - 3));
      const needed = officialTableRowHeight(Math.max(...wrapped.map((lines) => lines.length)));
      const before = y;
      y = this.ensureY(y, needed + 2, this.chrome("luminaireSchedule"));
      if (y !== before) y = drawHead(y);
      if (idx % 2 === 0) {
        setReportRgb(this.doc, "fill", TABLE_ALT);
        this.doc.rect(MARGIN, y - 4.4, tableW, needed, "F");
      }
      setReportRgb(this.doc, "draw", RULE);
      this.doc.rect(MARGIN, y - 4.4, tableW, needed);
      this.font("normal", TYPE.table);
      setReportRgb(this.doc, "text", INK);
      let x = MARGIN;
      wrapped.forEach((lines, i) => {
        const c = cols[i]!;
        const tx = c.align === "right" ? x + c.w - 1.5 : x + 1.5;
        this.doc.text(lines, tx, y, { align: c.align === "right" ? "right" : "left" });
        x += c.w;
      });
      y += needed;
    });
  }
}

/**
 * CJK characters the finished report drew (via doc.text) that the first-pass
 * subset did not request. Generated sentences (for example the occupancy / FA
 * lines from official-energy) are not part of the static chrome list, so their
 * characters are only known once the report has been laid out.
 */
function drawnCjkMissingFromSubset(doc: jsPDF, input: ReportInput, extraCjkText: string): string {
  const lang = resolveReportLang(input.lang);
  if (!reportNeedsCjkFont(input, lang)) return "";
  const requested = new Set(reportNeededCjkText(input, lang) + extraCjkText);
  let missing = "";
  for (const ch of new Set(reportPdfPlainText(doc))) {
    if (textNeedsCjkFont(ch) && !requested.has(ch)) missing += ch;
  }
  return missing;
}

export function buildFullReportPdf(input: ReportInput): jsPDF {
  const first = new ReportPdfBuilder(input).build();
  const missing = drawnCjkMissingFromSubset(first, input, "");
  if (!missing) return first;
  return new ReportPdfBuilder(input, missing).build();
}

/** Same official report as `buildFullReportPdf`, yielding between chapters and rooms. */
export async function buildFullReportPdfAsync(
  input: ReportInput,
  yieldTo: () => Promise<void> = () => Promise.resolve(),
  onProgress?: (update: { stageEn: string; stageZh: string }) => void | Promise<void>
): Promise<jsPDF> {
  const first = await new ReportPdfBuilder(input).buildAsync(yieldTo, onProgress);
  const missing = drawnCjkMissingFromSubset(first, input, "");
  if (!missing) return first;
  // Second pass embeds the characters the first pass drew but did not subset.
  return new ReportPdfBuilder(input, missing).buildAsync(yieldTo);
}

function drawPlanSymbol(
  doc: jsPDF,
  body: ReturnType<typeof luminaireBody>,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  lang?: ReportLang
): string {
  setReportRgb(doc, "fill", TABLE_ALT);
  setReportRgb(doc, "draw", RULE);
  doc.rect(boxX, boxY, boxW, boxH, "FD");
  const captionH = 6;
  const pad = 3;
  const innerW = Math.max(boxW - pad * 2, 4);
  const innerH = Math.max(boxH - pad * 2 - captionH, 4);
  const widthM = Math.max(body.widthM, 0.001);
  const lengthM = Math.max(body.lengthM, 0.001);
  // Prefer 1:5 when the fixture fits; otherwise tighten the scale so the
  // symbol stays inside this box and never overlays the product table.
  const naturalW = widthM * (1000 / 5);
  const naturalH = lengthM * (1000 / 5);
  const fit = Math.min(innerW / naturalW, innerH / naturalH, 1);
  const scaleDenom = fit >= 1 ? 5 : Math.max(6, Math.ceil(5 / Math.max(fit, 0.01)));
  const paperMmPerM = 1000 / scaleDenom;
  const rx = Math.min((widthM / 2) * paperMmPerM, innerW / 2);
  const ry = Math.min((lengthM / 2) * paperMmPerM, innerH / 2);
  const cx = boxX + boxW / 2;
  const cy = boxY + pad + innerH / 2;
  const black = body.housing === "black";
  doc.setDrawColor(40);
  doc.setFillColor(black ? 45 : 230, black ? 45 : 228, black ? 48 : 222);
  if (body.isCircular) {
    const r = Math.min(Math.max(rx, ry), innerW / 2, innerH / 2);
    doc.circle(cx, cy, r, "FD");
    doc.setFillColor(243, 226, 176);
    doc.circle(cx, cy, r * 0.62, "F");
  } else {
    doc.rect(cx - rx, cy - ry, rx * 2, ry * 2, "FD");
  }
  return reportPlanSymbolCaption(lang, scaleDenom);
}

function strokeChain(doc: jsPDF, points: { x: number; y: number }[], dashed: boolean) {
  if (points.length < 2) return;
  doc.setLineDashPattern(dashed ? [1.2, 1.0] : [], 0);
  for (let i = 1; i < points.length; i += 1) {
    doc.line(points[i - 1]!.x, points[i - 1]!.y, points[i]!.x, points[i]!.y);
  }
  doc.setLineDashPattern([], 0);
}

function drawPolar(doc: jsPDF, photo: PhotometricData, x: number, y: number, size = 120, fontName = "helvetica") {
  const typeB = (photo.verticalAngles[0] ?? 0) < -1e-6;
  const c0 = polarPlane(photo, 0, 91);
  const c90 = polarPlane(photo, 90, 91);
  const c180 = typeB ? [] : polarPlane(photo, 180, 91);
  const c270 = typeB ? [] : polarPlane(photo, 270, 91);
  const maxCd = Math.max(
    1,
    ...c0.map((s) => s.cd),
    ...c90.map((s) => s.cd),
    ...c180.map((s) => s.cd),
    ...c270.map((s) => s.cd)
  );
  const cx = x + size / 2;
  const cy = y + size / 2 + 2;
  const rMax = size * 0.38;

  doc.setDrawColor(200);
  doc.setLineWidth(0.2);
  for (const f of [0.25, 0.5, 0.75, 1]) {
    doc.circle(cx, cy, rMax * f);
  }
  for (let a = 0; a < 360; a += 30) {
    const rad = (a * Math.PI) / 180;
    doc.line(cx, cy, cx + rMax * Math.sin(rad), cy + rMax * Math.cos(rad));
  }
  doc.setFont(fontName, "normal");
  doc.setFontSize(TYPE.caption);
  setReportRgb(doc, "text", MUTED);
  doc.text(`${Math.round(maxCd * 0.5)}`, cx + 1.2, cy - rMax * 0.5 + 2);
  doc.text(`${Math.round(maxCd)}`, cx + 1.2, cy - rMax + 2);
  doc.text("0°", cx, cy + rMax + 4, { align: "center" });
  doc.text("180°", cx, cy - rMax - 2, { align: "center" });
  doc.text("90°", cx + rMax + 2, cy + 1);
  doc.text("270°", cx - rMax - 2, cy + 1, { align: "right" });
  doc.setTextColor(0);

  const pts = (plane: typeof c0, flipX = false) =>
    plane.map((s) => {
      const p = polarToXY(s.gamma, s.cd, maxCd, rMax);
      return { x: cx + (flipX ? -p.x : p.x), y: cy + p.y };
    });

  doc.setLineWidth(0.65);
  doc.setDrawColor(31, 78, 121);
  strokeChain(doc, pts(c0), false);
  if (!typeB) strokeChain(doc, pts(c180, true), false);
  doc.setDrawColor(196, 92, 38);
  strokeChain(doc, pts(c90), true);
  if (!typeB) strokeChain(doc, pts(c270, true), true);

  const legendY = y + size + 2;
  doc.setLineWidth(0.7);
  doc.setDrawColor(31, 78, 121);
  doc.line(x + 8, legendY, x + 20, legendY);
  doc.setFontSize(TYPE.caption);
  doc.setTextColor(40);
  doc.text("C0–C180", x + 22, legendY + 1);
  doc.setDrawColor(196, 92, 38);
  doc.setLineDashPattern([1.2, 1.0], 0);
  doc.line(x + 52, legendY, x + 64, legendY);
  doc.setLineDashPattern([], 0);
  doc.text("C90–C270", x + 66, legendY + 1);
  doc.setTextColor(90);
  doc.text(`Imax ${Math.round(maxCd)} cd`, x + size - 8, legendY + 1, { align: "right" });
  doc.setTextColor(0);
  doc.setLineWidth(0.2);
}
