import type { ProjectSceneV2, ResultsV2 } from "@luxsim/project-io";
import type { PhotometricData } from "@luxsim/photometry";
import {
  DAYLIGHT_NO_WINDOWS_STATUS,
  calculateSceneStoreyOutdoorAreas,
  calculateSceneStoreyRoads,
  calculateSceneStoreyEscapeRoutes,
  calculateSceneStoreyAntiPanicAreas,
  calculateSceneStoreyObtrusiveObservers,
  officialDaylightIncluded,
  officialOutdoorAreasOf,
  officialRoadsOf,
  officialEscapeRoutesOf,
  officialAntiPanicAreasOf,
  officialObtrusiveObserversOf,
  calculateSceneStoreySportsAreas,
  officialSportsAreasOf,
  outdoorAreaStoreyInstances,
  roadStoreyInstances,
  emergencyStoreyInstances,
  EMERGENCY_NO_FIXTURES_STATUS,
  projectHasOfficialDaylightSources,
} from "@luxsim/project-io";
import {
  formatCalcCompleteStatus,
  formatCalcEmptyError,
  planCalcRooms,
  type CalcRoomSkip,
  type CalcScope,
  type CalcViewQuery,
} from "@/lib/editor-calc-rooms";
import {
  formatMissingPhotometryStatus,
  missingPhotometryLuminaireIds,
  runPostPlaceCalcForRooms,
} from "@/lib/post-place-calc";
import {
  clearOutdoorResultsForStoreys,
  clearRoadResultsForStoreys,
  clearEscapeRouteResultsForStoreys,
  clearAntiPanicAreaResultsForStoreys,
  clearObtrusiveObserverResultsForStoreys,
  clearSportsResultsForStoreys,
  type WriteInstancesCalcDeps,
} from "@/lib/write-instances";
import { runSolverClient } from "@/lib/run-solver";

export type OfficialCalcSkip = CalcRoomSkip & {
  reason: "no-fixtures" | "missing-photometry";
  missingLuminaireIds?: string[];
};

export type OfficialClientCalcResult = {
  ok: boolean;
  /** False only when planning failed before any photometry or solver work. */
  started: boolean;
  status: string;
  results: ResultsV2;
  calculatedRoomIds: string[];
  skippedEmpty: OfficialCalcSkip[];
  skippedMissing: OfficialCalcSkip[];
  missingLuminaireIds: string[];
};

function roomName(scene: ProjectSceneV2, roomId: string): string {
  return scene.rooms.find((r) => r.id === roomId)?.name ?? roomId;
}

function roomHasFixtures(scene: ProjectSceneV2, roomId: string): boolean {
  return scene.instances.some((i) => i.roomId === roomId);
}

/**
 * Split planned rooms into those whose luminaires all have photometry,
 * daylight-only rooms (no fixtures), and those that cannot be calculated
 * because a source IES/LDT is missing. Does not invent or substitute photometry.
 */
export async function partitionRoomsByPhotometry(
  scene: ProjectSceneV2,
  roomIds: string[],
  ensurePhotometry: WriteInstancesCalcDeps["ensurePhotometry"]
): Promise<{ readyRoomIds: string[]; skippedMissing: OfficialCalcSkip[] }> {
  const readyRoomIds: string[] = [];
  const skippedMissing: OfficialCalcSkip[] = [];
  for (const roomId of roomIds) {
    if (!roomHasFixtures(scene, roomId)) {
      // Daylight-only room planned by planCalcRooms — no photometry needed.
      readyRoomIds.push(roomId);
      continue;
    }
    const missingLuminaireIds = await missingPhotometryLuminaireIds(
      scene,
      [roomId],
      ensurePhotometry
    );
    if (missingLuminaireIds.length) {
      skippedMissing.push({
        id: roomId,
        name: roomName(scene, roomId),
        reason: "missing-photometry",
        missingLuminaireIds,
      });
    } else {
      readyRoomIds.push(roomId);
    }
  }
  return { readyRoomIds, skippedMissing };
}

