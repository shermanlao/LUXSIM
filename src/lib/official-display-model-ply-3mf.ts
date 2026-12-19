/**
 * Display-only 3D model import: PLY and 3MF.
 *
 * Both are converted to the same stored mesh (source coordinates + triangle
 * indices) as the other display-model formats. Only geometry is read: colours,
 * materials, textures, normals, and other properties are ignored. Imported
 * models are NOT used by the lighting calculation.
 *
 * - PLY (Stanford polygon format): ASCII, binary little endian, and binary big
 *   endian. Vertex x/y/z and face vertex-index lists are read; polygons with
 *   more than 3 vertices are triangulated. PLY records no unit, so the unit is
 *   guessed from the model size (like OBJ / STL). PLY has no standard up axis;
 *   Z-up is the default (matching STL and ASE, the other unit-less mesh
 *   formats) and can be changed in Properties.
 * - 3MF: a ZIP package; the root model part is found through _rels/.rels.
 *   Build item and component transforms are applied (including the Production
 *   extension p:path to other model parts), so several objects keep their
 *   relative placement. The model unit (micron, millimeter, centimeter, inch,
 *   foot, meter; millimeter when absent) is converted to metres. The 3MF core
 *   specification uses a right-handed system with +Z as the vertical (build
 *   plate) direction, so Z-up is the default.
 */
import * as THREE from "three";
import { unzipSync } from "three/examples/jsm/libs/fflate.module.js";
import { OFFICIAL_DISPLAY_MODEL_MAX_TRIANGLES } from "@luxsim/project-io";

export type Ply3mfFormat = "ply" | "3mf";

export type Ply3mfResult =
  | { ok: true; positions: number[]; indices: number[] }
  | { ok: false; en: string; zh: string };

type Bad = { ok: false; en: string; zh: string };

const MAX_DECOMPRESSED_3MF_BYTES = 400_000_000;

function bad(en: string, zh: string): Bad {
  return { ok: false, en, zh };
}

const INVALID_VERTEX: [string, string] = ["the file has an invalid vertex.", "檔案有無效的頂點。"];
const INVALID_FACE: [string, string] = ["the file has an invalid face.", "檔案有無效的面。"];
const POINT_CLOUD: [string, string] = [
  "the file is a point cloud without faces. Only meshes with faces can be imported.",
  "檔案是沒有面的點雲。只能匯入有面的網格。",
];
const TOO_MANY: [string, string] = [
  `the model has more than ${OFFICIAL_DISPLAY_MODEL_MAX_TRIANGLES} triangles. Simplify it before importing.`,
  `模型超過 ${OFFICIAL_DISPLAY_MODEL_MAX_TRIANGLES} 個三角形，請先簡化再匯入。`,
];

/* ------------------------------------------------------------------ */
/* Polygon triangulation                                               */
/* ------------------------------------------------------------------ */

/**
 * Triangulate one polygon (indices into `positions`) and append triangles to
 * `out`. Convex / near-planar polygons use a fan; otherwise ear clipping on
 * the polygon's best-fit plane projection is used.
 */
