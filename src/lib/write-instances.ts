import type { PhotometricData } from "@luxsim/photometry";
import {
  calculateOfficialRoomDaylight,
  calculateRoomWalls,
  calculateRoomCeiling,
  calculateSceneRoomTaskAreas,
  calculateSceneRoomCalcSurfaces,
  calculateSceneRoomVerticalCalcSurfaces,
  calculateSceneRoomTiltedCalcSurfaces,
  clipResultsToPolygon,
  combineElectricAndDaylight,
  officialEnergyOf,
  officialDaylightIncluded,
  roomToCalcOptions,
  type FixtureInstance,
  type ProjectSceneV2,
  type ResultsV2,
  type RoomV2,
} from "@luxsim/project-io";
import type { CalcResults } from "@luxsim/solver";
import { runSolverClient } from "@/lib/run-solver";
import { runPostPlaceCalcForRooms } from "@/lib/post-place-calc";
import { prefixedId } from "@/lib/random-id";
import { normalizeRotationDeg } from "@/lib/fixture-rotation";

export type FixtureInstanceDraft = {
  instanceId?: string;
  luminaireId: string;
  storeyId: string;
  roomId: string;
  name: string;
  position: { x: number; y: number; z: number };
  rotationDeg: number;
  rcpProposalId?: string;
  planCodeId?: string;
};

export type WriteInstancesOptions = {
  replaceRoomInstances?: boolean;
  runCalc?: boolean;
  calcScope: "room" | "all";
};

export type WriteInstancesCalcDeps = {
  ensurePhotometry: (luminaireId: string) => Promise<PhotometricData | null>;
  getWatts: (luminaireId: string) => number | null | undefined;
  runSolver?: typeof runSolverClient;
};

export function newInstanceId(prefix = "inst"): string {
  return prefixedId(prefix);
}

export function clearResultsForRooms(
  results: ResultsV2,
  roomIds: string[]
): ResultsV2 {
  if (!roomIds.length) return results;
  const nextByRoom = { ...results.byRoomId };
  for (const id of roomIds) {
    delete nextByRoom[id];
  }
  const next: ResultsV2 = { version: 2, byRoomId: nextByRoom };
  if (results.wallsByRoomId) {
    const nextWalls = { ...results.wallsByRoomId };
    for (const id of roomIds) {
      delete nextWalls[id];
    }
    next.wallsByRoomId = nextWalls;
  }
  if (results.taskAreasByRoomId) {
    const nextTasks = { ...results.taskAreasByRoomId };
    for (const id of roomIds) {
      delete nextTasks[id];
    }
    next.taskAreasByRoomId = nextTasks;
  }
  if (results.calcSurfacesByRoomId) {
    const nextSurfaces = { ...results.calcSurfacesByRoomId };
    for (const id of roomIds) {
      delete nextSurfaces[id];
    }
    next.calcSurfacesByRoomId = nextSurfaces;
  }
  if (results.verticalCalcSurfacesByRoomId) {
    const nextVertical = { ...results.verticalCalcSurfacesByRoomId };
    for (const id of roomIds) {
      delete nextVertical[id];
    }
    next.verticalCalcSurfacesByRoomId = nextVertical;
  }
  if (results.tiltedCalcSurfacesByRoomId) {
    const nextTilted = { ...results.tiltedCalcSurfacesByRoomId };
    for (const id of roomIds) {
      delete nextTilted[id];
    }
    next.tiltedCalcSurfacesByRoomId = nextTilted;
  }
  if (results.ceilingsByRoomId) {
    const nextCeilings = { ...results.ceilingsByRoomId };
    for (const id of roomIds) {
      delete nextCeilings[id];
    }
    next.ceilingsByRoomId = nextCeilings;
  }
  if (results.daylightByRoomId) {
    const nextDaylight = { ...results.daylightByRoomId };
    for (const id of roomIds) {
      delete nextDaylight[id];
    }
    next.daylightByRoomId = nextDaylight;
  }
  if (results.combinedByRoomId) {
    const nextCombined = { ...results.combinedByRoomId };
    for (const id of roomIds) {
      delete nextCombined[id];
    }
    next.combinedByRoomId = nextCombined;
  }
  return next;
}

