import type { PhotometricData } from "../../photometry/src/types";

export interface RoomSpec {
  width: number; // X (m)
  depth: number; // Y (m)
  height: number; // Z (m)
  reflectance: {
    floor: number;
    ceiling: number;
    walls: number;
  };
  workplaneHeight: number; // m
}

/**
 * Opaque box occluder (metres) for direct-light blocking. Bottom z=0; top heightM.
 * rotationDeg: same clockwise sense as fixtures / furniture.
 */
export type DirectOccluder = {
  centerX: number;
  centerY: number;
  widthM: number;
  depthM: number;
  heightM: number;
  rotationDeg?: number;
};

export interface LuminaireInstance {
  id: string;
  name: string;
  /** Position in room coords (m); z = mounting height from floor */
  position: { x: number; y: number; z: number };
  /** Rotation around vertical axis (degrees) */
  rotationDeg: number;
  /**
   * Aim tilt from nadir toward C0 / heading (degrees). 0 = straight down (default).
   * Floodlights typically 30–70. Clamped 0–90 in project-io.
   */
  tiltDeg?: number;
  /** Output dim 0–1 (lighting scene). Default 1. */
  dimFactor?: number;
  photometry: PhotometricData;
  watts?: number | null;
}

export interface GridSettings {
  spacing: number; // m
  /** Optional shift of the grid lines along X, metres (taken modulo spacing). */
  offsetXM?: number;
  /** Optional shift of the grid lines along Y, metres (taken modulo spacing). */
  offsetYM?: number;
}

export interface CalcOptions {
  room: RoomSpec;
  luminaires: LuminaireInstance[];
  grid: GridSettings;
  /** Include electric workplane interreflection (enclosure radiosity) */
  interreflection: boolean;
  /** Bounce count for gather (1–5; clamped in the solver) */
  bounces: number;
  /**
   * Optional floor polygon in the same AABB-local frame as luminaires
   * (world XY minus roomBounds min). When omitted, the solver uses the
   * rectangle [0, width] × [0, depth].
   */
  polygon?: Array<{ x: number; y: number }>;
  /**
   * Optional opaque box occluders in the same AABB-local frame as luminaires
   * (furniture). Direct light is blocked when the luminaire→point segment hits
   * a box. Empty / omitted keeps rooms without furniture unchanged.
   */
  occluders?: DirectOccluder[];
  /**
   * Optional extra enclosure patches (furniture top faces) for electric
   * interreflection, same local frame. Ignored when interreflection is off.
   */
  furnitureRadiosityPatches?: Array<{
    centroid: { x: number; y: number; z: number };
    area: number;
    rho: number;
    halfU: number;
    halfV: number;
  }>;
  /**
   * Optional transmitting door apertures in the same AABB-local frame.
   * Used by electric interreflection for room-to-room exchange; ignored when
   * interreflection is off. Daylight IRC does not use this field.
   */
  radiosityApertures?: Array<{
    centroid: { x: number; y: number; z: number };
    normal: { x: number; y: number; z: number };
    area: number;
    exitance: number;
  }>;
  /** Compute basic UGR */
  computeUgr: boolean;
  /**
   * Annual lighting operating hours (h/a) for official energy / simplified LENI.
   * When omitted, the solver uses the official default 2500 h/a.
   */
  annualOperatingHours?: number;
  /**
   * Occupancy / absence factor Fo (0–1). When omitted, default 1.0.
   * Multiplies annual energy / LENI only.
   */
  occupancyFactor?: number;
  /**
   * Constant-illuminance factor Fc (0–1). When omitted, default 1.0.
   * Multiplies annual energy / LENI only.
   */
  constantIlluminanceFactor?: number;
  /**
   * Daylight dependency factor Fd (0–1). When omitted, default 1.0.
   * Multiplies annual energy / LENI only. May be the user-set value or a value
   * derived by the project-io automatic daylight-linked dimming path.
   */
  daylightDependencyFactor?: number;
}

