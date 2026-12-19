/**
 * Spreadsheet (CSV) export of the luminaire schedule and the room results.
 *
 * Plain UTF-8 CSV with a byte-order mark so Excel opens Chinese text correctly.
 * Values are the stored project data and stored calculation results; rooms
 * without results leave the result columns empty. Design assist only.
 */
import {
  roomAreaM2,
  roomMaintenanceFactor,
  maintainedAverageLux,
  type ProjectSceneV2,
  type ResultsV2,
} from "@luxsim/project-io";

export function officialCsvCell(value: string | number | null | undefined): string {
  if (value == null) return "";
  const text = typeof value === "number" ? (Number.isFinite(value) ? String(value) : "") : value;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function officialCsvText(rows: (string | number | null | undefined)[][]): string {
  return "\uFEFF" + rows.map((row) => row.map(officialCsvCell).join(",")).join("\r\n") + "\r\n";
}

function round(n: number | null | undefined, digits: number): string {
  if (n == null || !Number.isFinite(n)) return "";
  return n.toFixed(digits);
}

export type OfficialSheetCell = string | number | null;

export type OfficialSheetTable = {
  /** Bilingual sheet name (English / 中文). */
  name: string;
  rows: OfficialSheetCell[][];
  /** Zero-based indexes of columns whose data cells are numeric. */
  numericColumns: number[];
};

function storeyName(scene: ProjectSceneV2, storeyId: string): string {
  return scene.storeys.find((s) => s.id === storeyId)?.name ?? storeyId;
}

/** One row per placed lighting fixture, ordered by storey, room, then placement order. */
export function officialLuminaireScheduleTable(
  scene: ProjectSceneV2,
  luminaireNames: Record<string, string>
): OfficialSheetTable & { rowCount: number } {
  const rows: OfficialSheetCell[][] = [
    [
      "Storey / 樓層",
      "Room / 房間",
      "Fixture name / 燈具名稱",
      "Luminaire / 燈具型號",
      "X (m)",
      "Y (m)",
      "Mounting height Z (m) / 安裝高度 Z（米）",
      "Rotation (deg) / 旋轉（度）",
      "Luminaire ID / 燈具 ID",
      "Instance ID / 燈位 ID",
    ],
  ];
  let rowCount = 0;
  for (const storey of scene.storeys) {
    const rooms = scene.rooms.filter((r) => r.storeyId === storey.id);
    const roomOrder = new Map(rooms.map((r, i) => [r.id, i]));
    const instances = scene.instances
      .filter((i) => i.storeyId === storey.id)
      .map((inst, i) => ({ inst, i }))
      .sort((a, b) => {
        const ra = roomOrder.get(a.inst.roomId ?? "") ?? Number.MAX_SAFE_INTEGER;
        const rb = roomOrder.get(b.inst.roomId ?? "") ?? Number.MAX_SAFE_INTEGER;
        return ra - rb || a.i - b.i;
      });
    for (const { inst } of instances) {
      const room = scene.rooms.find((r) => r.id === inst.roomId);
      const luminaire = luminaireNames[inst.luminaireId] ?? inst.luminaireId;
      rows.push([
        storey.name,
        room?.name ?? "",
        inst.name || luminaire,
        luminaire,
        round(inst.position.x, 3),
        round(inst.position.y, 3),
        round(inst.position.z, 3),
        round(((inst.rotationDeg % 360) + 360) % 360, 1),
        inst.luminaireId,
        inst.instanceId,
      ]);
      rowCount++;
    }
  }
  // Fixtures on a storey that no longer exists are still listed.
  for (const inst of scene.instances) {
    if (scene.storeys.some((s) => s.id === inst.storeyId)) continue;
    const room = scene.rooms.find((r) => r.id === inst.roomId);
    const luminaire = luminaireNames[inst.luminaireId] ?? inst.luminaireId;
    rows.push([
      storeyName(scene, inst.storeyId),
      room?.name ?? "",
      inst.name || luminaire,
      luminaire,
      round(inst.position.x, 3),
      round(inst.position.y, 3),
      round(inst.position.z, 3),
      round(((inst.rotationDeg % 360) + 360) % 360, 1),
      inst.luminaireId,
      inst.instanceId,
    ]);
    rowCount++;
  }
  return {
    name: "Luminaire schedule / 燈具表",
    rows,
    numericColumns: [4, 5, 6, 7],
    rowCount,
  };
}

export function officialLuminaireScheduleCsv(
  scene: ProjectSceneV2,
  luminaireNames: Record<string, string>
): { text: string; rowCount: number } {
  const table = officialLuminaireScheduleTable(scene, luminaireNames);
  return { text: officialCsvText(table.rows), rowCount: table.rowCount };
}

/** One row per room with its stored workplane results (empty when not calculated). */
export function officialRoomResultsTable(
  scene: ProjectSceneV2,
  results: ResultsV2
): OfficialSheetTable & { rowCount: number; calculatedCount: number } {
  const rows: OfficialSheetCell[][] = [
    [
      "Storey / 樓層",
      "Room / 房間",
      "Area (m2) / 面積（平方米）",
      "Fixtures / 燈具數量",
      "Maintenance factor / 維護係數",
      "Eavg initial (lx) / 初始平均照度（lx）",
      "Eavg maintained (lx) / 維持平均照度（lx）",
      "Emin (lx) / 最小照度（lx）",
      "Emax (lx) / 最大照度（lx）",
      "Uo (Emin/Eavg)",
      "UGR",
      "LPD (W/m2) / 照明功率密度（W/m²）",
      "Total power (W) / 總功率（W）",
      "Calculated at (UTC) / 計算時間（UTC）",
    ],
  ];
  let rowCount = 0;
  let calculatedCount = 0;
  const orderedStoreys = [...scene.storeys.map((s) => s.id)];
  const rooms = [...scene.rooms].sort((a, b) => {
    const sa = orderedStoreys.indexOf(a.storeyId);
    const sb = orderedStoreys.indexOf(b.storeyId);
    return (sa < 0 ? 1e9 : sa) - (sb < 0 ? 1e9 : sb);
  });
  for (const room of rooms) {
    const res = results.byRoomId?.[room.id];
    const mf = roomMaintenanceFactor(room);
    const fixtures = scene.instances.filter((i) => i.roomId === room.id).length;
    const s = res?.summary;
    if (s) calculatedCount++;
    rows.push([
      storeyName(scene, room.storeyId),
      room.name,
      round(s?.areaM2 ?? roomAreaM2(room), 2),
      fixtures,
      round(mf, 3),
      s ? round(s.eave, 1) : "",
      s ? round(maintainedAverageLux(s.eave, mf), 1) : "",
      s ? round(s.emin, 1) : "",
      s ? round(s.emax, 1) : "",
      s ? round(s.uo, 3) : "",
      s && s.ugr != null ? round(s.ugr, 1) : "",
      s && s.lpd != null ? round(s.lpd, 2) : "",
      s ? round(s.totalWatts, 1) : "",
      res?.meta?.calculatedAt ?? "",
    ]);
    rowCount++;
  }
  return {
    name: "Room results / 房間結果",
    rows,
    numericColumns: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    rowCount,
    calculatedCount,
  };
}

export function officialRoomResultsCsv(
  scene: ProjectSceneV2,
  results: ResultsV2
): { text: string; rowCount: number; calculatedCount: number } {
  const table = officialRoomResultsTable(scene, results);
  return {
    text: officialCsvText(table.rows),
    rowCount: table.rowCount,
    calculatedCount: table.calculatedCount,
  };
}