function outdoorStoreyIdsForScope(
  scene: ProjectSceneV2,
  scope: CalcScope,
  viewQuery?: CalcViewQuery | null
): string[] {
  const areas = officialOutdoorAreasOf(scene);
  if (!areas.length) return [];
  if (scope === "all") {
    return [...new Set(areas.map((a) => a.storeyId))];
  }
  if (scope === "storey" || scope === "room") {
    // Calc room also refreshes outdoor on the active storey when rooms calc;
    // outdoor-only fallback uses the active storey.
    return areas.some((a) => a.storeyId === scene.ui.activeStoreyId)
      ? [scene.ui.activeStoreyId]
      : [];
  }
  if (scope === "view") {
    // View scope: outdoor on the active storey (Top view is storey-scoped).
    return areas.some((a) => a.storeyId === scene.ui.activeStoreyId)
      ? [scene.ui.activeStoreyId]
      : [];
  }
  return [];
}

async function runOutdoorAreasForStoreys(
  scene: ProjectSceneV2,
  results: ResultsV2,
  storeyIds: string[],
  deps: WriteInstancesCalcDeps
): Promise<{ results: ResultsV2; calculated: boolean; missingLuminaireIds: string[] }> {
  if (!storeyIds.length) {
    return { results, calculated: false, missingLuminaireIds: [] };
  }
  const runSolver = deps.runSolver ?? runSolverClient;
  let next = clearOutdoorResultsForStoreys(results, storeyIds);
  const outdoorMap = { ...(next.outdoorAreasByStoreyId ?? {}) };
  const missing = new Set<string>();
  let calculated = false;

  for (const storeyId of storeyIds) {
    const areas = officialOutdoorAreasOf(scene).filter((a) => a.storeyId === storeyId);
    if (!areas.length) {
      delete outdoorMap[storeyId];
      continue;
    }
    const instances = outdoorAreaStoreyInstances(scene.instances, storeyId);
    if (!instances.length) {
      delete outdoorMap[storeyId];
      continue;
    }
    const watts: Record<string, number | null | undefined> = {};
    const photo: Record<string, PhotometricData> = {};
    for (const inst of instances) {
      const p = await deps.ensurePhotometry(inst.luminaireId);
      if (!p) missing.add(inst.luminaireId);
      else {
        photo[inst.luminaireId] = p;
        watts[inst.luminaireId] = deps.getWatts(inst.luminaireId);
      }
    }
    // Skip storey if every luminaire lacks photometry
    if (!Object.keys(photo).length) {
      delete outdoorMap[storeyId];
      continue;
    }
    try {
      const outdoor = await calculateSceneStoreyOutdoorAreas(
        scene,
        storeyId,
        instances,
        photo,
        watts,
        runSolver
      );
      if (outdoor.length) {
        outdoorMap[storeyId] = outdoor;
        calculated = true;
      } else {
        delete outdoorMap[storeyId];
      }
    } catch {
      delete outdoorMap[storeyId];
    }
  }

  next = {
    ...next,
    ...(Object.keys(outdoorMap).length ? { outdoorAreasByStoreyId: outdoorMap } : {}),
  };
  if (!Object.keys(outdoorMap).length && next.outdoorAreasByStoreyId) {
    const { outdoorAreasByStoreyId: _drop, ...rest } = next;
    next = rest as ResultsV2;
  }
  return { results: next, calculated, missingLuminaireIds: [...missing] };
}

function roadStoreyIdsForScope(
  scene: ProjectSceneV2,
  scope: CalcScope,
  viewQuery?: CalcViewQuery | null
): string[] {
  const roads = officialRoadsOf(scene);
  if (!roads.length) return [];
  if (scope === "all") {
    return [...new Set(roads.map((r) => r.storeyId))];
  }
  if (scope === "storey" || scope === "room" || scope === "view") {
    return roads.some((r) => r.storeyId === scene.ui.activeStoreyId)
      ? [scene.ui.activeStoreyId]
      : [];
  }
  return [];
}

