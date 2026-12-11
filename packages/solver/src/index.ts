export type {
  RoomSpec,
  LuminaireInstance,
  GridSettings,
  CalcOptions,
  CalcResults,
  OfficialSkyType,
  DaylightWindowSpec,
  DaylightSkylightSpec,
  DaylightCalcOptions,
  DaylightResults,
  CombinedIlluminanceSource,
  CombinedIlluminanceResults,
} from "./types";
export { calculate } from "./calculate";
export {
  calculateDaylight,
  applyDaylightIrc,
  applyDaylightErc,
  cieOvercastRelativeLuminance,
  CIE_OVERCAST_EH_OVER_LZ,
  DEFAULT_DESIGN_OUTDOOR_HORIZONTAL_LUX,
  directSkyIlluminanceOverLz,
  directSkyIlluminanceOverLzFromSkylight,
  sunRayHitsWindow,
  sunRayHitsSkylight,
  clampShadeDepthM,
  OFFICIAL_MAX_SHADE_DEPTH_M,
  windowShadingBlocksOutgoing,
  windowOverhangBlocksOutgoing,
  skylightRevealBlocksOutgoing,
} from "./daylight";
export {
  solarPosition,
  sunDirectionScene,
  DEFAULT_SITE_LATITUDE_DEG,
  DEFAULT_SITE_LONGITUDE_DEG,
  DEFAULT_NORTH_DEG_CW_FROM_POS_Y,
  DEFAULT_DAYLIGHT_DATE_LOCAL,
  DEFAULT_DAYLIGHT_TIME_LOCAL,
  DEFAULT_DAYLIGHT_TIME_ZONE,
} from "./solar";
export type { SolarPosition } from "./solar";
export {
  CIE_CLEAR_PARAMS,
  CIE_INTERMEDIATE_PARAMS,
  cieClearFamilyRelativeLuminance,
  beamNormalIlluminance,
} from "./cie-sky";
export {
  computeUgr,
  defaultUgrObserverPositions,
  ugrViewDirectionFromHeadingDeg,
  UGR_EYE_HEIGHT_M,
} from "./ugr";
export type { UgrObserverPosition } from "./ugr";

export { estimateFlux } from "./direct";
export {
  interreflectedWorkplaneBoost,
  interreflectedWallBoost,
  interreflectedCeilingBoost,
  externallyReflectedWorkplaneBoost,
  DEFAULT_GROUND_REFLECTANCE,
  ERC_FORM_TO_WORKPLANE,
} from "./interreflect";

export {
  interreflectedWorkplaneField,
  interreflectedSurfaceField,
  solveEnclosureRadiosity,
  gatherIndirectAtPoint,
  illuminanceFromApertures,
  buildEnclosurePatches,
  buildFormFactorMatrix,
  oneWayPatchFormFactor,
  formFactorDiffAreaToRect,
  resolveRoomPolygon,
  segmentVisibleInPolygon,
  floorCeilingAreaSums,
  mergeWallEdges,
  polygonAreaAbs,
  RADIOSITY_MAX_PATCHES,
  RADIOSITY_TARGET_PATCH_M,
} from "./radiosity";
export type {
  RadiosityPatch,
  PlanPoint,
  EnclosureRadiosity,
  CalcSurfaceReceiver,
  RadiosityApertureSource,
} from "./radiosity";

export {
  GRID_SPACING_MIN_M,
  GRID_SPACING_MAX_M,
  DEFAULT_GRID_SPACING_M,
  WORKPLANE_CLEARANCE_M,
  clampGridSpacingM,
  wallZoneFromSpacingM,
  clampWorkplaneHeightM,
  clampReflectance,
} from "./grid-spacing";
