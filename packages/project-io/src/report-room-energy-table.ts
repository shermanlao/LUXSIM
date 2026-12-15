/**
 * Full PDF room energy table (presentation only): one table per storey in the
 * project-summary energy part. Values reuse the same room energy path as the
 * room-results chapter — no calculation changes.
 *
 * Page breaks for this table are handled in report.ts: prefer moving the whole
 * table (heading + rows + footnotes) to the next page when it fits there; a
 * continued long table may split but repeats its header and must not leave a
 * header with only one data row at the bottom or only the total row at the top.
 */
import type { PhotometricData } from "../../photometry/src/types";
import type { OfficialEnergySettings, ProjectSceneV2, ResultsV2, RoomV2 } from "./types";
import {
  formatOfficialOperatingHours,
  officialConstantIlluminanceControlOn,
  officialEffectiveConstantIlluminanceFactorForRoom,
  officialEnergySettingsForRoom,
  officialLightingEnergyMetricsForSettings,
  officialResolveDaylightDependencyForRoom,
  officialRoomAnnualOperatingHours,
  officialRoomConstantIlluminanceControl,
  officialRoomHasParasiticPowerOverride,
  officialEnergySettingsForRoomParasitic,
  officialRoomHasHoursSplitOverride,
  officialRoomAppliedHoursSplit,
  formatOfficialHoursSplit,
  type OfficialLightingEnergyMetrics,
} from "./official-energy";
import { enrichSummaryWithPolygonArea } from "./report-model";
import { reportText, reportStoreyFallback, type ReportLang } from "./report-lang";
import { aggregateStoreyResults } from "./storey-results";

export type OfficialRoomEnergyTableRow = {
  roomName: string;
  areaM2: number;
  installedPowerW: number;
  annualOperatingHours: number;
  /** True when the room stores its own annual operating hours. */
  roomHours: boolean;
  /** True when the room stores its own day/night split and the split is in use. */
  roomHoursSplit?: boolean;
  /** Room tD (h/a) when roomHoursSplit; for the ‡ footnote. */
  daytimeOperatingHours?: number | null;
  /** Room tN (h/a) when roomHoursSplit; for the ‡ footnote. */
  nighttimeOperatingHours?: number | null;
  occupancyFactor: number;
  constantIlluminanceFactor: number;
  daylightDependencyFactor: number;
  parasiticEnergyKwh: number | null;
  /** True when the room stores a room Pci or a room Pem. */
  roomParasiticPower?: boolean;
  /** Effective room Pci (W/m²), shown in the † footnote when roomParasiticPower. */
  pci?: number;
  /** Effective room Pem (W/m²), shown in the † footnote when roomParasiticPower. */
  pem?: number;
  annualEnergyKwh: number | null;
  leni: number | null;
  isTotal: boolean;
};

export type OfficialStoreyRoomEnergyTable = {
  storeyId: string;
  storeyName: string;
  includeParasitic: boolean;
  rows: OfficialRoomEnergyTableRow[];
  /** Any room row uses room annual operating hours (for the * footnote). */
  hasRoomHoursMark: boolean;
  /** Any room row stores a room Pci / Pem (for the † footnote). */
  hasRoomParasiticPowerMark?: boolean;
  /** Any room row stores a room day/night split (for the ‡ footnote). */
  hasRoomHoursSplitMark?: boolean;
};

function factorText(v: number): string {
  return v.toFixed(2);
}

function areaText(v: number): string {
  return v.toFixed(2);
}

function powerText(v: number): string {
  return v.toFixed(1);
}

function energyText(v: number | null): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return v.toFixed(1);
}

function leniText(v: number | null): string {
  if (v == null || !Number.isFinite(v)) return "—";
  return v.toFixed(2);
}

function hoursCell(
  hours: number,
  roomHours: boolean,
  roomHoursSplit: boolean
): string {
  const h = formatOfficialOperatingHours(hours);
  let out = h;
  if (roomHours) out += "*";
  if (roomHoursSplit) out += "‡";
  return out;
}

/** Bilingual heading above each storey room-energy table. */
export function reportRoomEnergyTableHeading(
  lang: ReportLang | undefined,
  storeyName: string
): string {
  const name = storeyName.trim() || reportStoreyFallback(lang);
  return reportText(lang, `Room energy — ${name}`, `房間能源 — ${name}`);
}

