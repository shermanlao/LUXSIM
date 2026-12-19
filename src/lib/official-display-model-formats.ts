/**
 * Display-only 3D model import formats beyond OBJ: STL, glTF / GLB, Collada DAE, FBX, ASE, PLY, 3MF.
 *
 * Each format is converted to the same stored mesh (source coordinates +
 * triangle indices) that the OBJ path stores, so placement, views, saving,
 * and the display-only rule are unchanged. Imported models are NOT used by
 * the lighting calculation.
 *
 * Axis / unit handling:
 * - STL: kept in file coordinates; STL is usually Z-up, so Z-up is the default.
 * - glTF / GLB: the glTF specification is Y-up and uses metres; node transforms
 *   are applied and the unit is metres.
 * - Collada DAE: the loader turns a Z-up file into Y-up and applies the file
 *   unit, so the stored mesh is Y-up in metres.
 * - FBX: kept in file coordinates; the file up axis is read when present, and
 *   the FBX unit scale (centimetres per unit) is applied so the mesh is metres.
 * - ASE (3ds Max ASCII Scene Export): kept in file coordinates. 3ds Max is Z-up,
 *   so Z-up is the default. ASE does not record a scene unit, so the unit is
 *   guessed from the model size (like STL / OBJ). 3ds Max writes mesh vertices
 *   in world coordinates (the node transform is already applied), so the
 *   vertices are used as written and *NODE_TM is not applied again; objects
 *   keep their relative placement.
 * - PLY: see official-display-model-ply-3mf.ts. No unit (guessed from size);
 *   no standard up axis, Z-up default.
 * - 3MF: see official-display-model-ply-3mf.ts. Build / component transforms
 *   applied; model unit converted to metres; Z-up default.
 */
import * as THREE from "three";
import {
  OFFICIAL_DISPLAY_MODEL_MAX_TRIANGLES,
  type OfficialDisplayModelMesh,
  type OfficialDisplayModelUnit,
  type OfficialDisplayModelUpAxis,
  type OfficialObjParseResult,
} from "@luxsim/project-io";
import { parse3mfToMesh, parsePlyToMesh } from "@/lib/official-display-model-ply-3mf";

export type OfficialDisplayModelFormat =
  | "obj"
  | "stl"
  | "gltf"
  | "glb"
  | "dae"
  | "fbx"
  | "ase"
  | "ply"
  | "3mf";

export const OFFICIAL_DISPLAY_MODEL_ACCEPT =
  ".obj,.stl,.gltf,.glb,.dae,.fbx,.ase,.ply,.3mf,model/obj,model/gltf+json,model/gltf-binary,model/vnd.collada+xml,model/3mf";

export const OFFICIAL_DISPLAY_MODEL_MAX_FILE_BYTES = 40_000_000;

export type OfficialDisplayModelFormatResult =
  | {
      ok: true;
      mesh: OfficialDisplayModelMesh;
      triangleCount: number;
      /** Default up axis for this file. */
      upAxis: OfficialDisplayModelUpAxis;
      /** Known file unit, or null to guess from the model size. */
      unit: OfficialDisplayModelUnit | null;
    }
  | { ok: false; status: string };

export function officialDisplayModelFormatOf(fileName: string): OfficialDisplayModelFormat | null {
  const m = /\.([a-z0-9]+)$/i.exec(fileName.trim());
  const ext = m ? m[1]!.toLowerCase() : "";
  if (
    ext === "obj" ||
    ext === "stl" ||
    ext === "gltf" ||
    ext === "glb" ||
    ext === "dae" ||
    ext === "fbx" ||
    ext === "ase" ||
    ext === "ply" ||
    ext === "3mf"
  ) {
    return ext;
  }
  return null;
}

const FORMAT_LABEL: Record<OfficialDisplayModelFormat, string> = {
  obj: "OBJ",
  stl: "STL",
  gltf: "glTF",
  glb: "GLB",
  dae: "DAE",
  fbx: "FBX",
  ase: "ASE",
  ply: "PLY",
  "3mf": "3MF",
};

function fail(format: OfficialDisplayModelFormat, en: string, zh: string): OfficialDisplayModelFormatResult {
  const label = FORMAT_LABEL[format];
  return { ok: false, status: `${label}: ${en} / ${label}：${zh}` };
}