export interface CalcResults {
  version: 1;
  grid: {
    originX: number;
    originY: number;
    spacing: number;
    nx: number;
    ny: number;
    z: number;
    /** Row-major lux values length nx*ny */
    lux: number[];
  };
  summary: {
    eave: number;
    emin: number;
    emax: number;
    uo: number;
    ugr: number | null;
    lpd: number | null;
    totalWatts: number;
    areaM2: number;
    /** Annual lighting energy (kWh/a). Null when installed power is 0. */
    annualEnergyKwh?: number | null;
    /** Simplified LENI (kWh/m²·a). Null when power is 0 or area unusable. */
    leni?: number | null;
  };
  ugrObservers?: {
    x: number;
    y: number;
    z: number;
    ugr: number;
    kind?: "default" | "user";
    id?: string;
    name?: string;
  }[];
  meta: {
    interreflection: boolean;
    bounces: number;
    calculatedAt: string;
    disclaimer: string;
    /** Hours used for annual energy / LENI when calculated. */
    annualOperatingHours?: number;
    /** Occupancy / absence factor Fo used for annual energy / LENI. */
    occupancyFactor?: number;
    /** Constant-illuminance factor Fc used for annual energy / LENI. */
    constantIlluminanceFactor?: number;
    /** Daylight dependency factor Fd used for annual energy / LENI. */
    daylightDependencyFactor?: number;
  };
}

/** Official CIE sky models supported for indoor daylight. First slice: overcast only. */
export type OfficialSkyType = "cie_overcast" | "cie_clear" | "cie_intermediate";

/** Vertical window rectangle for daylight (plan endpoints + sill/height). Metres. */
export interface DaylightWindowSpec {
  /** Opening start on the wall (world or room-local XY). */
  a: { x: number; y: number };
  /** Opening end on the wall. */
  b: { x: number; y: number };
  sillHeightM: number;
  heightM: number;
  /** Unit inward (into the room) horizontal normal. */
  inward: { x: number; y: number };
  /** Visible light transmittance τ (0.05–1). */
  visibleLightTransmittance: number;
  /** Exterior overhang depth at the head (metres). 0 / omitted = none. */
  overhangDepthM?: number;
  /** Exterior side-fin depth at both jambs (metres). 0 / omitted = none. */
  finDepthM?: number;
}

/** Horizontal skylight rectangle for daylight (axis-aligned plan box + ceiling z). Metres. */
export interface DaylightSkylightSpec {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  /** Ceiling height of the opening (metres above finished floor). */
  zM: number;
  /** Visible light transmittance τ (0.05–1). */
  visibleLightTransmittance: number;
  /** Exterior shade / reveal depth above the glass (metres). 0 / omitted = none. */
  revealDepthM?: number;
}

export interface DaylightCalcOptions {
  room: RoomSpec;
  windows: DaylightWindowSpec[];
  /** Optional official ceiling skylights (same workplane as windows). */
  skylights?: DaylightSkylightSpec[];
  grid: GridSettings;
  /** Design outdoor horizontal illuminance (lux) for reporting indoor lux from DF (overcast). */
  designOutdoorHorizontalLux: number;
  skyType?: OfficialSkyType;
  /** Solar position for clear / intermediate skies. */
  solar?: {
    elevationRad: number;
    azimuthRadFromNorthCw: number;
    elevationDeg: number;
    azimuthDegFromNorthCw: number;
  } | null;
  /** Degrees clockwise from scene +Y to geographic north. */
  northDegCwFromPosY?: number;
  /**
   * Include the simplified internally reflected daylight component (IRC).
   * Default true. Set false only for direct-only comparison / tests.
   * Earlier local overcast slices were direct-through-glazing only; official daylight now includes IRC.
   */
  includeInternallyReflected?: boolean;
  /** Bounce count for daylight IRC (1–5). Default 2 — same range as electric interreflection. */
  bounces?: number;
  /**
   * Include the simplified externally reflected component (ERC) from an unobstructed ground plane.
   * Default true. Set false only for comparison / tests.
   */
  includeExternallyReflected?: boolean;
  /**
   * Site ground reflectance ρ_g (0–1) for ERC. Default 0.2.
   * Persisted in official project daylight settings (scene JSON).
   */
  groundReflectance?: number;
  /**
   * Optional mask in room-local XY (same frame as RoomSpec width/depth).
   * Exterior samples are zeroed and excluded from the summary mean.
   */
  pointInside?: (localX: number, localY: number) => boolean;
  /**
   * Optional floor polygon in the same AABB-local frame as the windows
   * (world XY minus room AABB min), used by daylight IRC enclosure radiosity.
   * When omitted, the rectangle [0, width] × [0, depth] is used.
   */
  polygon?: Array<{ x: number; y: number }>;
  /**
   * Optional transmitting door apertures (official doors to a neighbouring
   * room on the same storey) in the same AABB-local frame, carrying daylight
   * IRC into this room. Daylight IRC door exchange; not gated by the electric
   * Interreflection flag. Omitted / empty keeps single-room daylight IRC.
   */
  ircDoorApertures?: Array<{
    centroid: { x: number; y: number; z: number };
    normal: { x: number; y: number; z: number };
    area: number;
    exitance: number;
  }>;
  /**
   * Optional furniture box occluders in the same AABB-local frame as the
   * polygon. When present, furniture blocks indirect daylight (IRC) between
   * room surfaces, from a surface or door aperture to a workplane point, and
   * from a door aperture to a surface. Omitted / empty keeps daylight exactly
   * as before. Direct daylight and ERC are not changed by this field.
   */
  ircOccluders?: DirectOccluder[];
}

