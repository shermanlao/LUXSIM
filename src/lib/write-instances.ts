import type { PhotometricData } from "@luxsim/photometry";
import {
  calculateOfficialRoomDaylight,
  calculateRoomWalls,
  calculateRoomCeiling,
  calculateSceneRoomTaskAreas,
  calculateSceneStoreyOutdoorAreas,
  officialOutdoorAreasOf,
  calculateSceneStoreyRoads,
  officialRoadsOf,
  calculateSceneStoreyEscapeRoutes,
  calculateSceneStoreyAntiPanicAreas,
  calculateSceneStoreyObtrusiveObservers,
  officialEscapeRoutesOf,
  officialAntiPanicAreasOf,
  officialObtrusiveObserversOf,
  calculateSceneStoreySportsAreas,
  officialSportsAreasOf,
  EMERGENCY_NO_FIXTURES_STATUS,
  calculateSceneRoomCalcSurfaces,
  calculateSceneRoomVerticalCalcSurfaces,
  calculateSceneRoomTiltedCalcSurfaces,
  clipResultsToPolygon,
  combineElectricAndDaylight,
  applyOfficialEnergyFactorsToCalcResults,
  findOfficialDoorRoomCouplings,
  officialEnergyOf,
  officialSceneDimByInstanceId,
  officialDaylightIncluded,
  officialResolveDaylightDependencyForRoom,
  roomToCalcOptions,
  officialFurnitureSolverContribution,
  solveDoorCoupledRadiosityByRoom,
  worldLuminairesForRoom,
  type FixtureInstance,
  type ProjectSceneV2,
  type ResultsV2,
  type RoomV2,
  type RoomCalcSurfaceRadiosity,
  type RoomRadiosityBundle,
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
  // Outdoor areas / roads / escape routes are storey-scoped; room clears leave them until storey/all discard or recalc.
  if (results.outdoorAreasByStoreyId) {
    next.outdoorAreasByStoreyId = { ...results.outdoorAreasByStoreyId };
  }
  if (results.roadsByStoreyId) {
    next.roadsByStoreyId = { ...results.roadsByStoreyId };
  }
  if (results.escapeRoutesByStoreyId) {
    next.escapeRoutesByStoreyId = { ...results.escapeRoutesByStoreyId };
  }
  if (results.antiPanicAreasByStoreyId) {
    next.antiPanicAreasByStoreyId = { ...results.antiPanicAreasByStoreyId };
  }
  if (results.obtrusiveObserversByStoreyId) {
    next.obtrusiveObserversByStoreyId = { ...results.obtrusiveObserversByStoreyId };
  }
  if (results.sportsAreasByStoreyId) {
    next.sportsAreasByStoreyId = { ...results.sportsAreasByStoreyId };
  }
  return next;
}

export function clearOutdoorResultsForStoreys(
  results: ResultsV2,
  storeyIds: string[]
): ResultsV2 {
  if (!storeyIds.length || !results.outdoorAreasByStoreyId) return results;
  const nextOutdoor = { ...results.outdoorAreasByStoreyId };
  for (const id of storeyIds) {
    delete nextOutdoor[id];
  }
  const next: ResultsV2 = { ...results };
  if (Object.keys(nextOutdoor).length) next.outdoorAreasByStoreyId = nextOutdoor;
  else delete next.outdoorAreasByStoreyId;
  return next;
}

export function clearAllOutdoorResults(results: ResultsV2): ResultsV2 {
  if (!results.outdoorAreasByStoreyId) return results;
  const next: ResultsV2 = { ...results };
  delete next.outdoorAreasByStoreyId;
  return next;
}

export function clearSportsResultsForStoreys(results: ResultsV2, storeyIds: string[]): ResultsV2 {
  if (!storeyIds.length || !results.sportsAreasByStoreyId) return results;
  const nextSports = { ...results.sportsAreasByStoreyId };
  for (const id of storeyIds) delete nextSports[id];
  const next: ResultsV2 = { ...results };
  if (Object.keys(nextSports).length) next.sportsAreasByStoreyId = nextSports;
  else delete next.sportsAreasByStoreyId;
  return next;
}