function triangulatePolygon(positions: number[], poly: number[], out: number[]): void {
  const n = poly.length;
  if (n < 3) return;
  if (n === 3) {
    out.push(poly[0]!, poly[1]!, poly[2]!);
    return;
  }
  // Newell normal and fan validity.
  let nx = 0;
  let ny = 0;
  let nz = 0;
  for (let i = 0; i < n; i++) {
    const a = poly[i]! * 3;
    const b = poly[(i + 1) % n]! * 3;
    nx += (positions[a + 1]! - positions[b + 1]!) * (positions[a + 2]! + positions[b + 2]!);
    ny += (positions[a + 2]! - positions[b + 2]!) * (positions[a]! + positions[b]!);
    nz += (positions[a]! - positions[b]!) * (positions[a + 1]! + positions[b + 1]!);
  }
  const len = Math.hypot(nx, ny, nz);
  let fanOk = len > 0;
  if (fanOk) {
    for (let i = 1; i + 1 < n && fanOk; i++) {
      const a = poly[0]! * 3;
      const b = poly[i]! * 3;
      const c = poly[i + 1]! * 3;
      const ux = positions[b]! - positions[a]!;
      const uy = positions[b + 1]! - positions[a + 1]!;
      const uz = positions[b + 2]! - positions[a + 2]!;
      const vx = positions[c]! - positions[a]!;
      const vy = positions[c + 1]! - positions[a + 1]!;
      const vz = positions[c + 2]! - positions[a + 2]!;
      const cx = uy * vz - uz * vy;
      const cy = uz * vx - ux * vz;
      const cz = ux * vy - uy * vx;
      if (cx * nx + cy * ny + cz * nz < -1e-12 * len * Math.hypot(cx, cy, cz)) fanOk = false;
    }
  }
  if (fanOk || len === 0) {
    for (let i = 1; i + 1 < n; i++) out.push(poly[0]!, poly[i]!, poly[i + 1]!);
    return;
  }
  // Project to 2D dropping the dominant normal axis.
  const ax = Math.abs(nx);
  const ay = Math.abs(ny);
  const az = Math.abs(nz);
  const drop = ax >= ay && ax >= az ? 0 : ay >= az ? 1 : 2;
  const u = drop === 0 ? 1 : 0;
  const v = drop === 2 ? 1 : 2;
  const contour = poly.map((p) => new THREE.Vector2(positions[p * 3 + u]!, positions[p * 3 + v]!));
  let faces: number[][] = [];
  try {
    faces = THREE.ShapeUtils.triangulateShape(contour, []);
  } catch {
    faces = [];
  }
  if (!faces.length) {
    for (let i = 1; i + 1 < n; i++) out.push(poly[0]!, poly[i]!, poly[i + 1]!);
    return;
  }
  for (const f of faces) out.push(poly[f[0]!]!, poly[f[1]!]!, poly[f[2]!]!);
}

/* ------------------------------------------------------------------ */
/* PLY                                                                 */
/* ------------------------------------------------------------------ */

type PlyType = "i8" | "u8" | "i16" | "u16" | "i32" | "u32" | "f32" | "f64";

const PLY_TYPES: Record<string, PlyType> = {
  char: "i8",
  int8: "i8",
  uchar: "u8",
  uint8: "u8",
  short: "i16",
  int16: "i16",
  ushort: "u16",
  uint16: "u16",
  int: "i32",
  int32: "i32",
  uint: "u32",
  uint32: "u32",
  float: "f32",
  float32: "f32",
  double: "f64",
  float64: "f64",
};

const PLY_SIZE: Record<PlyType, number> = { i8: 1, u8: 1, i16: 2, u16: 2, i32: 4, u32: 4, f32: 4, f64: 8 };

type PlyProp =
  | { name: string; list: false; type: PlyType }
  | { name: string; list: true; countType: PlyType; itemType: PlyType };

type PlyElement = { name: string; count: number; props: PlyProp[] };

function findEndHeader(bytes: Uint8Array): { headerEnd: number; dataStart: number } | null {
  const limit = Math.min(bytes.length, 1_000_000);
  const text = new TextDecoder("latin1").decode(bytes.subarray(0, limit));
  const m = /(^|\r\n|\r|\n)end_header[ \t]*(\r\n|\r|\n|$)/.exec(text);
  if (!m) return null;
  const headerEnd = m.index + m[1]!.length;
  return { headerEnd, dataStart: m.index + m[0].length };
}