async function runRoadsForStoreys(
  scene: ProjectSceneV2,
  results: ResultsV2,
  storeyIds: string[],
  deps: WriteInstancesCalcDeps
): Promise<{ results: ResultsV2; calculated: boolean; missingLuminaireIds: string[] }> {
  if (!storeyIds.length) {
    return { results, calculated: false, missingLuminaireIds: [] };
  }
  const runSolver = deps.runSolver ?? runSolverClient;
  let next = clearRoadResultsForStoreys(results, storeyIds);
  const roadMap = { ...(next.roadsByStoreyId ?? {}) };
  const missing = new Set<string>();
  let calculated = false;

  for (const storeyId of storeyIds) {
    const roads = officialRoadsOf(scene).filter((r) => r.storeyId === storeyId);
    if (!roads.length) {
      delete roadMap[storeyId];
      continue;
    }
    const instances = roadStoreyInstances(scene.instances, storeyId);
    if (!instances.length) {
      delete roadMap[storeyId];
      continue;
    }
    const watts: Record<string, number | null | undefined> = {};
    const photo: Record<string, PhotometricData> = {};
    for (const inst of instances) {
      const p = await deps.ensurePhotometry(inst.luminaireId);
      if (!p) missing.add(inst.luminaireId);
      else {
        photo[inst.luminaireId] = p;
        watts[inst.luminaireId] = deps.getWatts(inst.luminaireId);
      }
    }
    if (!Object.keys(photo).length) {
      delete roadMap[storeyId];
      continue;
    }
    try {
      const roadResults = await calculateSceneStoreyRoads(
        scene,
        storeyId,
        instances,
        photo,
        watts,
        runSolver
      );
      if (roadResults.length) {
        roadMap[storeyId] = roadResults;
        calculated = true;
      } else {
        delete roadMap[storeyId];
      }
    } catch {
      delete roadMap[storeyId];
    }
  }

  next = {
    ...next,
    ...(Object.keys(roadMap).length ? { roadsByStoreyId: roadMap } : {}),
  };
  if (!Object.keys(roadMap).length && next.roadsByStoreyId) {
    const { roadsByStoreyId: _drop, ...rest } = next;
    next = rest as ResultsV2;
  }
  return { results: next, calculated, missingLuminaireIds: [...missing] };
}



function escapeRouteStoreyIdsForScope(
  scene: ProjectSceneV2,
  scope: CalcScope,
  viewQuery?: CalcViewQuery | null
): string[] {
  const routes = officialEscapeRoutesOf(scene);
  if (!routes.length) return [];
  if (scope === "all") {
    return [...new Set(routes.map((r) => r.storeyId))];
  }
  if (scope === "storey" || scope === "room" || scope === "view") {
    return routes.some((r) => r.storeyId === scene.ui.activeStoreyId)
      ? [scene.ui.activeStoreyId]
      : [];
  }
  return [];
}

async function runEscapeRoutesForStoreys(
  scene: ProjectSceneV2,
  results: ResultsV2,
  storeyIds: string[],
  deps: WriteInstancesCalcDeps
): Promise<{
  results: ResultsV2;
  calculated: boolean;
  missingLuminaireIds: string[];
  noEmergencyFixtures: boolean;
}> {
  if (!storeyIds.length) {
    return { results, calculated: false, missingLuminaireIds: [], noEmergencyFixtures: false };
  }
  let next = clearEscapeRouteResultsForStoreys(results, storeyIds);
  const escMap = { ...(next.escapeRoutesByStoreyId ?? {}) };
  const missing = new Set<string>();
  let calculated = false;
  let noEmergencyFixtures = false;

  for (const storeyId of storeyIds) {
    const routes = officialEscapeRoutesOf(scene).filter((r) => r.storeyId === storeyId);
    if (!routes.length) {
      delete escMap[storeyId];
      continue;
    }
    const emergency = emergencyStoreyInstances(scene.instances, storeyId);
    const watts: Record<string, number | null | undefined> = {};
    const photo: Record<string, PhotometricData> = {};
    for (const inst of emergency) {
      const p = await deps.ensurePhotometry(inst.luminaireId);
      if (!p) missing.add(inst.luminaireId);
      else {
        photo[inst.luminaireId] = p;
        watts[inst.luminaireId] = deps.getWatts(inst.luminaireId);
      }
    }
    if (!emergency.length || !Object.keys(photo).length) {
      noEmergencyFixtures = true;
    }
    try {
      const esc = await calculateSceneStoreyEscapeRoutes(
        scene,
        storeyId,
        scene.instances,
        photo,
        watts
      );
      if (esc.noEmergencyFixtures) noEmergencyFixtures = true;
      if (esc.results.length) {
        escMap[storeyId] = esc.results;
        calculated = true;
      } else {
        delete escMap[storeyId];
      }
    } catch {
      delete escMap[storeyId];
    }
  }

  next = {
    ...next,
    ...(Object.keys(escMap).length ? { escapeRoutesByStoreyId: escMap } : {}),
  };
  if (!Object.keys(escMap).length && next.escapeRoutesByStoreyId) {
    const { escapeRoutesByStoreyId: _drop, ...rest } = next;
    next = rest as ResultsV2;
  }
  return {
    results: next,
    calculated,
    missingLuminaireIds: [...missing],
    noEmergencyFixtures,
  };
}


