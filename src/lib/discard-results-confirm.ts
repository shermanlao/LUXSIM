import { clearAllOutdoorResults, clearAllRoadResults, clearAllEscapeRouteResults, clearAllAntiPanicAreaResults, clearResultsForRooms } from "@/lib/write-instances";
import type { ResultsV2 } from "@luxsim/project-io";

export const DISCARD_RESULTS_TITLE_EN = "Discard calculation results?";
export const DISCARD_RESULTS_TITLE_ZH = "捨棄計算結果？";
export const DISCARD_RESULTS_BODY_EN =
  "Changing lighting fixtures will discard the current calculation results for the affected room(s). False colour, isolines, value labels, and the results strip will be cleared until you calculate again.";
export const DISCARD_RESULTS_BODY_ZH =
  "變更燈具會捨棄受影響房間的目前計算結果。偽彩、等照度線、數值圖與結果列都會被清除，直到再按 Calculate。";
export const DISCARD_RESULTS_CONFIRM_LABEL = "Confirm";
export const DISCARD_RESULTS_CANCEL_LABEL = "Cancel";

export type FixtureChangeDecision =
  | { action: "apply"; roomIdsToClear: [] }
  | { action: "confirm"; roomIdsToClear: string[] };

export function roomIdsWithResults(results: ResultsV2, roomIds: string[]): string[] {
  const walls = results.wallsByRoomId ?? {};
  const taskAreas = results.taskAreasByRoomId ?? {};
  const calcSurfaces = results.calcSurfacesByRoomId ?? {};
  const verticalCalcSurfaces = results.verticalCalcSurfacesByRoomId ?? {};
  const tiltedCalcSurfaces = results.tiltedCalcSurfacesByRoomId ?? {};
  const ceilings = results.ceilingsByRoomId ?? {};
  const daylight = results.daylightByRoomId ?? {};
  const combined = results.combinedByRoomId ?? {};
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of roomIds) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    if (
      results.byRoomId[id] != null ||
      walls[id] != null ||
      taskAreas[id] != null ||
      calcSurfaces[id] != null ||
      verticalCalcSurfaces[id] != null ||
      tiltedCalcSurfaces[id] != null ||
      ceilings[id] != null ||
      daylight[id] != null ||
      combined[id] != null
    ) {
      out.push(id);
    }
  }
  return out;
}

export function fixtureChangeNeedsConfirm(results: ResultsV2, roomIds: string[]): boolean {
  return roomIdsWithResults(results, roomIds).length > 0;
}

export function decideFixtureChange(results: ResultsV2, roomIds: string[]): FixtureChangeDecision {
  const roomIdsToClear = roomIdsWithResults(results, roomIds);
  if (!roomIdsToClear.length) return { action: "apply", roomIdsToClear: [] };
  return { action: "confirm", roomIdsToClear };
}


export function resultsHaveOutdoorAreas(results: ResultsV2): boolean {
  return (
    Object.keys(results.outdoorAreasByStoreyId ?? {}).length > 0 ||
    Object.keys(results.sportsAreasByStoreyId ?? {}).length > 0
  );
}

export function resultsHaveRoads(results: ResultsV2): boolean {
  return Object.keys(results.roadsByStoreyId ?? {}).length > 0;
}

export function resultsHaveEscapeRoutes(results: ResultsV2): boolean {
  return Object.keys(results.escapeRoutesByStoreyId ?? {}).length > 0;
}

export function resultsAfterDiscardConfirm(
  results: ResultsV2,
  roomIdsToClear: string[],
  options?: { clearOutdoorAll?: boolean; clearRoadsAll?: boolean; clearEscapeRoutesAll?: boolean; clearAntiPanicAreasAll?: boolean }
): ResultsV2 {
  let next = clearResultsForRooms(results, roomIdsToClear);
  if (options?.clearOutdoorAll) next = clearAllOutdoorResults(next);
  if (options?.clearRoadsAll) next = clearAllRoadResults(next);
  if (options?.clearEscapeRoutesAll) next = clearAllEscapeRouteResults(next);
  if (options?.clearAntiPanicAreasAll) next = clearAllAntiPanicAreaResults(next);
  return next;
}