export function mergeInstanceDrafts(
  scene: ProjectSceneV2,
  drafts: FixtureInstanceDraft[],
  options: Pick<WriteInstancesOptions, "replaceRoomInstances">
): { scene: ProjectSceneV2; instanceIds: string[]; affectedRoomIds: string[] } {
  const affectedRoomIds = [...new Set(drafts.map((d) => d.roomId))];
  let instances = scene.instances;

  if (options.replaceRoomInstances) {
    const replaceSet = new Set(affectedRoomIds);
    instances = instances.filter((i) => !i.roomId || !replaceSet.has(i.roomId));
  }

  const instanceIds: string[] = [];
  const added: FixtureInstance[] = drafts.map((d) => {
    const instanceId = d.instanceId ?? newInstanceId();
    instanceIds.push(instanceId);
    return {
      instanceId,
      luminaireId: d.luminaireId,
      storeyId: d.storeyId,
      roomId: d.roomId,
      name: d.name,
      position: d.position,
      rotationDeg: normalizeRotationDeg(d.rotationDeg),
      ...(d.rcpProposalId ? { rcpProposalId: d.rcpProposalId } : {}),
      ...(d.planCodeId ? { planCodeId: d.planCodeId } : {}),
    };
  });

  const activeRoomId = drafts.length ? drafts[drafts.length - 1]!.roomId : scene.ui.activeRoomId;

  return {
    scene: {
      ...scene,
      instances: [...instances, ...added],
      ui: { ...scene.ui, activeRoomId },
    },
    instanceIds,
    affectedRoomIds,
  };
}

export async function runClientCalcForRooms(
  scene: ProjectSceneV2,
  results: ResultsV2,
  roomIds: string[],
  deps: WriteInstancesCalcDeps
): Promise<ResultsV2> {
  const runSolver = deps.runSolver ?? runSolverClient;
  const targetRooms =
    roomIds.length > 0
      ? scene.rooms.filter((r) => roomIds.includes(r.id))
      : scene.rooms;

  const nextByRoom = { ...results.byRoomId };
  const nextWalls = { ...(results.wallsByRoomId ?? {}) };
  const nextTaskAreas = { ...(results.taskAreasByRoomId ?? {}) };
  const nextCalcSurfaces = { ...(results.calcSurfacesByRoomId ?? {}) };
  const nextVerticalCalcSurfaces = { ...(results.verticalCalcSurfacesByRoomId ?? {}) };
  const nextTiltedCalcSurfaces = { ...(results.tiltedCalcSurfacesByRoomId ?? {}) };
  const nextCeilings = { ...(results.ceilingsByRoomId ?? {}) };
  const nextDaylight = { ...(results.daylightByRoomId ?? {}) };
  const nextCombined = { ...(results.combinedByRoomId ?? {}) };
  const includeDaylight = officialDaylightIncluded(scene);

  for (const room of targetRooms) {
    const inst = scene.instances.filter((i) => i.roomId === room.id);
    let electric: CalcResults | null = null;
    if (inst.length) {
      const photometry: Record<string, PhotometricData> = {};
      const watts: Record<string, number | null | undefined> = {};
      for (const i of inst) {
        const p = await deps.ensurePhotometry(i.luminaireId);
        if (p) photometry[i.luminaireId] = p;
        watts[i.luminaireId] = deps.getWatts(i.luminaireId);
      }
      const opts = roomToCalcOptions(
        room,
        inst,
        photometry,
        watts,
        officialEnergyOf(scene)
      );
      let calc: CalcResults = await runSolver(opts);
      calc = clipResultsToPolygon(room, calc, opts.luminaires);
      nextByRoom[room.id] = calc;
      electric = calc;
      try {
        nextWalls[room.id] = calculateRoomWalls({
          room,
          instances: inst,
          photometry,
          wattsById: watts,
        });
      } catch {
        // Wall surfaces are additive; incomplete IES should not drop workplane results.
        delete nextWalls[room.id];
      }
      try {
        nextTaskAreas[room.id] = await calculateSceneRoomTaskAreas(
          scene,
          room,
          inst,
          photometry,
          watts,
          officialEnergyOf(scene),
          runSolver
        );
        if (!nextTaskAreas[room.id]?.length) delete nextTaskAreas[room.id];
      } catch {
        delete nextTaskAreas[room.id];
      }
      try {
        nextCalcSurfaces[room.id] = await calculateSceneRoomCalcSurfaces(
          scene,
          room,
          inst,
          photometry,
          watts,
          officialEnergyOf(scene),
          runSolver
        );
        if (!nextCalcSurfaces[room.id]?.length) delete nextCalcSurfaces[room.id];
      } catch {
        delete nextCalcSurfaces[room.id];
      }
      try {
        nextVerticalCalcSurfaces[room.id] = calculateSceneRoomVerticalCalcSurfaces(
          scene,
          room,
          inst,
          photometry,
          watts,
          officialEnergyOf(scene)
        );
        if (!nextVerticalCalcSurfaces[room.id]?.length) delete nextVerticalCalcSurfaces[room.id];
      } catch {
        delete nextVerticalCalcSurfaces[room.id];
      }
      try {
        nextTiltedCalcSurfaces[room.id] = calculateSceneRoomTiltedCalcSurfaces(
          scene,
          room,
          inst,
          photometry,
          watts,
          officialEnergyOf(scene)
        );
        if (!nextTiltedCalcSurfaces[room.id]?.length) delete nextTiltedCalcSurfaces[room.id];
      } catch {
        delete nextTiltedCalcSurfaces[room.id];
      }
      try {
        const ceiling = calculateRoomCeiling({
          room,
          instances: inst,
          photometry,
          wattsById: watts,
        });
        if (ceiling) nextCeilings[room.id] = ceiling;
        else delete nextCeilings[room.id];
      } catch {
        delete nextCeilings[room.id];
      }
    } else {
      // Daylight-only path: do not invent electric numbers; clear any stale electric.
      delete nextByRoom[room.id];
      delete nextWalls[room.id];
      delete nextTaskAreas[room.id];
      delete nextCalcSurfaces[room.id];
      delete nextVerticalCalcSurfaces[room.id];
      delete nextTiltedCalcSurfaces[room.id];
      delete nextCeilings[room.id];
    }

    if (includeDaylight) {
      const daylight = calculateOfficialRoomDaylight(scene, room);
      if (daylight) {
        nextDaylight[room.id] = daylight;
        const combined = combineElectricAndDaylight(electric, daylight);
        if (combined) nextCombined[room.id] = combined;
        else delete nextCombined[room.id];
      } else {
        delete nextDaylight[room.id];
        delete nextCombined[room.id];
      }
    } else {
      delete nextDaylight[room.id];
      delete nextCombined[room.id];
    }
  }

  return {
    version: 2,
    byRoomId: nextByRoom,
    wallsByRoomId: nextWalls,
    ...(Object.keys(nextTaskAreas).length ? { taskAreasByRoomId: nextTaskAreas } : {}),
    ...(Object.keys(nextCalcSurfaces).length ? { calcSurfacesByRoomId: nextCalcSurfaces } : {}),
    ...(Object.keys(nextVerticalCalcSurfaces).length
      ? { verticalCalcSurfacesByRoomId: nextVerticalCalcSurfaces }
      : {}),
    ...(Object.keys(nextTiltedCalcSurfaces).length
      ? { tiltedCalcSurfacesByRoomId: nextTiltedCalcSurfaces }
      : {}),
    ...(Object.keys(nextCeilings).length ? { ceilingsByRoomId: nextCeilings } : {}),
    ...(Object.keys(nextDaylight).length ? { daylightByRoomId: nextDaylight } : {}),
    ...(Object.keys(nextCombined).length ? { combinedByRoomId: nextCombined } : {}),
  };
}

