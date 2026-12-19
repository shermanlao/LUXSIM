/**
 * Spreadsheet (XLSX, Office Open XML) export of the luminaire schedule and the
 * room results, built with the existing JSZip dependency.
 *
 * Same columns, rows, headers, and values as the CSV export
 * (official-csv-export.ts). Numbers are written as numeric cells, text as
 * inline strings. Headers stay bilingual like the CSV. Design assist only.
 */
import JSZip from "jszip";
import type { OfficialSheetCell, OfficialSheetTable } from "@/lib/official-csv-export";

export const OFFICIAL_XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const XML_DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS_MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const NS_REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const NS_PKG_REL = "http://schemas.openxmlformats.org/package/2006/relationships";

/** Escape text for XML and drop characters that are not allowed in XML 1.0. */
export function officialXlsxEscape(text: string): string {
  let out = "";
  for (const ch of text) {
    const code = ch.codePointAt(0)!;
    const allowed =
      code === 0x9 ||
      code === 0xa ||
      code === 0xd ||
      (code >= 0x20 && code <= 0xd7ff) ||
      (code >= 0xe000 && code <= 0xfffd) ||
      code >= 0x10000;
    if (!allowed) continue;
    if (ch === "&") out += "&amp;";
    else if (ch === "<") out += "&lt;";
    else if (ch === ">") out += "&gt;";
    else if (ch === '"') out += "&quot;";
    else out += ch;
  }
  return out;
}

/** Excel sheet name: at most 31 characters, none of : \ / ? * [ ]. */
export function officialXlsxSheetName(name: string, fallback: string): string {
  const cleaned = name.replace(/[:\\?*[\]]/g, " ").replace(/\//g, "／").replace(/\s+/g, " ").trim();
  const cut = Array.from(cleaned || fallback).slice(0, 31).join("").trim();
  return cut || fallback;
}

function columnLetter(index: number): string {
  let n = index + 1;
  let s = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function numericValue(cell: OfficialSheetCell): number | null {
  if (typeof cell === "number") return Number.isFinite(cell) ? cell : null;
  if (typeof cell === "string" && /^-?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(cell.trim()) && cell.trim() !== "") {
    const n = Number(cell);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function cellXml(
  ref: string,
  cell: OfficialSheetCell,
  numeric: boolean,
  header: boolean
): string {
  const style = header ? ' s="1"' : "";
  if (cell == null || cell === "") return "";
  if (numeric && !header) {
    const n = numericValue(cell);
    if (n != null) return `<c r="${ref}"${style}><v>${n}</v></c>`;
  }
  const text = String(cell);
  return `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${officialXlsxEscape(text)}</t></is></c>`;
}

function sheetXml(table: OfficialSheetTable): string {
  const numeric = new Set(table.numericColumns);
  const colCount = table.rows.reduce((m, r) => Math.max(m, r.length), 0);
  const cols =
    colCount > 0
      ? `<cols>${Array.from({ length: colCount }, (_, i) => {
          const width = Math.min(
            60,
            Math.max(10, ...table.rows.map((r) => displayWidth(r[i]))) + 2
          );
          return `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`;
        }).join("")}</cols>`
      : "";
  const rows = table.rows
    .map((row, r) => {
      const cells = row
        .map((cell, c) => cellXml(`${columnLetter(c)}${r + 1}`, cell, numeric.has(c), r === 0))
        .join("");
      return `<row r="${r + 1}">${cells}</row>`;
    })
    .join("");
  const lastCol = columnLetter(Math.max(0, colCount - 1));
  const lastRow = Math.max(1, table.rows.length);
  return (
    XML_DECL +
    `<worksheet xmlns="${NS_MAIN}" xmlns:r="${NS_REL}">` +
    `<dimension ref="A1:${lastCol}${lastRow}"/>` +
    `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<sheetFormatPr defaultRowHeight="15"/>` +
    cols +
    `<sheetData>${rows}</sheetData>` +
    `</worksheet>`
  );
}

function displayWidth(cell: OfficialSheetCell): number {
  if (cell == null) return 0;
  let w = 0;
  for (const ch of String(cell)) w += ch.codePointAt(0)! > 0x2e7f ? 2 : 1;
  return w;
}

const STYLES_XML =
  XML_DECL +
  `<styleSheet xmlns="${NS_MAIN}">` +
  `<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>` +
  `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>` +
  `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
  `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
  `<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>` +
  `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>` +
  `</styleSheet>`;

/** Build an .xlsx workbook with one worksheet per table. */
export async function officialXlsxWorkbook(tables: OfficialSheetTable[]): Promise<Uint8Array> {
  if (tables.length === 0) throw new Error("An XLSX workbook needs at least one sheet.");
  const zip = new JSZip();
  const used = new Set<string>();
  const names = tables.map((t, i) => {
    let name = officialXlsxSheetName(t.name, `Sheet${i + 1}`);
    let k = 2;
    while (used.has(name.toLowerCase())) {
      const suffix = ` (${k++})`;
      name = officialXlsxSheetName(name.slice(0, 31 - suffix.length) + suffix, `Sheet${i + 1}`);
    }
    used.add(name.toLowerCase());
    return name;
  });

  zip.file(
    "[Content_Types].xml",
    XML_DECL +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
      tables
        .map(
          (_, i) =>
            `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
        )
        .join("") +
      `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
      `</Types>`
  );
  zip.file(
    "_rels/.rels",
    XML_DECL +
      `<Relationships xmlns="${NS_PKG_REL}">` +
      `<Relationship Id="rId1" Type="${NS_REL}/officeDocument" Target="xl/workbook.xml"/>` +
      `</Relationships>`
  );
  zip.file(
    "xl/workbook.xml",
    XML_DECL +
      `<workbook xmlns="${NS_MAIN}" xmlns:r="${NS_REL}"><sheets>` +
      names
        .map((n, i) => `<sheet name="${officialXlsxEscape(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
        .join("") +
      `</sheets></workbook>`
  );
  zip.file(
    "xl/_rels/workbook.xml.rels",
    XML_DECL +
      `<Relationships xmlns="${NS_PKG_REL}">` +
      tables
        .map(
          (_, i) =>
            `<Relationship Id="rId${i + 1}" Type="${NS_REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
        )
        .join("") +
      `<Relationship Id="rId${tables.length + 1}" Type="${NS_REL}/styles" Target="styles.xml"/>` +
      `</Relationships>`
  );
  zip.file("xl/styles.xml", STYLES_XML);
  tables.forEach((t, i) => zip.file(`xl/worksheets/sheet${i + 1}.xml`, sheetXml(t)));

  return zip.generateAsync({
    type: "uint8array",
    compression: "DEFLATE",
    mimeType: OFFICIAL_XLSX_MIME,
  });
}