function antiPanicStoreyIdsForScope(
  scene: ProjectSceneV2,
  scope: CalcScope,
  viewQuery?: CalcViewQuery | null
): string[] {
  const areas = officialAntiPanicAreasOf(scene);
  if (!areas.length) return [];
  if (scope === "all") {
    return [...new Set(areas.map((a) => a.storeyId))];
  }
  if (scope === "storey" || scope === "room" || scope === "view") {
    return areas.some((a) => a.storeyId === scene.ui.activeStoreyId)
      ? [scene.ui.activeStoreyId]
      : [];
  }
  return [];
}

async function runAntiPanicAreasForStoreys(
  scene: ProjectSceneV2,
  results: ResultsV2,
  storeyIds: string[],
  deps: WriteInstancesCalcDeps
): Promise<{
  results: ResultsV2;
  calculated: boolean;
  missingLuminaireIds: string[];
  noEmergencyFixtures: boolean;
}> {
  if (!storeyIds.length) {
    return { results, calculated: false, missingLuminaireIds: [], noEmergencyFixtures: false };
  }
  let next = clearAntiPanicAreaResultsForStoreys(results, storeyIds);
  const antiMap = { ...(next.antiPanicAreasByStoreyId ?? {}) };
  const missing = new Set<string>();
  let calculated = false;
  let noEmergencyFixtures = false;

  for (const storeyId of storeyIds) {
    const areas = officialAntiPanicAreasOf(scene).filter((a) => a.storeyId === storeyId);
    if (!areas.length) {
      delete antiMap[storeyId];
      continue;
    }
    const emergency = emergencyStoreyInstances(scene.instances, storeyId);
    const watts: Record<string, number | null | undefined> = {};
    const photo: Record<string, PhotometricData> = {};
    for (const inst of emergency) {
      const phot = await deps.ensurePhotometry(inst.luminaireId);
      if (!phot) missing.add(inst.luminaireId);
      else {
        photo[inst.luminaireId] = phot;
        watts[inst.luminaireId] = deps.getWatts(inst.luminaireId);
      }
    }
    if (!emergency.length || !Object.keys(photo).length) {
      noEmergencyFixtures = true;
    }
    try {
      const anti = await calculateSceneStoreyAntiPanicAreas(
        scene,
        storeyId,
        scene.instances,
        photo,
        watts
      );
      if (anti.noEmergencyFixtures) noEmergencyFixtures = true;
      if (anti.results.length) {
        antiMap[storeyId] = anti.results;
        calculated = true;
      } else {
        delete antiMap[storeyId];
      }
    } catch {
      delete antiMap[storeyId];
    }
  }

  next = {
    ...next,
    ...(Object.keys(antiMap).length ? { antiPanicAreasByStoreyId: antiMap } : {}),
  };
  if (!Object.keys(antiMap).length && next.antiPanicAreasByStoreyId) {
    const { antiPanicAreasByStoreyId: _drop, ...rest } = next;
    next = rest as ResultsV2;
  }
  return {
    results: next,
    calculated,
    missingLuminaireIds: [...missing],
    noEmergencyFixtures,
  };
}

function obtrusiveStoreyIdsForScope(
  scene: ProjectSceneV2,
  scope: CalcScope,
  viewQuery?: CalcViewQuery | null
): string[] {
  const observers = officialObtrusiveObserversOf(scene);
  if (!observers.length) return [];
  if (scope === "all") {
    return [...new Set(observers.map((o) => o.storeyId))];
  }
  if (scope === "storey" || scope === "room" || scope === "view") {
    return observers.some((o) => o.storeyId === scene.ui.activeStoreyId)
      ? [scene.ui.activeStoreyId]
      : [];
  }
  return [];
}

