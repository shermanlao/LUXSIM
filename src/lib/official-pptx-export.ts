/**
 * PowerPoint (PPTX, Office Open XML) export of the luminaire schedule and the
 * room results, built with the existing JSZip dependency.
 *
 * Same columns, rows, headers, and values as the CSV, XLSX, and DOCX exports.
 * Tables are real PowerPoint tables on 16:9 landscape slides. Long tables
 * continue on the next slide and repeat the header row. Design assist only.
 */
import JSZip from "jszip";
import type { OfficialSheetCell, OfficialSheetTable } from "@/lib/official-csv-export";
import { officialXlsxEscape } from "@/lib/official-xlsx-export";

export const OFFICIAL_PPTX_MIME =
  "application/vnd.openxmlformats-officedocument.presentationml.presentation";

const XML_DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const NS_A = "http://schemas.openxmlformats.org/drawingml/2006/main";
const NS_R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const NS_P = "http://schemas.openxmlformats.org/presentationml/2006/main";
const NS_PKG_REL = "http://schemas.openxmlformats.org/package/2006/relationships";

const SLIDE_W = 12192000;
const SLIDE_H = 6858000;
const MARGIN_X = 365760;
const TITLE_Y = 228600;
const TITLE_H = 457200;
const TABLE_Y = 800100;
const TABLE_BOTTOM = 6400800;
const ROW_H = 320040;
const ROWS_PER_SLIDE = Math.max(2, Math.floor((TABLE_BOTTOM - TABLE_Y) / ROW_H));

function cellText(cell: OfficialSheetCell): string {
  if (cell == null) return "";
  return String(cell);
}

type SlideSpec = { title: string; header: OfficialSheetCell[]; rows: OfficialSheetCell[][] };

function paginate(tables: OfficialSheetTable[]): SlideSpec[] {
  const slides: SlideSpec[] = [];
  const bodySlots = Math.max(1, ROWS_PER_SLIDE - 1);
  for (const table of tables) {
    const header = table.rows[0] ?? [];
    const body = table.rows.slice(1);
    if (body.length === 0) {
      slides.push({ title: table.name, header, rows: [] });
      continue;
    }
    for (let i = 0; i < body.length; i += bodySlots) {
      const part = body.slice(i, i + bodySlots);
      const continued = i > 0;
      slides.push({
        title: continued ? table.name + " (continued / 續)" : table.name,
        header,
        rows: part,
      });
    }
  }
  return slides;
}

function tc(text: string, bold: boolean): string {
  return (
    "<a:tc><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r>" +
    '<a:rPr lang="zh-HK" sz="1000"' +
    (bold ? ' b="1"' : "") +
    ' dirty="0"><a:solidFill><a:srgbClr val="1F2933"/></a:solidFill>' +
    '<a:latin typeface="Calibri"/><a:ea typeface="Microsoft JhengHei"/></a:rPr>' +
    "<a:t>" +
    officialXlsxEscape(text) +
    "</a:t></a:r></a:p></a:txBody>" +
    '<a:tcPr marL="45720" marR="45720" marT="22860" marB="22860">' +
    (bold ? '<a:solidFill><a:srgbClr val="E6EEF5"/></a:solidFill>' : "") +
    "</a:tcPr></a:tc>"
  );
}

function tableFrame(spec: SlideSpec, shapeId: number): string {
  const colCount = Math.max(1, spec.header.length, ...spec.rows.map((r) => r.length));
  const tableW = SLIDE_W - MARGIN_X * 2;
  const colW = Math.floor(tableW / colCount);
  const grid = Array.from({ length: colCount }, () => '<a:gridCol w="' + colW + '"/>').join("");
  const pad = (row: OfficialSheetCell[]) => {
    const out = row.slice();
    while (out.length < colCount) out.push("");
    return out;
  };
  const headerRow =
    '<a:tr h="' + ROW_H + '">' + pad(spec.header).map((c) => tc(cellText(c), true)).join("") + "</a:tr>";
  const bodyRows = spec.rows
    .map((row) => '<a:tr h="' + ROW_H + '">' + pad(row).map((c) => tc(cellText(c), false)).join("") + "</a:tr>")
    .join("");
  const rowsH = ROW_H * (1 + spec.rows.length);
  return (
    "<p:graphicFrame>" +
    "<p:nvGraphicFramePr>" +
    '<p:cNvPr id="' + shapeId + '" name="Table"/>' +
    "<p:cNvGraphicFramePr><a:graphicFrameLocks noGrp=\"1\"/></p:cNvGraphicFramePr>" +
    "<p:nvPr/>" +
    "</p:nvGraphicFramePr>" +
    "<p:xfrm>" +
    '<a:off x="' + MARGIN_X + '" y="' + TABLE_Y + '"/>' +
    '<a:ext cx="' + tableW + '" cy="' + rowsH + '"/>' +
    "</p:xfrm>" +
    '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table">' +
    '<a:tbl><a:tblPr firstRow="1" bandRow="1"/><a:tblGrid>' +
    grid +
    "</a:tblGrid>" +
    headerRow +
    bodyRows +
    "</a:tbl></a:graphicData></a:graphic></p:graphicFrame>"
  );
}