function tooMany(format: OfficialDisplayModelFormat): OfficialDisplayModelFormatResult {
  return fail(
    format,
    `the model has more than ${OFFICIAL_DISPLAY_MODEL_MAX_TRIANGLES} triangles. Simplify it before importing.`,
    `模型超過 ${OFFICIAL_DISPLAY_MODEL_MAX_TRIANGLES} 個三角形，請先簡化再匯入。`
  );
}

function finish(
  format: OfficialDisplayModelFormat,
  positions: number[],
  indices: number[],
  upAxis: OfficialDisplayModelUpAxis,
  unit: OfficialDisplayModelUnit | null
): OfficialDisplayModelFormatResult {
  if (!positions.length || !indices.length) {
    return fail(format, "no mesh faces were found in the file.", "檔案中找不到網格面。");
  }
  for (const v of positions) {
    if (!Number.isFinite(v)) return fail(format, "the file has an invalid vertex.", "檔案有無效的頂點。");
  }
  const triangles = indices.length / 3;
  if (triangles > OFFICIAL_DISPLAY_MODEL_MAX_TRIANGLES) return tooMany(format);
  return { ok: true, mesh: { positions, indices }, triangleCount: triangles, upAxis, unit };
}

function looksLikeBinaryStl(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 84) return false;
  const view = new DataView(buffer);
  const count = view.getUint32(80, true);
  return 84 + count * 50 === buffer.byteLength;
}

/** Parse ASCII or binary STL. STL is a triangle soup; identical vertices are merged. */
export function parseOfficialStlMesh(buffer: ArrayBuffer): OfficialDisplayModelFormatResult {
  const positions: number[] = [];
  const indices: number[] = [];
  const seen = new Map<string, number>();
  const addVertex = (x: number, y: number, z: number) => {
    const key = `${x},${y},${z}`;
    let idx = seen.get(key);
    if (idx == null) {
      idx = positions.length / 3;
      positions.push(x, y, z);
      seen.set(key, idx);
    }
    indices.push(idx);
  };
  if (looksLikeBinaryStl(buffer)) {
    const view = new DataView(buffer);
    const count = view.getUint32(80, true);
    if (count > OFFICIAL_DISPLAY_MODEL_MAX_TRIANGLES) return tooMany("stl");
    for (let t = 0; t < count; t++) {
      const base = 84 + t * 50 + 12;
      for (let v = 0; v < 3; v++) {
        const o = base + v * 12;
        addVertex(view.getFloat32(o, true), view.getFloat32(o + 4, true), view.getFloat32(o + 8, true));
      }
    }
  } else {
    const text = new TextDecoder("utf-8", { fatal: false }).decode(buffer);
    if (!/^\s*solid\b/i.test(text) && !/\bfacet\b/i.test(text)) {
      return fail("stl", "the file is not a valid STL file.", "檔案不是有效的 STL 檔案。");
    }
    const re = /vertex\s+([^\s]+)\s+([^\s]+)\s+([^\s]+)/gi;
    let m: RegExpExecArray | null;
    let pending = 0;
    while ((m = re.exec(text))) {
      const x = Number(m[1]);
      const y = Number(m[2]);
      const z = Number(m[3]);
      if (![x, y, z].every(Number.isFinite)) {
        return fail("stl", "the file has an invalid vertex.", "檔案有無效的頂點。");
      }
      addVertex(x, y, z);
      pending++;
      if (pending === 3) {
        pending = 0;
        if (indices.length / 3 > OFFICIAL_DISPLAY_MODEL_MAX_TRIANGLES) return tooMany("stl");
      }
    }
    if (pending !== 0) return fail("stl", "the file has an incomplete triangle.", "檔案有不完整的三角形。");
  }
  return finish("stl", positions, indices, "z", null);
}

