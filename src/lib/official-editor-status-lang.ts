/** Pair official English editor status with Traditional Chinese for display. */
import { localizeBilingualText } from "./app-lang";

const OFFICIAL_EDITOR_STATUS_ZH: Record<string, string> = {
  "Undid": "已復原",
  "Redid": "已重做",
  "Saved": "已儲存",
  "Save failed": "儲存失敗",
  "Room refused: the outline would cross itself.": "房間被拒絕：輪廓會自相交。",
  "Room refused: the area would be below 0.01 m².": "房間被拒絕：面積會少於 0.01 m²。",
  "Need at least 3 unique corners to close a room": "至少需要 3 個獨立角點才能封閉房間",
  "Enter length and width in mm (or with m / cm suffix)": "請輸入長度與寬度（毫米，或用 m／cm 後綴）",
  "Upload failed": "上載失敗",
  "Added to project fixture list": "已加入專案燈具列表",
  "Drop inside a room outline": "請放到房間輪廓內",
  "Placement failed": "放置失敗",
  "Import a rasterized PDF or image plan first": "請先匯入已光柵化的 PDF 或影像圖則",
  "Plan raster size unknown — re-import the underlay": "圖則光柵尺寸不明 — 請重新匯入底圖",
  "Detecting fixture codes (local OCR)…": "正在偵測燈碼（本機 OCR）…",
  "No codes detected — see warnings": "沒有偵測到燈碼 — 請查看警告",
  "Detect failed": "偵測失敗",
  "No fixture codes detected — try higher DPI raster, stronger contrast, or calibrate scale first.": "沒有偵測到燈碼 — 請改用較高 DPI 光柵、加強對比，或先校正比例。",
  "Underlay looks unscaled — positions are approximate until you calibrate.": "底圖似乎尚未校正比例 — 在校正前位置只是約略值。",
  "No plan underlay on this storey": "此樓層沒有圖則底圖",
  "Underlay has no raster image — re-import PDF or use PNG/JPG plan": "底圖沒有光柵影像 — 請重新匯入 PDF，或使用 PNG／JPG 圖則",
  "RCP detect failed": "圖則燈碼偵測失敗",
  "Raster asset missing": "找不到光柵資產",
  "Room analysis summary is required": "必須提供房間辨認摘要",
  "Room analysis failed": "房間辨認失敗",
  "Build from plan failed": "無法從圖則建立",
  "Calibrate scale first — Create from plan needs a real distance on the plan.": "請先校正比例 — 「從圖則建立」需要圖則上的實際距離。",
  "Create from plan needs an imported PDF or image plan on this storey.": "「從圖則建立」需要此樓層上已匯入 PDF 或圖像圖則。",
  "Could not find a storey outline on this plan. Check the plan is clear and the scale is calibrated, or draw the storey contour yourself.": "無法在此圖則上找到樓層外廓。請確認圖則清晰且已校正比例，或自行描繪樓層輪廓。",
  "Creating storey and rooms from plan…": "正在從圖則建立樓層與房間…",
  "Could not build the storey and rooms from the plan.": "無法從圖則建立樓層與房間。",
  "This plan has CAD linework. Use Create rooms from DXF.": "此圖則已有 CAD 描線。請使用「從 DXF 建立房間」。",
  "Could not build a storey contour from the plan.": "無法從圖則建立樓層輪廓。",
  "Creating storey contour from plan…": "正在從圖則建立樓層輪廓…",
  "file required": "必須提供檔案",
  "Cloud vision is disabled — local OCR only (privacy mode).": "雲端辨識已關閉 — 只使用本機 OCR（私隱模式）。",
  "Cloud RCP vision is not implemented.": "尚未實作雲端圖則燈碼辨識。",
  "Nothing to commit": "沒有可提交的項目",
  "Commit failed": "提交失敗",
  "Schedule commit failed": "燈具表提交失敗",
  "Scan failed": "掃描失敗",
  "No array points inside room — adjust spacing or wall offset": "房間內沒有陣列點 — 請調整間距或離牆",
  "Automatic placement failed": "自動佈燈失敗",
  "Array apply failed": "陣列套用失敗",
  "Create/select a room first": "請先建立或選擇房間",
  "Light mode: select a room in the building tree (space view) to place fixtures.": "燈光模式：請在建築樹（空間檢視）選擇房間以放置燈具。",
  "Calculation failed": "計算失敗",
  "Select or create a room first": "請先選擇或建立房間",
  "No rooms have fixtures to calculate": "沒有可計算的房間",
  "Calculating on client…": "正在客戶端計算…",
  "Calculation complete (client-side)": "客戶端計算完成",
  "calc skipped": "已跳過計算",
  "Verification pack downloaded — see README.txt in the zip.": "已下載核對包 — 請查看 zip 內的 README.txt。",
  "3D views could not be captured; the rest of the report was exported.": "無法擷取 3D 視圖；報告其餘部分已匯出。",
  "Align rooms cancelled.": "對齊房間已取消。",
  "Select the reference room to align to, then a room to move on this storey. Esc cancels.": "請先選擇作為對齊基準的房間，再選擇本樓層要移動的房間。按 Esc 取消。",
  "Select a room on this storey to align to the reference. Esc cancels.": "請在本樓層選擇要對齊到基準的房間。按 Esc 取消。",
  "Align rooms refused: the room area would be below 0.01 m².": "對齊房間被拒絕：房間面積會少於 0.01 m²。",
  "Align rooms refused: the room outline would cross itself.": "對齊房間被拒絕：房間輪廓會自相交。",
  "Align rooms refused: the result would not be a single simple room.": "對齊房間被拒絕：結果不會是單一簡單房間。",
  "Align rooms refused: a room is missing.": "對齊房間被拒絕：找不到房間。",
  "Align rooms refused: the room is already aligned.": "對齊房間被拒絕：房間已經對齊。",
  "Align rooms refused: select two different rooms.": "對齊房間被拒絕：請選擇兩個不同的房間。",
  "Align rooms refused: both rooms must be on the current storey.": "對齊房間被拒絕：兩個房間必須在目前樓層。",
  "Align rooms refused: the room would have fewer than 3 unique corners.": "對齊房間被拒絕：房間的獨立角點會少於 3 個。",
  "Copy storey refused: the building has no storey to copy.": "複製樓層被拒絕：建築沒有可複製的樓層。",
  "Copy storey refused: the copy would not be a valid storey.": "複製樓層被拒絕：複製結果不會是有效樓層。",
  "Copy storey refused: the current storey is missing.": "複製樓層被拒絕：找不到目前樓層。",
  "Distribute rooms cancelled.": "均勻分布房間已取消。",
  "Select at least one more room on this storey, then press Enter. Esc cancels.": "請在本樓層再選至少一個房間，然後按 Enter。按 Esc 取消。",
  "Press Enter to distribute the selected rooms, or click another room on this storey. Esc cancels.": "按 Enter 均勻分布已選房間，或在本樓層再點選另一個房間。按 Esc 取消。",
  "Select at least three rooms on this storey to distribute, then press Enter. Esc cancels.": "請在本樓層選至少三個房間以均勻分布，然後按 Enter。按 Esc 取消。",
  "Distribute rooms refused: the room area would be below 0.01 m².": "均勻分布房間被拒絕：房間面積會少於 0.01 m²。",
  "Distribute rooms refused: select at least three rooms.": "均勻分布房間被拒絕：請至少選擇三個房間。",
  "Distribute rooms refused: the room outline would cross itself.": "均勻分布房間被拒絕：房間輪廓會自相交。",
  "Distribute rooms refused: the result would not be a single simple room.": "均勻分布房間被拒絕：結果不會是單一簡單房間。",
  "Distribute rooms refused: a room is missing.": "均勻分布房間被拒絕：找不到房間。",
  "Distribute rooms refused: the rooms are already evenly spaced.": "均勻分布房間被拒絕：房間已經均勻分布。",
  "Distribute rooms refused: that room is already selected.": "均勻分布房間被拒絕：該房間已選取。",
  "Distribute rooms refused: all rooms must be on the current storey.": "均勻分布房間被拒絕：所有房間必須在目前樓層。",
  "Distribute rooms refused: the room would have fewer than 3 unique corners.": "均勻分布房間被拒絕：房間的獨立角點會少於 3 個。",
  "Create rooms from DXF needs a DXF underlay on the current storey.": "從 DXF 建立房間需要目前樓層上有 DXF 底圖。",
  "No valid closed DXF polylines, simple line loops, or wall-network rooms to create. Degenerate outlines, holed outer rings that would cover an inner room, and rooms that already exist on this storey are skipped.": "沒有可建立的有效封閉 DXF 多段線、簡單線圈或牆網房間。退化輪廓、會覆蓋內房的帶洞外環，以及本樓層已有的房間會被跳過。",
  "Fillet all corners cancelled.": "全部圓角已取消。",
  "Select a room on this storey to fillet all corners. Esc cancels.": "請在本樓層選擇要全部圓角的房間。按 Esc 取消。",
  "Fillet all corners refused: the room area would be below 0.01 m².": "全部圓角被拒絕：房間面積會少於 0.01 m²。",
  "Fillet all corners refused: the room outline would cross itself.": "全部圓角被拒絕：房間輪廓會自相交。",
  "Fillet all corners refused: the result would not be a single simple room.": "全部圓角被拒絕：結果不會是單一簡單房間。",
  "Fillet all corners refused: a room is missing.": "全部圓角被拒絕：找不到房間。",
  "Fillet all corners refused: enter a radius greater than 0.": "全部圓角被拒絕：請輸入大於 0 的半徑。",
  "Fillet all corners refused: the room must be on the current storey.": "全部圓角被拒絕：房間必須在目前樓層。",
  "Fillet all corners refused: every remaining corner is already straight (no sharp corner to fillet).": "全部圓角被拒絕：其餘角都已是直線（沒有可做圓角的尖角）。",
  "Fillet all corners refused: the radius is too large for the adjacent edges or arcs.": "全部圓角被拒絕：半徑相對於相鄰邊或弧太大。",
  "Fillet all corners refused: the room would have fewer than 3 unique corners.": "全部圓角被拒絕：房間的獨立角點會少於 3 個。",
  "Fillet corner cancelled.": "圓角已取消。",
  "Select a corner handle to fillet. Esc cancels.": "請選擇要做圓角的角點控制點。按 Esc 取消。",
  "Select a room on this storey, then a corner handle to fillet. Esc cancels.": "請先在本樓層選擇房間，再選擇要做圓角的角點控制點。按 Esc 取消。",
  "Fillet corner refused: the room area would be below 0.01 m².": "圓角被拒絕：房間面積會少於 0.01 m²。",
  "Fillet corner refused: select a corner handle.": "圓角被拒絕：請選擇角點控制點。",
  "Fillet corner refused: the room outline would cross itself.": "圓角被拒絕：房間輪廓會自相交。",
  "Fillet corner refused: the result would not be a single simple room.": "圓角被拒絕：結果不會是單一簡單房間。",
  "Fillet corner refused: a room is missing.": "圓角被拒絕：找不到房間。",
  "Fillet corner refused: enter a radius greater than 0.": "圓角被拒絕：請輸入大於 0 的半徑。",
  "Curve wall refused: radius must be at least half the chord length.": "曲線牆被拒絕：半徑須至少為弦長的一半。",
  "Fillet corner refused: the room must be on the current storey.": "圓角被拒絕：房間必須在目前樓層。",
  "Fillet corner refused: that corner is already straight.": "圓角被拒絕：該角已經是直線。",
  "Fillet corner refused: the radius is too large for the adjacent edges or arcs.": "圓角被拒絕：半徑相對於相鄰邊或弧太大。",
  "Fillet corner refused: the room would have fewer than 3 unique corners.": "圓角被拒絕：房間的獨立角點會少於 3 個。",
  "Intersect rooms cancelled.": "相交房間已取消。",
  "Select the first room to keep as the intersection, then a second room on this storey. Esc cancels.": "請先選擇要保留為相交結果的房間，再選擇本樓層的第二個房間。按 Esc 取消。",
  "Select a second room on this storey to intersect. Esc cancels.": "請在本樓層選擇要相交的第二個房間。按 Esc 取消。",
  "Intersect rooms refused: the room area would be below 0.01 m².": "相交房間被拒絕：房間面積會少於 0.01 m²。",
  "Intersect rooms refused: the room outline would cross itself.": "相交房間被拒絕：房間輪廓會自相交。",
  "Intersect rooms refused: the rooms do not overlap in area.": "相交房間被拒絕：房間在面積上沒有重疊。",
  "Intersect rooms refused: the intersection would be empty.": "相交房間被拒絕：相交結果會是空的。",
  "Intersect rooms refused: the intersection would contain a hole.": "相交房間被拒絕：相交結果會含有洞。",
  "Intersect rooms refused: the result would not be a single simple room.": "相交房間被拒絕：結果不會是單一簡單房間。",
  "Intersect rooms refused: a room is missing.": "相交房間被拒絕：找不到房間。",
  "Intersect rooms refused: select two different rooms.": "相交房間被拒絕：請選擇兩個不同的房間。",
  "Intersect rooms refused: the intersection would split into separate pieces.": "相交房間被拒絕：相交結果會分成多塊。",
  "Intersect rooms refused: both rooms must be on the current storey.": "相交房間被拒絕：兩個房間必須在目前樓層。",
  "Intersect rooms refused: the room would have fewer than 3 unique corners.": "相交房間被拒絕：房間的獨立角點會少於 3 個。",
  "Plan imported from DWG.": "已從 DWG 匯入圖則。",
  "Storey contour created": "已建立樓層輪廓",
  "Storey contour refused: the area would be below 0.01 m².": "樓層輪廓被拒絕：面積會少於 0.01 m²。",
  "Storey contour refused: the outline would cross itself.": "樓層輪廓被拒絕：輪廓會自相交。",
  "Storey contour refused: the storey is missing.": "樓層輪廓被拒絕：找不到樓層。",
  "Storey contour refused: need at least 3 unique corners.": "樓層輪廓被拒絕：需要至少 3 個獨立角點。",
  "Storey contour replaced": "已取代樓層輪廓",
  "Subtract rooms cancelled.": "相減房間已取消。",
  "Select the first room to keep and cut, then a second room on this storey as the cutter. Esc cancels.": "請先選擇要保留並裁切的房間，再選擇本樓層作為裁切的第二個房間。按 Esc 取消。",
  "Select a second room on this storey as the cutter. Esc cancels.": "請在本樓層選擇作為裁切的第二個房間。按 Esc 取消。",
  "Subtract rooms refused: the room area would be below 0.01 m².": "相減房間被拒絕：房間面積會少於 0.01 m²。",
  "Subtract rooms refused: the room outline would cross itself.": "相減房間被拒絕：房間輪廓會自相交。",
  "Subtract rooms refused: the rooms do not overlap in area.": "相減房間被拒絕：房間在面積上沒有重疊。",
  "Subtract rooms refused: the subtract would be empty.": "相減房間被拒絕：相減結果會是空的。",
  "Subtract rooms refused: the subtract would contain a hole.": "相減房間被拒絕：相減結果會含有洞。",
  "Subtract rooms refused: the result would not be a single simple room.": "相減房間被拒絕：結果不會是單一簡單房間。",
  "Subtract rooms refused: a room is missing.": "相減房間被拒絕：找不到房間。",
  "Subtract rooms refused: select two different rooms.": "相減房間被拒絕：請選擇兩個不同的房間。",
  "Subtract rooms refused: the subtract would split the room into separate pieces.": "相減房間被拒絕：相減會把房間分成多塊。",
  "Subtract rooms refused: both rooms must be on the current storey.": "相減房間被拒絕：兩個房間必須在目前樓層。",
  "Subtract rooms refused: the room would have fewer than 3 unique corners.": "相減房間被拒絕：房間的獨立角點會少於 3 個。",
  "Union rooms cancelled.": "合併房間已取消。",
  "Select the first room to keep, then a second room on this storey. Esc cancels.": "請先選擇要保留的房間，再選擇本樓層的第二個房間。按 Esc 取消。",
  "Select a second room on this storey to union. Esc cancels.": "請在本樓層選擇要合併的第二個房間。按 Esc 取消。",
  "Union rooms refused: the room area would be below 0.01 m².": "合併房間被拒絕：房間面積會少於 0.01 m²。",
  "Union rooms refused: the room outline would cross itself.": "合併房間被拒絕：房間輪廓會自相交。",
  "Union rooms refused: the rooms do not overlap or share an edge.": "合併房間被拒絕：房間沒有重疊或共用邊線。",
  "Union rooms refused: the union would contain a hole.": "合併房間被拒絕：合併結果會含有洞。",
  "Union rooms refused: the union would not be a single simple room.": "合併房間被拒絕：合併結果不會是單一簡單房間。",
  "Union rooms refused: a room is missing.": "合併房間被拒絕：找不到房間。",
  "Union rooms refused: select two different rooms.": "合併房間被拒絕：請選擇兩個不同的房間。",
  "Union rooms refused: both rooms must be on the current storey.": "合併房間被拒絕：兩個房間必須在目前樓層。",
  "Union rooms refused: the room would have fewer than 3 unique corners.": "合併房間被拒絕：房間的獨立角點會少於 3 個。",
  "Hover or click a corner handle, then press Delete or Backspace to remove that vertex.": "請移到或點選角點控制點，然後按 Delete 或 Backspace 刪除該頂點。",
  "XOR rooms cancelled.": "互斥房間已取消。",
  "Select the first room to keep as the XOR result, then a second room on this storey. Esc cancels.": "請先選擇要保留為互斥結果的房間，再選擇本樓層的第二個房間。按 Esc 取消。",
  "Select a second room on this storey to XOR. Esc cancels.": "請在本樓層選擇要互斥的第二個房間。按 Esc 取消。",
  "XOR rooms refused: the room area would be below 0.01 m².": "互斥房間被拒絕：房間面積會少於 0.01 m²。",
  "XOR rooms refused: the room outline would cross itself.": "互斥房間被拒絕：房間輪廓會自相交。",
  "XOR rooms refused: the rooms do not overlap in area.": "互斥房間被拒絕：房間在面積上沒有重疊。",
  "XOR rooms refused: the XOR would be empty.": "互斥房間被拒絕：互斥結果會是空的。",
  "XOR rooms refused: the XOR would contain a hole.": "互斥房間被拒絕：互斥結果會含有洞。",
  "XOR rooms refused: the result would not be a single simple room.": "互斥房間被拒絕：結果不會是單一簡單房間。",
  "XOR rooms refused: a room is missing.": "互斥房間被拒絕：找不到房間。",
  "XOR rooms refused: select two different rooms.": "互斥房間被拒絕：請選擇兩個不同的房間。",
  "XOR rooms refused: the XOR would split into separate pieces.": "互斥房間被拒絕：互斥結果會分成多塊。",
  "XOR rooms refused: both rooms must be on the current storey.": "互斥房間被拒絕：兩個房間必須在目前樓層。",
  "XOR rooms refused: the room would have fewer than 3 unique corners.": "互斥房間被拒絕：房間的獨立角點會少於 3 個。",
};