/** Footnote when any room hours cell is marked with *. */
export function reportRoomEnergyTableHoursFootnote(lang: ReportLang | undefined): string {
  return reportText(
    lang,
    "* Room annual operating hours",
    "* 房間年運行時數"
  );
}

/** Footnote when any room hours cell is marked with ‡ for a room day/night split. */
export function reportRoomEnergyTableHoursSplitFootnote(
  lang: ReportLang | undefined,
  rows: OfficialRoomEnergyTableRow[]
): string {
  const parts = rows
    .filter((r) => !r.isTotal && r.roomHoursSplit)
    .map((r) => {
      const name = r.roomName.trim() || reportText(lang, "Room", "房間");
      const split = formatOfficialHoursSplit(r.daytimeOperatingHours ?? 0, r.nighttimeOperatingHours ?? 0);
      return `${name} ${lang === "zh" ? split.replace(/ h\b/g, " 小時／年") : split}`;
    });
  const list = parts.join(lang === "zh" ? "；" : "; ");
  return reportText(
    lang,
    `‡ Room daytime / nighttime hours (room split): ${list}`,
    `‡ 房間日間／夜間時數（房間分配）：${list}`
  );
}

/** Footnote when any room parasitic cell is marked with †. */
export function reportRoomEnergyTableParasiticFootnote(
  lang: ReportLang | undefined,
  rows: OfficialRoomEnergyTableRow[]
): string {
  const parts = rows
    .filter((r) => !r.isTotal && r.roomParasiticPower)
    .map((r) => {
      const name = r.roomName.trim() || reportText(lang, "Room", "房間");
      const pci = (r.pci ?? 0).toFixed(2);
      const pem = (r.pem ?? 0).toFixed(2);
      return `${name} Pci ${pci} · Pem ${pem} W/m²`;
    });
  const list = parts.join(lang === "zh" ? "；" : "; ");
  return reportText(
    lang,
    `† Room parasitic power (room Pci / Pem): ${list}`,
    `† 房間寄生功率（房間 Pci／Pem）：${list}`
  );
}

/** Short project total line after the last storey table when the project has several storeys. */
export function reportRoomEnergyProjectTotalLine(
  lang: ReportLang | undefined,
  annualEnergyKwh: number | null,
  leni: number | null
): string {
  const energy =
    annualEnergyKwh != null && Number.isFinite(annualEnergyKwh)
      ? `${annualEnergyKwh.toFixed(1)} kWh/a`
      : "—";
  const leniStr =
    leni != null && Number.isFinite(leni) ? `${leni.toFixed(2)} kWh/m²·a` : "—";
  return reportText(
    lang,
    `Project total: ${energy} · LENI ${leniStr}`,
    `專案合計：${energy} · LENI ${leniStr}`
  );
}

export function reportRoomEnergyTableColumns(
  lang: ReportLang | undefined,
  includeParasitic: boolean
): { label: string; w: number; align?: "left" | "right" }[] {
  // Content width is 170 mm (A4 with 20 mm margins). Headers wrap inside cells.
  if (includeParasitic) {
    return [
      { label: reportText(lang, "Room", "房間"), w: 24 },
      { label: reportText(lang, "Area m²", "面積 m²"), w: 12, align: "right" },
      { label: reportText(lang, "Power W", "功率 W"), w: 13, align: "right" },
      { label: reportText(lang, "Hours h/a", "時數 小時／年"), w: 16, align: "right" },
      { label: reportText(lang, "Eff. Fo", "有效 Fo"), w: 14, align: "right" },
      { label: reportText(lang, "Eff. Fc", "有效 Fc"), w: 14, align: "right" },
      { label: reportText(lang, "Eff. Fd", "有效 Fd"), w: 14, align: "right" },
      { label: reportText(lang, "Parasitic kWh/a", "寄生 kWh/a"), w: 18, align: "right" },
      { label: reportText(lang, "Energy kWh/a", "能耗 kWh/a"), w: 22, align: "right" },
      { label: reportText(lang, "LENI kWh/m²·a", "LENI"), w: 23, align: "right" },
    ];
  }
  return [
    { label: reportText(lang, "Room", "房間"), w: 30 },
    { label: reportText(lang, "Area m²", "面積 m²"), w: 13, align: "right" },
    { label: reportText(lang, "Power W", "功率 W"), w: 15, align: "right" },
    { label: reportText(lang, "Hours h/a", "時數 小時／年"), w: 18, align: "right" },
    { label: reportText(lang, "Eff. Fo", "有效 Fo"), w: 15, align: "right" },
    { label: reportText(lang, "Eff. Fc", "有效 Fc"), w: 15, align: "right" },
    { label: reportText(lang, "Eff. Fd", "有效 Fd"), w: 15, align: "right" },
    { label: reportText(lang, "Energy kWh/a", "能耗 kWh/a"), w: 25, align: "right" },
    { label: reportText(lang, "LENI kWh/m²·a", "LENI kWh/m²·a"), w: 24, align: "right" },
  ];
}

