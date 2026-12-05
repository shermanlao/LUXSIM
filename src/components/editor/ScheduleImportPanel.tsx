"use client";

import { useMemo, useRef, useState } from "react";
import { useLocalizedText } from "@/components/AppLangProvider";
import { pairOfficialEditorStatus } from "@/lib/official-editor-status-lang";
import type { FixtureCodeMapRule } from "@luxsim/project-io";
import { lookupFixtureCode } from "@/lib/fixture-code-map";
import {
  acceptAllMappedScheduleRows,
  enrichScheduleRows,
  parseScheduleCsv,
  scheduleImportCanCommit,
  setScheduleRowStatus,
  summarizeScheduleImport,
  type ScheduleImportRow,
} from "@/lib/schedule-csv";
import type { RoomV2 } from "@luxsim/project-io";

type Props = {
  room: RoomV2 | null;
  rooms: RoomV2[];
  storeyId: string;
  codeMapRules: FixtureCodeMapRule[];
  luminaireNames: Record<string, string>;
  rows: ScheduleImportRow[];
  onRowsChange: (rows: ScheduleImportRow[]) => void;
  parseErrors: string[];
  onParseErrorsChange: (errors: string[]) => void;
  calcAfterCommit: boolean;
  onCalcAfterCommitChange: (v: boolean) => void;
  committing: boolean;
  onCommit: (options: { calcAfterCommit: boolean }) => void;
};

