import {
  aggregateStoreyResults,
  resolveMaintenanceFactor,
  type ResultsV2,
  type RoomV2,
  type Storey,
} from "@luxsim/project-io";
import type { CalcResults } from "@luxsim/solver";

export type MobileReviewScope = "room" | "storey";

export type MobileReviewSelection = {
  scope: MobileReviewScope;
  id: string;
};

export type MobileReviewResultRow = {
  id: string;
  scope: MobileReviewScope;
  storeyId: string;
  name: string;
  hasResults: boolean;
  eave: number | null;
  emin: number | null;
  uo: number | null;
  ugr: number | null;
  lpd: number | null;
  mf: number | null;
  maintainedEave: number | null;
};

export type MobileReviewResultsGroup = {
  storey: MobileReviewResultRow;
  rooms: MobileReviewResultRow[];
};

export function projectHasCalcResults(results: ResultsV2): boolean {
  if (Object.keys(results.byRoomId).length > 0) return true;
  if (Object.keys(results.wallsByRoomId ?? {}).length > 0) return true;
  if (Object.keys(results.taskAreasByRoomId ?? {}).length > 0) return true;
  if (Object.keys(results.calcSurfacesByRoomId ?? {}).length > 0) return true;
  if (Object.keys(results.verticalCalcSurfacesByRoomId ?? {}).length > 0) return true;
  if (Object.keys(results.tiltedCalcSurfacesByRoomId ?? {}).length > 0) return true;
  if (Object.keys(results.ceilingsByRoomId ?? {}).length > 0) return true;
  if (Object.keys(results.daylightByRoomId ?? {}).length > 0) return true;
  return Object.keys(results.combinedByRoomId ?? {}).length > 0;
}

function figuresFromCalc(
  res: CalcResults | null | undefined,
  mf: number | null
): Pick<
  MobileReviewResultRow,
  "hasResults" | "eave" | "emin" | "uo" | "ugr" | "lpd" | "mf" | "maintainedEave"
> {
  const s = res?.summary;
  return {
    hasResults: Boolean(s),
    eave: s ? s.eave : null,
    emin: s ? s.emin : null,
    uo: s ? s.uo : null,
    ugr: s?.ugr ?? null,
    lpd: s?.lpd ?? null,
    mf,
    maintainedEave: s && mf != null ? s.eave * mf : null,
  };
}

function roomRow(room: RoomV2, res: CalcResults | undefined): MobileReviewResultRow {
  const mf = resolveMaintenanceFactor({
    maintenanceFactor: room.calc.maintenanceFactor,
    mfBreakdown: room.calc.mfBreakdown,
  }).mf;
  return {
    id: room.id,
    scope: "room",
    storeyId: room.storeyId,
    name: room.name,
    ...figuresFromCalc(res, mf),
  };
}

function storeyRow(
  storey: Storey,
  rooms: RoomV2[],
  results: ResultsV2
): MobileReviewResultRow {
  const agg = aggregateStoreyResults(rooms, results, storey.id);
  return {
    id: storey.id,
    scope: "storey",
    storeyId: storey.id,
    name: storey.name,
    ...figuresFromCalc(agg?.results, agg?.maintenanceFactor ?? null),
  };
}

/** Storey groups in scene order, each with that storey’s rooms and official figures. */
export function buildMobileReviewResultsList(
  storeys: Storey[],
  rooms: RoomV2[],
  results: ResultsV2
): MobileReviewResultsGroup[] {
  return storeys.map((storey) => ({
    storey: storeyRow(storey, rooms, results),
    rooms: rooms.filter((room) => room.storeyId === storey.id).map((room) =>
      roomRow(room, results.byRoomId[room.id])
    ),
  }));
}

/**
 * The highlighted list target. An explicit storey selection (no active room)
 * is kept, so the reviewer can see storey totals. Only when nothing usable is
 * selected do we fall back to the first calculated room, then the first room.
 */
export function resolveMobileReviewSelection(opts: {
  activeRoomId: string | null | undefined;
  activeStoreyId: string | null | undefined;
  rooms: Array<{ id: string; storeyId: string }>;
  storeys: Array<{ id: string }>;
  results: ResultsV2;
}): MobileReviewSelection | null {
  if (opts.activeRoomId && opts.rooms.some((room) => room.id === opts.activeRoomId)) {
    return { scope: "room", id: opts.activeRoomId };
  }
  if (opts.activeStoreyId && opts.storeys.some((storey) => storey.id === opts.activeStoreyId)) {
    return { scope: "storey", id: opts.activeStoreyId };
  }
  const firstCalculated = opts.rooms.find((room) => opts.results.byRoomId[room.id]);
  if (firstCalculated) return { scope: "room", id: firstCalculated.id };
  if (opts.rooms[0]) return { scope: "room", id: opts.rooms[0].id };
  if (opts.storeys[0]) return { scope: "storey", id: opts.storeys[0].id };
  return null;
}

export function isMobileReviewRowSelected(
  row: Pick<MobileReviewResultRow, "scope" | "id">,
  selection: MobileReviewSelection | null
): boolean {
  return Boolean(selection && selection.scope === row.scope && selection.id === row.id);
}

export function findMobileReviewRow(
  groups: MobileReviewResultsGroup[],
  selection: MobileReviewSelection | null
): MobileReviewResultRow | null {
  if (!selection) return null;
  for (const group of groups) {
    if (isMobileReviewRowSelected(group.storey, selection)) return group.storey;
    const room = group.rooms.find((row) => isMobileReviewRowSelected(row, selection));
    if (room) return room;
  }
  return null;
}

/** Scene UI patch for a list or plan selection on the review path. */
export function uiAfterMobileReviewSelection<
  T extends { activeRoomId?: string | null; activeStoreyId?: string | null },
>(ui: T, rooms: Array<{ id: string; storeyId: string }>, scope: MobileReviewScope, id: string): T {
  if (scope === "storey") {
    return { ...ui, activeStoreyId: id, activeRoomId: null };
  }
  const room = rooms.find((row) => row.id === id);
  return {
    ...ui,
    activeRoomId: id,
    activeStoreyId: room?.storeyId ?? ui.activeStoreyId,
  };
}

export function formatReviewEm(eave: number | null): string {
  return eave != null && Number.isFinite(eave) ? `${eave.toFixed(0)} lx` : "—";
}

export function formatReviewUo(uo: number | null): string {
  return uo != null && Number.isFinite(uo) ? uo.toFixed(2) : "—";
}

export function formatReviewUgr(ugr: number | null): string {
  return ugr != null && Number.isFinite(ugr) ? ugr.toFixed(1) : "—";
}