async function runObtrusiveObserversForStoreys(
  scene: ProjectSceneV2,
  results: ResultsV2,
  storeyIds: string[],
  deps: WriteInstancesCalcDeps
): Promise<{
  results: ResultsV2;
  calculated: boolean;
  missingLuminaireIds: string[];
}> {
  if (!storeyIds.length) {
    return { results, calculated: false, missingLuminaireIds: [] };
  }
  let next = clearObtrusiveObserverResultsForStoreys(results, storeyIds);
  const map = { ...(next.obtrusiveObserversByStoreyId ?? {}) };
  const missing = new Set<string>();
  let calculated = false;

  for (const storeyId of storeyIds) {
    const observers = officialObtrusiveObserversOf(scene).filter((o) => o.storeyId === storeyId);
    if (!observers.length) {
      delete map[storeyId];
      continue;
    }
    const instances = scene.instances.filter((i) => i.storeyId === storeyId);
    const watts: Record<string, number | null | undefined> = {};
    const photo: Record<string, PhotometricData> = {};
    for (const inst of instances) {
      const phot = await deps.ensurePhotometry(inst.luminaireId);
      if (!phot) missing.add(inst.luminaireId);
      else {
        photo[inst.luminaireId] = phot;
        watts[inst.luminaireId] = deps.getWatts(inst.luminaireId);
      }
    }
    try {
      const obs = await calculateSceneStoreyObtrusiveObservers(
        scene,
        storeyId,
        scene.instances,
        photo,
        watts
      );
      if (obs.results.length) {
        map[storeyId] = obs.results;
        calculated = true;
      } else {
        delete map[storeyId];
      }
    } catch {
      delete map[storeyId];
    }
  }

  next = {
    ...next,
    ...(Object.keys(map).length ? { obtrusiveObserversByStoreyId: map } : {}),
  };
  if (!Object.keys(map).length && next.obtrusiveObserversByStoreyId) {
    const { obtrusiveObserversByStoreyId: _drop, ...rest } = next;
    next = rest as ResultsV2;
  }
  return { results: next, calculated, missingLuminaireIds: [...missing] };
}


function sportsStoreyIdsForScope(
  scene: ProjectSceneV2,
  scope: CalcScope
): string[] {
  const areas = officialSportsAreasOf(scene);
  if (!areas.length) return [];
  if (scope === "all") return [...new Set(areas.map((a) => a.storeyId))];
  return areas.some((a) => a.storeyId === scene.ui.activeStoreyId)
    ? [scene.ui.activeStoreyId]
    : [];
}

async function runSportsAreasForStoreys(
  scene: ProjectSceneV2,
  results: ResultsV2,
  storeyIds: string[],
  deps: WriteInstancesCalcDeps
): Promise<{ results: ResultsV2; calculated: boolean; missingLuminaireIds: string[] }> {
  if (!storeyIds.length) return { results, calculated: false, missingLuminaireIds: [] };
  const runSolver = deps.runSolver ?? runSolverClient;
  let next = clearSportsResultsForStoreys(results, storeyIds);
  const map = { ...(next.sportsAreasByStoreyId ?? {}) };
  const missing = new Set<string>();
  let calculated = false;
  for (const storeyId of storeyIds) {
    const areas = officialSportsAreasOf(scene).filter((a) => a.storeyId === storeyId);
    if (!areas.length) {
      delete map[storeyId];
      continue;
    }
    const instances = scene.instances.filter((i) => i.storeyId === storeyId);
    const watts: Record<string, number | null | undefined> = {};
    const photo: Record<string, PhotometricData> = {};
    for (const inst of instances) {
      const p = await deps.ensurePhotometry(inst.luminaireId);
      if (!p) missing.add(inst.luminaireId);
      else {
        photo[inst.luminaireId] = p;
        watts[inst.luminaireId] = deps.getWatts(inst.luminaireId);
      }
    }
    try {
      const sports = await calculateSceneStoreySportsAreas(scene, storeyId, photo, watts, runSolver);
      if (sports.length) {
        map[storeyId] = sports;
        calculated = true;
      } else {
        delete map[storeyId];
      }
    } catch {
      delete map[storeyId];
    }
  }
  next = {
    ...next,
    ...(Object.keys(map).length ? { sportsAreasByStoreyId: map } : {}),
  };
  if (!Object.keys(map).length && next.sportsAreasByStoreyId) {
    const { sportsAreasByStoreyId: _drop, ...rest } = next;
    next = rest as ResultsV2;
  }
  return { results: next, calculated, missingLuminaireIds: [...missing] };
}

/**
 * Official Calc room / Calc storey / Calc all / Calc current view path. Calc storey,
 * Calc all, and Calc current view skip rooms that lack photometry the same way they
 * skip empty rooms: explain in the status and still write results for rooms that can
 * be calculated. A direct Calc room request still fails clearly when that room itself
 * lacks photometry (unless it is daylight-only with official windows or skylights). The scene
 * (fixtures) is never mutated. Calc storey only plans rooms on
 * `scene.ui.activeStoreyId`; Calc current view only plans rooms that intersect the
 * supplied view query. Existing results outside the planned set are kept.
 
 * Outdoor areas and roads on touched storeys are calculated with direct illuminance only.
 */
