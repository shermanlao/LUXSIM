import type { ProjectSceneV2, ResultsV2 } from "@luxsim/project-io";
import type { PhotometricData } from "@luxsim/photometry";
import {
  DAYLIGHT_NO_WINDOWS_STATUS,
  calculateSceneStoreyOutdoorAreas,
  officialDaylightIncluded,
  officialOutdoorAreasOf,
  outdoorAreaStoreyInstances,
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


/**
 * Official Calc room / Calc storey / Calc all / Calc current view path. Calc storey,
 * Calc all, and Calc current view skip rooms that lack photometry the same way they
 * skip empty rooms: explain in the status and still write results for rooms that can
 * be calculated. A direct Calc room request still fails clearly when that room itself
 * lacks photometry (unless it is daylight-only with official windows or skylights). The scene
 * (fixtures) is never mutated. Calc storey only plans rooms on
 * `scene.ui.activeStoreyId`; Calc current view only plans rooms that intersect the
 * supplied view query. Existing results outside the planned set are kept.
 
 * Outdoor areas on touched storeys are calculated with direct illuminance only.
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
    if (outdoorStoreyIds.length && scope !== "room") {
      const outdoor = await runOutdoorAreasForStoreys(scene, results, outdoorStoreyIds, deps);
      if (outdoor.calculated) {
        return {
          ok: true,
          started: true,
          status: "Outdoor areas calculated. / 已計算室外區域。",
          results: outdoor.results,
          calculatedRoomIds: [],
          skippedEmpty,
          skippedMissing: [],
          missingLuminaireIds: outdoor.missingLuminaireIds,
        };
      }
      if (outdoor.missingLuminaireIds.length) {
        return {
          ok: false,
          started: true,
          status: formatMissingPhotometryStatus(
            outdoor.missingLuminaireIds,
            options?.luminaireNames
          ),
          results,
          calculatedRoomIds: [],
          skippedEmpty,
          skippedMissing: [],
          missingLuminaireIds: outdoor.missingLuminaireIds,
        };
      }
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
  // Room path already refreshes outdoor for storeys of calculated rooms; cover outdoor-only storeys too.
  const roomStoreyIds = new Set(
    scene.rooms.filter((r) => readyRoomIds.includes(r.id)).map((r) => r.storeyId)
  );
  const extraOutdoor = outdoorStoreyIds.filter((id) => !roomStoreyIds.has(id));
  if (extraOutdoor.length) {
    const outdoor = await runOutdoorAreasForStoreys(scene, nextResults, extraOutdoor, deps);
    nextResults = outdoor.results;
  }

  return {
    ok: true,
    started: true,
    status: formatCalcCompleteStatus(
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