function hasCjk(text: string): boolean {
  return /[\u3400-\u9FFF]/.test(text);
}

function isCompleteBilingualPair(text: string): boolean {
  const en = localizeBilingualText("en", text);
  const zh = localizeBilingualText("zh", text);
  return en !== zh && !hasCjk(en) && hasCjk(zh);
}

function pairSkipTags(text: string): string {
  return text
    .replaceAll(" (no fixtures)", "（沒有燈具）")
    .replaceAll("(no fixtures)", "（沒有燈具）")
    .replaceAll(" (missing photometry)", "（缺少配光檔）")
    .replaceAll("(missing photometry)", "（缺少配光檔）");
}

function pairCalcSuffix(suffix: string): { en: string; zh: string } {
  const trimmed = suffix.replace(/^[\s·]+/, "").trim();
  if (!trimmed) return { en: "", zh: "" };
  if (isCompleteBilingualPair(trimmed)) {
    return {
      en: ` · ${localizeBilingualText("en", trimmed)}`,
      zh: ` · ${localizeBilingualText("zh", trimmed)}`,
    };
  }
  const known = OFFICIAL_EDITOR_STATUS_ZH[trimmed];
  if (known) return { en: ` · ${trimmed}`, zh: ` · ${known}` };
  return { en: ` · ${trimmed}`, zh: ` · ${trimmed}` };
}

