import { describe, expect, it } from "vitest";
import { buildFullReportPdf, officialProductSheetColumns, officialTableRowHeight, REPORT_FONT, reportPdfPlainText } from "./index";
import type { ProjectSceneV2, ResultsV2 } from "./types";

function pdfText(doc: ReturnType<typeof buildFullReportPdf>): string {
  return reportPdfPlainText(doc);
}

const scene: ProjectSceneV2 = {
  version: 2,
  storeys: [{ id: "s1", name: "Storey 1", elevationM: 0, heightM: 2.8 }],
  rooms: [
    {
      id: "r1",
      storeyId: "s1",
      name: "Office",
      polygon: [
        { x: 0, y: 0 },
        { x: 4, y: 0 },
        { x: 4, y: 4 },
        { x: 0, y: 4 },
      ],
      heightM: 2.8,
      workplaneHeightM: 0.75,
      reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
      calc: { gridSpacing: 0.5, interreflection: false, bounces: 0, computeUgr: false },
    },
  ],
  underlays: [],
  fixtureLibraryIds: ["lum1"],
  instances: [
    {
      instanceId: "i1",
      luminaireId: "lum1",
      storeyId: "s1",
      roomId: "r1",
      name: "L1 1",
      position: { x: 1.2, y: 2.3, z: 2.45 },
      rotationDeg: 0,
    },
  ],
  ui: { activeStoreyId: "s1", activeRoomId: "r1", viewMode: "top", tool: "select" },
};

const results: ResultsV2 = { version: 2, byRoomId: {} };

describe("official report layout", () => {
  it("keeps the plan symbol to the right of the product table", () => {
    const cols = officialProductSheetColumns(170);
    expect(cols.tableX + cols.tableW).toBeLessThanOrEqual(cols.symbolX);
    expect(cols.symbolX + cols.symbolW).toBeLessThanOrEqual(20 + 170);
    expect(cols.symbolW).toBeLessThan(cols.tableW);
  });

  it("uses one typeface, a schedule table, and a cover QR when a share URL is set", () => {
    const doc = buildFullReportPdf({
      projectName: "Studio 5",
      scene,
      results,
      photometry: {},
      shareUrl: "https://example.test/view/token-abc",
    });
    const text = pdfText(doc);
    expect(text).toContain("Luminaire schedule");
    expect(text).not.toContain("Luminaire schedule appendix");
    expect(text).toContain("Name");
    expect(text).toContain("Storey");
    expect(text).toContain("View this project");
    expect(text).toContain("https://example.test/view/token-abc");
    expect(text).toMatch(/1\. Project summary\s+\d+/);
    expect(text).toMatch(/Luminaire schedule\s+\d+/);
    const raw = Buffer.from(doc.output("arraybuffer")).toString("latin1");
    const fonts = Object.keys(doc.getFontList());
    expect(fonts).toContain(REPORT_FONT);
    expect(raw.includes("SourceSans3") || raw.includes(REPORT_FONT)).toBe(true);
  });

  it("expands table row height so a long Article No. is fully visible", () => {
    const catalog = "L1-PS.TROFFER1200-28W-4000K-120D-R90";
    const longName = "L1-PS.TROFFER1200-28W-4000K-120D-R90-OPEN-OFFICE-FIXTURE";
    const doc = buildFullReportPdf({
      projectName: "Studio 5",
      scene: {
        ...scene,
        instances: [
          {
            ...scene.instances[0]!,
            name: longName,
            roomId: "r1",
          },
        ],
      },
      results,
      photometry: {
        lum1: {
          format: "ies",
          manufacturer: "PHILIPS",
          catalogNumber: catalog,
          description: catalog,
          luminousFlux: 3900,
          watts: 28,
          cctK: 4000,
          lampCount: 1,
          ballastFactor: 1,
          verticalAngles: [0, 90],
          horizontalAngles: [0],
          intensities: [[100, 0]],
          symmetry: "axial",
        },
      },
    });
    const text = pdfText(doc);
    const compact = text.replace(/\s+/g, "");
    expect(text).toContain("Article No.");
    expect(compact).toContain(catalog.replace(/\s+/g, ""));
    expect(compact).toContain(longName.replace(/\s+/g, ""));
    expect(officialTableRowHeight(1)).toBeGreaterThanOrEqual(7);
    expect(officialTableRowHeight(3)).toBeGreaterThan(officialTableRowHeight(1));
  });

});

  it("prints calculation objects as an aligned table with official ratio columns", () => {
    const doc = buildFullReportPdf({
      projectName: "Studio 5",
      scene,
      results: {
        version: 2,
        byRoomId: {
          r1: {
            grid: { origin: { x: 0, y: 0, z: 0.75 }, nx: 1, ny: 1, spacing: 0.5, values: [788] },
            summary: { eave: 788, emin: 154, emax: 1149, uo: 0.2 },
          },
        },
      },
      photometry: {},
    });
    const text = pdfText(doc);
    expect(text).toContain("Workplane");
    expect(text).toContain("Type");
    expect(text).toContain("Height");
    expect(text).toContain("Wall zone");
    expect(text).toContain("Eavg");
    expect(text).toContain("Emin");
    expect(text).toContain("Emax");
    expect(text).toContain("Uo (g1)");
    expect(text).toContain("g2");
    expect(text).toContain("788 lx");
    expect(text).toContain("154 lx");
    expect(text).toContain("1149 lx");
    expect(text).toContain("0.20");
    expect(text).toContain("0.13");
    expect(text).not.toMatch(/Workplane  Type  Height  Wall zone  Eavg  Emin  Emax  Uo \(g1\)  g2/);
  });

