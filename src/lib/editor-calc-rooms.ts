import {
  officialDaylightIncluded,
  roomHasOfficialDaylightSources,
  type ProjectSceneV2,
} from "@luxsim/project-io";
import {
  displayedRoomsForViewQuery,
  roomIntersectsViewQuery,
  type CalcViewQuery,
} from "@/lib/editor-calc-view";

export type CalcScope = "room" | "storey" | "all" | "view";

export type { CalcViewQuery };

export type CalcRoomSkip = { id: string; name: string };

export type CalcRoomsPlan =
  | {
      ok: false;
      reason: "no-room" | "all-empty";
      scope: CalcScope;
      roomIds: [];
      skippedEmpty: CalcRoomSkip[];
    }
  | {
      ok: true;
      reason?: undefined;
      scope: CalcScope;
      roomIds: string[];
      skippedEmpty: CalcRoomSkip[];
    };

/**
 * Choose rooms for Calc room / Calc storey / Calc all / Calc current view.
 * Empty rooms (no fixtures) are skipped unless official daylight is included and
 * the room has official daylight sources (room windows and/or skylights). Skipping is not fatal unless none remain.
 *
 * For scope `"view"`, pass an explicit `viewQuery` describing the visible region
 * of the current editor viewport. Rooms outside the view are not selected;
 * existing results for those rooms are kept by the caller (same idea as Calc storey).
 */
export function planCalcRooms(
  scene: ProjectSceneV2,
  scope: CalcScope,
  viewQuery?: CalcViewQuery | null
): CalcRoomsPlan {
  let rooms;
  if (scope === "all") {
    rooms = scene.rooms;
  } else if (scope === "storey") {
    rooms = scene.rooms.filter((r) => r.storeyId === scene.ui.activeStoreyId);
  } else if (scope === "view") {
    if (!viewQuery) {
      return { ok: false, reason: "no-room", scope, roomIds: [], skippedEmpty: [] };
    }
    rooms = displayedRoomsForViewQuery(scene.rooms, viewQuery).filter((r) =>
      roomIntersectsViewQuery(r, viewQuery)
    );
  } else {
    rooms = scene.rooms.filter((r) => r.id === scene.ui.activeRoomId);
  }

  if (!rooms.length) {
    return { ok: false, reason: "no-room", scope, roomIds: [], skippedEmpty: [] };
  }

  const daylightOn = officialDaylightIncluded(scene);
  const skippedEmpty: CalcRoomSkip[] = [];
  const roomIds: string[] = [];
  for (const room of rooms) {
    const hasFixtures = scene.instances.some((i) => i.roomId === room.id);
    const hasDaylight =
      daylightOn && roomHasOfficialDaylightSources(scene, room.id);
    if (hasFixtures || hasDaylight) roomIds.push(room.id);
    else skippedEmpty.push({ id: room.id, name: room.name });
  }

  if (!roomIds.length) {
    return { ok: false, reason: "all-empty", scope, roomIds: [], skippedEmpty };
  }
  return { ok: true, scope, roomIds, skippedEmpty };
}

export function formatCalcEmptyError(plan: Extract<CalcRoomsPlan, { ok: false }>): string {
  if (plan.scope === "view") {
    if (plan.reason === "no-room") {
      return "No rooms in the current view / 目前視圖沒有房間";
    }
    if (plan.skippedEmpty.length === 1) {
      return `Room “${plan.skippedEmpty[0]!.name}” in the current view has no fixtures / 目前視圖房間「${plan.skippedEmpty[0]!.name}」沒有燈具`;
    }
    return "No rooms in the current view have fixtures to calculate / 目前視圖沒有可計算的房間";
  }
  if (plan.scope === "storey") {
    if (plan.reason === "no-room") {
      return "No rooms on this storey / 此樓層沒有房間";
    }
    if (plan.skippedEmpty.length === 1) {
      return `Room “${plan.skippedEmpty[0]!.name}” on this storey has no fixtures / 此樓層房間「${plan.skippedEmpty[0]!.name}」沒有燈具`;
    }
    return "No rooms on this storey have fixtures to calculate / 此樓層沒有可計算的房間";
  }
  if (plan.reason === "no-room") return "Select or create a room first";
  if (plan.skippedEmpty.length === 1) {
    return `Room “${plan.skippedEmpty[0]!.name}” has no fixtures`;
  }
  return "No rooms have fixtures to calculate";
}

export function formatCalcBusyStatus(scope: CalcScope): string {
  if (scope === "view") return "Calculating current view… / 正在計算目前視圖…";
  if (scope === "storey") return "Calculating storey… / 正在計算樓層…";
  return "Calculating on client…";
}

export function formatCalcCompleteStatus(
  skippedEmpty: CalcRoomSkip[],
  bilingual: boolean,
  skippedMissing: CalcRoomSkip[] = [],
  daylightNote?: string | null
): string {
  const parts: string[] = [];
  if (skippedEmpty.length) {
    parts.push(`${skippedEmpty.map((s) => s.name).join(", ")} (no fixtures)`);
  }
  if (skippedMissing.length) {
    parts.push(`${skippedMissing.map((s) => s.name).join(", ")} (missing photometry)`);
  }

  let daylightEn = "";
  let daylightZh = "";
  if (daylightNote) {
    const sep = daylightNote.indexOf(" / ");
    if (sep >= 0) {
      daylightEn = daylightNote.slice(0, sep).trim();
      daylightZh = daylightNote.slice(sep + 3).trim();
    } else {
      daylightEn = daylightNote.trim();
      daylightZh = daylightNote.trim();
    }
  }

  if (!bilingual) {
    let status = "Calculation complete (client-side)";
    if (parts.length) status += ` · skipped ${parts.join(", ")}`;
    if (daylightEn) status += ` · ${daylightEn}`;
    return status;
  }

  // Keep the historical "base / zh · skipped …" shape when there is no daylight
  // note so existing repairPartialOfficialStatus coverage stays stable. When a
  // daylight note is present, emit a complete EN/ZH pair so both languages keep
  // the official skip wording.
  if (!daylightEn && !daylightZh) {
    const base = "Calculation complete (client-side) / 客戶端計算完成";
    return parts.length ? `${base} · skipped ${parts.join(", ")}` : base;
  }

  let en = "Calculation complete (client-side)";
  let zh = "客戶端計算完成";
  if (parts.length) {
    const skipped = parts.join(", ");
    en += ` · skipped ${skipped}`;
    zh += ` · 已跳過 ${skipped
      .replaceAll(" (no fixtures)", "（沒有燈具）")
      .replaceAll("(no fixtures)", "（沒有燈具）")
      .replaceAll(" (missing photometry)", "（缺少配光檔）")
      .replaceAll("(missing photometry)", "（缺少配光檔）")}`;
  }
  if (daylightEn) en += ` · ${daylightEn}`;
  if (daylightZh) zh += ` · ${daylightZh}`;
  return `${en} / ${zh}`;
}

export function calcStatusTone(
  status: string | null,
  calculating: boolean
): "busy" | "error" | "ok" | null {
  if (calculating) return "busy";
  if (!status) return null;
  const lower = status.toLowerCase();
  if (
    /fail|missing photometry|no fixtures|select or create|select a room first|no calculation results to discard|缺少|失敗|no rooms on this storey|此樓層沒有|請先選房間|沒有可捨棄的計算結果|no rooms in the current view|目前視圖沒有/.test(
      lower
    ) ||
    lower.includes("no rooms have fixtures")
  ) {
    return "error";
  }
  if (/calculat|計算|discarded|已捨棄/.test(status)) return "ok";
  return null;
}