export function clearAllSportsResults(results: ResultsV2): ResultsV2 {
  if (!results.sportsAreasByStoreyId) return results;
  const next: ResultsV2 = { ...results };
  delete next.sportsAreasByStoreyId;
  return next;
}

export function clearRoadResultsForStoreys(
  results: ResultsV2,
  storeyIds: string[]
): ResultsV2 {
  if (!storeyIds.length || !results.roadsByStoreyId) return results;
  const nextRoads = { ...results.roadsByStoreyId };
  for (const id of storeyIds) {
    delete nextRoads[id];
  }
  const next: ResultsV2 = { ...results };
  if (Object.keys(nextRoads).length) next.roadsByStoreyId = nextRoads;
  else delete next.roadsByStoreyId;
  return next;
}

export function clearAllRoadResults(results: ResultsV2): ResultsV2 {
  if (!results.roadsByStoreyId) return results;
  const next: ResultsV2 = { ...results };
  delete next.roadsByStoreyId;
  return next;
}

export function clearEscapeRouteResultsForStoreys(
  results: ResultsV2,
  storeyIds: string[]
): ResultsV2 {
  if (!storeyIds.length || !results.escapeRoutesByStoreyId) return results;
  const nextEsc = { ...results.escapeRoutesByStoreyId };
  for (const id of storeyIds) {
    delete nextEsc[id];
  }
  const next: ResultsV2 = { ...results };
  if (Object.keys(nextEsc).length) next.escapeRoutesByStoreyId = nextEsc;
  else delete next.escapeRoutesByStoreyId;
  return next;
}

export function clearAllEscapeRouteResults(results: ResultsV2): ResultsV2 {
  if (!results.escapeRoutesByStoreyId) return results;
  const next: ResultsV2 = { ...results };
  delete next.escapeRoutesByStoreyId;
  return next;
}

export function clearAntiPanicAreaResultsForStoreys(
  results: ResultsV2,
  storeyIds: string[]
): ResultsV2 {
  if (!storeyIds.length || !results.antiPanicAreasByStoreyId) return results;
  const nextAnti = { ...results.antiPanicAreasByStoreyId };
  for (const id of storeyIds) delete nextAnti[id];
  const next: ResultsV2 = { ...results };
  if (Object.keys(nextAnti).length) next.antiPanicAreasByStoreyId = nextAnti;
  else delete next.antiPanicAreasByStoreyId;
  return next;
}

export function clearAllAntiPanicAreaResults(results: ResultsV2): ResultsV2 {
  if (!results.antiPanicAreasByStoreyId) return results;
  const next: ResultsV2 = { ...results };
  delete next.antiPanicAreasByStoreyId;
  return next;
}

export function clearObtrusiveObserverResultsForStoreys(
  results: ResultsV2,
  storeyIds: string[]
): ResultsV2 {
  if (!storeyIds.length || !results.obtrusiveObserversByStoreyId) return results;
  const nextMap = { ...results.obtrusiveObserversByStoreyId };
  for (const id of storeyIds) delete nextMap[id];
  const next: ResultsV2 = { ...results };
  if (Object.keys(nextMap).length) next.obtrusiveObserversByStoreyId = nextMap;
  else delete next.obtrusiveObserversByStoreyId;
  return next;
}

