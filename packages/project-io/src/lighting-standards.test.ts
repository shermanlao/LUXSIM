import { describe, expect, it } from "vitest";
import { evaluateEn12464 } from "./en12464";
import type { CalcResults } from "../../solver/src/types";
import {
  DEFAULT_LIGHTING_STANDARD_ID,
  LIGHTING_STANDARD_IDS,
  LIGHTING_STANDARD_OPTIONS,
  assistTemplateBilingualLabel,
  assistTemplatesForStandard,
  getAssistTemplate,
  getEn12464Template,
  lightingStandardAssistHeading,
  lightingStandardFromUi,
  parseLightingStandardId,
  withProjectLightingStandard,
} from "./lighting-standards";

const results: CalcResults = {
  version: 1,
  grid: {
    originX: 0,
    originY: 0,
    spacing: 0.5,
    nx: 2,
    ny: 2,
    z: 0.75,
    lux: [650, 650, 650, 650],
  },
  summary: {
    eave: 650,
    emin: 600,
    emax: 700,
    uo: 600 / 650,
    ugr: 18,
    lpd: 5,
    totalWatts: 30,
    areaM2: 6,
  },
  meta: {
    interreflection: true,
    bounces: 2,
    calculatedAt: "2026-01-01T00:00:00.000Z",
    disclaimer: "test",
  },
};

describe("lighting standard ids", () => {
  it("defaults to EN 12464-1:2021 and leaves omitted/legacy projects on that standard", () => {
    expect(DEFAULT_LIGHTING_STANDARD_ID).toBe("en-12464-1-2021");
    expect(parseLightingStandardId("en-12464-1-2021")).toBe("en-12464-1-2021");
    expect(parseLightingStandardId("en-12464-1-2011")).toBe("en-12464-1-2011");
    expect(parseLightingStandardId("asr-a3-4-2011")).toBe("asr-a3-4-2011");
    expect(parseLightingStandardId("ies-indoor")).toBe("ies-indoor");
    expect(parseLightingStandardId("as-nzs-1680-1-2006")).toBe("as-nzs-1680-1-2006");
    expect(parseLightingStandardId(undefined)).toBeNull();
    expect(parseLightingStandardId("")).toBeNull();
    expect(parseLightingStandardId("en-12464-2-2014")).toBeNull();
    expect(parseLightingStandardId("as-nzs-1680-2-2018")).toBeNull();
    expect(lightingStandardFromUi(undefined)).toBe("en-12464-1-2021");
    expect(lightingStandardFromUi({})).toBe("en-12464-1-2021");
    expect(lightingStandardFromUi({ lightingStandard: "en-12464-1-2011" })).toBe("en-12464-1-2011");
    expect(lightingStandardFromUi({ lightingStandard: "nope" })).toBe("en-12464-1-2021");
  });

  it("offers only indoor standards that have assist targets, with clear years", () => {
    expect([...LIGHTING_STANDARD_IDS]).toEqual(LIGHTING_STANDARD_OPTIONS.map((o) => o.id));
    const labels = LIGHTING_STANDARD_OPTIONS.map((o) => o.label).join("\n");
    expect(labels).toContain("EN 12464-1:2021");
    expect(labels).toContain("EN 12464-1:2011");
    expect(labels).toContain("ASR A3.4:2011");
    expect(labels).toContain("US / IES indoor best practice");
    expect(labels).toContain("AS/NZS 1680.1:2006");
    expect(labels).not.toMatch(/12464-2/);
    expect(labels).not.toMatch(/1680\.2/);
    expect(labels).not.toMatch(/Relux|DIALux/i);
    expect(lightingStandardAssistHeading("en-12464-1-2021")).toBe(
      "EN 12464-1:2021 assist / EN 12464-1:2021 輔助"
    );
  });

  it("stamps a new project scene without rewriting an existing omitted standard as a forced write in fromUi", () => {
    const created = withProjectLightingStandard({ ui: {} }, "as-nzs-1680-1-2006");
    expect(created.ui.lightingStandard).toBe("as-nzs-1680-1-2006");
    const legacy = { ui: { lightingStandard: undefined as string | undefined } };
    expect(legacy.ui.lightingStandard).toBeUndefined();
    expect(lightingStandardFromUi(legacy.ui)).toBe("en-12464-1-2021");
    const invalid = withProjectLightingStandard({ ui: {} }, "en-12464-2-2014");
    expect(invalid.ui.lightingStandard).toBe("en-12464-1-2021");
  });
});