/** Parse PLY (ASCII, binary little endian, binary big endian) into positions + triangles. */
export function parsePlyToMesh(buffer: ArrayBuffer): Ply3mfResult {
  const bytes = new Uint8Array(buffer);
  let start = 0;
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) start = 3;
  const body = start ? bytes.subarray(start) : bytes;
  const headText = new TextDecoder("latin1").decode(body.subarray(0, 16));
  if (!/^ply(\r\n|\r|\n)/.test(headText)) {
    return bad("the file is not a PLY file.", "檔案不是 PLY 檔案。");
  }
  const ends = findEndHeader(body);
  if (!ends) return bad("the PLY header is incomplete (no end_header).", "PLY 檔頭不完整（沒有 end_header）。");
  const headerLines = new TextDecoder("latin1")
    .decode(body.subarray(0, ends.headerEnd))
    .split(/\r\n|\r|\n/)
    .map((l) => l.trim())
    .filter((l) => l.length);

  let format: "ascii" | "binary_little_endian" | "binary_big_endian" | null = null;
  const elements: PlyElement[] = [];
  for (const line of headerLines.slice(1)) {
    const t = line.split(/\s+/);
    const key = t[0]!.toLowerCase();
    if (key === "comment" || key === "obj_info") continue;
    if (key === "format") {
      const f = (t[1] ?? "").toLowerCase();
      if (f === "ascii" || f === "binary_little_endian" || f === "binary_big_endian") format = f;
      else return bad(`the PLY format "${t[1] ?? ""}" is not supported.`, `不支援 PLY 格式「${t[1] ?? ""}」。`);
    } else if (key === "element") {
      const count = Number(t[2]);
      if (!t[1] || !Number.isInteger(count) || count < 0) {
        return bad("the PLY header has an invalid element.", "PLY 檔頭有無效的元素。");
      }
      elements.push({ name: t[1].toLowerCase(), count, props: [] });
    } else if (key === "property") {
      const el = elements[elements.length - 1];
      if (!el) return bad("the PLY header has a property before any element.", "PLY 檔頭在元素之前有屬性。");
      if ((t[1] ?? "").toLowerCase() === "list") {
        const ct = PLY_TYPES[(t[2] ?? "").toLowerCase()];
        const it = PLY_TYPES[(t[3] ?? "").toLowerCase()];
        if (!ct || !it || !t[4]) return bad("the PLY header has an invalid list property.", "PLY 檔頭有無效的清單屬性。");
        el.props.push({ name: t[4].toLowerCase(), list: true, countType: ct, itemType: it });
      } else {
        const ty = PLY_TYPES[(t[1] ?? "").toLowerCase()];
        if (!ty || !t[2]) return bad("the PLY header has an invalid property.", "PLY 檔頭有無效的屬性。");
        el.props.push({ name: t[2].toLowerCase(), list: false, type: ty });
      }
    }
  }
  if (!format) return bad("the PLY header has no format line.", "PLY 檔頭沒有 format 行。");

  const vertexEl = elements.find((e) => e.name === "vertex");
  if (!vertexEl) return bad("the PLY file has no vertices.", "PLY 檔案沒有頂點。");
  const faceEls = elements.filter((e) => e.name === "face");
  const faceCount = faceEls.reduce((s, e) => s + e.count, 0);
  if (!faceCount) return bad(...POINT_CLOUD);
  if (faceCount > OFFICIAL_DISPLAY_MODEL_MAX_TRIANGLES) return bad(...TOO_MANY);

  const positions: number[] = [];
  const indices: number[] = [];
  /** Vertex index of the current vertex element -> stored index. */
  const coord = (x: number, y: number, z: number): Bad | null => {
    if (![x, y, z].every(Number.isFinite)) return bad(...INVALID_VERTEX);
    positions.push(x, y, z);
    return null;
  };
  const addFace = (list: number[], vertexTotal: number): Bad | null => {
    const poly: number[] = [];
    for (const v of list) {
      if (!Number.isInteger(v) || v < 0 || v >= vertexTotal) return bad(...INVALID_FACE);
      if (poly.length === 0 || poly[poly.length - 1] !== v) poly.push(v);
    }
    if (poly.length > 1 && poly[0] === poly[poly.length - 1]) poly.pop();
    if (poly.length < 3) return null;
    if (indices.length / 3 + poly.length - 2 > OFFICIAL_DISPLAY_MODEL_MAX_TRIANGLES) return bad(...TOO_MANY);
    triangulatePolygon(positions, poly, indices);
    return null;
  };

  const isFaceList = (p: PlyProp) => p.list && (p.name === "vertex_indices" || p.name === "vertex_index");

  if (format === "ascii") {
    const text = new TextDecoder("utf-8", { fatal: false }).decode(body.subarray(ends.dataStart));
    const tokens = text.split(/\s+/).filter((s) => s.length);
    let ti = 0;
    const next = (): number | null => {
      if (ti >= tokens.length) return null;
      const v = Number(tokens[ti++]);
      return Number.isFinite(v) ? v : NaN;
    };
    for (const el of elements) {
      const isVertex = el === vertexEl;
      const isFace = el.name === "face";
      for (let i = 0; i < el.count; i++) {
        let x = NaN;
        let y = NaN;
        let z = NaN;
        let face: number[] | null = null;
        for (const p of el.props) {
          if (p.list) {
            const n = next();
            if (n == null || !Number.isInteger(n) || n < 0) {
              return bad("the PLY data ends early or is invalid.", "PLY 資料提早結束或無效。");
            }
            const vals: number[] = [];
            for (let k = 0; k < n; k++) {
              const v = next();
              if (v == null || Number.isNaN(v)) {
                return bad("the PLY data ends early or is invalid.", "PLY 資料提早結束或無效。");
              }
              vals.push(v);
            }
            if (isFace && isFaceList(p)) face = vals;
          } else {
            const v = next();
            if (v == null) return bad("the PLY data ends early.", "PLY 資料提早結束。");
            if (isVertex) {
              if (p.name === "x") x = v;
              else if (p.name === "y") y = v;
              else if (p.name === "z") z = v;
            }
          }
        }
        if (isVertex) {
          const e = coord(x, y, z);
          if (e) return e;
        } else if (isFace && face) {
          const e = addFace(face, vertexEl.count);
          if (e) return e;
        }
      }
    }
  } else {
    const little = format === "binary_little_endian";
    const view = new DataView(buffer, 0);
    const base = start + ends.dataStart;
    let off = base;
    const read = (type: PlyType): number | null => {
      const size = PLY_SIZE[type];
      if (off + size > buffer.byteLength) return null;
      let v: number;
      switch (type) {
        case "i8":
          v = view.getInt8(off);
          break;
        case "u8":
          v = view.getUint8(off);
          break;
        case "i16":
          v = view.getInt16(off, little);
          break;
        case "u16":
          v = view.getUint16(off, little);
          break;
        case "i32":
          v = view.getInt32(off, little);
          break;
        case "u32":
          v = view.getUint32(off, little);
          break;
        case "f32":
          v = view.getFloat32(off, little);
          break;
        default:
          v = view.getFloat64(off, little);
      }
      off += size;
      return v;
    };
    const early = bad("the PLY data ends early or is invalid.", "PLY 資料提早結束或無效。");
    for (const el of elements) {
      const isVertex = el === vertexEl;
      const isFace = el.name === "face";
      for (let i = 0; i < el.count; i++) {
        let x = NaN;
        let y = NaN;
        let z = NaN;
        let face: number[] | null = null;
        for (const p of el.props) {
          if (p.list) {
            const n = read(p.countType);
            if (n == null || n < 0) return early;
            const vals: number[] = [];
            for (let k = 0; k < n; k++) {
              const v = read(p.itemType);
              if (v == null) return early;
              vals.push(v);
            }
            if (isFace && isFaceList(p)) face = vals;
          } else {
            const v = read(p.type);
            if (v == null) return early;
            if (isVertex) {
              if (p.name === "x") x = v;
              else if (p.name === "y") y = v;
              else if (p.name === "z") z = v;
            }
          }
        }
        if (isVertex) {
          const e = coord(x, y, z);
          if (e) return e;
        } else if (isFace && face) {
          const e = addFace(face, vertexEl.count);
          if (e) return e;
        }
      }
    }
  }
  if (!indices.length) return bad("no mesh faces were found in the file.", "檔案中找不到網格面。");
  return { ok: true, positions, indices };
}