export function clearAllObtrusiveObserverResults(results: ResultsV2): ResultsV2 {
  if (!results.obtrusiveObserversByStoreyId) return results;
  const next: ResultsV2 = { ...results };
  delete next.obtrusiveObserversByStoreyId;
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
  const seedRooms =
    roomIds.length > 0
      ? scene.rooms.filter((r) => roomIds.includes(r.id))
      : scene.rooms;

  // Expand to door-coupled neighbours so exchange stays consistent when one room is recalculated.
  const expandedIds = new Set(seedRooms.map((r) => r.id));
  const storeyIds = new Set(seedRooms.map((r) => r.storeyId));
  for (const storeyId of storeyIds) {
    for (const c of findOfficialDoorRoomCouplings(scene, storeyId)) {
      if (expandedIds.has(c.roomIdA) || expandedIds.has(c.roomIdB)) {
        expandedIds.add(c.roomIdA);
        expandedIds.add(c.roomIdB);
      }
    }
  }
  const targetRooms = scene.rooms.filter((r) => expandedIds.has(r.id));

  const nextByRoom = { ...results.byRoomId };
  const nextWalls = { ...(results.wallsByRoomId ?? {}) };
  const nextTaskAreas = { ...(results.taskAreasByRoomId ?? {}) };
  const nextOutdoorAreas = { ...(results.outdoorAreasByStoreyId ?? {}) };
  const nextRoads = { ...(results.roadsByStoreyId ?? {}) };
  const nextEscapeRoutes = { ...(results.escapeRoutesByStoreyId ?? {}) };
  const nextAntiPanicAreas = { ...(results.antiPanicAreasByStoreyId ?? {}) };
  const nextObtrusiveObservers = { ...(results.obtrusiveObserversByStoreyId ?? {}) };
  const nextSportsAreas = { ...(results.sportsAreasByStoreyId ?? {}) };
  const nextCalcSurfaces = { ...(results.calcSurfacesByRoomId ?? {}) };
  const nextVerticalCalcSurfaces = { ...(results.verticalCalcSurfacesByRoomId ?? {}) };
  const nextTiltedCalcSurfaces = { ...(results.tiltedCalcSurfacesByRoomId ?? {}) };
  const nextCeilings = { ...(results.ceilingsByRoomId ?? {}) };
  const nextDaylight = { ...(results.daylightByRoomId ?? {}) };
  const nextCombined = { ...(results.combinedByRoomId ?? {}) };
  const includeDaylight = officialDaylightIncluded(scene);

  // Photometry for every fixture in the expanded set (neighbours may light a dark room),
  // plus storey fixtures used by outdoor areas (including roomId null).
  const photometry: Record<string, PhotometricData> = {};
  const watts: Record<string, number | null | undefined> = {};
  async function ensurePhoto(luminaireId: string) {
    if (photometry[luminaireId]) return;
    const p = await deps.ensurePhotometry(luminaireId);
    if (p) photometry[luminaireId] = p;
    watts[luminaireId] = deps.getWatts(luminaireId);
  }
  for (const room of targetRooms) {
    for (const i of scene.instances.filter((x) => x.roomId === room.id)) {
      await ensurePhoto(i.luminaireId);
    }
  }
  for (const storeyId of storeyIds) {
    for (const i of scene.instances.filter((x) => x.storeyId === storeyId)) {
      await ensurePhoto(i.luminaireId);
    }
  }

  const roomsWithFixtures = new Set(
    targetRooms.filter((r) => scene.instances.some((i) => i.roomId === r.id)).map((r) => r.id)
  );

  const luminairesByRoomId: Record<string, import("@luxsim/solver").LuminaireInstance[]> = {};
  for (const room of targetRooms) {
    luminairesByRoomId[room.id] = worldLuminairesForRoom(
      room,
      scene.instances,
      photometry,
      watts
    );
  }

  const bundlesByRoom = new Map<string, RoomRadiosityBundle | null>();
  for (const storeyId of storeyIds) {
    const solved = solveDoorCoupledRadiosityByRoom({
      scene,
      storeyId,
      luminairesByRoomId,
      roomIds: targetRooms.filter((r) => r.storeyId === storeyId).map((r) => r.id),
    });
    for (const [id, bundle] of solved) bundlesByRoom.set(id, bundle);
  }

  const couplingsByStorey = new Map(
    [...storeyIds].map((sid) => [sid, findOfficialDoorRoomCouplings(scene, sid)] as const)
  );

  function roomNeedsElectric(room: RoomV2): boolean {
    if (roomsWithFixtures.has(room.id)) return true;
    if (!room.calc.interreflection) return false;
    const couplings = couplingsByStorey.get(room.storeyId) ?? [];
    for (const c of couplings) {
      if (c.roomIdA === room.id && roomsWithFixtures.has(c.roomIdB)) return true;
      if (c.roomIdB === room.id && roomsWithFixtures.has(c.roomIdA)) return true;
    }
    return false;
  }

  function calcRadiosityFor(room: RoomV2): RoomCalcSurfaceRadiosity | null | undefined {
    const bundle = bundlesByRoom.get(room.id);
    if (!bundle?.apertures.length) return undefined; // uncoupled: leave single-room path
    return {
      enclosure: bundle.enclosure,
      originX: bundle.originX,
      originY: bundle.originY,
    };
  }

  for (const room of targetRooms) {
    const inst = scene.instances.filter((i) => i.roomId === room.id);
    let electric: CalcResults | null = null;
    if (roomNeedsElectric(room)) {
      const opts = roomToCalcOptions(
        room,
        inst,
        photometry,
        watts,
        officialEnergyOf(scene),
        scene.furniture ?? [],
        officialSceneDimByInstanceId(scene)
      );
      const bundle = bundlesByRoom.get(room.id);
      if (bundle?.apertures.length) {
        opts.radiosityApertures = bundle.apertures;
      }
      let calc: CalcResults = await runSolver(opts);
      calc = clipResultsToPolygon(room, calc, opts.luminaires, {
        bounces: opts.bounces,
        occluders: opts.occluders,
        furnitureRadiosityPatches: opts.furnitureRadiosityPatches,
        apertures: opts.radiosityApertures,
      });
      nextByRoom[room.id] = calc;
      electric = calc;
      const calcRadiosity = calcRadiosityFor(room);
      try {
        {
          const { occluders } = officialFurnitureSolverContribution(scene.furniture ?? [], room.id, 0, 0);
          nextWalls[room.id] = calculateRoomWalls({
            room,
            instances: inst,
            photometry,
            wattsById: watts,
            occluders,
            ...(calcRadiosity !== undefined ? { calcRadiosity } : {}),
          });
        }
      } catch {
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
          officialEnergyOf(scene),
          undefined,
          calcRadiosity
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
          officialEnergyOf(scene),
          calcRadiosity
        );
        if (!nextTiltedCalcSurfaces[room.id]?.length) delete nextTiltedCalcSurfaces[room.id];
      } catch {
        delete nextTiltedCalcSurfaces[room.id];
      }
      try {
        const { occluders: ceilingOccluders } = officialFurnitureSolverContribution(scene.furniture ?? [], room.id, 0, 0);
        const ceiling = calculateRoomCeiling({
          room,
          instances: inst,
          photometry,
          wattsById: watts,
          occluders: ceilingOccluders,
          ...(calcRadiosity !== undefined ? { calcRadiosity } : {}),
        });
        if (ceiling) nextCeilings[room.id] = ceiling;
        else delete nextCeilings[room.id];
      } catch {
        delete nextCeilings[room.id];
      }
    } else {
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

    // Re-apply energy after daylight so automatic daylight-linked dimming can
    // use this pass's daylight. Rooms without daylight keep the user-set Fd.
    if (nextByRoom[room.id]) {
      const energySettings = officialEnergyOf(scene);
      const resolved = officialResolveDaylightDependencyForRoom(
        energySettings,
        room,
        nextDaylight[room.id],
        scene.ui?.lightingStandard
      );
      nextByRoom[room.id] = applyOfficialEnergyFactorsToCalcResults(
        nextByRoom[room.id]!,
        energySettings,
        resolved.daylightDependencyFactor,
        room
      );
    }
  }


  // Outdoor areas on touched storeys: direct-only; does not change indoor results.
  for (const storeyId of storeyIds) {
    const areas = officialOutdoorAreasOf(scene).filter((a) => a.storeyId === storeyId);
    if (!areas.length) {
      delete nextOutdoorAreas[storeyId];
      continue;
    }
    try {
      const outdoor = await calculateSceneStoreyOutdoorAreas(
        scene,
        storeyId,
        scene.instances,
        photometry,
        watts,
        runSolver
      );
      if (outdoor.length) nextOutdoorAreas[storeyId] = outdoor;
      else delete nextOutdoorAreas[storeyId];
    } catch {
      delete nextOutdoorAreas[storeyId];
    }
  }

  // Roads on touched storeys: direct carriageway illuminance; does not change indoor/outdoor results.
  for (const storeyId of storeyIds) {
    const roads = officialRoadsOf(scene).filter((r) => r.storeyId === storeyId);
    if (!roads.length) {
      delete nextRoads[storeyId];
      continue;
    }
    try {
      const roadResults = await calculateSceneStoreyRoads(
        scene,
        storeyId,
        scene.instances,
        photometry,
        watts,
        runSolver
      );
      if (roadResults.length) nextRoads[storeyId] = roadResults;
      else delete nextRoads[storeyId];
    } catch {
      delete nextRoads[storeyId];
    }
  }

  // Escape routes on touched storeys: emergency direct centre-line illuminance.
  for (const storeyId of storeyIds) {
    const routes = officialEscapeRoutesOf(scene).filter((r) => r.storeyId === storeyId);
    if (!routes.length) {
      delete nextEscapeRoutes[storeyId];
    } else {
      try {
        const esc = await calculateSceneStoreyEscapeRoutes(
          scene,
          storeyId,
          scene.instances,
          photometry,
          watts
        );
        if (esc.results.length) nextEscapeRoutes[storeyId] = esc.results;
        else delete nextEscapeRoutes[storeyId];
      } catch {
        delete nextEscapeRoutes[storeyId];
      }
    }
    const antiAreas = officialAntiPanicAreasOf(scene).filter((a) => a.storeyId === storeyId);
    if (!antiAreas.length) {
      delete nextAntiPanicAreas[storeyId];
    } else {
      try {
        const anti = await calculateSceneStoreyAntiPanicAreas(
          scene,
          storeyId,
          scene.instances,
          photometry,
          watts
        );
        if (anti.results.length) nextAntiPanicAreas[storeyId] = anti.results;
        else delete nextAntiPanicAreas[storeyId];
      } catch {
        delete nextAntiPanicAreas[storeyId];
      }
    }
    const obtrusive = officialObtrusiveObserversOf(scene).filter((o) => o.storeyId === storeyId);
    if (!obtrusive.length) {
      delete nextObtrusiveObservers[storeyId];
    } else {
      try {
        const obs = await calculateSceneStoreyObtrusiveObservers(
          scene,
          storeyId,
          scene.instances,
          photometry,
          watts
        );
        if (obs.results.length) nextObtrusiveObservers[storeyId] = obs.results;
        else delete nextObtrusiveObservers[storeyId];
      } catch {
        delete nextObtrusiveObservers[storeyId];
      }
    }
  }

  // Sports areas on touched storeys: direct horizontal illuminance, design assist only.
  for (const storeyId of storeyIds) {
    const areas = officialSportsAreasOf(scene).filter((a) => a.storeyId === storeyId);
    if (!areas.length) {
      delete nextSportsAreas[storeyId];
      continue;
    }
    try {
      const sports = await calculateSceneStoreySportsAreas(
        scene,
        storeyId,
        photometry,
        watts,
        runSolver
      );
      if (sports.length) nextSportsAreas[storeyId] = sports;
      else delete nextSportsAreas[storeyId];
    } catch {
      delete nextSportsAreas[storeyId];
    }
  }

  return {
    version: 2,
    byRoomId: nextByRoom,
    wallsByRoomId: nextWalls,
    ...(Object.keys(nextTaskAreas).length ? { taskAreasByRoomId: nextTaskAreas } : {}),
    ...(Object.keys(nextOutdoorAreas).length ? { outdoorAreasByStoreyId: nextOutdoorAreas } : {}),
    ...(Object.keys(nextRoads).length ? { roadsByStoreyId: nextRoads } : {}),
    ...(Object.keys(nextEscapeRoutes).length ? { escapeRoutesByStoreyId: nextEscapeRoutes } : {}),
    ...(Object.keys(nextAntiPanicAreas).length ? { antiPanicAreasByStoreyId: nextAntiPanicAreas } : {}),
    ...(Object.keys(nextObtrusiveObservers).length ? { obtrusiveObserversByStoreyId: nextObtrusiveObservers } : {}),
    ...(Object.keys(nextSportsAreas).length ? { sportsAreasByStoreyId: nextSportsAreas } : {}),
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
