/**
 * Show / hide object categories in the editor views (Top, Front, Side, 3D).
 * Display-only: hidden objects stay in the project, are still calculated,
 * listed, and exported. Stored in scene.ui; absent means shown.
 */
export type OfficialObjectVisibilityCategory =
  | "furniture"
  | "openings"
  | "calcObjects"
  | "sensorsObservers";

export const OFFICIAL_OBJECT_VISIBILITY_CATEGORIES: readonly {
  key: OfficialObjectVisibilityCategory;
  uiKey: "showFurniture" | "showOpenings" | "showCalcObjects" | "showSensorsObservers";
  label: string;
}[] = [
  { key: "furniture", uiKey: "showFurniture", label: "Furniture / 家具" },
  { key: "openings", uiKey: "showOpenings", label: "Windows, doors, skylights / 窗、門、天窗" },
  { key: "calcObjects", uiKey: "showCalcObjects", label: "Calculation objects / 計算物件" },
  { key: "sensorsObservers", uiKey: "showSensorsObservers", label: "Sensors and observers / 感應器與觀察點" },
];

export type OfficialObjectVisibilityUi = {
  showFurniture?: boolean;
  showOpenings?: boolean;
  showCalcObjects?: boolean;
  showSensorsObservers?: boolean;
};

export type OfficialObjectVisibility = Record<OfficialObjectVisibilityCategory, boolean>;

export const OFFICIAL_OBJECT_VISIBILITY_ALL_SHOWN: OfficialObjectVisibility = {
  furniture: true,
  openings: true,
  calcObjects: true,
  sensorsObservers: true,
};

export function officialObjectVisibilityFromUi(
  ui: OfficialObjectVisibilityUi | null | undefined
): OfficialObjectVisibility {
  return {
    furniture: ui?.showFurniture !== false,
    openings: ui?.showOpenings !== false,
    calcObjects: ui?.showCalcObjects !== false,
    sensorsObservers: ui?.showSensorsObservers !== false,
  };
}

/** Fields to copy through scene migration so the choice survives save / reload / .lxm. */
export function officialObjectVisibilityUiFields(
  ui: OfficialObjectVisibilityUi | null | undefined
): OfficialObjectVisibilityUi {
  const out: OfficialObjectVisibilityUi = {};
  if (typeof ui?.showFurniture === "boolean") out.showFurniture = ui.showFurniture;
  if (typeof ui?.showOpenings === "boolean") out.showOpenings = ui.showOpenings;
  if (typeof ui?.showCalcObjects === "boolean") out.showCalcObjects = ui.showCalcObjects;
  if (typeof ui?.showSensorsObservers === "boolean") out.showSensorsObservers = ui.showSensorsObservers;
  return out;
}

export function officialObjectVisibilityUiKey(
  category: OfficialObjectVisibilityCategory
): keyof OfficialObjectVisibilityUi {
  return OFFICIAL_OBJECT_VISIBILITY_CATEGORIES.find((c) => c.key === category)!.uiKey;
}

export function officialHiddenObjectCategoryCount(v: OfficialObjectVisibility): number {
  return OFFICIAL_OBJECT_VISIBILITY_CATEGORIES.filter((c) => !v[c.key]).length;
}

/**
 * Tools that place or draw a category. While such a tool is active the category
 * is shown even if the user hid it, so a newly placed object is never invisible.
 */
export function officialObjectCategoryForTool(
  tool: string | null | undefined
): OfficialObjectVisibilityCategory | null {
  switch (tool) {
    case "addFurniture":
      return "furniture";
    case "addWindow":
    case "addDoor":
    case "addSkylight":
      return "openings";
    case "drawTaskArea":
    case "drawOutdoorArea":
    case "drawRoad":
    case "drawEscapeRoute":
    case "drawAntiPanicArea":
    case "drawCalcSurface":
    case "drawVerticalCalcSurface":
    case "drawTiltedCalcSurface":
    case "drawSportsArea":
      return "calcObjects";
    case "placeObtrusiveObserver":
    case "placeLightingSensor":
    case "placeUgrObserver":
      return "sensorsObservers";
    default:
      return null;
  }
}

export function officialEffectiveObjectVisibility(
  ui: (OfficialObjectVisibilityUi & { tool?: string | null }) | null | undefined
): OfficialObjectVisibility {
  const v = officialObjectVisibilityFromUi(ui);
  const active = officialObjectCategoryForTool(ui?.tool);
  if (active) return { ...v, [active]: true };
  return v;
}