export function reportRoomEnergyTableCellValues(
  lang: ReportLang | undefined,
  row: OfficialRoomEnergyTableRow,
  includeParasitic: boolean
): string[] {
  const name = row.isTotal
    ? reportText(lang, "Total", "合計")
    : row.roomName.trim() || reportText(lang, "Room", "房間");
  const hours = row.isTotal
    ? "—"
    : hoursCell(row.annualOperatingHours, row.roomHours, !!row.roomHoursSplit);
  const fo = row.isTotal ? "—" : factorText(row.occupancyFactor);
  const fc = row.isTotal ? "—" : factorText(row.constantIlluminanceFactor);
  const fd = row.isTotal ? "—" : factorText(row.daylightDependencyFactor);
  const base = [
    name,
    areaText(row.areaM2),
    powerText(row.installedPowerW),
    hours,
    fo,
    fc,
    fd,
  ];
  if (includeParasitic) {
    const par = energyText(row.parasiticEnergyKwh);
    base.push(!row.isTotal && row.roomParasiticPower ? `${par}†` : par);
  }
  base.push(energyText(row.annualEnergyKwh), leniText(row.leni));
  return base;
}

function roomEnergyMetricsForTable(
  scene: ProjectSceneV2,
  results: ResultsV2,
  room: RoomV2,
  energySettings: OfficialEnergySettings,
  photometry: Record<string, PhotometricData>,
  wattsById?: Record<string, number | null | undefined>
): OfficialRoomEnergyTableRow | null {
  const res = results.byRoomId[room.id];
  if (!res) return null;
  const summary = enrichSummaryWithPolygonArea(room, res, scene, photometry, wattsById);
  const daylight = results.daylightByRoomId?.[room.id];
  const resolvedFd = officialResolveDaylightDependencyForRoom(
    energySettings,
    room,
    daylight,
    scene.ui?.lightingStandard
  );
  const roomHours = officialRoomAnnualOperatingHours(room) != null;
  const appliedSplit = officialRoomAppliedHoursSplit(energySettings, room);
  const roomHoursSplit =
    officialRoomHasHoursSplitOverride(room) && appliedSplit?.source === "room";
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
  const parasitic =
    energy.parasiticInUse === true && (energy.parasiticEnergyKwh ?? 0) > 0
      ? energy.parasiticEnergyKwh ?? 0
      : null;
  const roomParasiticPower = officialRoomHasParasiticPowerOverride(room);
  const roomParasiticSettings = roomParasiticPower
    ? officialEnergySettingsForRoomParasitic(energySettings, room)
    : null;
  return {
    roomName: room.name || "",
    areaM2: summary.areaM2,
    installedPowerW: summary.totalWatts,
    annualOperatingHours: energy.annualOperatingHours,
    roomHours,
    ...(roomHoursSplit && appliedSplit
      ? {
          roomHoursSplit: true,
          daytimeOperatingHours: appliedSplit.daytimeOperatingHours,
          nighttimeOperatingHours: appliedSplit.nighttimeOperatingHours,
        }
      : {}),
    occupancyFactor: energy.occupancyFactor,
    constantIlluminanceFactor: energy.constantIlluminanceFactor,
    daylightDependencyFactor: energy.daylightDependencyFactor,
    parasiticEnergyKwh: parasitic,
    ...(roomParasiticPower && roomParasiticSettings
      ? {
          roomParasiticPower: true,
          pci: roomParasiticSettings.controlStandbyPowerDensity ?? 0,
          pem: roomParasiticSettings.emergencyChargingPowerDensity ?? 0,
        }
      : {}),
    annualEnergyKwh: energy.annualEnergyKwh,
    leni: energy.leni,
    isTotal: false,
  };
}