/* ------------------------------------------------------------------ */
/* 3MF                                                                 */
/* ------------------------------------------------------------------ */

type Xml = { name: string; attrs: Record<string, string>; children: Xml[]; text: string };

function decodeXmlEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (all, e: string) => {
    const k = e.toLowerCase();
    if (k === "amp") return "&";
    if (k === "lt") return "<";
    if (k === "gt") return ">";
    if (k === "quot") return '"';
    if (k === "apos") return "'";
    const code = k.startsWith("#x") ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
    return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
  });
}

const localName = (q: string) => {
  const i = q.indexOf(":");
  return (i < 0 ? q : q.slice(i + 1)).toLowerCase();
};

/** Minimal XML reader: elements, attributes, text. Returns null on malformed markup. */
function parseXml(text: string): Xml | null {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const root: Xml = { name: "#root", attrs: {}, children: [], text: "" };
  const stack: Xml[] = [root];
  let i = 0;
  const n = src.length;
  while (i < n) {
    const lt = src.indexOf("<", i);
    if (lt < 0) break;
    if (lt > i) stack[stack.length - 1]!.text += src.slice(i, lt);
    if (src.startsWith("<!--", lt)) {
      const e = src.indexOf("-->", lt + 4);
      if (e < 0) return null;
      i = e + 3;
    } else if (src.startsWith("<![CDATA[", lt)) {
      const e = src.indexOf("]]>", lt + 9);
      if (e < 0) return null;
      stack[stack.length - 1]!.text += src.slice(lt + 9, e);
      i = e + 3;
    } else if (src.startsWith("<?", lt)) {
      const e = src.indexOf("?>", lt + 2);
      if (e < 0) return null;
      i = e + 2;
    } else if (src.startsWith("<!", lt)) {
      const e = src.indexOf(">", lt + 2);
      if (e < 0) return null;
      i = e + 1;
    } else if (src.startsWith("</", lt)) {
      const e = src.indexOf(">", lt + 2);
      if (e < 0) return null;
      const name = localName(src.slice(lt + 2, e).trim());
      const top = stack.pop();
      if (!top || stack.length === 0 || top.name !== name) return null;
      i = e + 1;
    } else {
      // Start tag: scan to '>' outside quotes.
      let j = lt + 1;
      let q = "";
      while (j < n) {
        const c = src[j]!;
        if (q) {
          if (c === q) q = "";
        } else if (c === '"' || c === "'") q = c;
        else if (c === ">") break;
        j++;
      }
      if (j >= n) return null;
      let inner = src.slice(lt + 1, j);
      const selfClosing = inner.endsWith("/");
      if (selfClosing) inner = inner.slice(0, -1);
      const m = /^\s*([^\s/>]+)/.exec(inner);
      if (!m) return null;
      const node: Xml = { name: localName(m[1]!), attrs: {}, children: [], text: "" };
      const attrRe = /([^\s=/>]+)\s*=\s*("([^"]*)"|'([^']*)')/g;
      attrRe.lastIndex = m[0].length;
      let a: RegExpExecArray | null;
      while ((a = attrRe.exec(inner))) {
        node.attrs[a[1]!.toLowerCase()] = decodeXmlEntities(a[3] ?? a[4] ?? "");
      }
      stack[stack.length - 1]!.children.push(node);
      if (!selfClosing) {
        if (stack.length > 200) return null;
        stack.push(node);
      }
      i = j + 1;
    }
  }
  if (stack.length !== 1) return null;
  return root;
}