/** Collect triangles from a loaded three.js scene, applying world transforms. */
function meshFromObject3D(
  format: OfficialDisplayModelFormat,
  root: THREE.Object3D,
  scale: number,
  upAxis: OfficialDisplayModelUpAxis,
  unit: OfficialDisplayModelUnit | null
): OfficialDisplayModelFormatResult {
  root.updateMatrixWorld(true);
  const positions: number[] = [];
  const indices: number[] = [];
  const v = new THREE.Vector3();
  let tooBig = false;
  root.traverse((obj) => {
    if (tooBig) return;
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const pos = mesh.geometry.getAttribute("position");
    if (!pos) return;
    const index = mesh.geometry.getIndex();
    const triCount = Math.floor((index ? index.count : pos.count) / 3);
    if (indices.length / 3 + triCount > OFFICIAL_DISPLAY_MODEL_MAX_TRIANGLES) {
      tooBig = true;
      return;
    }
    const base = positions.length / 3;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos as THREE.BufferAttribute, i).applyMatrix4(mesh.matrixWorld);
      positions.push(v.x * scale, v.y * scale, v.z * scale);
    }
    for (let t = 0; t < triCount * 3; t++) {
      indices.push(base + (index ? index.getX(t) : t));
    }
  });
  if (tooBig) return tooMany(format);
  return finish(format, positions, indices, upAxis, unit);
}

function parseGltf(format: "gltf" | "glb", buffer: ArrayBuffer): Promise<OfficialDisplayModelFormatResult> {
  return import("three/examples/jsm/loaders/GLTFLoader.js").then(
    ({ GLTFLoader }) =>
      new Promise<OfficialDisplayModelFormatResult>((resolve) => {
        let data: ArrayBuffer | string = buffer;
        if (format === "gltf") {
          data = new TextDecoder().decode(buffer);
          try {
            const json = JSON.parse(data as string) as {
              buffers?: { uri?: string }[];
              extensionsRequired?: string[];
            };
            const external = (json.buffers ?? []).some(
              (b) => typeof b.uri === "string" && !b.uri.startsWith("data:")
            );
            if (external) {
              resolve(
                fail(
                  format,
                  "this .gltf refers to separate files. Export it as a single .glb file and import that.",
                  "此 .gltf 引用了其他獨立檔案。請匯出為單一 .glb 檔案再匯入。"
                )
              );
              return;
            }
          } catch {
            resolve(fail(format, "the file is not valid glTF JSON.", "檔案不是有效的 glTF JSON。"));
            return;
          }
        }
        try {
          new GLTFLoader().parse(
            data,
            "",
            (gltf) => resolve(meshFromObject3D(format, gltf.scene, 1, "y", "m")),
            () =>
              resolve(
                fail(
                  format,
                  "the file could not be read. Compressed glTF (Draco / meshopt) is not supported; export an uncompressed file.",
                  "無法讀取檔案。不支援壓縮的 glTF（Draco／meshopt），請匯出未壓縮的檔案。"
                )
              )
          );
        } catch {
          resolve(fail(format, "the file could not be read.", "無法讀取檔案。"));
        }
      })
  );
}

async function parseDae(buffer: ArrayBuffer): Promise<OfficialDisplayModelFormatResult> {
  const text = new TextDecoder().decode(buffer);
  if (!/<COLLADA[\s>]/i.test(text)) return fail("dae", "the file is not a Collada file.", "檔案不是 Collada 檔案。");
  try {
    const { ColladaLoader } = await import("three/examples/jsm/loaders/ColladaLoader.js");
    const result = new ColladaLoader().parse(text, "");
    if (!result?.scene) return fail("dae", "the file could not be read.", "無法讀取檔案。");
    // The loader already applies the up axis (to Y-up) and the file unit (to metres).
    return meshFromObject3D("dae", result.scene, 1, "y", "m");
  } catch {
    return fail("dae", "the file could not be read.", "無法讀取檔案。");
  }
}

