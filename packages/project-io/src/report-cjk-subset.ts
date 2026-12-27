/**
 * Per-report subset of Droid Sans Fallback for official Full PDF name glyphs.
 * Embeds only the characters needed in that report (plus official ZH chrome when
 * the report is Traditional Chinese), so PDFs stay small.
 */

import type { jsPDF } from "jspdf";
import type { PhotometricData } from "../../photometry/src/types";
import type { ProjectSceneV2 } from "./types";
import { reportChromeCjkText } from "./report-lang";

/** Characters that Source Sans 3 cannot draw and that belong in the CJK fallback face. */
export function textNeedsCjkFont(text: string): boolean {
  return /[\u2e80-\u2eff\u2f00-\u2fdf\u2ff0-\u2fff\u3000-\u303f\u3040-\u30ff\u3100-\u312f\u31c0-\u31ef\u31f0-\u31ff\u3200-\u32ff\u3300-\u33ff\u3400-\u4dbf\u4e00-\u9fff\ua960-\ua97f\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/.test(
    text
  );
}
/** Unique user-entered strings that already appear in the official Full PDF. */
export function collectReportUserText(input: {
  projectName?: string;
  orgName?: string;
  website?: string;
  scene?: ProjectSceneV2;
  photometry?: Record<string, PhotometricData | undefined>;
  results?: {
    wallsByRoomId?: Record<string, Array<{ name?: string }>>;
    taskAreasByRoomId?: Record<string, Array<{ name?: string }>>;
    calcSurfacesByRoomId?: Record<string, Array<{ name?: string }>>;
    verticalCalcSurfacesByRoomId?: Record<string, Array<{ name?: string }>>;
    tiltedCalcSurfacesByRoomId?: Record<string, Array<{ name?: string }>>;
    byRoomId?: Record<string, { ugrObservers?: Array<{ name?: string }> }>;
    ceilingsByRoomId?: Record<string, { name?: string }>;
    outdoorAreasByStoreyId?: Record<string, Array<{ name?: string }>>;
    obtrusiveObserversByStoreyId?: Record<string, Array<{ name?: string }>>;
  };
}): string {
  const chunks: string[] = [];
  const add = (value: unknown) => {
    if (typeof value === "string" && value.trim()) chunks.push(value);
  };
  add(input.projectName);
  add(input.orgName);
  add((input.scene as { ui?: { reportCompanyName?: unknown } } | undefined)?.ui?.reportCompanyName);
  const layoutUi = (input.scene as { ui?: Record<string, unknown> } | undefined)?.ui;
  for (const key of [
    "reportClientName",
    "reportProjectReference",
    "reportPreparedBy",
    "reportCheckedBy",
    "reportFooterNote",
  ]) {
    add(layoutUi?.[key]);
  }
  add(input.website);
  for (const storey of input.scene?.storeys ?? []) add(storey.name);
  for (const room of input.scene?.rooms ?? []) add(room.name);
  for (const inst of input.scene?.instances ?? []) add(inst.name);
  for (const photo of Object.values(input.photometry ?? {})) {
    if (!photo) continue;
    add(photo.manufacturer);
    add(photo.catalogNumber);
    add(photo.description);
  }
  for (const walls of Object.values(input.results?.wallsByRoomId ?? {})) {
    for (const wall of walls ?? []) add(wall.name);
  }
  for (const tasks of Object.values(input.results?.taskAreasByRoomId ?? {})) {
    for (const task of tasks ?? []) add(task.name);
  }
  for (const surfaces of Object.values(input.results?.calcSurfacesByRoomId ?? {})) {
    for (const surface of surfaces ?? []) add(surface.name);
  }
  for (const surfaces of Object.values(input.results?.verticalCalcSurfacesByRoomId ?? {})) {
    for (const surface of surfaces ?? []) add(surface.name);
  }
  for (const surfaces of Object.values(input.results?.tiltedCalcSurfacesByRoomId ?? {})) {
    for (const s of surfaces) add(s?.name);
  }
  for (const roomRes of Object.values(input.results?.byRoomId ?? {})) {
    for (const o of roomRes.ugrObservers ?? []) {
      if (o?.name) add(o.name);
    }
  }
  for (const ceiling of Object.values(input.results?.ceilingsByRoomId ?? {})) {
    add(ceiling?.name);
  }
  for (const task of input.scene?.taskAreas ?? []) add(task.name);
  for (const surface of input.scene?.calcSurfaces ?? []) add(surface.name);
  for (const surface of input.scene?.verticalCalcSurfaces ?? []) add(surface.name);
  for (const surface of input.scene?.tiltedCalcSurfaces ?? []) add(surface.name);
  const extra = input.scene as
    | (ProjectSceneV2 & {
        outdoorAreas?: Array<{ name?: string }>;
        sportsAreas?: Array<{ name?: string }>;
        roads?: Array<{ name?: string }>;
        escapeRoutes?: Array<{ name?: string }>;
        antiPanicAreas?: Array<{ name?: string }>;
        lightingSensors?: Array<{ name?: string }>;
        obtrusiveObservers?: Array<{ name?: string }>;
      })
    | undefined;
  for (const list of [
    extra?.outdoorAreas,
    extra?.sportsAreas,
    extra?.roads,
    extra?.escapeRoutes,
    extra?.antiPanicAreas,
    extra?.lightingSensors,
    extra?.obtrusiveObservers,
  ]) {
    for (const item of list ?? []) add(item?.name);
  }
  for (const list of Object.values(input.results?.outdoorAreasByStoreyId ?? {})) {
    for (const a of list ?? []) add(a?.name);
  }
  for (const list of Object.values(input.results?.obtrusiveObserversByStoreyId ?? {})) {
    for (const a of list ?? []) add(a?.name);
  }
  return chunks.join("\n");
}

export function reportNeedsCjkFont(input: Parameters<typeof collectReportUserText>[0], lang: "en" | "zh"): boolean {
  return lang === "zh" || textNeedsCjkFont(collectReportUserText(input));
}

/** Characters that must be in the embedded CJK subset for this report. */
export function reportNeededCjkText(input: Parameters<typeof collectReportUserText>[0], lang: "en" | "zh"): string {
  const ascii: string[] = [];
  for (let i = 32; i <= 126; i++) ascii.push(String.fromCharCode(i));
  const parts = [ascii.join(""), collectReportUserText(input)];
  if (lang === "zh") parts.push(reportChromeCjkText());
  return uniqueChars(parts.join(""));
}

export function uniqueChars(text: string): string {
  const seen = new Set<number>();
  let out = "";
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp == null || seen.has(cp)) continue;
    seen.add(cp);
    out += ch;
  }
  return out;
}