function repairPartialOfficialStatus(status: string): string | null {
  const daylightSkipEn = "Daylight skipped — no official room windows or skylights.";
  const daylightSkipZh = "採光已略過 — 沒有官方房間窗戶或天窗。";
  const daylightSkipPair = `${daylightSkipEn} / ${daylightSkipZh}`;
  let core = status;
  let hasDaylightSkip = false;
  if (core.includes(daylightSkipEn) || core.includes(daylightSkipZh)) {
    hasDaylightSkip = true;
    core = core
      .replace(` · ${daylightSkipPair}`, "")
      .replace(daylightSkipPair, "")
      .replace(` · ${daylightSkipEn}`, "")
      .replace(` · ${daylightSkipZh}`, "")
      .trim();
  }

  const arrayMatch = core.match(
    /^Array placed (\d+) fixture\(s\) in (.+?)( · skipped (\d+) already at that position)? \(adds to the room, existing fixtures kept\) \/ 套用為新增，不會取代既有燈具(.*)$/
  );
  if (arrayMatch) {
    const placed = arrayMatch[1]!;
    const room = arrayMatch[2]!;
    const skipped = arrayMatch[4];
    const suffix = pairCalcSuffix(arrayMatch[5] ?? "");
    const skipEn = skipped ? ` · skipped ${skipped} already at that position` : "";
    const skipZh = skipped ? ` · 已跳過 ${skipped} 個既有位置` : "";
    return `Array placed ${placed} fixture(s) in ${room}${skipEn} (adds to the room, existing fixtures kept)${suffix?.en ?? ""} / 已在「${room}」放置 ${placed} 盞燈具${skipZh}（套用為新增，不會取代既有燈具）${suffix?.zh ?? ""}`;
  }

  const calcComplete = core.match(
    /^Calculation complete \(client-side\) \/ 客戶端計算完成( · skipped (.+))?$/
  );
  if (calcComplete) {
    const skipped = calcComplete[2];
    let en = "Calculation complete (client-side)";
    let zh = "客戶端計算完成";
    if (skipped) {
      en += ` · skipped ${skipped}`;
      zh += ` · 已跳過 ${pairSkipTags(skipped)}`;
    }
    if (hasDaylightSkip) {
      en += ` · ${daylightSkipEn}`;
      zh += ` · ${daylightSkipZh}`;
    }
    return `${en} / ${zh}`;
  }

  const committed = status.match(
    /^Committed (\d+) fixture\(s\) from RCP \/ 已提交 \1 個燈具(.*)$/
  );
  if (committed) {
    const count = committed[1]!;
    let rest = committed[2] ?? "";
    let skip = "";
    const skipMatch = rest.match(/^ · skipped (\d+) outside room(.*)$/);
    if (skipMatch) {
      skip = skipMatch[1]!;
      rest = skipMatch[2] ?? "";
    }
    const suffix = pairCalcSuffix(rest);
    const skipEn = skip ? ` · skipped ${skip} outside room` : "";
    const skipZh = skip ? ` · ${skip} 個在房外` : "";
    return `Committed ${count} fixture(s) from RCP${skipEn}${suffix?.en ?? ""} / 已提交 ${count} 個燈具${skipZh}${suffix?.zh ?? ""}`;
  }

  const schedule = status.match(/^Schedule import: (\d+) fixture\(s\) \/ 已匯入 \1 個燈具(.*)$/);
  if (schedule) {
    const count = schedule[1]!;
    let rest = schedule[2] ?? "";
    let skip = "";
    const skipMatch = rest.match(/^ · skipped (\d+) outside(.*)$/);
    if (skipMatch) {
      skip = skipMatch[1]!;
      rest = skipMatch[2] ?? "";
    }
    const suffix = pairCalcSuffix(rest);
    const skipEn = skip ? ` · skipped ${skip} outside` : "";
    const skipZh = skip ? ` · ${skip} 個在房外` : "";
    return `Schedule import: ${count} fixture(s)${skipEn}${suffix?.en ?? ""} / 已匯入 ${count} 個燈具${skipZh}${suffix?.zh ?? ""}`;
  }

  const placed = status.match(/^Placed in (.+)$/);
  if (placed && !status.includes(" / ")) {
    return `Placed in ${placed[1]!} / 已放置於「${placed[1]!}」`;
  }
  const placedCalc = status.match(/^Placed in (.+?) · calculated \/ 已計算$/);
  if (placedCalc) {
    const room = placedCalc[1]!;
    return `Placed in ${room} · calculated / 已放置於「${room}」· 已計算`;
  }
  const placedFail = status.match(/^Placed in (.+?) · calc failed \(fixtures kept\) \/ 計算失敗（燈具已保留）$/);
  if (placedFail) {
    const room = placedFail[1]!;
    return `Placed in ${room} · calc failed (fixtures kept) / 已放置於「${room}」· 計算失敗（燈具已保留）`;
  }

  const unmapped = status.match(
    /^(\d+) accepted row\(s\) unmapped or ambiguous — map codes or reject \/ 已接受但未對應$/
  );
  if (unmapped) {
    const n = unmapped[1]!;
    return `${n} accepted row(s) unmapped or ambiguous — map codes or reject / ${n} 列已接受但未對應或有歧義 — 請對應燈碼或拒絕`;
  }

  return null;
}