function fbxUpAxis(buffer: ArrayBuffer): OfficialDisplayModelUpAxis {
  // ASCII FBX: P: "UpAxis", "int", "Integer", "",2  (2 = Z). Binary FBX stores the same property.
  const head = new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 20));
  const isBinary = String.fromCharCode(...head.slice(0, 18)) === "Kaydara FBX Binary";
  if (!isBinary) {
    const text = new TextDecoder().decode(buffer);
    const m = /"UpAxis"\s*,\s*"int"\s*,\s*"Integer"\s*,\s*""\s*,\s*(\d)/.exec(text);
    if (m) return m[1] === "2" ? "z" : "y";
    return "y";
  }
  const bytes = new Uint8Array(buffer);
  const needle = new TextEncoder().encode("UpAxis");
  outer: for (let i = 0; i + needle.length < bytes.length; i++) {
    for (let j = 0; j < needle.length; j++) if (bytes[i + j] !== needle[j]) continue outer;
    // Search a short window after the name for an int32 property value ('I' type code).
    const end = Math.min(bytes.length - 5, i + needle.length + 80);
    for (let k = i + needle.length; k < end; k++) {
      if (bytes[k] === 0x49 /* 'I' */) {
        const val = new DataView(buffer).getInt32(k + 1, true);
        if (val === 0 || val === 1 || val === 2) return val === 2 ? "z" : "y";
        break;
      }
    }
    break;
  }
  return "y";
}

async function parseFbx(buffer: ArrayBuffer): Promise<OfficialDisplayModelFormatResult> {
  try {
    const { FBXLoader } = await import("three/examples/jsm/loaders/FBXLoader.js");
    const group = new FBXLoader().parse(buffer, "");
    const factor = (group.userData as { unitScaleFactor?: number }).unitScaleFactor;
    const known = typeof factor === "number" && Number.isFinite(factor) && factor > 0;
    // FBX UnitScaleFactor is centimetres per file unit.
    const scale = known ? factor! / 100 : 1;
    return meshFromObject3D("fbx", group, scale, fbxUpAxis(buffer), known ? "m" : null);
  } catch {
    return fail("fbx", "the file could not be read.", "無法讀取檔案。");
  }
}


type AseBlock = { name: string; start: number; end: number };

/** Direct child `{ ... }` blocks of text[from, to), with their keyword names. */
function aseChildBlocks(text: string, from: number, to: number): AseBlock[] {
  const out: AseBlock[] = [];
  let i = from;
  while (i < to) {
    const c = text[i]!;
    if (c === '"') {
      const q = text.indexOf('"', i + 1);
      i = q < 0 ? to : q + 1;
      continue;
    }
    if (c === "*") {
      let j = i + 1;
      while (j < to && /[A-Za-z0-9_]/.test(text[j]!)) j++;
      const name = text.slice(i + 1, j).toUpperCase();
      let k = j;
      while (k < to && (text[k] === " " || text[k] === "\t" || text[k] === "\r" || text[k] === "\n")) k++;
      if (text[k] === "{") {
        let depth = 1;
        let e = k + 1;
        while (e < to && depth > 0) {
          const d = text[e]!;
          if (d === '"') {
            const q = text.indexOf('"', e + 1);
            e = q < 0 ? to : q + 1;
            continue;
          }
          if (d === "{") depth++;
          else if (d === "}") depth--;
          e++;
        }
        if (depth !== 0) return out.concat([{ name, start: k + 1, end: to }]);
        out.push({ name, start: k + 1, end: e - 1 });
        i = e;
        continue;
      }
      i = j;
      continue;
    }
    i++;
  }
  return out;
}

function looksBinary(bytes: Uint8Array): boolean {
  const n = Math.min(bytes.length, 65536);
  let odd = 0;
  for (let i = 0; i < n; i++) {
    const b = bytes[i]!;
    if (b === 0) return true;
    if (b < 0x09 || (b > 0x0d && b < 0x20)) odd++;
  }
  return n > 0 && odd / n > 0.01;
}

/**
 * Parse ASCII ASE (3ds Max ASCII Scene Export). Mesh vertices are stored in
 * world coordinates, so they are kept as written (NODE_TM is not applied
 * again). Materials, textures, colours, normals, shapes, and animation are ignored.
 */
