/** Official lighting standards for account defaults and project assist. Assist only — not certification. */

export const DEFAULT_LIGHTING_STANDARD_ID = "en-12464-1-2021" as const;

export const LIGHTING_STANDARD_IDS = [
  "en-12464-1-2021",
  "en-12464-1-2011",
  "asr-a3-4-2011",
  "ies-indoor",
  "as-nzs-1680-1-2006",
] as const;

export type LightingStandardId = (typeof LIGHTING_STANDARD_IDS)[number];

const ALLOWED = new Set<string>(LIGHTING_STANDARD_IDS);

/** Accept only official standard ids; otherwise null. */
export function parseLightingStandardId(value: unknown): LightingStandardId | null {
  if (typeof value !== "string" || !ALLOWED.has(value)) return null;
  return value as LightingStandardId;
}

/** Omitted or unknown stored values keep today\'s EN 12464-1:2021 assist. */
export function lightingStandardFromUi(
  ui: { lightingStandard?: string } | null | undefined
): LightingStandardId {
  return parseLightingStandardId(ui?.lightingStandard) ?? DEFAULT_LIGHTING_STANDARD_ID;
}

export type LightingStandardOption = {
  id: LightingStandardId;
  /** Bilingual official option label. */
  label: string;
};

export const LIGHTING_STANDARD_OPTIONS: LightingStandardOption[] = [
  { id: "en-12464-1-2021", label: "EN 12464-1:2021" },
  { id: "en-12464-1-2011", label: "EN 12464-1:2011" },
  { id: "asr-a3-4-2011", label: "ASR A3.4:2011" },
  { id: "ies-indoor", label: "US / IES indoor best practice / 美國／IES 室內實務" },
  { id: "as-nzs-1680-1-2006", label: "AS/NZS 1680.1:2006" },
];

export function lightingStandardLabel(id: LightingStandardId): string {
  return LIGHTING_STANDARD_OPTIONS.find((o) => o.id === id)?.label ?? LIGHTING_STANDARD_OPTIONS[0]!.label;
}

export function lightingStandardAssistHeading(id: LightingStandardId): string {
  const base =
    id === "ies-indoor"
      ? "US / IES indoor best practice"
      : lightingStandardLabel(id).split(" / ")[0]!;
  const zh =
    id === "ies-indoor"
      ? "美國／IES 室內實務"
      : base;
  return `${base} assist / ${zh} 輔助`;
}

/** Assist-only room-type targets. Not certification, and not a copy of official tables. */
export interface LightingAssistTemplate {
  id: string;
  label: string;
  /** Task / reference plane maintained average illuminance Ēm (lx) */
  em: number;
  /** Minimum uniformity Uo on task plane (Emin/Ēm) */
  uo: number;
  /** Maximum UGR on task area (null = skip) */
  ugrMax: number | null;
  /**
   * Surrounding area maintained Em as fraction of task Em.
   * Evaluated only when surroundingResults are supplied.
   */
  surroundingEmRatio: number | null;
  /** Background area maintained Em (lx), when applicable */
  backgroundEm: number | null;
}

const NONE: LightingAssistTemplate = {
  id: "",
  label: "None (no target)",
  em: 0,
  uo: 0,
  ugrMax: null,
  surroundingEmRatio: null,
  backgroundEm: null,
};

function t(
  id: string,
  label: string,
  em: number,
  uo: number,
  ugrMax: number | null,
  surroundingEmRatio: number | null,
  backgroundEm: number | null
): LightingAssistTemplate {
  return { id, label, em, uo, ugrMax, surroundingEmRatio, backgroundEm };
}

/** Current official EN 12464-1:2021 assist set (unchanged). */
export const EN12464_TEMPLATES: LightingAssistTemplate[] = [
  NONE,
  t("office", "Office — general (500 lx)", 500, 0.6, 19, 0.6, null),
  t("corridor", "Circulation / corridor (100 lx)", 100, 0.4, 25, null, 75),
  t("classroom", "Education — classroom (300 lx)", 300, 0.6, 19, 0.6, null),
  t("warehouse", "Storage / warehouse (200 lx)", 200, 0.6, 25, 0.5, null),
  t("meeting", "Meeting / conference (500 lx)", 500, 0.6, 19, 0.6, null),
  t("retail", "Retail sales (300 lx)", 300, 0.6, 22, 0.6, null),
  t("lobby", "Lobby / reception (200 lx)", 200, 0.4, 22, 0.5, 100),
  t("restroom", "Restroom (200 lx)", 200, 0.4, 25, null, null),
];

/**
 * EN 12464-1:2011 assist set. Same common room types as 2021; values differ
 * where the 2011 edition actually differs in this small set (corridor UGRL 28,
 * no 2021-style background-area targets). Other rows stay with the 2021 assist
 * figures when the editions agree for that room type.
 */
const EN_12464_1_2011_TEMPLATES: LightingAssistTemplate[] = [
  NONE,
  t("office", "Office — general (500 lx)", 500, 0.6, 19, 0.6, null),
  t("corridor", "Circulation / corridor (100 lx)", 100, 0.4, 28, null, null),
  t("classroom", "Education — classroom (300 lx)", 300, 0.6, 19, 0.6, null),
  t("warehouse", "Storage / warehouse (200 lx)", 200, 0.6, 25, 0.5, null),
  t("meeting", "Meeting / conference (500 lx)", 500, 0.6, 19, 0.6, null),
  t("retail", "Retail sales (300 lx)", 300, 0.6, 22, 0.6, null),
  t("lobby", "Lobby / reception (200 lx)", 200, 0.4, 22, 0.5, null),
  t("restroom", "Restroom (200 lx)", 200, 0.4, 25, null, null),
];

