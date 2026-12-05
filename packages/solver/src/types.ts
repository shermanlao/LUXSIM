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

export interface LuminaireInstance {
  id: string;
  name: string;
  /** Position in room coords (m); z = mounting height from floor */
  position: { x: number; y: number; z: number };
  /** Rotation around vertical axis (degrees) */
  rotationDeg: number;
  photometry: PhotometricData;
  watts?: number | null;
}

export interface GridSettings {
  spacing: number; // m
}

export interface CalcOptions {
  room: RoomSpec;
  luminaires: LuminaireInstance[];
  grid: GridSettings;
  /** Include simple interreflection */
  interreflection: boolean;
  /** Bounce count for gather (1–3 typical) */
  bounces: number;
  /** Compute basic UGR */
  computeUgr: boolean;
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
  };
  ugrObservers?: { x: number; y: number; z: number; ugr: number }[];
  meta: {
    interreflection: boolean;
    bounces: number;
    calculatedAt: string;
    disclaimer: string;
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
}

export interface DaylightCalcOptions {
  room: RoomSpec;
  windows: DaylightWindowSpec[];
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
   * Optional mask in room-local XY (same frame as RoomSpec width/depth).
   * Exterior samples are zeroed and excluded from the summary mean.
   */
  pointInside?: (localX: number, localY: number) => boolean;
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
  meta: {
    method:
      | "direct_sky_cie_overcast"
      | "direct_sky_sun_cie_clear"
      | "direct_sky_sun_cie_intermediate";
    calculatedAt: string;
    disclaimer: string;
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