export function vfsToBytes(s: string): Uint8Array {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0xff;
  return out;
}

export function bytesToVfs(bytes: Uint8Array): string {
  let s = "";
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    s += String.fromCharCode(...bytes.subarray(i, Math.min(i + step, bytes.length)));
  }
  return s;
}

export function ttfMissingChars(font: Uint8Array, text: string): string[] {
  const cmap = parseBestCmap(font);
  const missing: string[] = [];
  const seen = new Set<number>();
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp == null || seen.has(cp)) continue;
    seen.add(cp);
    if (!cmap.has(cp)) missing.push(ch);
  }
  return missing;
}

export function ttfCoversText(font: Uint8Array, text: string): boolean {
  return ttfMissingChars(font, text).length === 0;
}

const ARG_1_AND_2_ARE_WORDS = 0x0001;
const WE_HAVE_A_SCALE = 0x0008;
const MORE_COMPONENTS = 0x0020;
const WE_HAVE_AN_X_AND_Y_SCALE = 0x0040;
const WE_HAVE_A_TWO_BY_TWO = 0x0080;
const WE_HAVE_INSTRUCTIONS = 0x0100;

const TABLE_TAGS_COPY_AS_IS = ["OS/2", "cvt ", "fpgm", "gasp", "name", "post", "prep"] as const;

function u16(data: Uint8Array, offset: number): number {
  return (data[offset]! << 8) | data[offset + 1]!;
}

function u32(data: Uint8Array, offset: number): number {
  return ((data[offset]! << 24) | (data[offset + 1]! << 16) | (data[offset + 2]! << 8) | data[offset + 3]!) >>> 0;
}

function i16(data: Uint8Array, offset: number): number {
  const v = u16(data, offset);
  return v & 0x8000 ? v - 0x10000 : v;
}

function writeU16(buf: number[], value: number) {
  buf.push((value >>> 8) & 0xff, value & 0xff);
}