function titleShape(title: string): string {
  return (
    "<p:sp><p:nvSpPr>" +
    '<p:cNvPr id="2" name="Title"/>' +
    '<p:cNvSpPr txBox="1"/><p:nvPr/>' +
    "</p:nvSpPr><p:spPr>" +
    '<a:xfrm><a:off x="' + MARGIN_X + '" y="' + TITLE_Y + '"/><a:ext cx="' + (SLIDE_W - MARGIN_X * 2) + '" cy="' + TITLE_H + '"/></a:xfrm>' +
    '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/>' +
    "</p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r>" +
    '<a:rPr lang="zh-HK" sz="1800" b="1" dirty="0"><a:latin typeface="Calibri"/><a:ea typeface="Microsoft JhengHei"/></a:rPr>' +
    "<a:t>" +
    officialXlsxEscape(title) +
    "</a:t></a:r></a:p></p:txBody></p:sp>"
  );
}

function slideXml(spec: SlideSpec): string {
  return (
    XML_DECL +
    '<p:sld xmlns:a="' + NS_A + '" xmlns:r="' + NS_R + '" xmlns:p="' + NS_P + '">' +
    "<p:cSld><p:spTree>" +
    '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>' +
    "<p:grpSpPr><a:xfrm><a:off x=\"0\" y=\"0\"/><a:ext cx=\"0\" cy=\"0\"/><a:chOff x=\"0\" y=\"0\"/><a:chExt cx=\"0\" cy=\"0\"/></a:xfrm></p:grpSpPr>" +
    titleShape(spec.title) +
    tableFrame(spec, 3) +
    "</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>"
  );
}

const THEME =
  XML_DECL +
  '<a:theme xmlns:a="' + NS_A + '" name="LUXSIM">' +
  "<a:themeElements>" +
  '<a:clrScheme name="LUXSIM">' +
  '<a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1>' +
  '<a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>' +
  '<a:dk2><a:srgbClr val="1F2933"/></a:dk2>' +
  '<a:lt2><a:srgbClr val="E6EEF5"/></a:lt2>' +
  '<a:accent1><a:srgbClr val="2F6F9F"/></a:accent1>' +
  '<a:accent2><a:srgbClr val="5B8C5A"/></a:accent2>' +
  '<a:accent3><a:srgbClr val="C47B2B"/></a:accent3>' +
  '<a:accent4><a:srgbClr val="7A5EA7"/></a:accent4>' +
  '<a:accent5><a:srgbClr val="3D7A8C"/></a:accent5>' +
  '<a:accent6><a:srgbClr val="A14B4B"/></a:accent6>' +
  '<a:hlink><a:srgbClr val="0563C1"/></a:hlink>' +
  '<a:folHlink><a:srgbClr val="954F72"/></a:folHlink>' +
  "</a:clrScheme>" +
  '<a:fontScheme name="LUXSIM">' +
  '<a:majorFont><a:latin typeface="Calibri"/><a:ea typeface="Microsoft JhengHei"/><a:cs typeface=""/></a:majorFont>' +
  '<a:minorFont><a:latin typeface="Calibri"/><a:ea typeface="Microsoft JhengHei"/><a:cs typeface=""/></a:minorFont>' +
  "</a:fontScheme>" +
  '<a:fmtScheme name="LUXSIM">' +
  "<a:fillStyleLst>" +
  '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>' +
  '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>' +
  '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>' +
  "</a:fillStyleLst>" +
  "<a:lnStyleLst>" +
  '<a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>' +
  '<a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>' +
  '<a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>' +
  "</a:lnStyleLst>" +
  "<a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>" +
  "<a:bgFillStyleLst>" +
  '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>' +
  '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>' +
  '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>' +
  "</a:bgFillStyleLst>" +
  "</a:fmtScheme></a:themeElements></a:theme>";

const MASTER =
  XML_DECL +
  '<p:sldMaster xmlns:a="' + NS_A + '" xmlns:r="' + NS_R + '" xmlns:p="' + NS_P + '">' +
  "<p:cSld><p:bg><p:bgRef idx=\"1001\"><a:schemeClr val=\"bg1\"/></p:bgRef></p:bg><p:spTree>" +
  '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>' +
  "<p:grpSpPr><a:xfrm><a:off x=\"0\" y=\"0\"/><a:ext cx=\"0\" cy=\"0\"/><a:chOff x=\"0\" y=\"0\"/><a:chExt cx=\"0\" cy=\"0\"/></a:xfrm></p:grpSpPr>" +
  "</p:spTree></p:cSld>" +
  '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>' +
  '<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>' +
  "</p:sldMaster>";