function pairInterpolatedOfficialStatus(status: string): string | null {
  const tooLarge = status.match(/^File too large \(max (\d+)MB\)$/);
  if (tooLarge) {
    return `File too large (max ${tooLarge[1]!}MB) / 檔案過大（上限 ${tooLarge[1]!}MB）`;
  }
  const importedOne = status.match(/^Imported “(.+)” to project fixture list \(not placed\)$/);
  if (importedOne) {
    return `Imported “${importedOne[1]!}” to project fixture list (not placed) / 已將「${importedOne[1]!}」加入專案燈具列表（尚未放置）`;
  }
  const importedMany = status.match(/^Imported (\d+) luminaires to project fixture list \(not placed\)$/);
  if (importedMany) {
    return `Imported ${importedMany[1]!} luminaires to project fixture list (not placed) / 已將 ${importedMany[1]!} 盞燈具加入專案燈具列表（尚未放置）`;
  }
  const generated = status.match(
    /^Generated “(.+)” and added to project fixture list \(not placed\)$/
  );
  if (generated) {
    return `Generated “${generated[1]!}” and added to project fixture list (not placed) / 已產生「${generated[1]!}」並加入專案燈具列表（尚未放置）`;
  }
  const detected = status.match(/^Detected (\d+) code proposal\(s\) \(local OCR\)$/);
  if (detected) {
    return `Detected ${detected[1]!} code proposal(s) (local OCR) / 已偵測 ${detected[1]!} 個燈碼建議（本機 OCR）`;
  }
  const nonePlaced = status.match(/^No fixtures placed — (\d+) outside room$/);
  if (nonePlaced) {
    return `No fixtures placed — ${nonePlaced[1]!} outside room / 沒有放置燈具 — ${nonePlaced[1]!} 個在房外`;
  }
  const roomNoFix = status.match(/^Room “(.+)” has no fixtures$/);
  if (roomNoFix) {
    return `Room “${roomNoFix[1]!}” has no fixtures / 房間「${roomNoFix[1]!}」沒有燈具`;
  }
  const roomStoreyNoFix = status.match(/^Room “(.+)” on this storey has no fixtures \/ 此樓層房間「\1」沒有燈具$/);
  if (roomStoreyNoFix) {
    return status;
  }
  const verifyNote = status.match(/^Verification zip downloaded\. Note: (.+)$/);
  if (verifyNote) {
    const note = verifyNote[1]!;
    const noteZh = OFFICIAL_EDITOR_STATUS_ZH[note] ?? note;
    return `Verification zip downloaded. Note: ${note} / 已下載核對包。注意：${noteZh}`;
  }
  const missingSource = status.match(
    /^\.lxm downloaded, but original IES\/LDT files are missing for: (.+)\. The file is incomplete\.$/
  );
  if (missingSource) {
    return `.lxm downloaded, but original IES/LDT files are missing for: ${missingSource[1]!}. The file is incomplete. / 已下載 .lxm，但以下項目缺少原始 IES/LDT 檔：${missingSource[1]!}。檔案不完整。`;
  }
  const missingVerify = status.match(
    /^Verification zip downloaded, but original IES\/LDT files are missing for: (.+)\. The pack is incomplete\.$/
  );
  if (missingVerify) {
    return `Verification zip downloaded, but original IES/LDT files are missing for: ${missingVerify[1]!}. The pack is incomplete. / 已下載核對包，但以下項目缺少原始 IES/LDT 檔：${missingVerify[1]!}。核對包不完整。`;
  }
  const missingAsset = status.match(
    /^\.lxm downloaded, but plan drawings are missing for: (.+)\. The file is incomplete\.$/
  );
  if (missingAsset) {
    return `.lxm downloaded, but plan drawings are missing for: ${missingAsset[1]!}. The file is incomplete. / 已下載 .lxm，但以下圖則缺失：${missingAsset[1]!}。檔案不完整。`;
  }
  const missingCode = status.match(/^Line (\d+): missing code$/);
  if (missingCode) {
    return `Line ${missingCode[1]!}: missing code / 第 ${missingCode[1]!} 行：缺少燈碼`;
  }
  const invalidXy = status.match(/^Line (\d+): invalid x\/y \(metres required\)$/);
  if (invalidXy) {
    return `Line ${invalidXy[1]!}: invalid x/y (metres required) / 第 ${invalidXy[1]!} 行：x/y 無效（須為米）`;
  }
  const invalidZ = status.match(/^Line (\d+): invalid z$/);
  if (invalidZ) {
    return `Line ${invalidZ[1]!}: invalid z / 第 ${invalidZ[1]!} 行：z 無效`;
  }
  const invalidRot = status.match(/^Line (\d+): invalid rotationDeg$/);
  if (invalidRot) {
    return `Line ${invalidRot[1]!}: invalid rotationDeg / 第 ${invalidRot[1]!} 行：rotationDeg 無效`;
  }
  const expectedCsv = status.match(/^Line (\d+): expected code,luminaireId$/);
  if (expectedCsv) {
    return `Line ${expectedCsv[1]!}: expected code,luminaireId / 第 ${expectedCsv[1]!} 行：須為 code,luminaireId`;
  }
  return null;
}