export async function runOfficialClientCalc(
  scene: ProjectSceneV2,
  results: ResultsV2,
  scope: CalcScope,
  deps: WriteInstancesCalcDeps,
  options?: {
    luminaireNames?: Record<string, string>;
    bilingual?: boolean;
    viewQuery?: CalcViewQuery | null;
  }
): Promise<OfficialClientCalcResult> {
  const plan = planCalcRooms(scene, scope, options?.viewQuery);
  const skippedEmpty: OfficialCalcSkip[] = plan.skippedEmpty.map((s) => ({
    ...s,
    reason: "no-fixtures",
  }));

  if (!plan.ok) {
    const outdoorStoreyIds = outdoorStoreyIdsForScope(scene, scope, options?.viewQuery);
    const obtrusiveStoreyIds = obtrusiveStoreyIdsForScope(scene, scope, options?.viewQuery);
    const roadStoreyIds = roadStoreyIdsForScope(scene, scope, options?.viewQuery);
    const escapeStoreyIds = escapeRouteStoreyIdsForScope(scene, scope, options?.viewQuery);
    const antiPanicStoreyIds = antiPanicStoreyIdsForScope(scene, scope, options?.viewQuery);
    const sportsStoreyIds = sportsStoreyIdsForScope(scene, scope);
    let nextResults = results;
    const missingIds: string[] = [];
    let calculatedOutdoor = false;
    let calculatedObtrusive = false;
    let calculatedSports = false;
    let calculatedRoad = false;
    let calculatedEscape = false;
    let calculatedAntiPanic = false;
    let noEmergencyFixtures = false;
    if (outdoorStoreyIds.length && scope !== "room") {
      const outdoor = await runOutdoorAreasForStoreys(scene, nextResults, outdoorStoreyIds, deps);
      nextResults = outdoor.results;
      calculatedOutdoor = outdoor.calculated;
      missingIds.push(...outdoor.missingLuminaireIds);
    }
    if (obtrusiveStoreyIds.length && scope !== "room") {
      const obs = await runObtrusiveObserversForStoreys(scene, nextResults, obtrusiveStoreyIds, deps);
      nextResults = obs.results;
      calculatedObtrusive = obs.calculated;
      missingIds.push(...obs.missingLuminaireIds);
    }
    if (roadStoreyIds.length && scope !== "room") {
      const roads = await runRoadsForStoreys(scene, nextResults, roadStoreyIds, deps);
      nextResults = roads.results;
      calculatedRoad = roads.calculated;
      missingIds.push(...roads.missingLuminaireIds);
    }
    if (escapeStoreyIds.length && scope !== "room") {
      const esc = await runEscapeRoutesForStoreys(scene, nextResults, escapeStoreyIds, deps);
      nextResults = esc.results;
      calculatedEscape = esc.calculated;
      noEmergencyFixtures = esc.noEmergencyFixtures;
      missingIds.push(...esc.missingLuminaireIds);
    }
    if (antiPanicStoreyIds.length && scope !== "room") {
      const anti = await runAntiPanicAreasForStoreys(scene, nextResults, antiPanicStoreyIds, deps);
      nextResults = anti.results;
      calculatedAntiPanic = anti.calculated;
      if (anti.noEmergencyFixtures) noEmergencyFixtures = true;
      missingIds.push(...anti.missingLuminaireIds);
    }
    if (sportsStoreyIds.length && scope !== "room") {
      const sports = await runSportsAreasForStoreys(scene, nextResults, sportsStoreyIds, deps);
      nextResults = sports.results;
      calculatedSports = sports.calculated;
      missingIds.push(...sports.missingLuminaireIds);
    }
    if (calculatedSports && !(calculatedOutdoor || calculatedRoad || calculatedEscape || calculatedAntiPanic || calculatedObtrusive)) {
      return {
        ok: true,
        started: true,
        status: "Sports areas calculated (design assist, not a certified sports standard). / 已計算運動場區（設計輔助，非認證運動場標準）。",
        results: nextResults,
        calculatedRoomIds: [],
        skippedEmpty,
        skippedMissing: [],
        missingLuminaireIds: [...new Set(missingIds)],
      };
    }
    if (calculatedOutdoor || calculatedRoad || calculatedEscape || calculatedAntiPanic || calculatedObtrusive || calculatedSports) {
      let status =
        calculatedOutdoor && calculatedRoad
          ? "Outdoor areas and roads calculated. / 已計算室外區域與道路。"
          : calculatedRoad
            ? "Roads calculated. / 已計算道路。"
            : calculatedOutdoor
              ? "Outdoor areas calculated. / 已計算室外區域。"
              : "Escape routes calculated. / 已計算逃生路線。";
      if (calculatedEscape && (calculatedOutdoor || calculatedRoad)) {
        status = status.replace(" calculated.", " and escape routes calculated.").replace("已計算", "已計算，並已計算逃生路線／");
        // keep bilingual simple:
        status =
          "Outdoor/road and escape routes calculated. / 已計算室外／道路與逃生路線。";
      } else if (calculatedEscape && !calculatedOutdoor && !calculatedRoad && !calculatedAntiPanic) {
        status = "Escape routes calculated. / 已計算逃生路線。";
      } else if (calculatedAntiPanic && !calculatedOutdoor && !calculatedRoad && !calculatedEscape) {
        status = "Anti-panic areas calculated. / 已計算防恐慌區域。";
      } else if (calculatedEscape || calculatedAntiPanic) {
        status = "Emergency objects calculated. / 已計算緊急物件。";
      }
      if (calculatedObtrusive && !calculatedOutdoor && !calculatedRoad && !calculatedEscape && !calculatedAntiPanic) {
        status = "Obtrusive-light observers calculated. / 已計算溢光觀測點。";
      } else if (calculatedObtrusive && (calculatedOutdoor || calculatedRoad || calculatedEscape || calculatedAntiPanic)) {
        status = "Outdoor/emergency and obtrusive observers calculated. / 已計算室外／緊急與溢光觀測點。";
      }
      if (noEmergencyFixtures) {
        status = EMERGENCY_NO_FIXTURES_STATUS;
      }
      return {
        ok: true,
        started: true,
        status,
        results: nextResults,
        calculatedRoomIds: [],
        skippedEmpty,
        skippedMissing: [],
        missingLuminaireIds: [...new Set(missingIds)],
      };
    }
    if (missingIds.length) {
      return {
        ok: false,
        started: true,
        status: formatMissingPhotometryStatus(missingIds, options?.luminaireNames),
        results,
        calculatedRoomIds: [],
        skippedEmpty,
        skippedMissing: [],
        missingLuminaireIds: [...new Set(missingIds)],
      };
    }
    return {
      ok: false,
      started: false,
      status: formatCalcEmptyError(plan),
      results,
      calculatedRoomIds: [],
      skippedEmpty,
      skippedMissing: [],
      missingLuminaireIds: [],
    };
  }

  const { readyRoomIds, skippedMissing } = await partitionRoomsByPhotometry(
    scene,
    plan.roomIds,
    deps.ensurePhotometry
  );

  // Calc room: a single-room request with missing photometry lands here with
  // no ready rooms and fails clearly. Calc storey / Calc all / Calc current view
  // skip missing photometry rooms like empty rooms when others remain.
  if (!readyRoomIds.length) {
    const missingLuminaireIds = [
      ...new Set(skippedMissing.flatMap((s) => s.missingLuminaireIds ?? [])),
    ];
    return {
      ok: false,
      started: true,
      status: formatMissingPhotometryStatus(missingLuminaireIds, options?.luminaireNames),
      results,
      calculatedRoomIds: [],
      skippedEmpty,
      skippedMissing,
      missingLuminaireIds,
    };
  }

  const calc = await runPostPlaceCalcForRooms(scene, results, readyRoomIds, deps, {
    luminaireNames: options?.luminaireNames,
  });

  if (calc.calcFailed) {
    return {
      ok: false,
      started: true,
      status: calc.errorMessage ?? "Calculation failed / 計算失敗",
      results,
      calculatedRoomIds: [],
      skippedEmpty,
      skippedMissing,
      missingLuminaireIds: calc.missingLuminaireIds,
    };
  }

  const daylightNote =
    officialDaylightIncluded(scene) && !projectHasOfficialDaylightSources(scene)
      ? DAYLIGHT_NO_WINDOWS_STATUS
      : null;

  let nextResults = calc.results;
  const outdoorStoreyIds = outdoorStoreyIdsForScope(scene, scope, options?.viewQuery);
  const roadStoreyIds = roadStoreyIdsForScope(scene, scope, options?.viewQuery);
  // Room path already refreshes outdoor/roads for storeys of calculated rooms; cover outdoor/road-only storeys too.
  const roomStoreyIds = new Set(
    scene.rooms.filter((r) => readyRoomIds.includes(r.id)).map((r) => r.storeyId)
  );
  const extraOutdoor = outdoorStoreyIds.filter((id) => !roomStoreyIds.has(id));
  if (extraOutdoor.length) {
    const outdoor = await runOutdoorAreasForStoreys(scene, nextResults, extraOutdoor, deps);
    nextResults = outdoor.results;
  }
  const extraRoads = roadStoreyIds.filter((id) => !roomStoreyIds.has(id));
  if (extraRoads.length) {
    const roads = await runRoadsForStoreys(scene, nextResults, extraRoads, deps);
    nextResults = roads.results;
  }
  const escapeStoreyIds = escapeRouteStoreyIdsForScope(scene, scope, options?.viewQuery);
  const extraEscape = escapeStoreyIds.filter((id) => !roomStoreyIds.has(id));
  // Room path already refreshes escape routes for storeys of calculated rooms via write-instances;
  // cover escape-only storeys too. Always refresh escape on room storeys already done in write-instances.
  let escapeNote: string | null = null;
  if (extraEscape.length) {
    const esc = await runEscapeRoutesForStoreys(scene, nextResults, extraEscape, deps);
    nextResults = esc.results;
    if (esc.noEmergencyFixtures) escapeNote = EMERGENCY_NO_FIXTURES_STATUS;
  } else if (escapeStoreyIds.length) {
    // Re-run escape on room storeys in case write-instances path did not (room-only empty)?
    // write-instances already handles storeys of calculated rooms; check no-emergency for status.
    const check = await runEscapeRoutesForStoreys(scene, nextResults, escapeStoreyIds, deps);
    nextResults = check.results;
    if (check.noEmergencyFixtures) escapeNote = EMERGENCY_NO_FIXTURES_STATUS;
  }

  const antiPanicStoreyIdsDone = antiPanicStoreyIdsForScope(scene, scope, options?.viewQuery);
  const extraAntiPanic = antiPanicStoreyIdsDone.filter((id) => !roomStoreyIds.has(id));
  if (extraAntiPanic.length) {
    const anti = await runAntiPanicAreasForStoreys(scene, nextResults, extraAntiPanic, deps);
    nextResults = anti.results;
    if (anti.noEmergencyFixtures) escapeNote = EMERGENCY_NO_FIXTURES_STATUS;
  } else if (antiPanicStoreyIdsDone.length) {
    const checkAnti = await runAntiPanicAreasForStoreys(scene, nextResults, antiPanicStoreyIdsDone, deps);
    nextResults = checkAnti.results;
    if (checkAnti.noEmergencyFixtures) escapeNote = EMERGENCY_NO_FIXTURES_STATUS;
  }

  const obtrusiveStoreyIdsDone = obtrusiveStoreyIdsForScope(scene, scope, options?.viewQuery);
  const extraObtrusive = obtrusiveStoreyIdsDone.filter((id) => !roomStoreyIds.has(id));
  if (extraObtrusive.length) {
    const obs = await runObtrusiveObserversForStoreys(scene, nextResults, extraObtrusive, deps);
    nextResults = obs.results;
  } else if (obtrusiveStoreyIdsDone.length) {
    const checkObs = await runObtrusiveObserversForStoreys(scene, nextResults, obtrusiveStoreyIdsDone, deps);
    nextResults = checkObs.results;
  }

  {
    const sportsIds = sportsStoreyIdsForScope(scene, scope);
    if (sportsIds.length) {
      const sports = await runSportsAreasForStoreys(scene, nextResults, sportsIds, deps);
      nextResults = sports.results;
    }
  }

  return {
    ok: true,
    started: true,
    status: escapeNote
      ? escapeNote
      : formatCalcCompleteStatus(
      plan.skippedEmpty,
      options?.bilingual ?? true,
      skippedMissing,
      daylightNote
    ),
    results: nextResults,
    calculatedRoomIds: readyRoomIds,
    skippedEmpty,
    skippedMissing,
    missingLuminaireIds: skippedMissing.flatMap((s) => s.missingLuminaireIds ?? []),
  };
}
