import type { PhotometricData } from "../../photometry/src/types";
import type {
  CalcResults,
  CombinedIlluminanceResults,
  CombinedIlluminanceSource,
  DaylightResults,
  OfficialSkyType,
  RoomSpec,
} from "../../solver/src/types";
export type { CalcResults, CombinedIlluminanceResults, CombinedIlluminanceSource, DaylightResults, OfficialSkyType };
import type { EditorWorkflowMode } from "./editor-workflow";
import type { OfficialDisplayModel } from "./official-display-models";
import type { OfficialReportImage } from "./official-report-images";
import type { MfBreakdown } from "./maintenance-factor";

/** @deprecated v1 — use ProjectSceneV2 */
export interface SceneLuminaire {
  instanceId: string;
  luminaireId: string;
  name: string;
  position: { x: number; y: number; z: number };
  rotationDeg: number;
}

/** @deprecated v1 — use ProjectSceneV2 */
export interface SceneJson {
  version: 1;
  room: RoomSpec;
  gridSpacing: number;
  luminaires: SceneLuminaire[];
  calcOptions: {
    interreflection: boolean;
    bounces: number;
    computeUgr: boolean;
  };
}

export type ViewMode = "top" | "bottom" | "front" | "side" | "persp3d";

export type { EditorWorkflowMode } from "./editor-workflow";

/** In-app / report 3D presentation: clean architecture, false-colour, or isolines. */
export type Display3dMode = "greyscale" | "falsecolor" | "isolines";

/** Auto steps isoline levels from the result range; Custom uses a user or preset list. */
export type IsolineLevelsMode = "auto" | "custom";

/** A named list of isoline illuminance levels, stored on the project. Built-in starters are not stored here. */
export interface IsolinePreset {
  id: string;
  name: string;
  levels: number[];
}