/**
 * Return an official English / Traditional Chinese pair for editor status-bar
 * copy so `tx()` can show one language at a time. Already complete pairs are
 * left unchanged. Unknown unofficial strings are left unchanged.
 */
export function pairOfficialEditorStatus(status: string): string {
  if (!status) return status;
  const repaired = repairPartialOfficialStatus(status);
  if (repaired) return repaired;
  if (isCompleteBilingualPair(status)) return status;
  const interpolated = pairInterpolatedOfficialStatus(status);
  if (interpolated) return interpolated;
  const zh = OFFICIAL_EDITOR_STATUS_ZH[status];
  if (zh) return `${status} / ${zh}`;
  return status;
}

const OFFICIAL_REVIEW_STATUS_COPY: Record<string, string> = {
  accepted: "accepted / 已接受",
  rejected: "rejected / 已拒絕",
  pending: "pending / 待審",
  edited: "edited / 已編輯",
  mapped: "mapped / 已對應",
  unmapped: "unmapped / 未對應",
  ambiguous: "ambiguous / 多項匹配",
  exact: "exact / 精確",
  alias: "alias / 別名",
};

/** Official bilingual label for review / map / match status tokens shown in Light-tab panels. */
export function officialReviewStatusLabel(status: string): string {
  return OFFICIAL_REVIEW_STATUS_COPY[status] ?? status;
}
