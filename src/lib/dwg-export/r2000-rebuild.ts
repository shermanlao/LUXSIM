/**
 * Rebuild the LUXSIM CAD plan DXF (minimal ASCII DXF from buildCadPlanDxf) as a
 * complete AutoCAD 2000 (AC1015) DXF that the GPL LibreDWG dwgwrite program can
 * read, keeping the LUXSIM layers, entities, labels, and $INSUNITS 6.
 *
 * The R2000 structure (header, classes, tables, blocks, objects) comes from a
 * template written by ezdxf 1.4.5 (MIT). Only the LUXSIM entities are inserted.
 */

export type DxfPair = [string, string];

export function splitDxfPairs(text: string): DxfPair[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const out: DxfPair[] = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    out.push([lines[i]!.trim(), lines[i + 1]!.replace(/\s+$/, "")]);
  }
  return out;
}

function joinDxfPairs(pairs: DxfPair[]): string {
  return pairs.map(([c, v]) => c + "\n" + v).join("\n") + "\n";
}

const ENTITY_MARKER = "LUXSIM_ENTITIES_INSERT";
/** *Model_Space block record handle in the template. */
const MODEL_SPACE_OWNER = "17";
const FIRST_ENTITY_HANDLE = 0x1000;

function sectionRange(pairs: DxfPair[], name: string): [number, number] | null {
  for (let i = 0; i + 1 < pairs.length; i += 1) {
    if (pairs[i]![0] === "0" && pairs[i]![1] === "SECTION" && pairs[i + 1]![1] === name) {
      let j = i + 2;
      while (j < pairs.length && !(pairs[j]![0] === "0" && pairs[j]![1] === "ENDSEC")) j += 1;
      return [i + 2, j];
    }
  }
  return null;
}

function maxHandle(pairs: DxfPair[]): number {
  let max = 0;
  for (const [c, v] of pairs) {
    if (c === "5" || c === "105") {
      const n = parseInt(v, 16);
      if (Number.isFinite(n) && n > max) max = n;
    }
  }
  return max;
}

function entityRecords(pairs: DxfPair[]): DxfPair[][] {
  const range = sectionRange(pairs, "ENTITIES");
  if (!range) return [];
  const out: DxfPair[][] = [];
  let cur: DxfPair[] | null = null;
  for (let i = range[0]; i < range[1]; i += 1) {
    const p = pairs[i]!;
    if (p[0] === "0") {
      if (cur) out.push(cur);
      cur = [p];
    } else if (cur) {
      cur.push(p);
    }
  }
  if (cur) out.push(cur);
  return out;
}

function layerRecords(pairs: DxfPair[]): { name: string; color: string }[] {
  const range = sectionRange(pairs, "TABLES");
  if (!range) return [];
  const out: { name: string; color: string }[] = [];
  let i = range[0];
  while (i < range[1]) {
    if (pairs[i]![0] === "0" && pairs[i]![1] === "LAYER") {
      let j = i + 1;
      const rec: Record<string, string> = {};
      while (j < range[1] && pairs[j]![0] !== "0") {
        if (!(pairs[j]![0] in rec)) rec[pairs[j]![0]] = pairs[j]![1];
        j += 1;
      }
      if (rec["2"]) out.push({ name: rec["2"], color: rec["62"] ?? "7" });
      i = j;
    } else {
      i += 1;
    }
  }
  return out;
}

function templateLayerNames(pairs: DxfPair[]): Set<string> {
  return new Set(layerRecords(pairs).map((l) => l.name));
}

const SUBCLASS: Record<string, string> = {
  LWPOLYLINE: "AcDbPolyline",
  LINE: "AcDbLine",
  CIRCLE: "AcDbCircle",
  ARC: "AcDbCircle",
  TEXT: "AcDbText",
  POINT: "AcDbPoint",
};