export const DISCARD_RESULTS_COMMAND_TITLE_EN = "Discard results?";
export const DISCARD_RESULTS_COMMAND_TITLE_ZH = "捨棄結果？";
export const DISCARD_RESULTS_COMMAND_BODY_EN =
  "This will discard the calculation results for the chosen scope. False colour, isolines, value labels, and the results strip will be cleared until you calculate again. Rooms, fixtures, and geometry are not deleted.";
export const DISCARD_RESULTS_COMMAND_BODY_ZH =
  "這會捨棄所選範圍的計算結果。偽彩、等照度線、數值圖與結果列都會被清除，直到再按 Calculate。房間、燈具與幾何不會被刪除。";
export const DISCARD_RESULTS_SCOPE_ROOM_EN = "Current room";
export const DISCARD_RESULTS_SCOPE_ROOM_ZH = "目前房間";
export const DISCARD_RESULTS_SCOPE_ALL_EN = "All results";
export const DISCARD_RESULTS_SCOPE_ALL_ZH = "全部結果";

export type DiscardResultsScope = "room" | "all";

export type DiscardResultsPlan =
  | { ok: true; scope: DiscardResultsScope; roomIds: string[] }
  | { ok: false; scope: DiscardResultsScope; reason: "no-room" | "no-results"; roomIds: [] };

export function allRoomIdsWithResults(results: ResultsV2): string[] {
  const walls = results.wallsByRoomId ?? {};
  const taskAreas = results.taskAreasByRoomId ?? {};
  const calcSurfaces = results.calcSurfacesByRoomId ?? {};
  const verticalCalcSurfaces = results.verticalCalcSurfacesByRoomId ?? {};
  const tiltedCalcSurfaces = results.tiltedCalcSurfacesByRoomId ?? {};
  const ceilings = results.ceilingsByRoomId ?? {};
  const daylight = results.daylightByRoomId ?? {};
  const combined = results.combinedByRoomId ?? {};
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of [
    ...Object.keys(results.byRoomId ?? {}),
    ...Object.keys(walls),
    ...Object.keys(taskAreas),
    ...Object.keys(calcSurfaces),
    ...Object.keys(verticalCalcSurfaces),
    ...Object.keys(tiltedCalcSurfaces),
    ...Object.keys(ceilings),
    ...Object.keys(daylight),
    ...Object.keys(combined),
  ]) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    if (
      results.byRoomId[id] != null ||
      walls[id] != null ||
      taskAreas[id] != null ||
      calcSurfaces[id] != null ||
      verticalCalcSurfaces[id] != null ||
      tiltedCalcSurfaces[id] != null ||
      ceilings[id] != null ||
      daylight[id] != null ||
      combined[id] != null
    ) {
      out.push(id);
    }
  }
  return out;
}

export function planDiscardResults(
  results: ResultsV2,
  scope: DiscardResultsScope,
  activeRoomId: string | null | undefined
): DiscardResultsPlan {
  if (scope === "all") {
    const roomIds = allRoomIdsWithResults(results);
    if (!roomIds.length && !resultsHaveOutdoorAreas(results) && !resultsHaveRoads(results) && !resultsHaveEscapeRoutes(results)) {
      return { ok: false, scope, reason: "no-results", roomIds: [] };
    }
    return { ok: true, scope, roomIds };
  }
  if (!activeRoomId) return { ok: false, scope, reason: "no-room", roomIds: [] };
  const roomIds = roomIdsWithResults(results, [activeRoomId]);
  if (!roomIds.length) return { ok: false, scope, reason: "no-results", roomIds: [] };
  return { ok: true, scope, roomIds };
}

export function defaultDiscardResultsScope(
  results: ResultsV2,
  activeRoomId: string | null | undefined
): DiscardResultsScope {
  const roomPlan = planDiscardResults(results, "room", activeRoomId);
  return roomPlan.ok ? "room" : "all";
}

export function formatDiscardResultsRefuseStatus(
  plan: Extract<DiscardResultsPlan, { ok: false }>
): string {
  if (plan.scope === "room" && plan.reason === "no-room") {
    return "Select a room first / 請先選房間";
  }
  if (plan.scope === "room") {
    return "This room has no calculation results to discard / 此房間沒有可捨棄的計算結果";
  }
  return "No calculation results to discard / 沒有可捨棄的計算結果";
}

export function formatDiscardResultsDoneStatus(scope: DiscardResultsScope): string {
  if (scope === "room") return "Discarded results for this room / 已捨棄此房間的計算結果";
  return "Discarded all calculation results / 已捨棄全部計算結果";
}
