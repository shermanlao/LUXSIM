/**
 * Emergency escape-route calculation: direct horizontal illuminance along the centre line.
 * Uses fixtures marked emergency only or both, scaled by each fixture's emergency flux factor.
 * No enclosure interreflection.
 */
import type { PhotometricData } from "../../photometry/src/types";
import { totalDirectIlluminance } from "../../solver/src/direct";
import type { LuminaireInstance } from "../../solver/src/types";
import {
  EMERGENCY_NO_FIXTURES_STATUS,
  officialFixtureContributesToEmergency,
  officialFixtureEmergencyFluxFactor,
  officialScalePhotometryForEmergency,
} from "./emergency-fixtures";
import {
  ESCAPE_ROUTE_ASSIST_MAX_WIDTH_M,
  ESCAPE_ROUTE_ASSIST_MIN_LX,
  officialEscapeRouteLengthM,
  officialEscapeRoutesForStorey,
} from "./official-escape-routes";
import type {
  EscapeRouteResult,
  FixtureInstance,
  OfficialFurniture,
  OfficialEscapeRoute,
  ProjectSceneV2,
  RoomV2,
  Vec2,
} from "./types";
import { officialFurnitureSolverContribution } from "./official-furniture";
import { officialFixtureAimTiltDeg } from "./official-aim-tilt";

const SAMPLE_SPACING_M = 0.5;

export function sampleEscapeRouteCentreLine(
  centreLine: Vec2[],
  spacingM = SAMPLE_SPACING_M
): Vec2[] {
  if (centreLine.length < 2) return [];
  const out: Vec2[] = [{ x: centreLine[0]!.x, y: centreLine[0]!.y }];
  let carry = 0;
  for (let i = 1; i < centreLine.length; i += 1) {
    const a = centreLine[i - 1]!;
    const b = centreLine[i]!;
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    if (segLen < 1e-9) continue;
    let d = spacingM - carry;
    while (d < segLen - 1e-9) {
      const t = d / segLen;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      d += spacingM;
    }
    carry = segLen - (d - spacingM);
    if (carry < 0) carry = 0;
  }
  const last = centreLine[centreLine.length - 1]!;
  const prev = out[out.length - 1]!;
  if (Math.hypot(last.x - prev.x, last.y - prev.y) > 1e-6) {
    out.push({ x: last.x, y: last.y });
  }
  return out;
}

export function emergencyStoreyInstances(
  instances: FixtureInstance[],
  storeyId: string
): FixtureInstance[] {
  return instances.filter(
    (i) => i.storeyId === storeyId && officialFixtureContributesToEmergency(i)
  );
}

function buildEmergencyLuminaires(
  instances: FixtureInstance[],
  photometry: Record<string, PhotometricData>,
  wattsById?: Record<string, number | null | undefined>
): LuminaireInstance[] {
  const out: LuminaireInstance[] = [];
  for (const inst of instances) {
    if (!officialFixtureContributesToEmergency(inst)) continue;
    const base = photometry[inst.luminaireId];
    if (!base || !Array.isArray(base.intensities)) continue;
    const factor = officialFixtureEmergencyFluxFactor(inst);
    const photo = officialScalePhotometryForEmergency(base, factor);
    out.push({
      id: inst.instanceId,
      name: inst.name,
      position: { x: inst.position.x, y: inst.position.y, z: inst.position.z },
      rotationDeg: inst.rotationDeg,
      tiltDeg: officialFixtureAimTiltDeg(inst),
      photometry: photo,
      watts: wattsById?.[inst.luminaireId] ?? photo.watts,
    });
  }
  return out;
}

export function calculateEscapeRouteDirect(
  route: OfficialEscapeRoute,
  room: RoomV2,
  luminaires: LuminaireInstance[],
  occluders?: import("../../solver/src/types").DirectOccluder[] | null
): EscapeRouteResult {
  // EN 1838 escape-route illuminance is on the floor, not the room workplane.
  const z = 0;
  const normal = { x: 0, y: 0, z: 1 };
  const samples = sampleEscapeRouteCentreLine(route.centreLine).map((p) => {
    const lux = luminaires.length
      ? totalDirectIlluminance({ x: p.x, y: p.y, z }, normal, luminaires, occluders)
      : 0;
    return { x: p.x, y: p.y, lux };
  });
  let emin = Infinity;
  let emax = -Infinity;
  for (const s of samples) {
    emin = Math.min(emin, s.lux);
    emax = Math.max(emax, s.lux);
  }
  if (!Number.isFinite(emin)) emin = 0;
  if (!Number.isFinite(emax)) emax = 0;
  const eminOverEmax = emax > 1e-9 ? emin / emax : 0;
  const assistApplied = route.widthM <= ESCAPE_ROUTE_ASSIST_MAX_WIDTH_M + 1e-9;
  return {
    id: `escape-${route.id}`,
    storeyId: route.storeyId,
    roomId: route.roomId,
    escapeRouteId: route.id,
    name: route.name,
    centreLine: route.centreLine.map((p) => ({ x: p.x, y: p.y })),
    widthM: route.widthM,
    samples,
    summary: {
      emin,
      emax,
      eminOverEmax,
      lengthM: officialEscapeRouteLengthM(route.centreLine),
    },
    assistCheck: {
      applied: assistApplied,
      minLx: ESCAPE_ROUTE_ASSIST_MIN_LX,
      pass: assistApplied ? emin >= ESCAPE_ROUTE_ASSIST_MIN_LX - 1e-9 : null,
    },
  };
}

export interface CalculateEscapeRoutesInput {
  storeyId: string;
  routes: OfficialEscapeRoute[];
  rooms: RoomV2[];
  instances: FixtureInstance[];
  photometry: Record<string, PhotometricData>;
  wattsById?: Record<string, number | null | undefined>;
  furniture?: OfficialFurniture[] | null;
}

export async function calculateStoreyEscapeRoutes(
  input: CalculateEscapeRoutesInput
): Promise<{ results: EscapeRouteResult[]; noEmergencyFixtures: boolean }> {
  const { storeyId, routes, rooms, instances, photometry, wattsById, furniture } = input;
  const emergency = emergencyStoreyInstances(instances, storeyId);
  const luminaires = buildEmergencyLuminaires(emergency, photometry, wattsById);
  const noEmergencyFixtures = luminaires.length === 0;
  const out: EscapeRouteResult[] = [];
  for (const route of routes) {
    if (route.storeyId !== storeyId) continue;
    const room = rooms.find((r) => r.id === route.roomId);
    if (!room) continue;
    // World-frame occluders (escape samples use world XY).
    const { occluders } = officialFurnitureSolverContribution(
      Array.isArray(furniture) ? furniture : [],
      room.id,
      0,
      0
    );
    out.push(calculateEscapeRouteDirect(route, room, luminaires, occluders));
  }
  return { results: out, noEmergencyFixtures };
}

export async function calculateSceneStoreyEscapeRoutes(
  scene: ProjectSceneV2,
  storeyId: string,
  instances: FixtureInstance[],
  photometry: Record<string, PhotometricData>,
  wattsById?: Record<string, number | null | undefined>
): Promise<{ results: EscapeRouteResult[]; noEmergencyFixtures: boolean }> {
  return calculateStoreyEscapeRoutes({
    storeyId,
    routes: officialEscapeRoutesForStorey(scene, storeyId),
    furniture: scene.furniture ?? [],
    rooms: scene.rooms,
    instances,
    photometry,
    wattsById,
  });
}

export { EMERGENCY_NO_FIXTURES_STATUS };