/** Three.js orbit camera pose (y-up) for persp3d restore */
/** Axis-aligned section box in plan metres (X/Y) and world height metres (Z). */
export interface OfficialSectionBox3d {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface Camera3dView {
  position: [number, number, number];
  target: [number, number, number];
  /** Optional camera up. Report overviews use plan-north [0,0,1] so +X is right. */
  up?: [number, number, number];
}

export interface Vec2 {
  x: number;
  y: number;
}

export interface Storey {
  id: string;
  name: string;
  elevationM: number;
  heightM: number;
  /**
   * Optional official floor-plate outline on this storey (simple polygon,
   * no holes). Same validity rules as official rooms. This is not a room:
   * it is not listed in the room tree, luminaire schedule, or calculation.
   * Absent on legacy storeys.
   */
  outline?: Vec2[];
}

/** Host wall for an official window: a room ring or the official storey contour. */
export type OfficialWindowHostKind = "room" | "storey";

/**
 * Official window: an opening in a wall, not a hole in the room polygon.
 * Lengths are stored in metres; the editor types them in millimetres.
 */
export interface OfficialWindow {
  id: string;
  storeyId: string;
  hostKind: OfficialWindowHostKind;
  /** Room id when hostKind is "room"; storey id when hostKind is "storey". */
  hostId: string;
  /** 0-based wall segment index on the host polygon. */
  wallIndex: number;
  /** Distance along the wall from the segment start to the opening centre, in metres. */
  offsetM: number;
  /** Opening width in metres. */
  widthM: number;
  /** Opening height in metres. */
  heightM: number;
  /** Sill height above the finished floor of the host storey, in metres. */
  sillHeightM: number;
  /**
   * Visible light transmittance τ of the glazing (fraction 0.05–1).
   * Omitted on older projects; treated as the clear-glass default 0.75.
   */
  visibleLightTransmittance?: number;
  /**
   * Exterior horizontal overhang depth at the window head (metres).
   * 0 / omitted = no overhang. Projects outward from the wall.
   */
  overhangDepthM?: number;
  /**
   * Exterior side-fin depth at both jambs (metres).
   * 0 / omitted = no fins. Same depth on both sides.
   */
  finDepthM?: number;
}

/** Project-level official daylight settings (CIE overcast / clear / intermediate). */
export interface OfficialDaylightSettings {
  /** When true, Calculate also computes daylight for rooms with official room windows and/or skylights. */
  include: boolean;
  /** Sky model: CIE overcast, clear, or intermediate. */
  skyType: OfficialSkyType;
  /**
   * Design outdoor horizontal illuminance (lux) used to report indoor daylight lux from DF.
   * Default 10000 lx for overcast only. Not weather data; unused for clear/intermediate Eext.
   */
  designOutdoorHorizontalLux?: number;
  /** Site latitude in degrees (default Hong Kong ≈ 22.3193°N). */
  latitudeDeg?: number;
  /** Site longitude in degrees (default Hong Kong ≈ 114.1694°E). */
  longitudeDeg?: number;
  /**
   * Geographic north relative to the plan: degrees clockwise from scene +Y to north.
   * Default 0 means scene +Y points north.
   */
  northDegCwFromPosY?: number;
  /** Civil local date YYYY-MM-DD in Asia/Hong_Kong (UTC+8). */
  dateLocal?: string;
  /** Civil local time HH:mm in Asia/Hong_Kong (UTC+8). */
  timeLocal?: string;
  /** IANA zone id; official default Asia/Hong_Kong (UTC+8, no DST). */
  timeZone?: string;
  /**
   * Site ground reflectance ρ_g (0–1) for the simplified externally reflected
   * daylight component (ERC). Default 0.2. Unobstructed ground plane only —
   * no adjacent-building model.
   */
  groundReflectance?: number;
}

/** Project-level official lighting energy settings (installed power × hours × Fo × Fc × Fd). */
export interface OfficialEnergySettings {
  /**
   * Annual lighting operating hours (h/a). Official default 2500.
   * Persisted with other calculation settings in scene JSON.
   */
  annualOperatingHours: number;
  /**
   * Occupancy / absence factor Fo (0–1). Official default 1.0.
   * Multiplies annual energy and simplified LENI; not installed power or LPD.
   */
  occupancyFactor: number;
  /**
   * Constant-illuminance factor Fc (0–1). Official default 1.0.
   * Multiplies annual energy and simplified LENI; not installed power or LPD.
   */
  constantIlluminanceFactor: number;
  /**
   * Daylight dependency factor Fd (0–1). Official default 1.0.
   * Multiplies annual energy and simplified LENI; not installed power or LPD.
   * When automaticDaylightDimming is false, this user-set value is used for every room.
   * When automaticDaylightDimming is true, rooms with calculated daylight derive Fd
   * from that daylight (simplified EN 15193-style); rooms without daylight keep this
   * user-set value as the fallback. Not a full EN 15193 / DIN V 18599 model.
   */
  daylightDependencyFactor: number;
  /**
   * When true, derive Fd from each room's already calculated daylight (daylight Em /
   * DF relative to the maintained target) using the official simplified daylight-
   * dependency method. Default false — keeps existing user-set Fd behaviour.
   */
  automaticDaylightDimming: boolean;
  /**
   * Daytime operating hours tD (h/a) of the day/night split. Stored only after the
   * user sets a split (edits tD or tN, or turns on "Use day/night split").
   * When a split is stored, annualOperatingHours = tD + tN.
   */
  daytimeOperatingHours?: number;
  /**
   * Nighttime operating hours tN (h/a) of the day/night split. Stored together with
   * daytimeOperatingHours. Absent on projects without a user-set split.
   */
  nighttimeOperatingHours?: number;
  /**
   * Daylight control type used by automatic daylight-linked dimming to choose the
   * simplified daylight control factor FDC (Fd = 1 − FDS × FDC). One of
   * "none" (no daylight control, FDC 0), "automatic-on-off" (FDC 0.6), or
   * "automatic-continuous-dimming" (FDC 0.9, the default). Missing or unknown
   * values normalise to "automatic-continuous-dimming". Ignored while
   * automaticDaylightDimming is false.
   */
  daylightControlType?: OfficialDaylightControlType;
  /**
   * Control standby power density Pci (W/m²): standby power of lighting controls
   * (sensors, dimming / daylight controls) per m² of floor area. Default 0.
   * Used only for the simplified parasitic energy; not installed power or LPD.
   */
  controlStandbyPowerDensity?: number;
  /**
   * Emergency-lighting charging power density Pem (W/m²): charging power of
   * emergency luminaires / batteries per m² of floor area. Default 0.
   * Used only for the simplified parasitic energy; not installed power or LPD.
   */
  emergencyChargingPowerDensity?: number;
  /**
   * Occupancy control type that selects how the effective occupancy factor Fo is
   * obtained. One of "manual-on-off" (default: effective Fo = user-set Fo),
   * "automatic-on-dimmed" (simplified FOC 0.95), or "automatic-on-auto-off"
   * (simplified FOC 0.90). Missing or unknown values normalise to "manual-on-off".
   */
  occupancyControlType?: OfficialOccupancyControlType;
  /**
   * Constant illuminance control that selects how the effective constant-illuminance
   * factor Fc is obtained. "none" (default, off: effective Fc = user-set Fc) or
   * "constant-illuminance" (on: simplified Fc = (1 + MF) / 2 per room). Missing or
   * unknown values normalise to "none".
   */
  constantIlluminanceControl?: OfficialConstantIlluminanceControl;
  /**
   * Optional absence factor FA (0–1). Stored in scene.energy only when the user sets
   * it. When set, the effective occupancy factor Fo is derived from FA with the
   * simplified EN 15193-1 Annex E occupancy dependency curve of the selected
   * occupancy control type, taking precedence over occupancyFactor (which is kept
   * unchanged). Absent on projects where FA is not set (behaviour unchanged).
   */
  absenceFactor?: number;
}

/** Constant illuminance control choice for the effective Fc (simplified). */
export type OfficialConstantIlluminanceControl = "none" | "constant-illuminance";

/** Occupancy control type for the effective occupancy factor Fo (simplified FOC). */
export type OfficialOccupancyControlType =
  | "manual-on-off"
  | "automatic-on-dimmed"
  | "automatic-on-auto-off";

/** Daylight control type for automatic daylight-linked dimming (simplified FDC). */
export type OfficialDaylightControlType =
  | "none"
  | "automatic-on-off"
  | "automatic-continuous-dimming";

/**
 * Official door: an opening in a wall, not a hole in the room polygon.
 * Uses the same wall-opening fields as OfficialWindow. `sillHeightM` is the
 * official threshold height above the finished floor (default 0).
 * Lengths are stored in metres; the editor types them in millimetres.
 */
export interface OfficialDoor {
  id: string;
  storeyId: string;
  hostKind: OfficialWindowHostKind;
  hostId: string;
  wallIndex: number;
  offsetM: number;
  widthM: number;
  heightM: number;
  /** Threshold height above the finished floor, in metres (same model as a window sill). */
  sillHeightM: number;
}

/**
 * Official skylight: a glazed rectangle in a room ceiling, not a hole in the room polygon.
 * Lengths are stored in metres; the editor types them in millimetres.
 * Axis-aligned in plan (scene XY). Daylight source together with official room-wall windows.
 */
export interface OfficialSkylight {
  id: string;
  storeyId: string;
  /** Host room id — skylights are always room-ceiling openings. */
  roomId: string;
  /** Centre of the glazed rectangle in plan (metres, scene XY). */
  center: Vec2;
  /** Opening size along scene +X (metres). */
  widthM: number;
  /** Opening size along scene +Y (metres). */
  depthM: number;
  /**
   * Visible light transmittance τ of the glazing (fraction 0.05–1).
   * Omitted on older projects; treated as the clear-glass default 0.75.
   */
  visibleLightTransmittance?: number;
  /**
   * Exterior shade / vertical reveal depth above the skylight glass (metres).
   * 0 / omitted = no shade. Restricts the sky view through the opening.
   */
  revealDepthM?: number;
}

/** Official user-drawn task area on a room workplane (simple polygon, no holes). */
export interface OfficialTaskArea {
  id: string;
  storeyId: string;
  roomId: string;
  /** Default "Task area N / 作業區 N"; user may rename. */
  name: string;
  /** Simple polygon in plan metres; height is the host room workplane. */
  polygon: Vec2[];
}

/**
 * Official user-drawn outdoor calculation area on a storey (simple polygon, no holes).
 * Not a room: no walls or ceiling. Direct horizontal illuminance only.
 * Height defaults to ground (0 m); editor types millimetres, scene stores metres.
 */
export interface OfficialOutdoorArea {
  id: string;
  storeyId: string;
  /** Default "Outdoor area N / 室外區域 N"; user may rename. */
  name: string;
  /** Simple polygon in plan metres. */
  polygon: Vec2[];
  /** Horizontal calculation plane height in metres (default 0 = ground). */
  heightM?: number;
  /** Grid spacing in metres (default 1). */
  gridSpacingM?: number;
  /** Overall maintenance factor for maintained illuminance (0.5–1). Default 0.8. */
  maintenanceFactor?: number;
}

/**
 * Official user-drawn straight road on a storey (centre line + carriageway width).
 * Not a room and not a free outdoor polygon. Width/heights are metres; editor types mm.
 * This slice stores geometry for later road luminance attachment.
 */
/**
 * Outdoor obtrusive-light observer (facade / neighbour check point).
 * Vertical illuminance; assist limit only — not certification.
 */
/**
 * Room lighting-control sensor for planning assist (occupancy / daylight).
 * Design assist only — not EN 15193 / daylight-autonomy certification.
 */
export interface OfficialLightingSensor {
  id: string;
  roomId: string;
  name: string;
  position: Vec2;
  /** Sensor height (m). Default 2.5. */
  heightM: number;
  /** occupancy | daylight */
  kind: "occupancy" | "daylight";
  /** Optional coverage radius (m) for Top assist circle. Default 3. */
  coverageRadiusM?: number;
}

/** Named lighting scene with optional per-fixture dim (0–1). */
export interface OfficialLightingScene {
  id: string;
  name: string;
  /** instanceId → dim factor. Omitted keys = 1 (full). */
  dimByInstanceId?: Record<string, number>;
}

/**
 * Outdoor / hall sports playing area (plan polygon) for sports-lighting assist.
 * Direct illuminance only — not a certified sports standard result.
 */
export interface OfficialSportsArea {
  id: string;
  storeyId: string;
  name: string;
  polygon: Vec2[];
  /** Optional assist target Ēm (lx). Default 200. */
  targetEmLx?: number;
}

export interface OfficialObtrusiveObserver {
  id: string;
  storeyId: string;
  name: string;
  position: Vec2;
  /** Eye / facade height (m). Default 1.5. */
  heightM: number;
  /** Horizontal facing heading degrees (0 = +Y). */
  facingDeg: number;
}

export interface OfficialRoad {
  id: string;
  storeyId: string;
  /** Default "Road N / 道路 N"; user may rename. */
  name: string;
  /** Centre-line start in plan metres. */
  centreStart: Vec2;
  /** Centre-line end in plan metres. */
  centreEnd: Vec2;
  /** Carriageway width in metres (default 7). */
  widthM: number;
  /** Lane count across the carriageway width (default 2, range 1–8). Used for Top lane lines and per-lane horizontal-illuminance assist. */
  laneCount?: number;
  /** Horizontal calculation plane height in metres (default 0 = ground). */
  heightM?: number;
  /** Grid spacing in metres (default 1). */
  gridSpacingM?: number;
  /** Overall maintenance factor for maintained illuminance (0.5–1). Default 0.8. */
  maintenanceFactor?: number;
  /**
   * Simplified reduced luminance coefficient q0 (cd·m⁻²·lx⁻¹) for L≈q0·E estimate.
   * Default 0.07. Not an r-table / CIE observer EN 13201 calculation.
   */
  q0ReducedLuminance?: number;
}

/**
 * Official user-drawn horizontal calculation surface at a chosen height
 * (simple polygon, no holes). Distinct from task areas (workplane-only) and
 * from the automatic full-room ceiling grid. Height is metres; editor types mm.
 * Illuminance normal is upward (+Z), into the useful lit volume.
 */
/**
 * Official escape route: centre-line polyline inside a room + route width (metres).
 * Calculation object (not a room). Editor types width in millimetres.
 */
export interface OfficialEscapeRoute {
  id: string;
  storeyId: string;
  roomId: string;
  /** Default "Escape route N / 逃生路線 N"; user may rename. */
  name: string;
  /** Centre-line polyline in plan metres (at least two points, inside the room). */
  centreLine: Vec2[];
  /** Route width in metres (default 2). */
  widthM: number;
}

/**
 * Official anti-panic (open-area) emergency polygon inside a room.
 * Floor-level direct illuminance from emergency fixtures. Not a room.
 */
export interface OfficialAntiPanicArea {
  id: string;
  storeyId: string;
  roomId: string;
  /** Default "Anti-panic area N / 防恐慌區域 N"; user may rename. */
  name: string;
  /** Simple polygon in plan metres (inside the room, no holes). */
  polygon: Vec2[];
  /** Grid spacing in metres (default 1). */
  gridSpacingM?: number;
}


/**
 * Official furniture / object in a room (axis-aligned box footprint, plan rotation).
 * Blocks direct light as an opaque box; when interreflection is on, the top face
 * participates with reflectance ρ. Width/depth/height are metres; the editor types
 * millimetres. Reflectance ρ is separate from the room floor / ceiling / wall ρ.
 */
export type OfficialFurnitureKind = "box" | "table" | "chair" | "cabinet";

export interface OfficialFurniture {
  id: string;
  storeyId: string;
  roomId: string;
  /** Default "Table N / 桌子 N" (or Chair / Cabinet / Box); user may rename. */
  name: string;
  kind: OfficialFurnitureKind;
  /** Plan centre in metres. */
  center: Vec2;
  /** Footprint width in metres (local X at rotation 0). */
  widthM: number;
  /** Footprint depth in metres (local Y at rotation 0). */
  depthM: number;
  /** Object height in metres (from the finished floor). */
  heightM: number;
  /**
   * Plan rotation in degrees. 0° = local +Y toward plan +Y, clockwise
   * (same sense as fixture rotationDeg). Normalised to [0, 360).
   */
  rotationDeg: number;
  /** Diffuse reflectance ρ (0–1). Default 0.5 for a generic box / table. */
  reflectance: number;
}

export interface OfficialCalcSurface {
  id: string;
  storeyId: string;
  roomId: string;
  /** Default "Calculation surface N / 計算面 N"; user may rename. */
  name: string;
  /** Simple polygon in plan metres. */
  polygon: Vec2[];
  /** Horizontal plane height in metres, clamped to [0, room.heightM]. */
  heightM: number;
}

/**
 * Official user-drawn vertical calculation surface (open plan polyline).
 * One named surface may have several vertical rectangular panels (one per
 * segment). Bottom/top heights are metres; editor types mm. Normals are
 * horizontal and point into the lit room volume. Distinct from automatic
 * wall surfaces — additional even when it coincides with a wall.
 */
export interface OfficialVerticalCalcSurface {
  id: string;
  storeyId: string;
  roomId: string;
  /** Default "Vertical calculation surface N / 垂直計算面 N"; user may rename. */
  name: string;
  /** Open plan polyline in metres; at least two distinct points. */
  polyline: Vec2[];
  /** Lower edge height in metres, clamped to [0, room.heightM], ≤ topM. */
  bottomM: number;
  /** Upper edge height in metres, clamped to [0, room.heightM], ≥ bottomM. */
  topM: number;
}

/**
 * Official user-drawn tilted / arbitrary-plane calculation surface.
 * Plan polygon plus reference height at the polygon centroid, tilt from
 * horizontal (degrees), and plan heading of the slope (0° = plan +Y,
 * clockwise — same sense as site northDegCwFromPosY). Height/tilt/heading
 * are typed in the editor (mm / deg); scene stores metres and degrees.
 * Illuminance normal is perpendicular to the plane and points into the
 * useful lit volume (upward-biased: nz ≥ 0 for tilt in [0, 89°]).
 */
export interface OfficialTiltedCalcSurface {
  id: string;
  storeyId: string;
  roomId: string;
  /** Default "Tilted calculation surface N / 傾斜計算面 N"; user may rename. */
  name: string;
  /** Simple polygon in plan metres. */
  polygon: Vec2[];
  /** Reference height at the polygon centroid, metres, in [0, room.heightM]. */
  heightM: number;
  /** Tilt from horizontal in degrees, clamped to [0, 89]. */
  tiltDeg: number;
  /**
   * Plan heading of the downslope in degrees: 0° = +Y, clockwise.
   * Normalised to [0, 360).
   */
  headingDeg: number;
}

/** User-placed UGR assist observer on a room (in addition to the default six). */
export interface OfficialUgrUserObserver {
  id: string;
  /** Default "UGR observer N / UGR 觀測點 N"; user may rename. */
  name: string;
  /** Plan position in world metres; must lie in the room polygon. */
  x: number;
  y: number;
  /** Eye height in metres (editor types mm). Default seated 1.2 m. */
  heightM: number;
  /**
   * Optional plan heading override in degrees.
   * 0° = look toward plan +Y (Top north), clockwise.
   * Omitted → follow the room’s official UGR viewing mode.
   */
  headingDeg?: number;
}

export interface RoomV2 {
  id: string;
  storeyId: string;
  name: string;
  polygon: Vec2[];
  heightM: number;
  workplaneHeightM: number;
  reflectance: { floor: number; ceiling: number; walls: number };
  calc: {
    gridSpacing: number;
    /** Shift of the room workplane grid along project X, metres. Omitted or 0 = default grid. */
    gridOffsetXM?: number;
    /** Shift of the room workplane grid along project Y, metres. Omitted or 0 = default grid. */
    gridOffsetYM?: number;
    interreflection: boolean;
    bounces: number;
    computeUgr: boolean;
    /** Maintenance factor for maintained illuminance checks (0.5–1). Default 0.8. */
    maintenanceFactor?: number;
    /** Assist template id for the project's lighting standard; see lighting-standards.ts */
    en12464TemplateId?: string;
    /** EN 12464-1 context-modifier assist: steps on the illuminance scale (-2..2). Omitted or 0 = none. */
    contextModifierSteps?: number;
    /** CIE 97-style MF components (product overrides overall MF when set) */
    mfBreakdown?: Partial<MfBreakdown>;
    /**
     * Official simplified UGR assist viewing mode for this room.
     * Omitted or "towardRoomCentre" = look toward the room AABB centre (legacy default).
     * "heading" = every default observer looks along `ugrViewHeadingDeg`.
     */
    ugrViewMode?: "towardRoomCentre" | "heading";
    /**
     * Plan heading in degrees when ugrViewMode is "heading".
     * 0° = look toward plan +Y (Top north), clockwise in plan (same sense as
     * site northDegCwFromPosY). Normalised to [0, 360).
     */
    ugrViewHeadingDeg?: number;
    /**
     * Optional user-placed UGR assist observers for this room.
     * Omitted or empty on older projects. Positions persist across discard;
     * calculated UGR numbers live on results only.
     */
    ugrUserObservers?: OfficialUgrUserObserver[];
  };
  /**
   * Optional per-room lighting energy overrides. Stored on the room only when the
   * user sets a room value, so older projects load unchanged.
   */
  energy?: OfficialRoomEnergyOverrides;
}

/** Optional per-room lighting energy overrides. */
export interface OfficialRoomEnergyOverrides {
  /**
   * Optional room absence factor FA (0–1). Stored only when set. When set, this
   * room's effective occupancy factor Fo is derived from this FA with the project
   * occupancy control type, taking precedence over the project FA
   * (scene.energy.absenceFactor) and the user-set Fo.
   */
  absenceFactor?: number;
  /**
   * Optional room annual operating hours (h/a, 0–8760). Stored only when set.
   * When set, this room's operating energy uses these hours instead of the project
   * annual operating hours; with the day/night split in use the room keeps the
   * project's daytime share. The room's parasitic hours are 8760 − these hours.
   */
  annualOperatingHours?: number;
  /**
   * Optional room daylight control type. Stored only when set. When set and
   * automatic daylight-linked dimming is on, this room's derived Fd uses the
   * simplified FDC of this control type instead of the project control type
   * (scene.energy.daylightControlType). With automatic dimming off it has no effect.
   */
  daylightControlType?: OfficialDaylightControlType;
  /**
   * Optional room occupancy control type. Stored only when set. When set, this
   * room's effective occupancy factor Fo is derived with this control type (and
   * its FOC) instead of the project occupancy control type
   * (scene.energy.occupancyControlType), together with the FA precedence
   * (room FA → project FA → user-set Fo logic).
   */
  occupancyControlType?: OfficialOccupancyControlType;
  /**
   * Optional room constant illuminance control ("none" = off, "constant-illuminance"
   * = on). Stored only when set. When set, this room's effective Fc follows this
   * choice instead of the project constant illuminance control
   * (scene.energy.constantIlluminanceControl): on derives simplified
   * Fc = (1 + MF) / 2 from the room's maintenance factor; off keeps the user-set Fc.
   */
  constantIlluminanceControl?: OfficialConstantIlluminanceControl;
  /**
   * Optional room daylight dependency factor Fd (0–1). Stored only when set.
   * With automatic daylight-linked dimming off, this room uses this Fd instead of
   * the project Fd (scene.energy.daylightDependencyFactor). With automatic dimming
   * on, a room with calculated daylight keeps its derived Fd (this value does not
   * override derived daylight control); a room without daylight uses this Fd
   * instead of the project Fd fallback.
   */
  daylightDependencyFactor?: number;
  /**
   * Optional room control standby power density Pci (W/m², 0–100). Stored only
   * when set. When set, this room's parasitic energy uses this Pci instead of the
   * project Pci (scene.energy.controlStandbyPowerDensity).
   */
  controlStandbyPowerDensity?: number;
  /**
   * Optional room emergency-lighting charging power density Pem (W/m², 0–100).
   * Stored only when set. When set, this room's parasitic energy uses this Pem
   * instead of the project Pem (scene.energy.emergencyChargingPowerDensity).
   */
  emergencyChargingPowerDensity?: number;
  /**
   * Optional room daytime operating hours tD (h/a). Stored only when the user sets a
   * room day/night split, together with nighttimeOperatingHours; tD + tN = the room's
   * annual hours (room annualOperatingHours when set, otherwise the project annual
   * hours). Applies only when the day/night split is in use.
   */
  daytimeOperatingHours?: number;
  /**
   * Optional room nighttime operating hours tN (h/a). Stored only when the user sets a
   * room day/night split (see daytimeOperatingHours).
   */
  nighttimeOperatingHours?: number;
}

export interface Underlay {
  id: string;
  storeyId: string;
  assetId: string;
  kind: "image" | "pdf" | "dxf" | "ifc" | "dwg";
  opacity: number;
  /**
   * Master display switch for the uploaded plan as a whole. Omitted or true
   * means the plan is shown. false hides Top-view raster/CAD strokes (including
   * the pre-baked static plan image) and any 3D raster plan underlay. Object
   * snap, Calibrate scale, Create from plan, and room-analysis still use the
   * full imported CAD source.
   */
  visible?: boolean;
  /**
   * Uniform metres per source unit on both axes (metres per pixel for a raster;
   * metres per drawing unit for a DXF). Raster world size = sourceWidthPx ×
   * metersPerUnit by sourceHeightPx × metersPerUnit. For a new image/PDF this
   * is a preview scale until `scaleCalibrated` is true. A new DXF starts at 1
   * (entities already in metres); official Calibrate scale updates this value
   * and DXF strokes, object snap, and plan bounds use entity × metersPerUnit
   * plus the underlay origin offset.
   */
  metersPerUnit: number;
  /**
   * False until the user calibrates scale on a raster/PDF underlay.
   * DXF and a converted DWG are stored as true. An unconverted DWG is false.
   * When omitted (legacy scenes), an image/PDF still at the default preview span
   * is treated as uncalibrated.
   */
  scaleCalibrated?: boolean;
  offsetX: number;
  offsetY: number;
  rotationDeg: number;
  /** Native pixel width of the imported image (required for correct aspect). */
  sourceWidthPx?: number;
  /** Native pixel height of the imported image (required for correct aspect). */
  sourceHeightPx?: number;
  /** Mirror plan image on X (Top + 3D). */
  flipX?: boolean;
  /** Mirror plan image on Y (Top + 3D) — use for bottom-view → look-down. */
  flipY?: boolean;
  /** Internal: orientation defaults applied / legacy handedness undo done. */
  orientationMigrated?: boolean;
  /**
   * Compressed visible CAD linework used for Top-view display and object snap.
   * Hidden layers are omitted. A later layer Apply restores hidden layers from
   * the stored plan file (or leftover `meta.entities` on older assets), not
   * from this visible list.
   */
  dxfEntities?: DxfEntity[];
  /**
   * Layer names hidden after the last official Apply. Omitted or empty means
   * all layers are visible. Re-importing a plan clears this and shows every
   * layer from the new file.
   */
  hiddenLayers?: string[];
  /** LAYER table entries from the source file, when present. */
  dxfLayers?: OfficialDxfLayer[];
  /** PDF source page (0-based) used for raster underlay */
  pageIndex?: number;
  /** Derived PNG/WebP asset for Top/3D display */
  pageRasterAssetId?: string;
  /** DPI used when rasterizing the current page */
  rasterDpi?: number;
  /** Total pages in linked PDF asset */
  pdfPageCount?: number;
}

export interface OfficialDxfLayer {
  name: string;
  /** False when the file had the layer turned off (group 62 color negative). */
  on: boolean;
  /** True when the file had the layer frozen (group 70 bit 0). */
  frozen: boolean;
}

export interface DxfEntity {
  type: "line" | "polyline";
  points: Vec2[];
  /**
   * Closed flag from LWPOLYLINE / old POLYLINE (group 70 bit 1), a CIRCLE,
   * a full ELLIPSE, a closed or periodic SPLINE, or a full-turn ARC, or first
   * and last vertices coincide.
   * Omitted on open LINE, ARC, open ELLIPSE, open SPLINE, and open polyline entities.
   */
  closed?: boolean;
  /**
   * DXF group 8 layer name. Omitted or empty is treated as layer "0".
   */
  layer?: string;
}

export interface FixtureInstance {
  instanceId: string;
  luminaireId: string;
  storeyId: string;
  roomId: string | null;
  name: string;
  position: { x: number; y: number; z: number };
  rotationDeg: number;
  /** Present when placed via RCP detect commit (F2.4). */
  rcpProposalId?: string;
  /** Present when placed via Place from plan codes on this storey. */
  planCodeId?: string;
  /**
   * Emergency lighting use. Omitted / "normal" = normal lighting only (default; older projects unchanged).
   * "emergency" = emergency calculation only (excluded from normal indoor/outdoor/road).
   * "both" = included in normal and emergency calculations.
   */
  emergencyMode?: "normal" | "emergency" | "both";
  /** Multiplier applied only to emergency calculation luminous intensity (default 1). */
  emergencyFluxFactor?: number;
  /**
   * Floodlight / projector aim tilt from nadir toward C0 (degrees). 0 = straight down (default).
   * Editor may show millimetre-style numeric input; value is degrees 0–90.
   */
  aimTiltDeg?: number;
  /**
   * Lighting-control role for sensor planning assist.
   * Omitted = normal (unchanged). Design assist only.
   */
  controlRole?: "normal" | "daylightControlled" | "alwaysOn" | "alwaysOff";
}

/** RCP / schedule fixture code → org luminaire (exact/alias only; stored on project scene). */
export interface FixtureCodeMapRule {
  id: string;
  /** Normalized primary code (see normalizeFixtureCode in app lib). */
  codeNorm: string;
  aliases: string[];
  luminaireId: string;
  match: "exact" | "alias";
  active: boolean;
}

/** OCR / vision proposal — not a placed fixture until F2.4 commit. */
export type RcpProposalStatus =
  | "pending"
  | "accepted"
  | "rejected"
  | "edited"
  | "committed";

export interface RcpDetectionProposal {
  id: string;
  underlayId?: string;
  codeRaw: string;
  codeNorm?: string;
  bboxPx?: { x0: number; y0: number; x1: number; y1: number };
  pointPx?: { x: number; y: number };
  pointM?: { x: number; y: number };
  confidence: number;
  status: RcpProposalStatus;
}

export interface ProjectSceneV2 {
  version: 2;
  storeys: Storey[];
  rooms: RoomV2[];
  underlays: Underlay[];
  fixtureLibraryIds: string[];
  instances: FixtureInstance[];
  /**
   * Official windows on room walls or the official storey contour.
   * Omitted on older projects (treated as none). Not a door object;
   * official doors are stored separately on `doors`.
   */
  windows?: OfficialWindow[];
  /**
   * Official doors on room walls or the official storey contour.
   * Omitted on older projects (treated as none).
   */
  doors?: OfficialDoor[];
  /**
   * Official skylights on room ceilings.
   * Omitted on older projects (treated as none). Ceiling openings, not room-polygon holes.
   */
  skylights?: OfficialSkylight[];
  /**
   * Official user-drawn task areas on room workplanes.
   * Omitted on older projects (treated as none). Same height as the host room workplane.
   */
  taskAreas?: OfficialTaskArea[];
  /**
   * Official user-drawn outdoor calculation areas on a storey.
   * Omitted on older projects (treated as none). Not rooms — no walls or ceiling.
   */
  outdoorAreas?: OfficialOutdoorArea[];
  /**
   * Official user-drawn straight roads on a storey.
   * Omitted on older projects (treated as none). Not rooms / not outdoor free polygons.
   */
  roads?: OfficialRoad[];
  /**
   * Official escape routes (centre line + width) inside rooms.
   * Omitted on older projects (treated as none). Not rooms.
   */
  escapeRoutes?: OfficialEscapeRoute[];
  /**
   * Official anti-panic (open-area) emergency polygons inside rooms.
   * Omitted on older projects (treated as none).
   */
  antiPanicAreas?: OfficialAntiPanicArea[];
  obtrusiveObservers?: OfficialObtrusiveObserver[];
  /**
   * Official sports playing areas on storeys.
   * Omitted on older projects (treated as none).
   */
  sportsAreas?: OfficialSportsArea[];
  /** Named lighting scenes (dim factors). Omitted = none. */
  lightingScenes?: OfficialLightingScene[];
  /** Active lighting scene id, or null/omitted for full output. */
  activeLightingSceneId?: string | null;
  /**
   * Official lighting-control sensors inside rooms.
   * Omitted on older projects (treated as none). Planning assist only.
   */
  lightingSensors?: OfficialLightingSensor[];
  /**
   * Official furniture / objects inside rooms (simple boxes).
   * Omitted on older projects (treated as none). Modelling/display only
   * in the first slice — not used by the lighting solver.
   */
  furniture?: OfficialFurniture[];
  /**
   * User images inserted into the Full PDF at a chosen position.
   * Omitted on older projects (treated as none).
   */
  reportImages?: OfficialReportImage[];
  /**
   * Display-only imported 3D models (OBJ) placed in rooms.
   * Omitted on older projects (treated as none). Shown in Top, 3D, Front, and
   * Side and saved in the project; never used by the lighting calculation.
   */
  displayModels?: OfficialDisplayModel[];
  /**
   * Official user-drawn horizontal calculation surfaces at a chosen height.
   * Omitted on older projects (treated as none). Distinct from task areas.
   */
  calcSurfaces?: OfficialCalcSurface[];
  /**
   * Official user-drawn vertical calculation surfaces (open plan polylines).
   * Omitted on older projects (treated as none). Distinct from automatic walls
   * and from horizontal calculation surfaces.
   */
  verticalCalcSurfaces?: OfficialVerticalCalcSurface[];
  /**
   * Official user-drawn tilted / arbitrary-plane calculation surfaces.
   * Omitted on older projects (treated as none). Distinct from horizontal
   * and vertical calculation surfaces.
   */
  tiltedCalcSurfaces?: OfficialTiltedCalcSurface[];
  /**
   * Official indoor daylight settings (CIE overcast first slice).
   * Omitted on older projects (treated as daylight off).
   */
  daylight?: OfficialDaylightSettings;
  /**
   * Official lighting energy settings (annual operating hours).
   * Omitted on older projects (treated as default 2500 h/a).
   */
  energy?: OfficialEnergySettings;
  /** Fixture code map rules for RCP/schedule import pipelines (project-scoped). */
  fixtureCodeMap?: FixtureCodeMapRule[];
  /** Pending RCP code detections from plan OCR (F2.2). */
  rcpProposals?: RcpDetectionProposal[];
  ui: {
    activeStoreyId: string;
    activeRoomId: string | null;
    viewMode: ViewMode;
    tool: "select" | "drawRoom" | "drawStoreyContour" | "calibrate" | "addWindow" | "addDoor" | "addSkylight" | "addFurniture" | "placeDisplayModel" | "drawTaskArea" | "drawOutdoorArea" | "drawRoad" | "drawEscapeRoute" | "drawAntiPanicArea" | "placeObtrusiveObserver" | "placeLightingSensor" | "drawCalcSurface" | "drawVerticalCalcSurface" | "drawTiltedCalcSurface" | "placeUgrObserver" | "drawSportsArea";
    /** Workflow mode bar (Construction → Light → Calculation → Export) */
    workflowMode?: EditorWorkflowMode;
    /** Orthographic projection in the 3D view. Omitted or false means the perspective camera. */
    orthographic3d?: boolean;
    /** When true, the 3D view clips to sectionBox3d. Omitted or false means no clip. */
    sectionBox3dEnabled?: boolean;
    /** Axis-aligned section box for the 3D view (plan XY, world height Z). */
    sectionBox3d?: OfficialSectionBox3d | null;
    /** Last 3D orbit pose; restored when opening / switching back to 3D */
    camera3d?: Camera3dView | null;
    /** Greyscale or false-colour illuminance in the 3D view. Isolines is a legacy stored value and is treated as false colour plus the isolines overlay. */
    display3d?: Display3dMode;
    /** False-colour vs isolines overlay on the Top/Bottom plan (legacy exclusive mode). */
    planIsoluxMode?: "falsecolor" | "isolines";
    /** When set, False colour on the plan is an independent overlay (default on). */
    planShowFalseColor?: boolean;
    /** Isolines overlay on the plan or 3D view, independent of Greyscale / False colour. */
    planShowIsolines?: boolean;
    /** Show workplane value labels on the Top plan and 3D view. */
    planValueLabels?: boolean;
    /** Show the 3D workplane / calculation plane (default shown). */
    showWorkplane?: boolean;
    /** Show lighting fixture symbols on Top, Front, Side, and 3D (default shown). */
    showFixtures?: boolean;
    /** Full PDF Lighting Plan: draw a labelled measuring grid for on-site locating (default off). */
    reportMeasuringGrid?: boolean;
    /** Display-only 3D view background: default, clear, overcast, dusk, or image. */
    view3dBackground?: "default" | "clear" | "overcast" | "dusk" | "image";
    /** Display-only custom 3D background image (PNG/JPEG/WebP data URL). */
    view3dBackgroundImage?: string;
    /** Full PDF company identity: company name on the cover and page footers. */
    reportCompanyName?: string;
    /** Full PDF company identity: company logo (PNG/JPEG data URL) on the cover and page footers. */
    reportCompanyLogo?: string;
    /** Full PDF report layout: client / customer name on the cover. */
    reportClientName?: string;
    /** Full PDF report layout: project number or reference on the cover. */
    reportProjectReference?: string;
    /** Full PDF report layout: prepared by on the cover. */
    reportPreparedBy?: string;
    /** Full PDF report layout: checked by on the cover. */
    reportCheckedBy?: string;
    /** Full PDF report layout: custom footer note above the footer rule of every page. */
    reportFooterNote?: string;
    /** Measuring grid spacing in metres: 0.5, 1, 2, or 5 (default 1). */
    reportMeasuringGridSpacingM?: number;
    /** Show furniture / objects on Top, Front, Side, and 3D (default shown). Display only. */
    showFurniture?: boolean;
    /** Show windows, doors, and skylights on Top, Front, Side, and 3D (default shown). Display only. */
    showOpenings?: boolean;
    /** Show calculation objects (task, outdoor, road, sports, anti-panic areas, escape routes, calc surfaces) in the views (default shown). Display only. */
    showCalcObjects?: boolean;
    /** Show lighting sensors and UGR / obtrusive observers in the views (default shown). Display only. */
    showSensorsObservers?: boolean;
    /**
     * Lighting standard applied to this project's Calculation assist.
     * Omitted on older projects, treated as EN 12464-1:2021.
     */
    lightingStandard?: string;
    /** Auto (default) or a custom isoline level list. Absent on older projects, treated as Auto. */
    isolineLevelsMode?: IsolineLevelsMode;
    /** Last valid custom isoline levels in lux. Empty or absent when the project has never set Custom. */
    isolineLevels?: number[];
    /** User-named isoline level presets for this project. Built-in starters are not stored here. */
    isolinePresets?: IsolinePreset[];
    /**
     * Snapshot of the last applied (or saved-as-template) six-number false-colour
     * / greyscale scale. Absent on older projects, which keep the official default.
     */
    falseColorScale?: {
      minLux: number;
      maxLux: number;
      tMin: number;
      tMax: number;
      winMin: number;
      winMax: number;
    };
    /** Workspace template in use when the snapshot was remembered; omitted if none. */
    falseColorScaleTemplateId?: string | null;
    /**
     * Official Top-view grid snap toggle. Absent on older projects, treated as off.
     */
    gridSnapEnabled?: boolean;
    /**
     * Official Top-view grid snap spacing in metres (lattice aligned to world origin).
     * Absent or invalid on older projects, treated as 1 m. Clamped to 10 mm … 10000 mm.
     */
    gridSnapSpacingM?: number;
    /**
     * Official Top-view polar tracking toggle. Absent on older projects, treated as off.
     */
    polarTrackingEnabled?: boolean;
    /**
     * Official Top-view polar tracking angle increment in degrees.
     * Absent or invalid on older projects, treated as 45°. Clamped to 1° … 90°.
     */
    polarTrackingIncrementDeg?: number;
    /**
     * Official Top-view perpendicular snap toggle for drawing drafts.
     * Absent on older projects, treated as off.
     */
    perpendicularSnapEnabled?: boolean;
  };
}

/** Vertical (wall) calculation surface — stored beside, not instead of, the workplane. */
export interface WallSurfaceGrid {
  originU: number;
  originV: number;
  spacing: number;
  nu: number;
  nv: number;
  /** Row-major lux, nv rows of nu samples. */
  lux: number[];
}

export interface WallSurfaceResult {
  id: string;
  roomId: string;
  name: string;
  /** Plan polyline of the wall (world XY), at least two points. */
  polyline: Vec2[];
  /** Inward unit normal for each segment of the polyline. */
  normals: Vec2[];
  heightM: number;
  insetM: number;
  /** Representative inward horizontal normal. */
  normal: Vec2;
  /** Unrolled length of the polyline (m). */
  widthM: number;
  curved: boolean;
  grid: WallSurfaceGrid;
  summary: {
    eave: number;
    emin: number;
    emax: number;
    uo: number;
    areaM2: number;
  };
}

/** Horizontal task-area calculation result on the room workplane. */
export interface TaskAreaResult {
  id: string;
  roomId: string;
  taskAreaId: string;
  name: string;
  /** Task-area polygon in world XY (same as the scene object). */
  polygon: Vec2[];
  /** Workplane height used (host room workplaneHeightM). */
  workplaneHeightM: number;
  grid: {
    originX: number;
    originY: number;
    spacing: number;
    nx: number;
    ny: number;
    z: number;
    /** Row-major lux; samples outside the task polygon are 0 and excluded from summary. */
    lux: number[];
  };
  summary: {
    eave: number;
    emin: number;
    emax: number;
    uo: number;
    areaM2: number;
  };
  /**
   * Design-assist Em / Uo vs the host room lighting-standard template (maintained).
   * Omitted when the room has no template, or on results calculated before this field.
   * Not certification.
   */
  assistCheck?: {
    applied: boolean;
    templateId: string;
    templateLabel: string;
    maintenanceFactor: number;
    targetEm: number;
    targetUo: number;
    maintainedEave: number;
    maintainedUo: number;
    emPass: boolean;
    uoPass: boolean;
    pass: boolean;
  };
}

/** Horizontal outdoor-area calculation result (direct only, no enclosure). */
export interface OutdoorAreaResult {
  id: string;
  storeyId: string;
  outdoorAreaId: string;
  name: string;
  /** Outdoor-area polygon in world XY (same as the scene object). */
  polygon: Vec2[];
  /** Calculation plane height in metres (default ground 0). */
  heightM: number;
  grid: {
    originX: number;
    originY: number;
    spacing: number;
    nx: number;
    ny: number;
    z: number;
    /** Row-major lux; samples outside the outdoor polygon are 0 and excluded from summary. */
    lux: number[];
  };
  summary: {
    eave: number;
    emin: number;
    emax: number;
    uo: number;
    areaM2: number;
  };
  /** Overall MF used for maintained illuminance display (existing behaviour). */
  maintenanceFactor: number;
}

/** Horizontal road carriageway calculation result (direct only). */
export interface RoadResult {
  id: string;
  storeyId: string;
  roadId: string;
  name: string;
  /** Carriageway rectangle polygon in world XY. */
  polygon: Vec2[];
  centreStart: Vec2;
  centreEnd: Vec2;
  widthM: number;
  heightM: number;
  grid: {
    originX: number;
    originY: number;
    spacing: number;
    nx: number;
    ny: number;
    z: number;
    /** Row-major lux; samples outside the carriageway are 0 and excluded from summary. */
    lux: number[];
  };
  summary: {
    eave: number;
    emin: number;
    emax: number;
    uo: number;
    areaM2: number;
  };
  /** Lane count used when this result was calculated. */
  laneCount: number;
  /**
   * Per-lane direct horizontal illuminance from the carriageway grid
   * (lanes split evenly across width). Design assist only — not EN 13201.
   */
  laneSummaries?: Array<{
    laneIndex: number;
    eave: number;
    emin: number;
    emax: number;
    uo: number;
    sampleCount: number;
  }>;
  maintenanceFactor: number;
  /**
   * Simplified average luminance estimate Lavg ≈ q0 · Eave (cd/m²).
   * Labelled assist only — not a certified EN 13201 / CIE observer result.
   */
  luminanceEstimate?: {
    q0: number;
    lavg: number;
    /** Always true for this simplified path. */
    notCertified: true;
    method: "simplified-q0-eave";
  };
}

/** Emergency escape-route centre-line illuminance result (direct only). */
export interface EscapeRouteResult {
  id: string;
  storeyId: string;
  roomId: string;
  escapeRouteId: string;
  name: string;
  centreLine: Vec2[];
  widthM: number;
  /** Sampled points along the centre line with lux. */
  samples: Array<{ x: number; y: number; lux: number }>;
  summary: {
    emin: number;
    emax: number;
    /** Emin / Emax along the centre line. */
    eminOverEmax: number;
    lengthM: number;
  };
  /** Assist check vs 1 lx centre-line minimum when width ≤ 2 m (not certification). */
  assistCheck: {
    applied: boolean;
    minLx: number;
    /** null when assist check not applied (width > 2 m). */
    pass: boolean | null;
  };
}

/** Floor-level anti-panic (open-area) emergency result (direct only). */
/** Vertical illuminance at an obtrusive-light observer (direct only). */
export interface ObtrusiveObserverResult {
  id: string;
  storeyId: string;
  observerId: string;
  name: string;
  position: Vec2;
  heightM: number;
  facingDeg: number;
  /** Vertical illuminance (lx). */
  ev: number;
  /** Assist check vs OBTRUSIVE_ASSIST_EV_MAX_LX — not certification. */
  assistCheck: {
    maxLx: number;
    pass: boolean;
  };
}

export interface AntiPanicAreaResult {
  id: string;
  storeyId: string;
  roomId: string;
  antiPanicAreaId: string;
  name: string;
  polygon: Vec2[];
  grid: {
    originX: number;
    originY: number;
    spacing: number;
    nx: number;
    ny: number;
    z: number;
    lux: number[];
  };
  summary: {
    eave: number;
    emin: number;
    emax: number;
    uo: number;
    areaM2: number;
  };
  /** Assist check vs 0.5 lx open-area minimum (not certification). */
  assistCheck: {
    minLx: number;
    pass: boolean;
  };
}

export interface CalcSurfaceResult {
  id: string;
  roomId: string;
  calcSurfaceId: string;
  name: string;
  /** Surface polygon in world XY (same as the scene object). */
  polygon: Vec2[];
  /** Horizontal plane height in metres. */
  heightM: number;
  /** Into useful lit volume; upward for floor-like / workplane-like planes. */
  normal: { x: number; y: number; z: number };
  grid: {
    originX: number;
    originY: number;
    spacing: number;
    nx: number;
    ny: number;
    z: number;
    /** Row-major lux; samples outside the surface polygon are 0 and excluded from summary. */
    lux: number[];
  };
  summary: {
    eave: number;
    emin: number;
    emax: number;
    uo: number;
    areaM2: number;
  };
  /**
   * Design-assist Em / Uo vs the host room lighting-standard template (maintained).
   * Same rule as task areas for horizontal floor-like planes. Omitted when the room
   * has no template, or on older results. Not certification.
   */
  assistCheck?: {
    applied: boolean;
    templateId: string;
    templateLabel: string;
    maintenanceFactor: number;
    targetEm: number;
    targetUo: number;
    maintainedEave: number;
    maintainedUo: number;
    emPass: boolean;
    uoPass: boolean;
    pass: boolean;
  };
}

/** User-drawn vertical calculation surface result (one named open polyline). */
export interface VerticalCalcSurfaceResult {
  id: string;
  roomId: string;
  verticalCalcSurfaceId: string;
  name: string;
  /** Plan polyline in world XY (same as the scene object). */
  polyline: Vec2[];
  /** Inward / into-room unit normals, one per segment. */
  normals: Vec2[];
  bottomM: number;
  topM: number;
  insetM: number;
  /** Representative horizontal into-room normal. */
  normal: Vec2;
  /** Unrolled length of the polyline (m). */
  widthM: number;
  grid: WallSurfaceGrid;
  summary: {
    eave: number;
    emin: number;
    emax: number;
    uo: number;
    areaM2: number;
  };
}

/** User-drawn tilted / arbitrary-plane calculation surface result. */
export interface TiltedCalcSurfaceResult {
  id: string;
  roomId: string;
  tiltedCalcSurfaceId: string;
  name: string;
  /** Surface polygon in world XY (same as the scene object). */
  polygon: Vec2[];
  /** Reference height at polygon centroid (metres). */
  heightM: number;
  tiltDeg: number;
  headingDeg: number;
  /** Into useful lit volume; perpendicular to the tilted plane (nz ≥ 0). */
  normal: { x: number; y: number; z: number };
  grid: {
    originX: number;
    originY: number;
    spacing: number;
    nx: number;
    ny: number;
    /** Sample heights (row-major) on the tilted plane; metres. */
    z: number[];
    /** Row-major lux; samples outside the surface polygon are 0 and excluded from summary. */
    lux: number[];
  };
  summary: {
    eave: number;
    emin: number;
    emax: number;
    uo: number;
    areaM2: number;
  };
}

/** Automatic horizontal ceiling calculation surface — stored beside workplane / walls / task areas. */
export interface CeilingSurfaceResult {
  id: string;
  roomId: string;
  name: string;
  /** Official room height (ceiling), metres. */
  heightM: number;
  insetM: number;
  /** Into-room unit normal (downward). */
  normal: { x: number; y: number; z: number };
  grid: {
    originX: number;
    originY: number;
    spacing: number;
    nx: number;
    ny: number;
    z: number;
    /** Row-major lux; samples outside the room polygon are 0 and excluded from summary. */
    lux: number[];
  };
  summary: {
    eave: number;
    emin: number;
    emax: number;
    uo: number;
    areaM2: number;
  };
}

export interface ResultsV2 {
  version: 2;
  byRoomId: Record<string, CalcResults>;
  /** Wall calculation surfaces keyed by roomId. Absent on older projects. */
  wallsByRoomId?: Record<string, WallSurfaceResult[]>;
  /** Task-area calculation results keyed by roomId. Absent on older projects. */
  taskAreasByRoomId?: Record<string, TaskAreaResult[]>;
  /** Outdoor-area calculation results keyed by storeyId. Absent on older projects. */
  outdoorAreasByStoreyId?: Record<string, OutdoorAreaResult[]>;
  /** Road carriageway calculation results keyed by storeyId. Absent on older projects. */
  roadsByStoreyId?: Record<string, RoadResult[]>;
  /** Escape-route emergency results keyed by storeyId. Absent on older projects. */
  escapeRoutesByStoreyId?: Record<string, EscapeRouteResult[]>;
  /** Anti-panic area emergency results keyed by storeyId. Absent on older projects. */
  antiPanicAreasByStoreyId?: Record<string, AntiPanicAreaResult[]>;
  obtrusiveObserversByStoreyId?: Record<string, ObtrusiveObserverResult[]>;
  /** Sports playing-area design-assist results keyed by storeyId. Absent on older projects. */
  sportsAreasByStoreyId?: Record<string, import("./official-sports-areas").SportsAreaResult[]>;
  /** User-drawn calculation-surface results keyed by roomId. Absent on older projects. */
  calcSurfacesByRoomId?: Record<string, CalcSurfaceResult[]>;
  /** User-drawn vertical calculation-surface results keyed by roomId. Absent on older projects. */
  verticalCalcSurfacesByRoomId?: Record<string, VerticalCalcSurfaceResult[]>;
  /** User-drawn tilted calculation-surface results keyed by roomId. Absent on older projects. */
  tiltedCalcSurfacesByRoomId?: Record<string, TiltedCalcSurfaceResult[]>;
  /** Automatic ceiling calculation surfaces keyed by roomId. Absent on older projects. */
  ceilingsByRoomId?: Record<string, CeilingSurfaceResult>;
  /**
   * Official daylight (CIE overcast) results keyed by roomId.
   * Absent when daylight was never calculated. Electric byRoomId stays electric-only.
   */
  daylightByRoomId?: Record<string, DaylightResults>;
  /**
   * Official combined workplane illuminance (electric + daylight, or daylight alone).
   * Absent when daylight was not included or was skipped. Never invents numbers when
   * daylight is off.
   */
  combinedByRoomId?: Record<string, CombinedIlluminanceResults>;
}

export type AnyScene = SceneJson | ProjectSceneV2;

export interface LuxsimProjectFile {
  format: "luxsim";
  version: 1 | 2;
  name: string;
  scene: AnyScene;
  results: CalcResults | ResultsV2 | null;
  photometry: Record<string, PhotometricData>;
  sourceFiles?: Record<string, { filename: string; text: string }>;
  /**
   * Plan / underlay source files keyed by the scene's asset ids.
   * Absent on older files. Binary kinds use base64; DXF and IFC use text.
   */
  assets?: Record<string, LuxsimEmbeddedAsset>;
  /**
   * Optional Generate LDT / library-origin metadata keyed by luminaire id.
   * Absent on older files. Importers must not invent these fields.
   */
  luminaireLibrary?: Record<string, LuxsimLuminaireLibraryEntry>;
}

/** One underlay / CAD file embedded in a .lux project. */
export interface LuxsimEmbeddedAsset {
  fileName: string;
  kind: string;
  encoding: "text" | "base64";
  content: string;
  /** Optional ProjectAsset.metaJson, recreated on import when present. */
  metaJson?: string;
}

/** Library recognition fields for a luminaire stored in a .lxm / .lux / .luxsim file. */
export interface LuxsimLuminaireLibraryEntry {
  origin?: string;
  libraryFamily?: string | null;
  libraryBeamDeg?: number | null;
}
