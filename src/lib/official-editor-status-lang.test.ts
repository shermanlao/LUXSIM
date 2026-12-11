import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { localizeBilingualText } from "./app-lang";
import { pairOfficialEditorStatus } from "./official-editor-status-lang";
import {
  ALIGN_ROOMS_CANCELLED_STATUS,
  UNION_ROOMS_REFUSE_AREA_STATUS,
} from "@luxsim/project-io";
import { formatArrayApplyStatus } from "./array-occupied";
import { formatCalcBusyStatus, formatCalcCompleteStatus, formatCalcEmptyError } from "./editor-calc-rooms";
import { missingExportSourceStatus } from "./export-source-files";
import { missingExportAssetStatus } from "./export-underlay-assets";

const root = path.resolve(__dirname, "../..");
function read(rel: string) {
  return readFileSync(path.join(root, rel), "utf8");
}

function both(status: string, en: string, zh: string) {
  const pair = pairOfficialEditorStatus(status);
  expect(localizeBilingualText("en", pair)).toBe(en);
  expect(localizeBilingualText("zh", pair)).toBe(zh);
}

describe("official editor status and Array-panel labels follow the app language", () => {
  it("shows one language at a time for Save, Undo, Redo, and room-outline refusals", () => {
    both("Saved", "Saved", "已儲存");
    both("Save failed", "Save failed", "儲存失敗");
    both("Undid", "Undid", "已復原");
    both("Redid", "Redid", "已重做");
    both(
      "Room refused: the outline would cross itself.",
      "Room refused: the outline would cross itself.",
      "房間被拒絕：輪廓會自相交。",
    );
    both(
      "Enter length and width in mm (or with m / cm suffix)",
      "Enter length and width in mm (or with m / cm suffix)",
      "請輸入長度與寬度（毫米，或用 m／cm 後綴）",
    );
    both(ALIGN_ROOMS_CANCELLED_STATUS, ALIGN_ROOMS_CANCELLED_STATUS, "對齊房間已取消。");
    both(
      UNION_ROOMS_REFUSE_AREA_STATUS,
      UNION_ROOMS_REFUSE_AREA_STATUS,
      "合併房間被拒絕：房間面積會少於 0.01 m²。",
    );
  });

  it("shows one language at a time for Light placement, detect, array, and schedule status", () => {
    both("Upload failed", "Upload failed", "上載失敗");
    both("Drop inside a room outline", "Drop inside a room outline", "請放到房間輪廓內");
    both(
      'Imported “Downlight” to project fixture list (not placed)',
      'Imported “Downlight” to project fixture list (not placed)',
      "已將「Downlight」加入專案燈具列表（尚未放置）",
    );
    both("Placed in Office", "Placed in Office", "已放置於「Office」");
    both(
      "Placed in Office · calculated / 已計算",
      "Placed in Office · calculated",
      "已放置於「Office」· 已計算",
    );
    both(
      "Detecting fixture codes (local OCR)…",
      "Detecting fixture codes (local OCR)…",
      "正在偵測燈碼（本機 OCR）…",
    );
    both(
      "Detected 3 code proposal(s) (local OCR)",
      "Detected 3 code proposal(s) (local OCR)",
      "已偵測 3 個燈碼建議（本機 OCR）",
    );
    both(
      "No fixtures placed — 2 outside room",
      "No fixtures placed — 2 outside room",
      "沒有放置燈具 — 2 個在房外",
    );
    both(
      "No array points inside room — adjust spacing or wall offset",
      "No array points inside room — adjust spacing or wall offset",
      "房間內沒有陣列點 — 請調整間距或離牆",
    );
    const array = formatArrayApplyStatus({
      placed: 8,
      skippedOccupied: 4,
      roomName: "Room 1",
      suffix: " · calculated / 已計算",
    });
    both(
      array,
      "Array placed 8 fixture(s) in Room 1 · skipped 4 already at that position (adds to the room, existing fixtures kept) · calculated",
      "已在「Room 1」放置 8 盞燈具 · 已跳過 4 個既有位置（套用為新增，不會取代既有燈具） · 已計算",
    );
  });

  it("shows one language at a time for calculation and documentation / verification pack status", () => {
    both("Calculation failed", "Calculation failed", "計算失敗");
    both("Calculating on client…", "Calculating on client…", "正在客戶端計算…");
    both(formatCalcBusyStatus("room"), "Calculating on client…", "正在客戶端計算…");
    both(
      formatCalcEmptyError({ ok: false, reason: "no-room", scope: "room", roomIds: [], skippedEmpty: [] }),
      "Select or create a room first",
      "請先選擇或建立房間",
    );
    const complete = formatCalcCompleteStatus([{ id: "r2", name: "Room 2" }], true);
    both(
      complete,
      "Calculation complete (client-side) · skipped Room 2 (no fixtures)",
      "客戶端計算完成 · 已跳過 Room 2（沒有燈具）",
    );
    both(
      "Verification pack downloaded — see README.txt in the zip.",
      "Verification pack downloaded — see README.txt in the zip.",
      "已下載核對包 — 請查看 zip 內的 README.txt。",
    );
    both(
      missingExportSourceStatus("luxsim", ["lum-a"], { "lum-a": "Downlight" }),
      ".lxm downloaded, but original IES/LDT files are missing for: Downlight. The file is incomplete.",
      "已下載 .lxm，但以下項目缺少原始 IES/LDT 檔：Downlight。檔案不完整。",
    );
    both(
      missingExportAssetStatus(["asset-img"], { "asset-img": "plan.png" }),
      ".lxm downloaded, but plan drawings are missing for: plan.png. The file is incomplete.",
      "已下載 .lxm，但以下圖則缺失：plan.png。檔案不完整。",
    );
  });

  it("keeps the official daylight-skip wording in both EN and ZH after Calculate", () => {
    const raw = formatCalcCompleteStatus(
      [],
      true,
      [],
      "Daylight skipped — no official room windows or skylights. / 採光已略過 — 沒有官方房間窗戶或天窗。"
    );
    both(
      raw,
      "Calculation complete (client-side) · Daylight skipped — no official room windows or skylights.",
      "客戶端計算完成 · 採光已略過 — 沒有官方房間窗戶或天窗。"
    );
    const withSkip = formatCalcCompleteStatus(
      [{ id: "r2", name: "Empty" }],
      true,
      [],
      "Daylight skipped — no official room windows or skylights. / 採光已略過 — 沒有官方房間窗戶或天窗。"
    );
    both(
      withSkip,
      "Calculation complete (client-side) · skipped Empty (no fixtures) · Daylight skipped — no official room windows or skylights.",
      "客戶端計算完成 · 已跳過 Empty（沒有燈具） · 採光已略過 — 沒有官方房間窗戶或天窗。"
    );
  });

  it("leaves already complete bilingual official status unchanged", () => {
    const status = "Select a room first / 請先選房間";
    expect(pairOfficialEditorStatus(status)).toBe(status);
    both(status, "Select a room first", "請先選房間");
  });

  it("wires Array-panel rotation and the status-bar helper through the existing language switch", () => {
    const editor = read("src/components/editor/BuildingEditor.tsx");
    const panel = read("src/components/editor/FixtureArrayPanel.tsx");
    const guide = read("docs/USER_GUIDE.md");
    expect(panel).toContain('tx("Rotation (°) / 旋轉（°）")');
    expect(panel).toContain('tx("Rows / 列")');
    expect(panel).toContain('tx("Cols / 欄")');
    expect(panel).toContain('tx("Count / 數量")');
    expect(panel).toContain('tx("Spacing Y (m) / 間距 Y（米）")');
    expect(editor).toContain("{tx(pairOfficialEditorStatus(status))}");
    expect(editor).toContain("pairOfficialEditorStatus(");
    expect(guide).toMatch(/陣列工具的旋轉與列／欄標籤/);
    expect(guide).toMatch(/Array-panel rotation and row \/ column labels/);
    expect(guide).toMatch(/editor status-bar messages/);
  });

  it("pairs known detect warnings and leftover official API errors, and leaves unknown wording unchanged", () => {
    both(
      "No fixture codes detected — try higher DPI raster, stronger contrast, or calibrate scale first.",
      "No fixture codes detected — try higher DPI raster, stronger contrast, or calibrate scale first.",
      "沒有偵測到燈碼 — 請改用較高 DPI 光柵、加強對比，或先校正比例。",
    );
    both(
      "Underlay looks unscaled — positions are approximate until you calibrate.",
      "Underlay looks unscaled — positions are approximate until you calibrate.",
      "底圖似乎尚未校正比例 — 在校正前位置只是約略值。",
    );
    both("RCP detect failed", "RCP detect failed", "圖則燈碼偵測失敗");
    both("Raster asset missing", "Raster asset missing", "找不到光柵資產");
    both("Room analysis failed", "Room analysis failed", "房間辨認失敗");
    both("Build from plan failed", "Build from plan failed", "無法從圖則建立");
    both("file required", "file required", "必須提供檔案");
    both("File too large (max 80MB)", "File too large (max 80MB)", "檔案過大（上限 80MB）");
    both(
      "Cloud vision is disabled — local OCR only (privacy mode).",
      "Cloud vision is disabled — local OCR only (privacy mode).",
      "雲端辨識已關閉 — 只使用本機 OCR（私隱模式）。",
    );
    expect(pairOfficialEditorStatus("Unexpected unofficial OCR failure xyz")).toBe(
      "Unexpected unofficial OCR failure xyz",
    );
  });
});
