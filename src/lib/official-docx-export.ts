/**
 * Word (DOCX, Office Open XML) export of the luminaire schedule and the
 * room results, built with the existing JSZip dependency.
 *
 * Same columns, rows, headers, and values as the CSV and XLSX exports.
 * Tables are real Word tables. Headers stay bilingual. Design assist only.
 */
import JSZip from "jszip";
import type { OfficialSheetCell, OfficialSheetTable } from "@/lib/official-csv-export";
import { officialXlsxEscape } from "@/lib/official-xlsx-export";

export const OFFICIAL_DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const XML_DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS_W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const NS_REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const NS_PKG_REL = "http://schemas.openxmlformats.org/package/2006/relationships";

function cellText(cell: OfficialSheetCell): string {
  if (cell == null) return "";
  return String(cell);
}

function paragraph(text: string, bold: boolean): string {
  const rPr = bold ? "<w:rPr><w:b/></w:rPr>" : "";
  return (
    "<w:p><w:r>" +
    rPr +
    '<w:t xml:space="preserve">' +
    officialXlsxEscape(text) +
    "</w:t></w:r></w:p>"
  );
}

function tableXml(table: OfficialSheetTable): string {
  const borders =
    "<w:tblBorders>" +
    '<w:top w:val="single" w:sz="4" w:space="0" w:color="B0B0B0"/>' +
    '<w:left w:val="single" w:sz="4" w:space="0" w:color="B0B0B0"/>' +
    '<w:bottom w:val="single" w:sz="4" w:space="0" w:color="B0B0B0"/>' +
    '<w:right w:val="single" w:sz="4" w:space="0" w:color="B0B0B0"/>' +
    '<w:insideH w:val="single" w:sz="4" w:space="0" w:color="B0B0B0"/>' +
    '<w:insideV w:val="single" w:sz="4" w:space="0" w:color="B0B0B0"/>' +
    "</w:tblBorders>";
  const rows = table.rows
    .map((row, r) => {
      const cells = row
        .map(
          (cell) =>
            '<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/></w:tcPr>' +
            paragraph(cellText(cell), r === 0) +
            "</w:tc>"
        )
        .join("");
      const header = r === 0 ? "<w:trPr><w:tblHeader/></w:trPr>" : "";
      return "<w:tr>" + header + cells + "</w:tr>";
    })
    .join("");
  return (
    '<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/>' +
    borders +
    "</w:tblPr>" +
    rows +
    "</w:tbl>"
  );
}

/** Build a .docx document with one Word table per sheet table. */
export async function officialDocxDocument(tables: OfficialSheetTable[]): Promise<Uint8Array> {
  if (tables.length === 0) throw new Error("A DOCX document needs at least one table.");
  const zip = new JSZip();
  const body = tables
    .map((table, i) => {
      const heading = paragraph(table.name, true);
      const gap = i === 0 ? "" : "<w:p/>";
      return gap + heading + tableXml(table);
    })
    .join("");

  zip.file(
    "[Content_Types].xml",
    XML_DECL +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
      "</Types>"
  );
  zip.file(
    "_rels/.rels",
    XML_DECL +
      '<Relationships xmlns="' + NS_PKG_REL + '">' +
      '<Relationship Id="rId1" Type="' + NS_REL + '/officeDocument" Target="word/document.xml"/>' +
      "</Relationships>"
  );
  zip.file(
    "word/_rels/document.xml.rels",
    XML_DECL +
      '<Relationships xmlns="' + NS_PKG_REL + '">' +
      '<Relationship Id="rId1" Type="' + NS_REL + '/styles" Target="styles.xml"/>' +
      "</Relationships>"
  );
  zip.file(
    "word/styles.xml",
    XML_DECL +
      '<w:styles xmlns:w="' + NS_W + '">' +
      '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Microsoft JhengHei"/><w:sz w:val="20"/></w:rPr></w:rPrDefault></w:docDefaults>' +
      "</w:styles>"
  );
  zip.file(
    "word/document.xml",
    XML_DECL +
      '<w:document xmlns:w="' + NS_W + '"><w:body>' +
      body +
      '<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720" w:header="360" w:footer="360" w:gutter="0"/></w:sectPr>' +
      "</w:body></w:document>"
  );

  return zip.generateAsync({
    type: "uint8array",
    compression: "DEFLATE",
    mimeType: OFFICIAL_DOCX_MIME,
  });
}