/** Shared batch write used by drag-drop, arrays, and future placement tools. */
export async function writeFixtureInstances(
  input: {
    scene: ProjectSceneV2;
    results: ResultsV2;
    drafts: FixtureInstanceDraft[];
    options: WriteInstancesOptions;
  },
  deps: WriteInstancesCalcDeps
): Promise<{
  scene: ProjectSceneV2;
  results: ResultsV2;
  instanceIds: string[];
  affectedRoomIds: string[];
  calcFailed?: boolean;
  calcErrorMessage?: string;
  missingLuminaireIds?: string[];
}> {
  if (!input.drafts.length) {
    return {
      scene: input.scene,
      results: input.results,
      instanceIds: [],
      affectedRoomIds: [],
    };
  }

  const { scene, instanceIds, affectedRoomIds } = mergeInstanceDrafts(
    input.scene,
    input.drafts,
    { replaceRoomInstances: input.options.replaceRoomInstances ?? false }
  );

  let results = clearResultsForRooms(input.results, affectedRoomIds);

  let calcFailed: boolean | undefined;
  let calcErrorMessage: string | undefined;
  let missingLuminaireIds: string[] | undefined;

  if (input.options.runCalc) {
    const roomIdsToCalc =
      input.options.calcScope === "all"
        ? scene.rooms.map((r: RoomV2) => r.id)
        : affectedRoomIds;
    const calc = await runPostPlaceCalcForRooms(scene, results, roomIdsToCalc, deps);
    results = calc.results;
    if (calc.calcFailed) {
      calcFailed = true;
      calcErrorMessage = calc.errorMessage;
      missingLuminaireIds = calc.missingLuminaireIds;
    }
  }

  return {
    scene,
    results,
    instanceIds,
    affectedRoomIds,
    calcFailed,
    calcErrorMessage,
    missingLuminaireIds,
  };
}