const LAYOUT =
  XML_DECL +
  '<p:sldLayout xmlns:a="' + NS_A + '" xmlns:r="' + NS_R + '" xmlns:p="' + NS_P + '" type="blank" preserve="1">' +
  '<p:cSld name="Blank"><p:spTree>' +
  '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>' +
  "<p:grpSpPr><a:xfrm><a:off x=\"0\" y=\"0\"/><a:ext cx=\"0\" cy=\"0\"/><a:chOff x=\"0\" y=\"0\"/><a:chExt cx=\"0\" cy=\"0\"/></a:xfrm></p:grpSpPr>" +
  "</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>";

/** Build a .pptx presentation with the tables on 16:9 slides. */
export async function officialPptxPresentation(tables: OfficialSheetTable[]): Promise<Uint8Array> {
  if (tables.length === 0) throw new Error("A PPTX presentation needs at least one table.");
  const slides = paginate(tables);
  const zip = new JSZip();

  zip.file(
    "[Content_Types].xml",
    XML_DECL +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>' +
      '<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>' +
      '<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>' +
      '<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>' +
      slides
        .map(
          (_, i) =>
            '<Override PartName="/ppt/slides/slide' +
            (i + 1) +
            '.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>'
        )
        .join("") +
      "</Types>"
  );
  zip.file(
    "_rels/.rels",
    XML_DECL +
      '<Relationships xmlns="' + NS_PKG_REL + '">' +
      '<Relationship Id="rId1" Type="' + NS_R + '/officeDocument" Target="ppt/presentation.xml"/>' +
      "</Relationships>"
  );
  zip.file(
    "ppt/presentation.xml",
    XML_DECL +
      '<p:presentation xmlns:a="' + NS_A + '" xmlns:r="' + NS_R + '" xmlns:p="' + NS_P + '">' +
      '<p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>' +
      "<p:sldIdLst>" +
      slides.map((_, i) => '<p:sldId id="' + (256 + i) + '" r:id="rId' + (i + 2) + '"/>').join("") +
      "</p:sldIdLst>" +
      '<p:sldSz cx="' + SLIDE_W + '" cy="' + SLIDE_H + '"/>' +
      '<p:notesSz cx="6858000" cy="9144000"/>' +
      "</p:presentation>"
  );
  zip.file(
    "ppt/_rels/presentation.xml.rels",
    XML_DECL +
      '<Relationships xmlns="' + NS_PKG_REL + '">' +
      '<Relationship Id="rId1" Type="' + NS_R + '/slideMaster" Target="slideMasters/slideMaster1.xml"/>' +
      slides
        .map(
          (_, i) =>
            '<Relationship Id="rId' +
            (i + 2) +
            '" Type="' +
            NS_R +
            '/slide" Target="slides/slide' +
            (i + 1) +
            '.xml"/>'
        )
        .join("") +
      "</Relationships>"
  );
  zip.file("ppt/theme/theme1.xml", THEME);
  zip.file("ppt/slideMasters/slideMaster1.xml", MASTER);
  zip.file(
    "ppt/slideMasters/_rels/slideMaster1.xml.rels",
    XML_DECL +
      '<Relationships xmlns="' + NS_PKG_REL + '">' +
      '<Relationship Id="rId1" Type="' + NS_R + '/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>' +
      '<Relationship Id="rId2" Type="' + NS_R + '/theme" Target="../theme/theme1.xml"/>' +
      "</Relationships>"
  );
  zip.file("ppt/slideLayouts/slideLayout1.xml", LAYOUT);
  zip.file(
    "ppt/slideLayouts/_rels/slideLayout1.xml.rels",
    XML_DECL +
      '<Relationships xmlns="' + NS_PKG_REL + '">' +
      '<Relationship Id="rId1" Type="' + NS_R + '/slideMaster" Target="../slideMasters/slideMaster1.xml"/>' +
      "</Relationships>"
  );
  slides.forEach((spec, i) => {
    zip.file("ppt/slides/slide" + (i + 1) + ".xml", slideXml(spec));
    zip.file(
      "ppt/slides/_rels/slide" + (i + 1) + ".xml.rels",
      XML_DECL +
        '<Relationships xmlns="' + NS_PKG_REL + '">' +
        '<Relationship Id="rId1" Type="' + NS_R + '/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>' +
        "</Relationships>"
    );
  });

  return zip.generateAsync({
    type: "uint8array",
    compression: "DEFLATE",
    mimeType: OFFICIAL_PPTX_MIME,
  });
}