export function ScheduleImportPanel({
  room,
  rooms,
  storeyId,
  codeMapRules,
  luminaireNames,
  rows,
  onRowsChange,
  parseErrors,
  onParseErrorsChange,
  calcAfterCommit,
  onCalcAfterCommitChange,
  committing,
  onCommit,
}: Props) {
  const { lang, tx } = useLocalizedText();
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  const summary = useMemo(
    () => summarizeScheduleImport(rows),
    [rows]
  );

  function mapLabel(row: ScheduleImportRow): string {
    if (row.parseError) return row.parseError;
    const lookup = lookupFixtureCode(row.codeRaw, codeMapRules);
    if (lookup.status === "mapped" && lookup.luminaireId) {
      return luminaireNames[lookup.luminaireId] ?? lookup.luminaireId;
    }
    if (lookup.status === "ambiguous") return tx("Ambiguous / 多項匹配");
    return tx("Unmapped / 未對應");
  }

  function onFile(file: File | null) {
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? "");
      const { rows: parsed, errors } = parseScheduleCsv(text);
      onParseErrorsChange(errors);
      onRowsChange(enrichScheduleRows(parsed, codeMapRules, rooms, storeyId));
    };
    reader.readAsText(file);
    if (fileRef.current) fileRef.current.value = "";
  }

  function patchRow(id: string, patch: (r: ScheduleImportRow) => ScheduleImportRow) {
    onRowsChange(rows.map((r) => (r.id === id ? patch(r) : r)));
  }

  const canCommit = scheduleImportCanCommit(summary, committing);

  return (
    <div className="cad-props-card space-y-2">
      <p className="cad-section-title !mt-0">{tx("Import schedule / 匯入燈具表")}</p>
      <p className="text-[10px] text-[#8fa3ad]">
        {tx("CSV columns: code, x, y [, z, rotationDeg] — coordinates in metres / CSV 欄位：code, x, y [, z, rotationDeg] — 座標單位為米")}
      </p>
      <input
        ref={fileRef}
        type="file"
        accept=".csv,text/csv"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => onFile(e.target.files?.[0] ?? null)}
      />
      <button
        type="button"
        className="btn btn-secondary w-full !text-xs"
        onClick={() => fileRef.current?.click()}
      >
        {tx("Choose file / 選擇檔案")}
      </button>
      <p className="text-[10px] text-[#8fa3ad] truncate" title={fileName ?? undefined}>
        {fileName
          ? tx(`Loaded ${fileName} · ${rows.length} row(s) / 已載入 ${fileName} · ${rows.length} 列`)
          : tx("No file chosen / 未選擇檔案")}
      </p>
      {parseErrors.length > 0 && (
        <ul className="text-[10px] text-[#ffb088] list-disc pl-4">
          {parseErrors.slice(0, 6).map((e) => (
            <li key={e}>{tx(pairOfficialEditorStatus(e))}</li>
          ))}
        </ul>
      )}

      {rows.length > 0 && (
        <>
          <p className="text-[11px] text-[#c5d4dc]">
            {tx(
              `Ready ${summary.readyForCommit} · Blocked ${summary.unmappedBlocked} · Outside ${summary.outsideSkipped} / 可提交 ${summary.readyForCommit} · 受阻 ${summary.unmappedBlocked} · 房外 ${summary.outsideSkipped}`
            )}
          </p>

          <div className="max-h-48 overflow-auto border border-[#3d5563] rounded-sm">
            <table className="cad-fixtures-table text-[10px]">
              <thead>
                <tr>
                  <th>{tx("Code / 燈碼")}</th>
                  <th>{tx("Map / 對應")}</th>
                  <th>X</th>
                  <th>Y</th>
                  <th>{tx("Room / 房間")}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const dim = row.reviewStatus === "rejected";
                  const mapClass =
                    row.mapStatus === "mapped"
                      ? "text-[#7dcea0]"
                      : row.mapStatus === "ambiguous"
                        ? "text-[#ffb088]"
                        : "text-[#f5a5a5]";
                  return (
                    <tr key={row.id} className={dim ? "opacity-50" : ""}>
                      <td>{row.codeRaw || "—"}</td>
                      <td className={mapClass}>{mapLabel(row)}</td>
                      <td className="tabular-nums">{Number.isFinite(row.x) ? row.x.toFixed(2) : "—"}</td>
                      <td className="tabular-nums">{Number.isFinite(row.y) ? row.y.toFixed(2) : "—"}</td>
                      <td className="text-[#8fa3ad]">
                        {row.outsideRoom ? tx("Outside / 房外") : row.roomId ? tx("OK / 正常") : "—"}
                      </td>
                      <td className="whitespace-nowrap">
                        <button
                          type="button"
                          className="text-[10px] text-[#7dcea0] mr-1"
                          disabled={!!row.parseError}
                          onClick={() => patchRow(row.id, (r) => setScheduleRowStatus(r, "accepted"))}
                        >
                          ✓
                        </button>
                        <button
                          type="button"
                          className="text-[10px] text-[#f5a5a5]"
                          onClick={() => patchRow(row.id, (r) => setScheduleRowStatus(r, "rejected"))}
                        >
                          ✕
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-secondary !text-[10px]"
              onClick={() => onRowsChange(acceptAllMappedScheduleRows(rows))}
            >
              {tx("Accept all mapped / 接受已對應")}
            </button>
          </div>

          <label className="flex items-center gap-2 text-[10px] text-[#c5d4dc] cursor-pointer">
            <input
              type="checkbox"
              checked={calcAfterCommit}
              onChange={(e) => onCalcAfterCommitChange(e.target.checked)}
            />
            {tx("Calc after commit / 提交後計算")}
          </label>

          <button
            type="button"
            className="btn btn-accent w-full !text-xs"
            disabled={!canCommit}
            title={
              summary.readyForCommit === 0
                ? tx("Accept mapped rows first / 請先接受已對應列")
                : undefined
            }
            onClick={() => onCommit({ calcAfterCommit })}
          >
            {committing
              ? tx("Committing… / 提交中…")
              : tx(`Commit schedule (${summary.readyForCommit}) / 提交燈具表 (${summary.readyForCommit})`)}
          </button>

          {summary.unmappedBlocked > 0 && (
            <p className="text-[10px] text-[#ffb088]">
              {tx(
                `${summary.unmappedBlocked} accepted row(s) will not be written — update code map or reject. / ${summary.unmappedBlocked} 列已接受但不會寫入 — 請更新代碼對應表或拒絕。`
              )}
            </p>
          )}
        </>
      )}

      {!room && rows.length === 0 && (
        <p className="text-[10px] text-[#8fa3ad]">{tx("Select active storey rooms for placement. / 請選擇目前樓層的房間以佈燈。")}</p>
      )}
    </div>
  );
}