const childrenNamed = (node: Xml, name: string) => node.children.filter((c) => c.name === name);

function attrOf(node: Xml, name: string): string | undefined {
  if (node.attrs[name] !== undefined) return node.attrs[name];
  for (const k of Object.keys(node.attrs)) if (localName(k) === name) return node.attrs[k];
  return undefined;
}

const UNIT_TO_M: Record<string, number> = {
  micron: 1e-6,
  millimeter: 0.001,
  centimeter: 0.01,
  inch: 0.0254,
  foot: 0.3048,
  meter: 1,
};

/** 3MF transform "m00 m01 m02 m10 ... m30 m31 m32": rows of a 4x3 matrix, row vectors. */
function parse3mfTransform(raw: string | undefined): THREE.Matrix4 | null | "invalid" {
  if (raw == null || !raw.trim()) return null;
  const t = raw.trim().split(/\s+/).map(Number);
  if (t.length !== 12 || !t.every(Number.isFinite)) return "invalid";
  const m = new THREE.Matrix4();
  m.set(t[0]!, t[3]!, t[6]!, t[9]!, t[1]!, t[4]!, t[7]!, t[10]!, t[2]!, t[5]!, t[8]!, t[11]!, 0, 0, 0, 1);
  return m;
}

type ThreeMfObject = { mesh: Xml | null; components: Xml | null };
type ThreeMfPart = { unitScale: number | null; objects: Map<string, ThreeMfObject>; build: Xml | null };