/**
 * Build one room-energy table per storey that has at least one calculated room.
 * Storey total LENI = storey annual energy / storey area (same as storey aggregate).
 */
export function buildOfficialStoreyRoomEnergyTables(
  scene: ProjectSceneV2,
  results: ResultsV2,
  energySettings: OfficialEnergySettings,
  photometry: Record<string, PhotometricData>,
  wattsById?: Record<string, number | null | undefined>
): OfficialStoreyRoomEnergyTable[] {
  const tables: OfficialStoreyRoomEnergyTable[] = [];
  for (const storey of scene.storeys) {
    const rooms = scene.rooms.filter((r) => r.storeyId === storey.id);
    const roomRows: OfficialRoomEnergyTableRow[] = [];
    for (const room of rooms) {
      const row = roomEnergyMetricsForTable(
        scene,
        results,
        room,
        energySettings,
        photometry,
        wattsById
      );
      if (row) roomRows.push(row);
    }
    if (!roomRows.length) continue;

    const hasRoomParasiticPowerMark = roomRows.some((r) => r.roomParasiticPower);
    const hasRoomHoursSplitMark = roomRows.some((r) => r.roomHoursSplit);
    const includeParasitic =
      roomRows.some((r) => r.parasiticEnergyKwh != null && r.parasiticEnergyKwh > 0) ||
      hasRoomParasiticPowerMark;
    const storeyAgg = aggregateStoreyResults(scene.rooms, results, storey.id, {
      settings: energySettings,
      lightingStandardId: scene.ui?.lightingStandard,
    });
    const summary = storeyAgg?.results.summary;
    const parasiticMetrics: OfficialLightingEnergyMetrics | undefined =
      storeyAgg?.parasiticMetrics ?? storeyAgg?.energyMetrics;
    const storeyParasitic =
      includeParasitic &&
      parasiticMetrics?.parasiticInUse === true &&
      (parasiticMetrics.parasiticEnergyKwh ?? 0) > 0
        ? parasiticMetrics.parasiticEnergyKwh ?? 0
        : includeParasitic
          ? roomRows.reduce((s, r) => s + (r.parasiticEnergyKwh ?? 0), 0)
          : null;

    const totalArea = summary?.areaM2 ?? roomRows.reduce((s, r) => s + r.areaM2, 0);
    const totalPower = summary?.totalWatts ?? roomRows.reduce((s, r) => s + r.installedPowerW, 0);
    const totalEnergy =
      summary?.annualEnergyKwh ??
      (() => {
        const sum = roomRows.reduce((s, r) => s + (r.annualEnergyKwh ?? 0), 0);
        return roomRows.some((r) => r.annualEnergyKwh != null) ? sum : null;
      })();
    const totalLeni =
      summary?.leni ??
      (totalEnergy != null && totalArea > 0 ? totalEnergy / totalArea : null);

    const totalRow: OfficialRoomEnergyTableRow = {
      roomName: "",
      areaM2: totalArea,
      installedPowerW: totalPower,
      annualOperatingHours: 0,
      roomHours: false,
      occupancyFactor: 0,
      constantIlluminanceFactor: 0,
      daylightDependencyFactor: 0,
      parasiticEnergyKwh: storeyParasitic,
      annualEnergyKwh: totalEnergy,
      leni: totalLeni,
      isTotal: true,
    };

    tables.push({
      storeyId: storey.id,
      storeyName: storey.name || "",
      includeParasitic,
      rows: [...roomRows, totalRow],
      hasRoomHoursMark: roomRows.some((r) => r.roomHours),
      hasRoomParasiticPowerMark,
      hasRoomHoursSplitMark,
    });
  }
  return tables;
}