/** ASR A3.4:2011 indoor assist (small common room-type set). No UGR column in the ASR annex. */
const ASR_A3_4_2011_TEMPLATES: LightingAssistTemplate[] = [
  NONE,
  t("office", "Office — general (500 lx)", 500, 0.6, null, 0.6, null),
  t("corridor", "Circulation / corridor (50 lx)", 50, 0.4, null, null, null),
  t("classroom", "Education — classroom (300 lx)", 300, 0.6, null, 2 / 3, null),
  t("warehouse", "Storage / warehouse (100 lx)", 100, 0.4, null, null, null),
  t("meeting", "Meeting / conference (500 lx)", 500, 0.6, null, 0.6, null),
  t("retail", "Retail sales (300 lx)", 300, 0.6, null, 2 / 3, null),
  t("lobby", "Lobby / reception (200 lx)", 200, 0.4, null, null, null),
  t("restroom", "Restroom (200 lx)", 200, 0.4, null, null, null),
];

/** US / IES indoor best-practice assist (typical mid-range maintained targets). */
const IES_INDOOR_TEMPLATES: LightingAssistTemplate[] = [
  NONE,
  t("office", "Office — general (400 lx)", 400, 0.6, 19, null, null),
  t("corridor", "Circulation / corridor (50 lx)", 50, 0.4, null, null, null),
  t("classroom", "Education — classroom (400 lx)", 400, 0.6, 19, null, null),
  t("warehouse", "Storage / warehouse (100 lx)", 100, 0.4, 25, null, null),
  t("meeting", "Meeting / conference (300 lx)", 300, 0.6, 19, null, null),
  t("retail", "Retail sales (300 lx)", 300, 0.6, 22, null, null),
  t("lobby", "Lobby / reception (200 lx)", 200, 0.4, 22, null, null),
  t("restroom", "Restroom (100 lx)", 100, 0.4, null, null, null),
];

/** AS/NZS 1680.1:2006 indoor assist from the general-principles maintained-illuminance classes. */
const AS_NZS_1680_1_2006_TEMPLATES: LightingAssistTemplate[] = [
  NONE,
  t("office", "Office — general (320 lx)", 320, 0.7, 19, null, null),
  t("corridor", "Circulation / corridor (40 lx)", 40, 0.5, null, null, null),
  t("classroom", "Education — classroom (240 lx)", 240, 0.7, 19, null, null),
  t("warehouse", "Storage / warehouse (160 lx)", 160, 0.5, 22, null, null),
  t("meeting", "Meeting / conference (320 lx)", 320, 0.7, 19, null, null),
  t("retail", "Retail sales (240 lx)", 240, 0.7, 22, null, null),
  t("lobby", "Lobby / reception (160 lx)", 160, 0.5, 22, null, null),
  t("restroom", "Restroom (80 lx)", 80, 0.5, null, null, null),
];

const TEMPLATES_BY_STANDARD: Record<LightingStandardId, LightingAssistTemplate[]> = {
  "en-12464-1-2021": EN12464_TEMPLATES,
  "en-12464-1-2011": EN_12464_1_2011_TEMPLATES,
  "asr-a3-4-2011": ASR_A3_4_2011_TEMPLATES,
  "ies-indoor": IES_INDOOR_TEMPLATES,
  "as-nzs-1680-1-2006": AS_NZS_1680_1_2006_TEMPLATES,
};

export function assistTemplatesForStandard(
  standardId?: string | null
): LightingAssistTemplate[] {
  const id = parseLightingStandardId(standardId) ?? DEFAULT_LIGHTING_STANDARD_ID;
  return TEMPLATES_BY_STANDARD[id];
}

export function getAssistTemplate(
  standardId: string | null | undefined,
  templateId: string | undefined | null
): LightingAssistTemplate | null {
  if (!templateId) return null;
  return assistTemplatesForStandard(standardId).find((row) => row.id === templateId) ?? null;
}

/** 2021-only lookup, kept for existing call sites that do not pass a project standard. */
export function getEn12464Template(id: string | undefined | null): LightingAssistTemplate | null {
  return getAssistTemplate(DEFAULT_LIGHTING_STANDARD_ID, id);
}

const TEMPLATE_NAME_ZH: Record<string, string> = {
  "": "無（不設目標）",
  office: "辦公室 — 一般",
  corridor: "通道／走廊",
  classroom: "教育 — 課室",
  warehouse: "儲藏／倉儲",
  meeting: "會議",
  retail: "零售",
  lobby: "大堂／接待",
  restroom: "洗手間",
};

const TEMPLATE_NAME_EN: Record<string, string> = {
  "": "None (no target)",
  office: "Office — general",
  corridor: "Circulation / corridor",
  classroom: "Education — classroom",
  warehouse: "Storage / warehouse",
  meeting: "Meeting / conference",
  retail: "Retail sales",
  lobby: "Lobby / reception",
  restroom: "Restroom",
};

/** Official bilingual option label, including the template\'s maintained Ēm. */
export function assistTemplateBilingualLabel(template: LightingAssistTemplate): string {
  if (!template.id) return "None (no target) / 無（不設目標）";
  const en = TEMPLATE_NAME_EN[template.id] ?? template.label;
  const zh = TEMPLATE_NAME_ZH[template.id] ?? en;
  return `${en} (${template.em} lx) / ${zh}（${template.em} lx）`;
}

/** Stamp a stored standard onto a new project scene. Does not rewrite existing scenes. */
export function withProjectLightingStandard<T extends { ui: { lightingStandard?: string } }>(
  scene: T,
  rawStandard: unknown
): T {
  const id = parseLightingStandardId(rawStandard) ?? DEFAULT_LIGHTING_STANDARD_ID;
  return { ...scene, ui: { ...scene.ui, lightingStandard: id } };
}
