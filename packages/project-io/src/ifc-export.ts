import type { ProjectSceneV2, Vec2 } from "./types";

export type IfcExportResult = {
  text: string;
  storeyCount: number;
  roomCount: number;
  furnitureCount: number;
  fixtureCount: number;
};

/**
 * Export the official building as IFC2X3 STEP text:
 * storeys, room footprints (IfcSpace), furniture boxes (IfcFurnishingElement),
 * and lighting fixtures (IfcFlowTerminal markers). Not Revit-certified.
 * Length unit is metres.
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


  // Furniture boxes → IfcFurnishingElement (extruded rectangle on the storey)
  const furnitureByStorey = new Map<string, number[]>();
  for (const storey of scene.storeys) furnitureByStorey.set(storey.id, []);
  let furnitureCount = 0;
  for (const item of scene.furniture ?? []) {
    const storeyIndex = scene.storeys.findIndex((s) => s.id === item.storeyId);
    if (storeyIndex < 0) continue;
    const storeyPlacementId = storeyPlacementIds[storeyIndex]!;
    const w = Number.isFinite(item.widthM) && item.widthM > 0 ? item.widthM : 1;
    const d = Number.isFinite(item.depthM) && item.depthM > 0 ? item.depthM : 1;
    const h = Number.isFinite(item.heightM) && item.heightM > 0 ? item.heightM : 1;
    const rot = ((Number.isFinite(item.rotationDeg) ? item.rotationDeg : 0) % 360 + 360) % 360;
    const rad = (rot * Math.PI) / 180;
    // Clockwise plan rotation: local +X maps to (cos, -sin)
    const refX = Math.cos(rad);
    const refY = -Math.sin(rad);
    const hw = w / 2;
    const hd = d / 2;
    const localCorners: Vec2[] = [
      { x: -hw, y: -hd },
      { x: hw, y: -hd },
      { x: hw, y: hd },
      { x: -hw, y: hd },
    ];
    const pointIds: number[] = [];
    for (const p of localCorners) {
      const pid = id();
      pointIds.push(pid);
      lines.push(`#${pid}=IFCCARTESIANPOINT((${fmt(p.x)},${fmt(p.y)}));`);
    }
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
    lines.push(`#${solidId}=IFCEXTRUDEDAREASOLID(#${profileId},#${solidPlaceId},#${extrudeDirId},${fmt(h)});`);
    const shapeRepId = id();
    lines.push(`#${shapeRepId}=IFCSHAPEREPRESENTATION(#${contextId},'Body','SweptSolid',(#${solidId}));`);
    const prodShapeId = id();
    lines.push(`#${prodShapeId}=IFCPRODUCTDEFINITIONSHAPE($,$,(#${shapeRepId}));`);
    const originId = id();
    const axisId = id();
    const refId = id();
    const axisPlacementId = id();
    lines.push(`#${originId}=IFCCARTESIANPOINT((${fmt(item.center.x)},${fmt(item.center.y)},0.));`);
    lines.push(`#${axisId}=IFCDIRECTION((0.,0.,1.));`);
    lines.push(`#${refId}=IFCDIRECTION((${fmt(refX)},${fmt(refY)},0.));`);
    lines.push(`#${axisPlacementId}=IFCAXIS2PLACEMENT3D(#${originId},#${axisId},#${refId});`);
    const localPlacementId = id();
    lines.push(`#${localPlacementId}=IFCLOCALPLACEMENT(#${storeyPlacementId},#${axisPlacementId});`);
    const furnId = id();
    const furnName = sanitizeIfcString(item.name || "Furniture");
    lines.push(`#${furnId}=IFCFURNISHINGELEMENT('${guid()}',#${ownerHistoryId},'${furnName}',$,$,#${localPlacementId},#${prodShapeId},$);`);
    furnitureByStorey.get(item.storeyId)!.push(furnId);
    furnitureCount += 1;
  }

  // Lighting fixtures → IfcFlowTerminal markers (small extruded square at the mount point)
  const fixturesByStorey = new Map<string, number[]>();
  for (const storey of scene.storeys) fixturesByStorey.set(storey.id, []);
  let fixtureCount = 0;
  const FIX_HALF = 0.1;
  for (const inst of scene.instances ?? []) {
    const storeyIndex = scene.storeys.findIndex((s) => s.id === inst.storeyId);
    if (storeyIndex < 0) continue;
    const storeyPlacementId = storeyPlacementIds[storeyIndex]!;
    const z = Number.isFinite(inst.position.z) ? inst.position.z : 0;
    const rot = ((Number.isFinite(inst.rotationDeg) ? inst.rotationDeg : 0) % 360 + 360) % 360;
    const rad = (rot * Math.PI) / 180;
    const refX = Math.cos(rad);
    const refY = -Math.sin(rad);
    const localCorners: Vec2[] = [
      { x: -FIX_HALF, y: -FIX_HALF },
      { x: FIX_HALF, y: -FIX_HALF },
      { x: FIX_HALF, y: FIX_HALF },
      { x: -FIX_HALF, y: FIX_HALF },
    ];
    const pointIds: number[] = [];
    for (const p of localCorners) {
      const pid = id();
      pointIds.push(pid);
      lines.push(`#${pid}=IFCCARTESIANPOINT((${fmt(p.x)},${fmt(p.y)}));`);
    }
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
    lines.push(`#${solidId}=IFCEXTRUDEDAREASOLID(#${profileId},#${solidPlaceId},#${extrudeDirId},0.05);`);
    const shapeRepId = id();
    lines.push(`#${shapeRepId}=IFCSHAPEREPRESENTATION(#${contextId},'Body','SweptSolid',(#${solidId}));`);
    const prodShapeId = id();
    lines.push(`#${prodShapeId}=IFCPRODUCTDEFINITIONSHAPE($,$,(#${shapeRepId}));`);
    const originId = id();
    const axisId = id();
    const refId = id();
    const axisPlacementId = id();
    lines.push(`#${originId}=IFCCARTESIANPOINT((${fmt(inst.position.x)},${fmt(inst.position.y)},${fmt(z)}));`);
    lines.push(`#${axisId}=IFCDIRECTION((0.,0.,1.));`);
    lines.push(`#${refId}=IFCDIRECTION((${fmt(refX)},${fmt(refY)},0.));`);
    lines.push(`#${axisPlacementId}=IFCAXIS2PLACEMENT3D(#${originId},#${axisId},#${refId});`);
    const localPlacementId = id();
    lines.push(`#${localPlacementId}=IFCLOCALPLACEMENT(#${storeyPlacementId},#${axisPlacementId});`);
    const fixId = id();
    const fixName = sanitizeIfcString(inst.name || "Luminaire");
    lines.push(`#${fixId}=IFCFLOWTERMINAL('${guid()}',#${ownerHistoryId},'${fixName}',$,$,#${localPlacementId},#${prodShapeId},$);`);
    fixturesByStorey.get(inst.storeyId)!.push(fixId);
    fixtureCount += 1;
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
  scene.storeys.forEach((storey, index) => {
    const storeyEntId = storeyIds[index]!;
    const contained = [
      ...(furnitureByStorey.get(storey.id) ?? []),
      ...(fixturesByStorey.get(storey.id) ?? []),
    ];
    if (!contained.length) return;
    const relId = id();
    lines.push(`#${relId}=IFCRELCONTAINEDINSPATIALSTRUCTURE('${guid()}',#${ownerHistoryId},$,$,(${contained.map((n) => `#${n}`).join(",")}),#${storeyEntId});`);
  });

  lines.push("ENDSEC;");
  lines.push("END-ISO-10303-21;");
  return {
    text: lines.join("\n") + "\n",
    storeyCount: scene.storeys.length,
    roomCount,
    furnitureCount,
    fixtureCount,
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