function writeU32(buf: number[], value: number) {
  buf.push((value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff);
}

function writeU32At(data: Uint8Array, offset: number, value: number) {
  data[offset] = (value >>> 24) & 0xff;
  data[offset + 1] = (value >>> 16) & 0xff;
  data[offset + 2] = (value >>> 8) & 0xff;
  data[offset + 3] = value & 0xff;
}

function pad4(length: number): number {
  return (4 - (length & 3)) & 3;
}

function tableChecksum(data: Uint8Array, start = 0, length = data.length): number {
  let sum = 0;
  const end = start + length;
  for (let i = start; i < end; i += 4) {
    const b0 = data[i] ?? 0;
    const b1 = i + 1 < end ? (data[i + 1] ?? 0) : 0;
    const b2 = i + 2 < end ? (data[i + 2] ?? 0) : 0;
    const b3 = i + 3 < end ? (data[i + 3] ?? 0) : 0;
    sum = (sum + ((b0 << 24) | (b1 << 16) | (b2 << 8) | b3)) >>> 0;
  }
  return sum;
}

type TableRecord = { tag: string; offset: number; length: number };

function readTables(data: Uint8Array): Map<string, TableRecord> {
  const numTables = u16(data, 4);
  const tables = new Map<string, TableRecord>();
  for (let i = 0; i < numTables; i++) {
    const off = 12 + i * 16;
    const tag = String.fromCharCode(data[off]!, data[off + 1]!, data[off + 2]!, data[off + 3]!);
    tables.set(tag, { tag, offset: u32(data, off + 8), length: u32(data, off + 12) });
  }
  return tables;
}

function sliceTable(data: Uint8Array, tables: Map<string, TableRecord>, tag: string): Uint8Array | null {
  const rec = tables.get(tag);
  if (!rec) return null;
  return data.subarray(rec.offset, rec.offset + rec.length);
}

function parseBestCmap(data: Uint8Array): Map<number, number> {
  const tables = readTables(data);
  const cmap = sliceTable(data, tables, "cmap");
  if (!cmap) return new Map();
  return parseCmapTable(cmap);
}

function parseCmapTable(cmap: Uint8Array): Map<number, number> {
  const numTables = u16(cmap, 2);
  let format4: Uint8Array | null = null;
  let format12: Uint8Array | null = null;
  for (let i = 0; i < numTables; i++) {
    const off = 4 + i * 8;
    const platformID = u16(cmap, off);
    const encodingID = u16(cmap, off + 2);
    const offset = u32(cmap, off + 4);
    const format = u16(cmap, offset);
    if (format === 12 && (platformID === 3 || platformID === 0)) format12 = cmap.subarray(offset);
    if (format === 4 && (platformID === 3 || platformID === 0) && !format4) format4 = cmap.subarray(offset);
  }
  if (format12) return parseCmapFormat12(format12);
  if (format4) return parseCmapFormat4(format4);
  return new Map();
}

function parseCmapFormat4(table: Uint8Array): Map<number, number> {
  const map = new Map<number, number>();
  const segCount = u16(table, 6) / 2;
  const endOff = 14;
  const startOff = endOff + segCount * 2 + 2;
  const deltaOff = startOff + segCount * 2;
  const rangeOff = deltaOff + segCount * 2;
  for (let i = 0; i < segCount; i++) {
    const end = u16(table, endOff + i * 2);
    const start = u16(table, startOff + i * 2);
    const delta = i16(table, deltaOff + i * 2);
    const range = u16(table, rangeOff + i * 2);
    for (let cp = start; cp <= end; cp++) {
      let gid: number;
      if (range === 0) {
        gid = (cp + delta) & 0xffff;
      } else {
        const glyphOff = rangeOff + i * 2 + range + (cp - start) * 2;
        const glyph = u16(table, glyphOff);
        gid = glyph === 0 ? 0 : (glyph + delta) & 0xffff;
      }
      if (gid) map.set(cp, gid);
    }
  }
  return map;
}

function parseCmapFormat12(table: Uint8Array): Map<number, number> {
  const map = new Map<number, number>();
  const nGroups = u32(table, 12);
  for (let i = 0; i < nGroups; i++) {
    const off = 16 + i * 12;
    const startChar = u32(table, off);
    const endChar = u32(table, off + 4);
    const startGlyph = u32(table, off + 8);
    for (let cp = startChar; cp <= endChar; cp++) {
      const gid = startGlyph + (cp - startChar);
      if (gid) map.set(cp, gid);
    }
  }
  return map;
}

function parseLoca(data: Uint8Array, tables: Map<string, TableRecord>): number[] {
  const head = sliceTable(data, tables, "head")!;
  const maxp = sliceTable(data, tables, "maxp")!;
  const loca = sliceTable(data, tables, "loca")!;
  const numGlyphs = u16(maxp, 4);
  const long = u16(head, 50) === 1;
  const offsets: number[] = [];
  for (let i = 0; i <= numGlyphs; i++) {
    offsets.push(long ? u32(loca, i * 4) : u16(loca, i * 2) * 2);
  }
  return offsets;
}

function compositeComponents(glyf: Uint8Array): number[] {
  if (glyf.length < 10) return [];
  const contours = i16(glyf, 0);
  if (contours >= 0) return [];
  const ids: number[] = [];
  let offset = 10;
  while (offset + 4 <= glyf.length) {
    const flags = u16(glyf, offset);
    ids.push(u16(glyf, offset + 2));
    offset += 4;
    if (flags & ARG_1_AND_2_ARE_WORDS) offset += 4;
    else offset += 2;
    if (flags & WE_HAVE_A_SCALE) offset += 2;
    else if (flags & WE_HAVE_AN_X_AND_Y_SCALE) offset += 4;
    else if (flags & WE_HAVE_A_TWO_BY_TWO) offset += 8;
    if (flags & WE_HAVE_INSTRUCTIONS) {
      if (offset + 2 > glyf.length) break;
      offset += 2 + u16(glyf, offset);
    }
    if (!(flags & MORE_COMPONENTS)) break;
  }
  return ids;
}

function remapCompositeGlyph(glyf: Uint8Array, map: Map<number, number>): Uint8Array {
  if (glyf.length < 10 || i16(glyf, 0) >= 0) return glyf;
  const out = new Uint8Array(glyf);
  let offset = 10;
  while (offset + 4 <= out.length) {
    const flags = u16(out, offset);
    const oldId = u16(out, offset + 2);
    const next = map.get(oldId);
    if (next == null) throw new Error(`Missing composite glyph ${oldId}`);
    out[offset + 2] = (next >>> 8) & 0xff;
    out[offset + 3] = next & 0xff;
    offset += 4;
    if (flags & ARG_1_AND_2_ARE_WORDS) offset += 4;
    else offset += 2;
    if (flags & WE_HAVE_A_SCALE) offset += 2;
    else if (flags & WE_HAVE_AN_X_AND_Y_SCALE) offset += 4;
    else if (flags & WE_HAVE_A_TWO_BY_TWO) offset += 8;
    if (flags & WE_HAVE_INSTRUCTIONS) {
      if (offset + 2 > out.length) break;
      offset += 2 + u16(out, offset);
    }
    if (!(flags & MORE_COMPONENTS)) break;
  }
  return out;
}

function buildCmap(cpToGid: Map<number, number>): Uint8Array {
  const pairs = [...cpToGid.entries()].filter(([, gid]) => gid > 0).sort((a, b) => a[0] - b[0]);
  const needs12 = pairs.some(([cp]) => cp > 0xffff);
  const format4 = buildCmapFormat4(pairs.filter(([cp]) => cp <= 0xffff));
  const records: { platform: number; encoding: number; table: Uint8Array }[] = [
    { platform: 0, encoding: 3, table: format4 },
    { platform: 3, encoding: 1, table: format4 },
  ];
  if (needs12) {
    const format12 = buildCmapFormat12(pairs);
    records.push({ platform: 0, encoding: 4, table: format12 }, { platform: 3, encoding: 10, table: format12 });
  }
  const headerLen = 4 + records.length * 8;
  let offset = headerLen;
  const offsets: number[] = [];
  for (const rec of records) {
    offsets.push(offset);
    offset += rec.table.length;
  }
  const out = new Uint8Array(offset);
  out[0] = 0;
  out[1] = 0;
  out[2] = (records.length >>> 8) & 0xff;
  out[3] = records.length & 0xff;
  records.forEach((rec, i) => {
    const off = 4 + i * 8;
    out[off] = 0;
    out[off + 1] = rec.platform;
    out[off + 2] = 0;
    out[off + 3] = rec.encoding;
    writeU32At(out, off + 4, offsets[i]!);
    out.set(rec.table, offsets[i]!);
  });
  return out;
}

function buildCmapFormat4(pairs: Array<[number, number]>): Uint8Array {
  type Seg = { start: number; end: number; gids: number[] };
  const segs: Seg[] = [];
  for (const [cp, gid] of pairs) {
    const last = segs[segs.length - 1];
    if (last && cp === last.end + 1) {
      last.end = cp;
      last.gids.push(gid);
    } else {
      segs.push({ start: cp, end: cp, gids: [gid] });
    }
  }
  segs.push({ start: 0xffff, end: 0xffff, gids: [0] });
  const segCount = segs.length;
  const searchRangeActual = 2 * (2 ** Math.floor(Math.log2(segCount)));
  const entrySelector = Math.floor(Math.log2(segCount));
  const rangeShift = 2 * segCount - searchRangeActual;

  const endCodes = segs.map((s) => s.end);
  const startCodes = segs.map((s) => s.start);
  const idDeltas: number[] = [];
  const idRangeOffsets: number[] = [];
  const glyphArray: number[] = [];

  for (const seg of segs) {
    if (seg.start === 0xffff && seg.end === 0xffff) {
      idDeltas.push(1);
      idRangeOffsets.push(0);
      continue;
    }
    const consecutive = seg.gids.every((gid, i) => gid === seg.gids[0]! + i);
    if (consecutive) {
      idDeltas.push((seg.gids[0]! - seg.start) & 0xffff);
      idRangeOffsets.push(0);
    } else {
      idDeltas.push(0);
      idRangeOffsets.push(2 * (segs.length - idRangeOffsets.length + glyphArray.length));
      // range offset is relative to the offset position itself: 2 * (remaining segs including this + glyph index)
      glyphArray.push(...seg.gids);
    }
  }

  // Fix range offsets: for each seg that uses an array, offset = distance from that idRangeOffset entry to the first glyph
  let glyphCursor = 0;
  for (let i = 0; i < segs.length; i++) {
    if (idRangeOffsets[i] === 0) continue;
    const remaining = segs.length - i;
    idRangeOffsets[i] = 2 * (remaining + glyphCursor);
    glyphCursor += segs[i]!.gids.length;
  }

  const length = 16 + segCount * 8 + glyphArray.length * 2;
  const buf: number[] = [];
  writeU16(buf, 4);
  writeU16(buf, length);
  writeU16(buf, 0);
  writeU16(buf, segCount * 2);
  writeU16(buf, searchRangeActual);
  writeU16(buf, entrySelector);
  writeU16(buf, rangeShift);
  for (const end of endCodes) writeU16(buf, end);
  writeU16(buf, 0);
  for (const start of startCodes) writeU16(buf, start);
  for (const delta of idDeltas) writeU16(buf, delta);
  for (const ro of idRangeOffsets) writeU16(buf, ro);
  for (const gid of glyphArray) writeU16(buf, gid);
  return Uint8Array.from(buf);
}

function buildCmapFormat12(pairs: Array<[number, number]>): Uint8Array {
  type Group = { start: number; end: number; startGlyph: number };
  const groups: Group[] = [];
  for (const [cp, gid] of pairs) {
    const last = groups[groups.length - 1];
    if (last && cp === last.end + 1 && gid === last.startGlyph + (last.end - last.start) + 1) {
      last.end = cp;
    } else {
      groups.push({ start: cp, end: cp, startGlyph: gid });
    }
  }
  const length = 16 + groups.length * 12;
  const buf: number[] = [];
  writeU16(buf, 12);
  writeU16(buf, 0);
  writeU32(buf, length);
  writeU32(buf, 0);
  writeU32(buf, groups.length);
  for (const g of groups) {
    writeU32(buf, g.start);
    writeU32(buf, g.end);
    writeU32(buf, g.startGlyph);
  }
  return Uint8Array.from(buf);
}

function parseHmtx(hmtx: Uint8Array, hhea: Uint8Array, numGlyphs: number): Array<{ advance: number; lsb: number }> {
  const nMetrics = u16(hhea, 34);
  const metrics: Array<{ advance: number; lsb: number }> = [];
  let lastAdvance = 0;
  for (let i = 0; i < numGlyphs; i++) {
    if (i < nMetrics) {
      lastAdvance = u16(hmtx, i * 4);
      metrics.push({ advance: lastAdvance, lsb: i16(hmtx, i * 4 + 2) });
    } else {
      const lsbOff = nMetrics * 4 + (i - nMetrics) * 2;
      metrics.push({ advance: lastAdvance, lsb: i16(hmtx, lsbOff) });
    }
  }
  return metrics;
}

function buildHmtx(metrics: Array<{ advance: number; lsb: number }>): Uint8Array {
  const buf: number[] = [];
  for (const m of metrics) {
    writeU16(buf, m.advance);
    writeU16(buf, m.lsb < 0 ? m.lsb + 0x10000 : m.lsb);
  }
  return Uint8Array.from(buf);
}

function parseVmtx(vmtx: Uint8Array, vhea: Uint8Array, numGlyphs: number): Array<{ advance: number; lsb: number }> {
  return parseHmtx(vmtx, vhea, numGlyphs);
}

function assembleFont(tables: Array<{ tag: string; data: Uint8Array }>): Uint8Array {
  const sorted = [...tables].sort((a, b) => (a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0));
  const numTables = sorted.length;
  let searchRange = 1;
  let entrySelector = 0;
  while (searchRange * 2 <= numTables) {
    searchRange *= 2;
    entrySelector += 1;
  }
  searchRange *= 16;
  const rangeShift = numTables * 16 - searchRange;
  const headerSize = 12 + numTables * 16;
  let offset = headerSize;
  const records: Array<{ tag: string; data: Uint8Array; offset: number; length: number; checksum: number }> = [];
  for (const table of sorted) {
    const length = table.data.length;
    const padded = new Uint8Array(length + pad4(length));
    padded.set(table.data);
    records.push({
      tag: table.tag,
      data: padded,
      offset,
      length,
      checksum: tableChecksum(padded, 0, padded.length),
    });
    offset += padded.length;
  }
  const out = new Uint8Array(offset);
  // sfnt version 1.0
  writeU32At(out, 0, 0x00010000);
  out[4] = (numTables >>> 8) & 0xff;
  out[5] = numTables & 0xff;
  out[6] = (searchRange >>> 8) & 0xff;
  out[7] = searchRange & 0xff;
  out[8] = (entrySelector >>> 8) & 0xff;
  out[9] = entrySelector & 0xff;
  out[10] = (rangeShift >>> 8) & 0xff;
  out[11] = rangeShift & 0xff;
  records.forEach((rec, i) => {
    const off = 12 + i * 16;
    out[off] = rec.tag.charCodeAt(0);
    out[off + 1] = rec.tag.charCodeAt(1);
    out[off + 2] = rec.tag.charCodeAt(2);
    out[off + 3] = rec.tag.charCodeAt(3);
    writeU32At(out, off + 4, rec.checksum);
    writeU32At(out, off + 8, rec.offset);
    writeU32At(out, off + 12, rec.length);
    out.set(rec.data, rec.offset);
  });
  const head = records.find((r) => r.tag === "head");
  if (head) {
    writeU32At(out, head.offset + 8, 0);
    const sum = tableChecksum(out);
    writeU32At(out, head.offset + 8, (0xb1b0afba - sum) >>> 0);
  }
  return out;
}

/**
 * Build a small TrueType subset containing .notdef plus every available glyph
 * for the characters in `text`. Characters missing from the source font stay missing.
 */
export function subsetTtf(source: Uint8Array, text: string): Uint8Array {
  const tables = readTables(source);
  const cmapTable = sliceTable(source, tables, "cmap");
  const glyfTable = sliceTable(source, tables, "glyf");
  const head = sliceTable(source, tables, "head");
  const hhea = sliceTable(source, tables, "hhea");
  const hmtx = sliceTable(source, tables, "hmtx");
  const maxp = sliceTable(source, tables, "maxp");
  if (!cmapTable || !glyfTable || !head || !hhea || !hmtx || !maxp) {
    throw new Error("Source font is missing required TrueType tables");
  }
  const cmap = parseCmapTable(cmapTable);
  const loca = parseLoca(source, tables);
  const numGlyphs = loca.length - 1;
  const needed = new Set<number>([0]);
  for (const ch of uniqueChars(text)) {
    const cp = ch.codePointAt(0);
    if (cp == null) continue;
    const gid = cmap.get(cp);
    if (gid != null) needed.add(gid);
  }
  const visit = (gid: number) => {
    if (gid < 0 || gid >= numGlyphs) return;
    const start = loca[gid]!;
    const end = loca[gid + 1]!;
    if (end > start) {
      for (const child of compositeComponents(glyfTable.subarray(start, end))) {
        if (!needed.has(child)) {
          needed.add(child);
          visit(child);
        }
      }
    }
  };
  for (const gid of [...needed]) visit(gid);
  const oldGids = [...needed].sort((a, b) => a - b);
  const newOf = new Map<number, number>();
  oldGids.forEach((gid, i) => newOf.set(gid, i));

  const newGlyfParts: Uint8Array[] = [];
  const newLoca = [0];
  let glyfSize = 0;
  for (const gid of oldGids) {
    const start = loca[gid]!;
    const end = loca[gid + 1]!;
    let slice = end > start ? glyfTable.subarray(start, end) : new Uint8Array();
    if (slice.length) slice = remapCompositeGlyph(slice, newOf);
    const padded = new Uint8Array(slice.length + pad4(slice.length));
    padded.set(slice);
    newGlyfParts.push(padded);
    glyfSize += padded.length;
    newLoca.push(glyfSize);
  }
  const newGlyf = new Uint8Array(glyfSize);
  let cursor = 0;
  for (const part of newGlyfParts) {
    newGlyf.set(part, cursor);
    cursor += part.length;
  }
  const locaData = new Uint8Array((oldGids.length + 1) * 4);
  newLoca.forEach((off, i) => writeU32At(locaData, i * 4, off));

  const oldHmtx = parseHmtx(hmtx, hhea, numGlyphs);
  const newHmtx = buildHmtx(oldGids.map((gid) => oldHmtx[gid] ?? { advance: 0, lsb: 0 }));

  const newHead = new Uint8Array(head);
  newHead[50] = 0;
  newHead[51] = 1; // long loca
  writeU32At(newHead, 8, 0);

  const newMaxp = new Uint8Array(maxp);
  newMaxp[4] = (oldGids.length >>> 8) & 0xff;
  newMaxp[5] = oldGids.length & 0xff;

  const newHhea = new Uint8Array(hhea);
  newHhea[34] = (oldGids.length >>> 8) & 0xff;
  newHhea[35] = oldGids.length & 0xff;

  const cpToGid = new Map<number, number>();
  for (const ch of uniqueChars(text)) {
    const cp = ch.codePointAt(0);
    if (cp == null) continue;
    const old = cmap.get(cp);
    if (old == null) continue;
    const next = newOf.get(old);
    if (next != null) cpToGid.set(cp, next);
  }

  const outTables: Array<{ tag: string; data: Uint8Array }> = [
    { tag: "cmap", data: buildCmap(cpToGid) },
    { tag: "glyf", data: newGlyf },
    { tag: "head", data: newHead },
    { tag: "hhea", data: newHhea },
    { tag: "hmtx", data: newHmtx },
    { tag: "loca", data: locaData },
    { tag: "maxp", data: newMaxp },
  ];
  for (const tag of TABLE_TAGS_COPY_AS_IS) {
    const data = sliceTable(source, tables, tag);
    if (data) outTables.push({ tag, data: new Uint8Array(data) });
  }
  const vhea = sliceTable(source, tables, "vhea");
  const vmtx = sliceTable(source, tables, "vmtx");
  if (vhea && vmtx) {
    const oldV = parseVmtx(vmtx, vhea, numGlyphs);
    const newVhea = new Uint8Array(vhea);
    newVhea[34] = (oldGids.length >>> 8) & 0xff;
    newVhea[35] = oldGids.length & 0xff;
    outTables.push({ tag: "vhea", data: newVhea }, { tag: "vmtx", data: buildHmtx(oldGids.map((gid) => oldV[gid] ?? { advance: 0, lsb: 0 })) });
  }
  return assembleFont(outTables);
}

/** Draw CJK and Latin from the matching official faces in the same string. */
export function attachReportCjkTextFallback(doc: jsPDF, latinFamily: string, cjkFamily: string) {
  const origText = doc.text.bind(doc);
  const origWidth = doc.getTextWidth.bind(doc);
  const faceForChar = (ch: string) => (textNeedsCjkFont(ch) ? cjkFamily : latinFamily);

  const splitRuns = (text: string): Array<{ text: string; face: string }> => {
    const runs: Array<{ text: string; face: string }> = [];
    for (const ch of text) {
      const face = faceForChar(ch);
      const last = runs[runs.length - 1];
      if (last && last.face === face) last.text += ch;
      else runs.push({ face, text: ch });
    }
    return runs;
  };

  const withFace = <T>(face: string, fn: () => T): T => {
    const font = doc.getFont();
    if (font.fontName === face) return fn();
    doc.setFont(face, font.fontStyle);
    try {
      return fn();
    } finally {
      doc.setFont(font.fontName, font.fontStyle);
    }
  };

  const widthOf = (text: string): number => {
    let w = 0;
    for (const run of splitRuns(String(text))) {
      w += withFace(run.face, () => origWidth(run.text));
    }
    return w;
  };

  const wrapLine = (para: string, maxWidth: number): string[] => {
    if (maxWidth <= 0 || widthOf(para) <= maxWidth) return [para];
    const chunks: string[] = para.split(/(\s+)/).filter((part) => part.length > 0);
    const tokens: string[] = [];
    for (const chunk of chunks) {
      if (/\s/.test(chunk) || widthOf(chunk) <= maxWidth) tokens.push(chunk);
      else tokens.push(...[...chunk]);
    }
    const lines: string[] = [];
    let line = "";
    for (const token of tokens) {
      if (!line) {
        line = token;
        continue;
      }
      if (widthOf(line + token) <= maxWidth) line += token;
      else {
        lines.push(line);
        line = token.startsWith(" ") ? token.trimStart() : token;
      }
    }
    if (line) lines.push(line);
    return lines.length ? lines : [""];
  };

  const wrapText = (text: string, maxWidth: number): string[] => {
    const paras = String(text).split(/\r\n|\r|\n/);
    return paras.flatMap((para) => wrapLine(para, maxWidth));
  };

  const lineAdvance = (options?: { lineHeightFactor?: number }): number => {
    const factor = options?.lineHeightFactor ?? (typeof doc.getLineHeightFactor === "function" ? doc.getLineHeightFactor() : 1.15);
    if (typeof doc.getLineHeight === "function") {
      const h = doc.getLineHeight();
      if (options?.lineHeightFactor == null) return h;
    }
    const scale = doc.internal.scaleFactor || 1;
    return (doc.getFontSize() * factor) / scale;
  };

  const drawLine = (line: string, x: number, y: number, align?: string) => {
    const font = doc.getFont();
    let cursor = x;
    if (align === "right") cursor = x - widthOf(line);
    else if (align === "center") cursor = x - widthOf(line) / 2;
    for (const run of splitRuns(line)) {
      const w = withFace(run.face, () => origWidth(run.text));
      withFace(run.face, () => origText(run.text, cursor, y));
      cursor += w;
    }
    doc.setFont(font.fontName, font.fontStyle);
  };

  doc.getTextWidth = ((text: string) => widthOf(String(text ?? ""))) as typeof doc.getTextWidth;

  doc.splitTextToSize = ((text: string, maxWidth: number) => wrapText(String(text ?? ""), maxWidth)) as typeof doc.splitTextToSize;

  doc.text = ((text: unknown, x?: unknown, y?: unknown, options?: unknown, ...rest: unknown[]) => {
    if (typeof x !== "number" || typeof y !== "number") {
      return (origText as (...args: unknown[]) => unknown)(text, x, y, options, ...rest);
    }
    const opts = options && typeof options === "object" ? (options as Record<string, unknown>) : {};
    const lines: string[] = Array.isArray(text)
      ? (text as unknown[]).map((part) => String(part))
      : opts.maxWidth != null
        ? wrapText(String(text ?? ""), Number(opts.maxWidth))
        : String(text ?? "").split(/\r\n|\r|\n/);
    const align = typeof opts.align === "string" ? opts.align : undefined;
    const step = lineAdvance({ lineHeightFactor: typeof opts.lineHeightFactor === "number" ? opts.lineHeightFactor : undefined });
    lines.forEach((line, i) => drawLine(line, x, y + i * step, align));
    return doc;
  }) as typeof doc.text;
}