export interface DaylightResults {
  version: 1;
  skyType: OfficialSkyType;
  /** Overcast design Eext, or computed outdoor horizontal for clear/intermediate. */
  designOutdoorHorizontalLux: number;
  /** Outdoor horizontal illuminance used for this result (lux). */
  outdoorHorizontalLux?: number;
  grid: {
    originX: number;
    originY: number;
    spacing: number;
    nx: number;
    ny: number;
    z: number;
    /** Row-major daylight illuminance (lux), length nx*ny */
    lux: number[];
    /**
     * Row-major daylight factor (fraction). Meaningful for overcast only;
     * zeros for clear / intermediate (DF is overcast-only).
     */
    df: number[];
  };
  summary: {
    eave: number;
    emin: number;
    emax: number;
    uo: number;
    /** Null when sky is not overcast (DF is overcast-only). */
    dfAve: number | null;
    dfMin: number | null;
    dfMax: number | null;
  };
  /**
   * Energy-only CIE overcast average daylight factor (fraction, DF including
   * ERC + IRC), stored on clear / intermediate sky results when automatic
   * daylight-linked dimming is on, so the annual energy daylight-linked Fd
   * can use an overcast daylight-factor basis. Never displayed as the room
   * DF; absent on overcast results, when automatic dimming is off at
   * calculation time, and on clear / intermediate results calculated before
   * this field existed.
   */
  energyOvercastDfAve?: number;
  /**
   * Design outdoor horizontal illuminance (lx) used for `energyOvercastDfAve`
   * (the project's overcast design Eext, default 10000 lx).
   */
  energyOvercastDesignOutdoorLux?: number;
  meta: {
    method:
      | "direct_sky_cie_overcast"
      | "direct_sky_irc_cie_overcast"
      | "direct_sky_erc_cie_overcast"
      | "direct_sky_irc_erc_cie_overcast"
      | "direct_sky_sun_cie_clear"
      | "direct_sky_sun_irc_cie_clear"
      | "direct_sky_sun_erc_cie_clear"
      | "direct_sky_sun_irc_erc_cie_clear"
      | "direct_sky_sun_cie_intermediate"
      | "direct_sky_sun_irc_cie_intermediate"
      | "direct_sky_sun_erc_cie_intermediate"
      | "direct_sky_sun_irc_erc_cie_intermediate";
    calculatedAt: string;
    disclaimer: string;
    /** True when the daylight IRC (enclosure radiosity) was added to direct daylight. */
    includesIrc?: boolean;
    /**
     * Mean daylight IRC (lux) over interior workplane samples. IRC is per-point
     * enclosure radiosity and varies across the workplane; 0 when IRC off or zero reflectance.
     */
    ircBoostLux?: number;
    /** True when the simplified ERC path ran (even if ρ_g = 0 yielded a zero boost). */
    includesErc?: boolean;
    /** Uniform workplane ERC boost (lux) from ground reflection through windows; 0 when ERC off or ρ_g = 0. */
    ercBoostLux?: number;
    /** Ground reflectance used for ERC (0–1). */
    groundReflectance?: number;
    sunElevationDeg?: number | null;
    sunAzimuthDegFromNorthCw?: number | null;
  };
}


/** Workplane illuminance from electric + daylight (or daylight alone). */
export type CombinedIlluminanceSource = "electric+daylight" | "daylight";

export interface CombinedIlluminanceResults {
  version: 1;
  source: CombinedIlluminanceSource;
  grid: {
    originX: number;
    originY: number;
    spacing: number;
    nx: number;
    ny: number;
    z: number;
    /** Row-major combined lux, length nx*ny */
    lux: number[];
  };
  summary: {
    eave: number;
    emin: number;
    emax: number;
    uo: number;
  };
  meta: {
    calculatedAt: string;
    disclaimer: string;
  };
}
