import type { ProjectSceneV2, Vec2 } from "./types";

export type IfcExportResult = {
  text: string;
  storeyCount: number;
  roomCount: number;
};

/**
 * Export the official building (storeys + room footprints) as IFC2X3 STEP text.
 * Spaces use extruded area solids from each room polygon. Not Revit-certified;
 * intended so another BIM tool can open the spaces. Furniture/fixtures are omitted.
 */
export function exportIfcText(scene: ProjectSceneV2, projectName = "LUXSIM Project"): IfcExportResult {
  const safeName = sanitizeIfcString(projectName || "LUXSIM Project");
  const stamp = new Date().toISOString().slice(0, 19);
  const lines: string[] = [];
  let nextId = 1;
  const id = (): number => {
    const n = nextId;
    nextId += 1;
    return n;
  };

  const personId = id();
  const orgId = id();
  const personOrgId = id();
  const appId = id();
  const ownerHistoryId = id();
  const lengthUnitId = id();
  const unitsId = id();
  const worldOriginId = id();
  const worldAxisId = id();
  const worldRefId = id();
  const worldPlacementId = id();
  const contextId = id();
  const projectId = id();
  const sitePlacementId = id();
  const siteId = id();
  const buildingPlacementId = id();
  const buildingId = id();

  lines.push("ISO-10303-21;");
  lines.push("HEADER;");
  lines.push("FILE_DESCRIPTION(('ViewDefinition [CoordinationView]'),'2;1');");
  lines.push(`FILE_NAME('luxsim-export.ifc','${stamp}',('LUXSIM'),('LUXSIM'),'LUXSIM','LUXSIM','');`);
  lines.push("FILE_SCHEMA(('IFC2X3'));");
  lines.push("ENDSEC;");
  lines.push("DATA;");

  lines.push(`#${personId}=IFCPERSON($,$,'LUXSIM',$,$,$,$,$);`);
  lines.push(`#${orgId}=IFCORGANIZATION($,'LUXSIM',$,$,$);`);
  lines.push(`#${personOrgId}=IFCPERSONANDORGANIZATION(#${personId},#${orgId},$);`);
  lines.push(`#${appId}=IFCAPPLICATION(#${orgId},'1.0','LUXSIM','LUXSIM');`);
  lines.push(`#${ownerHistoryId}=IFCOWNERHISTORY(#${personOrgId},#${appId},$,.NOCHANGE.,$,$,$,0);`);
  lines.push(`#${lengthUnitId}=IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.);`);
  lines.push(`#${unitsId}=IFCUNITASSIGNMENT((#${lengthUnitId}));`);
  lines.push(`#${worldOriginId}=IFCCARTESIANPOINT((0.,0.,0.));`);
  lines.push(`#${worldAxisId}=IFCDIRECTION((0.,0.,1.));`);
  lines.push(`#${worldRefId}=IFCDIRECTION((1.,0.,0.));`);
  lines.push(`#${worldPlacementId}=IFCAXIS2PLACEMENT3D(#${worldOriginId},#${worldAxisId},#${worldRefId});`);
  lines.push(`#${contextId}=IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,#${worldPlacementId},$);`);
  lines.push(`#${projectId}=IFCPROJECT('${guid()}',#${ownerHistoryId},'${safeName}',$,$,$,$,(#${contextId}),#${unitsId});`);
  lines.push(`#${sitePlacementId}=IFCLOCALPLACEMENT($,#${worldPlacementId});`);
  lines.push(`#${siteId}=IFCSITE('${guid()}',#${ownerHistoryId},'Site',$,$,#${sitePlacementId},$,$,.ELEMENT.,$,$,$,$,$);`);
  lines.push(`#${buildingPlacementId}=IFCLOCALPLACEMENT(#${sitePlacementId},#${worldPlacementId});`);
  lines.push(`#${buildingId}=IFCBUILDING('${guid()}',#${ownerHistoryId},'Building',$,$,#${buildingPlacementId},$,$,.ELEMENT.,$,$,$);`);

  const storeyIds: number[] = [];
  const storeyPlacementIds: number[] = [];
  const roomsByStorey = new Map<string, number[]>();

  for (const storey of scene.storeys) {
    const elev = Number.isFinite(storey.elevationM) ? storey.elevationM : 0;
    const originId = id();
    const axisId = id();
    const refId = id();
    const axisPlacementId = id();
    const localPlacementId = id();
    const storeyEntId = id();
    lines.push(`#${originId}=IFCCARTESIANPOINT((0.,0.,${fmt(elev)}));`);
    lines.push(`#${axisId}=IFCDIRECTION((0.,0.,1.));`);
    lines.push(`#${refId}=IFCDIRECTION((1.,0.,0.));`);
    lines.push(`#${axisPlacementId}=IFCAXIS2PLACEMENT3D(#${originId},#${axisId},#${refId});`);
    lines.push(`#${localPlacementId}=IFCLOCALPLACEMENT(#${buildingPlacementId},#${axisPlacementId});`);
    const storeyName = sanitizeIfcString(storey.name || "Storey");
    lines.push(`#${storeyEntId}=IFCBUILDINGSTOREY('${guid()}',#${ownerHistoryId},'${storeyName}',$,$,#${localPlacementId},$,$,.ELEMENT.,${fmt(elev)});`);
    storeyIds.push(storeyEntId);
    storeyPlacementIds.push(localPlacementId);
    roomsByStorey.set(storey.id, []);
  }

  let roomCount = 0;
  for (const room of scene.rooms) {
    const storeyIndex = scene.storeys.findIndex((s) => s.id === room.storeyId);
    if (storeyIndex < 0) continue;
    const storey = scene.storeys[storeyIndex]!;
    const storeyEntId = storeyIds[storeyIndex]!;
    const storeyPlacementId = storeyPlacementIds[storeyIndex]!;
    const ring = closedRing(room.polygon);
    if (ring.length < 3) continue;
    const height = Number.isFinite(room.heightM) && room.heightM > 0 ? room.heightM : storey.heightM || 3;
    const pointIds: number[] = [];
    for (const p of ring) {
      const pid = id();
      pointIds.push(pid);
      lines.push(`#${pid}=IFCCARTESIANPOINT((${fmt(p.x)},${fmt(p.y)}));`);
    }
    // Close the polyline explicitly for IFC readers.
    const first = pointIds[0]!;
    const polyId = id();
    lines.push(`#${polyId}=IFCPOLYLINE((${pointIds.map((n) => `#${n}`).join(",")},#${first}));`);
    const profileId = id();
    lines.push(`#${profileId}=IFCARBITRARYCLOSEDPROFILEDEF(.AREA.,$,#${polyId});`);
    const solidOriginId = id();
    const solidAxisId = id();
    const solidRefId = id();
    const solidPlaceId = id();
    lines.push(`#${solidOriginId}=IFCCARTESIANPOINT((0.,0.,0.));`);
    lines.push(`#${solidAxisId}=IFCDIRECTION((0.,0.,1.));`);
    lines.push(`#${solidRefId}=IFCDIRECTION((1.,0.,0.));`);
    lines.push(`#${solidPlaceId}=IFCAXIS2PLACEMENT3D(#${solidOriginId},#${solidAxisId},#${solidRefId});`);
    const extrudeDirId = id();
    lines.push(`#${extrudeDirId}=IFCDIRECTION((0.,0.,1.));`);
    const solidId = id();
    lines.push(`#${solidId}=IFCEXTRUDEDAREASOLID(#${profileId},#${solidPlaceId},#${extrudeDirId},${fmt(height)});`);
    const shapeRepId = id();
    lines.push(`#${shapeRepId}=IFCSHAPEREPRESENTATION(#${contextId},'Body','SweptSolid',(#${solidId}));`);
    const prodShapeId = id();
    lines.push(`#${prodShapeId}=IFCPRODUCTDEFINITIONSHAPE($,$,(#${shapeRepId}));`);
    const spacePlaceId = id();
    lines.push(`#${spacePlaceId}=IFCLOCALPLACEMENT(#${storeyPlacementId},#${worldPlacementId});`);
    const spaceId = id();
    const roomName = sanitizeIfcString(room.name || "Space");
    lines.push(`#${spaceId}=IFCSPACE('${guid()}',#${ownerHistoryId},'${roomName}',$,$,#${spacePlaceId},#${prodShapeId},$,.ELEMENT.,.INTERNAL.,$);`);
    roomsByStorey.get(storey.id)!.push(spaceId);
    roomCount += 1;
  }

  // Spatial aggregation: project → site → building → storeys → spaces
  const relProjectId = id();
  lines.push(`#${relProjectId}=IFCRELAGGREGATES('${guid()}',#${ownerHistoryId},$,$,#${projectId},(#${siteId}));`);
  const relSiteId = id();
  lines.push(`#${relSiteId}=IFCRELAGGREGATES('${guid()}',#${ownerHistoryId},$,$,#${siteId},(#${buildingId}));`);
  if (storeyIds.length) {
    const relBuildingId = id();
    lines.push(`#${relBuildingId}=IFCRELAGGREGATES('${guid()}',#${ownerHistoryId},$,$,#${buildingId},(${storeyIds.map((n) => `#${n}`).join(",")}));`);
  }
  scene.storeys.forEach((storey, index) => {
    const spaceIds = roomsByStorey.get(storey.id) ?? [];
    if (!spaceIds.length) return;
    const storeyEntId = storeyIds[index]!;
    const relId = id();
    lines.push(`#${relId}=IFCRELAGGREGATES('${guid()}',#${ownerHistoryId},$,$,#${storeyEntId},(${spaceIds.map((n) => `#${n}`).join(",")}));`);
  });

  lines.push("ENDSEC;");
  lines.push("END-ISO-10303-21;");
  return {
    text: lines.join("\n") + "\n",
    storeyCount: scene.storeys.length,
    roomCount,
  };
}

function sanitizeIfcString(value: string): string {
  return value.replace(/'/g, "''").replace(/[\r\n]/g, " ").slice(0, 240);
}

function fmt(n: number): string {
  if (!Number.isFinite(n)) return "0.";
  const rounded = Number(n.toFixed(6));
  if (Object.is(rounded, -0) || rounded === 0) return "0.";
  const s = String(rounded);
  return s.includes(".") || /e/i.test(s) ? s : s + ".";
}

function closedRing(polygon: Vec2[]): Vec2[] {
  if (!Array.isArray(polygon) || polygon.length < 3) return [];
  const ring = polygon.map((p) => ({ x: p.x, y: p.y }));
  const first = ring[0]!;
  const last = ring[ring.length - 1]!;
  if (Math.hypot(first.x - last.x, first.y - last.y) < 1e-9) return ring.slice(0, -1);
  return ring;
}

/** Compact IFC GlobalId stand-in (22 chars from base64-ish alphabet). */
function guid(): string {
  const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$";
  let out = "";
  for (let i = 0; i < 22; i += 1) {
    out += alphabet[(Math.random() * alphabet.length) | 0]!;
  }
  return out;
}