function normalizePartPath(p: string): string {
  return decodeURIComponent(p.trim()).replace(/^\/+/, "").replace(/\\/g, "/");
}

/** Parse a 3MF package into positions (metres) + triangles. */
export function parse3mfToMesh(buffer: ArrayBuffer): Ply3mfResult & { unitScale?: number } {
  const bytes = new Uint8Array(buffer);
  if (!(bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b)) {
    return bad("the file is not a 3MF package (ZIP).", "檔案不是 3MF 套件（ZIP）。");
  }
  let total = 0;
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, {
      filter: (f) => {
        total += f.originalSize;
        return total <= MAX_DECOMPRESSED_3MF_BYTES;
      },
    });
  } catch {
    return bad("the 3MF package could not be opened.", "無法開啟 3MF 套件。");
  }
  if (total > MAX_DECOMPRESSED_3MF_BYTES) {
    return bad("the 3MF package is too large when unpacked.", "3MF 套件解壓後太大。");
  }
  const byLower = new Map<string, string>();
  for (const k of Object.keys(files)) byLower.set(k.replace(/\\/g, "/").toLowerCase(), k);
  const readText = (path: string): string | null => {
    const k = byLower.get(normalizePartPath(path).toLowerCase());
    if (!k) return null;
    return new TextDecoder("utf-8", { fatal: false }).decode(files[k]!);
  };

  const relsName = Object.keys(files).find((k) => /(^|\/)_rels\/\.rels$/i.test(k));
  let rootPath: string | null = null;
  if (relsName) {
    const rels = parseXml(new TextDecoder().decode(files[relsName]!));
    if (rels) {
      const walk = (x: Xml) => {
        for (const c of x.children) {
          if (c.name === "relationship") {
            const type = attrOf(c, "type") ?? "";
            const target = attrOf(c, "target") ?? "";
            if (/3dmodel$/i.test(type) || (!rootPath && /\.model$/i.test(target))) {
              if (!rootPath || /3dmodel$/i.test(type)) rootPath = normalizePartPath(target);
            }
          }
          walk(c);
        }
      };
      walk(rels);
    }
  }
  if (!rootPath) {
    const guess = Object.keys(files).find((k) => /^3d\/[^/]+\.model$/i.test(k));
    if (guess) rootPath = guess;
  }
  if (!rootPath) return bad("the file is not a 3MF model (no 3D model part).", "檔案不是 3MF 模型（沒有 3D 模型部件）。");

  const parts = new Map<string, ThreeMfPart | Bad>();
  const loadPart = (path: string): ThreeMfPart | Bad => {
    const key = normalizePartPath(path).toLowerCase();
    const cached = parts.get(key);
    if (cached) return cached;
    const text = readText(path);
    if (text == null) {
      const e = bad(`the 3MF model part "${path}" is missing.`, `找不到 3MF 模型部件「${path}」。`);
      parts.set(key, e);
      return e;
    }
    const xml = parseXml(text);
    const model = xml ? childrenNamed(xml, "model")[0] : undefined;
    if (!model) {
      const e = bad("the 3MF model XML is not valid.", "3MF 模型 XML 無效。");
      parts.set(key, e);
      return e;
    }
    const unitRaw = (attrOf(model, "unit") ?? "millimeter").trim().toLowerCase();
    const unitScale = UNIT_TO_M[unitRaw] ?? null;
    const part: ThreeMfPart = { unitScale, objects: new Map(), build: childrenNamed(model, "build")[0] ?? null };
    for (const res of childrenNamed(model, "resources")) {
      for (const obj of childrenNamed(res, "object")) {
        const id = attrOf(obj, "id");
        if (id == null) continue;
        part.objects.set(id.trim(), {
          mesh: childrenNamed(obj, "mesh")[0] ?? null,
          components: childrenNamed(obj, "components")[0] ?? null,
        });
      }
    }
    parts.set(key, part);
    return part;
  };

  const root = loadPart(rootPath);
  if ("ok" in root) return root;
  if (root.unitScale == null) return bad("the 3MF model has an unknown unit.", "3MF 模型的單位不明。");
  const scale = root.unitScale;

  const positions: number[] = [];
  const indices: number[] = [];
  const v = new THREE.Vector3();

  const emitMesh = (mesh: Xml, matrix: THREE.Matrix4): Bad | null => {
    const vertsNode = childrenNamed(mesh, "vertices")[0];
    const trisNode = childrenNamed(mesh, "triangles")[0];
    if (!vertsNode || !trisNode) return null;
    const local: number[] = [];
    for (const vt of childrenNamed(vertsNode, "vertex")) {
      const x = Number(attrOf(vt, "x"));
      const y = Number(attrOf(vt, "y"));
      const z = Number(attrOf(vt, "z"));
      if (![x, y, z].every(Number.isFinite)) return bad(...INVALID_VERTEX);
      local.push(x, y, z);
    }
    const count = local.length / 3;
    const base = positions.length / 3;
    for (let i = 0; i < count; i++) {
      v.set(local[i * 3]!, local[i * 3 + 1]!, local[i * 3 + 2]!).applyMatrix4(matrix);
      positions.push(v.x * scale, v.y * scale, v.z * scale);
    }
    for (const tr of childrenNamed(trisNode, "triangle")) {
      const a = Number(attrOf(tr, "v1"));
      const b = Number(attrOf(tr, "v2"));
      const c = Number(attrOf(tr, "v3"));
      if (![a, b, c].every((k) => Number.isInteger(k) && k >= 0 && k < count)) return bad(...INVALID_FACE);
      if (indices.length / 3 + 1 > OFFICIAL_DISPLAY_MODEL_MAX_TRIANGLES) return bad(...TOO_MANY);
      indices.push(base + a, base + b, base + c);
    }
    return null;
  };

  const emitObject = (
    partPath: string,
    part: ThreeMfPart,
    id: string,
    matrix: THREE.Matrix4,
    stack: string[]
  ): Bad | null => {
    const obj = part.objects.get(id);
    if (!obj) return bad(`the 3MF build refers to a missing object (${id}).`, `3MF 構建引用了不存在的物件（${id}）。`);
    const key = `${partPath}#${id}`;
    if (stack.includes(key) || stack.length > 64) {
      return bad("the 3MF components refer to each other in a loop.", "3MF 元件互相循環引用。");
    }
    if (obj.mesh) return emitMesh(obj.mesh, matrix);
    if (obj.components) {
      for (const comp of childrenNamed(obj.components, "component")) {
        const cid = (attrOf(comp, "objectid") ?? "").trim();
        const t = parse3mfTransform(attrOf(comp, "transform"));
        if (t === "invalid") return bad("the 3MF file has an invalid transform.", "3MF 檔案有無效的變換。");
        const path = attrOf(comp, "path");
        let cp = partPath;
        let cpart = part;
        if (path && path.trim()) {
          cp = normalizePartPath(path);
          const loaded = loadPart(cp);
          if ("ok" in loaded) return loaded;
          cpart = loaded;
        }
        const m = t ? matrix.clone().multiply(t) : matrix;
        const e = emitObject(cp, cpart, cid, m, stack.concat(key));
        if (e) return e;
      }
    }
    return null;
  };

  const rootKey = normalizePartPath(rootPath).toLowerCase();
  if (root.build) {
    for (const item of childrenNamed(root.build, "item")) {
      const id = (attrOf(item, "objectid") ?? "").trim();
      const t = parse3mfTransform(attrOf(item, "transform"));
      if (t === "invalid") return bad("the 3MF file has an invalid transform.", "3MF 檔案有無效的變換。");
      const path = attrOf(item, "path");
      let pp = rootKey;
      let part = root;
      if (path && path.trim()) {
        pp = normalizePartPath(path);
        const loaded = loadPart(pp);
        if ("ok" in loaded) return loaded;
        part = loaded;
      }
      const e = emitObject(pp, part, id, t ?? new THREE.Matrix4(), []);
      if (e) return e;
    }
  }
  if (!indices.length) {
    const anyMesh = [...root.objects.values()].some((o) => o.mesh || o.components);
    if (!anyMesh) return bad("no mesh objects were found in the file.", "檔案中找不到網格物件。");
    return bad("no mesh faces were found in the file.", "檔案中找不到網格面。");
  }
  return { ok: true, positions, indices };
}