export function parseOfficialAseMesh(buffer: ArrayBuffer): OfficialDisplayModelFormatResult {
  const bytes = new Uint8Array(buffer);
  let offset = 0;
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) offset = 3;
  if (looksBinary(bytes.subarray(offset))) {
    return fail("ase", "the file is binary, not an ASCII ASE scene.", "檔案是二進位檔，不是 ASCII ASE 場景。");
  }
  const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes.subarray(offset));
  if (!/^\s*\*3DSMAX_ASCIIEXPORT\b/i.test(text)) {
    return fail("ase", "the file is not a 3ds Max ASCII (ASE) scene.", "檔案不是 3ds Max ASCII（ASE）場景。");
  }
  const positions: number[] = [];
  const indices: number[] = [];
  const top = aseChildBlocks(text, 0, text.length);
  for (const obj of top) {
    if (obj.name !== "GEOMOBJECT") continue;
    for (const mesh of aseChildBlocks(text, obj.start, obj.end)) {
      // Only the static *MESH block; *MESH_ANIMATION and others are ignored.
      if (mesh.name !== "MESH") continue;
      const verts = new Map<number, [number, number, number]>();
      const faces: [number, number, number][] = [];
      for (const part of aseChildBlocks(text, mesh.start, mesh.end)) {
        const body = text.slice(part.start, part.end);
        if (part.name === "MESH_VERTEX_LIST") {
          const re = /\*MESH_VERTEX\s+(\d+)\s+(\S+)\s+(\S+)\s+(\S+)/gi;
          let m: RegExpExecArray | null;
          while ((m = re.exec(body))) {
            const x = Number(m[2]);
            const y = Number(m[3]);
            const z = Number(m[4]);
            if (![x, y, z].every(Number.isFinite)) {
              return fail("ase", "the file has an invalid vertex.", "檔案有無效的頂點。");
            }
            verts.set(Number(m[1]), [x, y, z]);
          }
        } else if (part.name === "MESH_FACE_LIST") {
          const re = /\*MESH_FACE\b([^\n\r]*)/gi;
          let m: RegExpExecArray | null;
          while ((m = re.exec(body))) {
            const f = /\bA:\s*(\d+)\s+B:\s*(\d+)\s+C:\s*(\d+)/i.exec(m[1]!);
            if (!f) return fail("ase", "the file has an invalid face.", "檔案有無效的面。");
            faces.push([Number(f[1]), Number(f[2]), Number(f[3])]);
            if (indices.length / 3 + faces.length > OFFICIAL_DISPLAY_MODEL_MAX_TRIANGLES) return tooMany("ase");
          }
        }
      }
      if (!faces.length) continue;
      const remap = new Map<number, number>();
      const localIndex = (v: number): number | null => {
        let idx = remap.get(v);
        if (idx != null) return idx;
        const p = verts.get(v);
        if (!p) return null;
        idx = positions.length / 3;
        positions.push(p[0], p[1], p[2]);
        remap.set(v, idx);
        return idx;
      };
      for (const f of faces) {
        for (const v of f) {
          const idx = localIndex(v);
          if (idx == null) {
            return fail("ase", "a face refers to a vertex that is not in the file.", "有面引用了檔案中不存在的頂點。");
          }
          indices.push(idx);
        }
      }
    }
  }
  return finish("ase", positions, indices, "z", null);
}

/** Convert a non-OBJ display model file to the stored mesh. */
export async function parseOfficialDisplayModelFile(
  format: Exclude<OfficialDisplayModelFormat, "obj">,
  buffer: ArrayBuffer
): Promise<OfficialDisplayModelFormatResult> {
  if (!buffer.byteLength) return fail(format, "the file is empty.", "檔案是空的。");
  if (buffer.byteLength > OFFICIAL_DISPLAY_MODEL_MAX_FILE_BYTES) {
    return fail(format, "the file is too large to import.", "檔案太大，無法匯入。");
  }
  if (format === "stl") return parseOfficialStlMesh(buffer);
  if (format === "gltf" || format === "glb") return parseGltf(format, buffer);
  if (format === "dae") return parseDae(buffer);
  if (format === "ase") return parseOfficialAseMesh(buffer);
  if (format === "ply") {
    try {
      const r = parsePlyToMesh(buffer);
      if (!r.ok) return fail("ply", r.en, r.zh);
      return finish("ply", r.positions, r.indices, "z", null);
    } catch {
      return fail("ply", "the file could not be read.", "無法讀取檔案。");
    }
  }
  if (format === "3mf") {
    try {
      const r = parse3mfToMesh(buffer);
      if (!r.ok) return fail("3mf", r.en, r.zh);
      return finish("3mf", r.positions, r.indices, "z", "m");
    } catch {
      return fail("3mf", "the file could not be read.", "無法讀取檔案。");
    }
  }
  return parseFbx(buffer);
}

export type { OfficialObjParseResult };