describe("assist templates follow the chosen standard", () => {
  it("keeps the current EN 12464-1:2021 list as the official default", () => {
    const office = getEn12464Template("office");
    expect(office?.em).toBe(500);
    expect(office?.uo).toBe(0.6);
    expect(office?.ugrMax).toBe(19);
    const corridor = getAssistTemplate("en-12464-1-2021", "corridor");
    expect(corridor?.em).toBe(100);
    expect(corridor?.ugrMax).toBe(25);
    expect(corridor?.backgroundEm).toBe(75);
  });

  it("uses a distinct 2011 assist set where that edition differs", () => {
    const c11 = getAssistTemplate("en-12464-1-2011", "corridor");
    const c21 = getAssistTemplate("en-12464-1-2021", "corridor");
    expect(c11?.em).toBe(100);
    expect(c11?.ugrMax).toBe(28);
    expect(c11?.backgroundEm).toBeNull();
    expect(c21?.ugrMax).toBe(25);
    expect(c21?.backgroundEm).toBe(75);
    expect(getAssistTemplate("en-12464-1-2011", "lobby")?.backgroundEm).toBeNull();
    expect(getAssistTemplate("en-12464-1-2021", "lobby")?.backgroundEm).toBe(100);
    expect(getAssistTemplate("en-12464-1-2011", "office")?.em).toBe(500);
  });

  it("applies indoor assist targets for ASR A3.4, IES, and AS/NZS 1680.1", () => {
    expect(getAssistTemplate("asr-a3-4-2011", "office")?.em).toBe(500);
    expect(getAssistTemplate("asr-a3-4-2011", "corridor")?.em).toBe(50);
    expect(getAssistTemplate("asr-a3-4-2011", "office")?.ugrMax).toBeNull();
    expect(getAssistTemplate("ies-indoor", "office")?.em).toBe(400);
    expect(getAssistTemplate("ies-indoor", "corridor")?.em).toBe(50);
    expect(getAssistTemplate("ies-indoor", "classroom")?.em).toBe(400);
    expect(getAssistTemplate("as-nzs-1680-1-2006", "office")?.em).toBe(320);
    expect(getAssistTemplate("as-nzs-1680-1-2006", "corridor")?.em).toBe(40);
    expect(getAssistTemplate("as-nzs-1680-1-2006", "classroom")?.em).toBe(240);
    expect(getAssistTemplate("as-nzs-1680-1-2006", "office")?.uo).toBe(0.7);
  });

  it("evaluates and labels templates for the chosen standard", () => {
    const asOffice = evaluateEn12464({
      templateId: "office",
      standardId: "as-nzs-1680-1-2006",
      taskResults: results,
      maintenanceFactor: 0.8,
    });
    expect(asOffice?.checks.taskEm.target).toBe(320);
    expect(asOffice?.templateLabel).toContain("320");

    const enOffice = evaluateEn12464({
      templateId: "office",
      taskResults: results,
      maintenanceFactor: 0.8,
    });
    expect(enOffice?.checks.taskEm.target).toBe(500);

    const asrOffice = evaluateEn12464({
      templateId: "office",
      standardId: "asr-a3-4-2011",
      taskResults: results,
      maintenanceFactor: 0.8,
    });
    expect(asrOffice?.checks.ugr.target).toBeNull();
    expect(asrOffice?.checks.ugr.pass).toBeNull();

    const opt = assistTemplatesForStandard("as-nzs-1680-1-2006").find((row) => row.id === "office")!;
    expect(assistTemplateBilingualLabel(opt)).toContain("320 lx");
    expect(assistTemplateBilingualLabel(opt)).toContain("辦公室");
    expect(assistTemplateBilingualLabel(opt)).not.toMatch(/Relux|DIALux/i);
  });
});