function convertEntity(rec: DxfPair[], handle: number): DxfPair[] {
  const type = rec[0]![1];
  const sub = SUBCLASS[type];
  if (!sub) throw new Error("Unsupported CAD plan entity for DWG export: " + type);
  const body = rec.slice(1).filter(([c]) => c !== "5" && c !== "330" && c !== "100");
  const out: DxfPair[] = [
    ["0", type],
    ["5", handle.toString(16).toUpperCase()],
    ["330", MODEL_SPACE_OWNER],
    ["100", "AcDbEntity"],
    ...body,
  ];
  if (type === "ARC") {
    out.push(["100", "AcDbCircle"], ["100", "AcDbArc"]);
    return out;
  }
  out.push(["100", sub]);
  if (type === "TEXT") {
    // Second AcDbText subclass with alignment point = insertion point (left baseline).
    const x = body.find(([c]) => c === "10")?.[1] ?? "0";
    const y = body.find(([c]) => c === "20")?.[1] ?? "0";
    const z = body.find(([c]) => c === "30")?.[1] ?? "0";
    out.push(["11", x], ["21", y], ["31", z], ["100", "AcDbText"]);
  }
  return out;
}

export type R2000RebuildResult = {
  text: string;
  entityCount: number;
  layers: string[];
};

/**
 * Convert a LUXSIM CAD plan DXF string into a complete R2000 DXF string.
 * Throws when the input is not a DXF with an ENTITIES section.
 */
export function rebuildCadPlanAsR2000Dxf(planDxf: string, template: string): R2000RebuildResult {
  const src = splitDxfPairs(planDxf);
  if (!sectionRange(src, "ENTITIES")) {
    throw new Error("CAD plan DXF has no ENTITIES section.");
  }
  const tpl = splitDxfPairs(template);
  const markerIdx = tpl.findIndex(([c, v]) => c === "999" && v === ENTITY_MARKER);
  if (markerIdx < 0) throw new Error("R2000 template is missing the entity marker.");

  // Layers from the plan that the template does not already define.
  const known = templateLayerNames(tpl);
  const extraLayers = layerRecords(src).filter((l) => !known.has(l.name));

  let next = Math.max(FIRST_ENTITY_HANDLE, maxHandle(tpl) + 1);
  const insertedLayers: DxfPair[] = [];
  for (const layer of extraLayers) {
    insertedLayers.push(
      ["0", "LAYER"],
      ["5", next.toString(16).toUpperCase()],
      ["330", "1"],
      ["100", "AcDbSymbolTableRecord"],
      ["100", "AcDbLayerTableRecord"],
      ["2", layer.name],
      ["70", "0"],
      ["62", String(Math.abs(parseInt(layer.color, 10) || 7))],
      ["6", "Continuous"],
      ["370", "-3"],
      ["390", "13"]
    );
    next += 1;
  }

  let work = tpl.slice();
  if (insertedLayers.length) {
    // Insert before the ENDTAB that closes the LAYER table, and bump its count.
    const tables = sectionRange(work, "TABLES")!;
    let layerTable = -1;
    for (let i = tables[0]; i < tables[1]; i += 1) {
      if (work[i]![0] === "0" && work[i]![1] === "TABLE" && work[i + 1]?.[1] === "LAYER") {
        layerTable = i;
        break;
      }
    }
    if (layerTable < 0) throw new Error("R2000 template has no LAYER table.");
    let end = layerTable + 1;
    while (!(work[end]![0] === "0" && work[end]![1] === "ENDTAB")) end += 1;
    for (let i = layerTable; i < end; i += 1) {
      if (work[i]![0] === "70") {
        work[i] = ["70", String((parseInt(work[i]![1], 10) || 0) + extraLayers.length)];
        break;
      }
    }
    work = [...work.slice(0, end), ...insertedLayers, ...work.slice(end)];
  }

  const entities = entityRecords(src);
  const entityPairs: DxfPair[] = [];
  for (const rec of entities) {
    entityPairs.push(...convertEntity(rec, next));
    next += 1;
  }
  const m = work.findIndex(([c, v]) => c === "999" && v === ENTITY_MARKER);
  work = [...work.slice(0, m), ...entityPairs, ...work.slice(m + 1)];

  // Keep $INSUNITS 6 and raise $HANDSEED above every handle used.
  for (let i = 0; i + 1 < work.length; i += 1) {
    if (work[i]![0] === "9" && work[i]![1] === "$INSUNITS") work[i + 1] = ["70", "6"];
    if (work[i]![0] === "9" && work[i]![1] === "$HANDSEED") {
      work[i + 1] = ["5", next.toString(16).toUpperCase()];
    }
  }

  return {
    text: joinDxfPairs(work),
    entityCount: entities.length,
    layers: [...known, ...extraLayers.map((l) => l.name)].filter((n) => n.startsWith("LUXSIM_")),
  };
}
