export type {
  SceneJson,
  SceneLuminaire,
  LuxsimProjectFile,
  LuxsimEmbeddedAsset,
  LuxsimLuminaireLibraryEntry,
  ProjectSceneV2,
  ResultsV2,
  CalcResults,
  RoomV2,
  Storey,
  Underlay,
  FixtureInstance,
  FixtureCodeMapRule,
  RcpDetectionProposal,
  RcpProposalStatus,
  ViewMode,
  Display3dMode,
  IsolineLevelsMode,
  IsolinePreset,
  Camera3dView,
  DxfEntity,
  OfficialDxfLayer,
  AnyScene,
  Vec2,
  OfficialWindow,
  OfficialDoor,
  OfficialSkylight,
  OfficialTaskArea,
  OfficialCalcSurface,
  OfficialVerticalCalcSurface,
  OfficialTiltedCalcSurface,
  OfficialUgrUserObserver,
  OfficialWindowHostKind,
  EditorWorkflowMode,
  WallSurfaceResult,
  WallSurfaceGrid,
  TaskAreaResult,
  CalcSurfaceResult,
  VerticalCalcSurfaceResult,
  TiltedCalcSurfaceResult,
  CeilingSurfaceResult,
} from "./types";
export { normalizeWorkflowMode, WORKFLOW_MODES } from "./editor-workflow";
export { buildDialuxPack, getDialuxPackWarnings } from "./dialux-pack";
export type { DialuxPackInput } from "./dialux-pack";
export {
  LUXSIM_PROJECT_EXTENSION,
  LUXSIM_LEGACY_PROJECT_EXTENSIONS,
  LUXSIM_PROJECT_FILE_ACCEPT,
  LUXSIM_PROJECT_MIME,
  isLuxsimProjectFilename,
  sanitizeProjectFilename,
  luxsimProjectDownloadName,
  serializeLuxsim,
  parseLuxsim,
  prepareLuxsimImport,
  compactLuminaireLibraryEntry,
  collectReferencedLuminaireIds,
  remapSceneLuminaireIds,
  downloadBlob,
  LuxsimImportError,
} from "./luxsim";
export type { PreparedLuxsimImport } from "./luxsim";
export {
  base64ToBytes,
  bytesToBase64,
  collectReferencedAssetIds,
  decodeLuxsimAssetContent,
  embedLuxsimAsset,
  luxsimAssetUsesTextEncoding,
  missingLuxsimAssetWarning,
  remapSceneAssetIds,
  unrestoredLuxsimAssetWarning,
} from "./luxsim-assets";
export {
  EN12464_TEMPLATES,
  enAssistPendingStatus,
  evaluateEn12464,
  getEn12464Template,
  getAssistTemplate,
} from "./en12464";
export type { En12464Template, En12464Check, En12464ZoneCheck, LightingAssistTemplate } from "./en12464";
export {
  DEFAULT_LIGHTING_STANDARD_ID,
  LIGHTING_STANDARD_IDS,
  LIGHTING_STANDARD_OPTIONS,
  assistTemplateBilingualLabel,
  assistTemplatesForStandard,
  lightingStandardAssistHeading,
  lightingStandardFromUi,
  lightingStandardLabel,
  parseLightingStandardId,
  withProjectLightingStandard,
} from "./lighting-standards";
export type { LightingStandardId, LightingStandardOption } from "./lighting-standards";
export {
  DEFAULT_MF_BREAKDOWN,
  applyMfComponentEdit,
  applyOverallMaintenanceFactor,
  clampMf,
  clampMfComponent,
  defaultMaintenanceFactor,
  hasActiveMfBreakdown,
  normalizeMfBreakdown,
  presentMfBreakdown,
  productMf,
  resolveMaintenanceFactor,
} from "./maintenance-factor";
export type { MfBreakdown, MfResolution, MfSource } from "./maintenance-factor";
export {
  GOLDEN_FIXTURES,
  GOLDEN_LUXSIM_EXPECTED,
  GOLDEN_ROOM,
  GOLDEN_ROOM_ID,
} from "./ab-golden-room";
export { buildVerificationDxf } from "./dxf-export";
export {
  defaultSceneV2,
  migrateSceneV1toV2,
  ensureFixtureCodeMapIds,
  normalizeScene,
  normalizeResults,
  isSceneV1,
  isSceneV2,
} from "./migrate";
export {
  pointInPolygon,
  pointInOrOnPolygon,
  roomBounds,
  rectPolygon,
  findRoomAt,
  roomAreaM2,
  translatePolygon,
  isCloseToStart,
  pointOnCircle,
  orthoPoint,
  polarOrthoPoint,
  resolveDraftPoint,
  CLOSE_START_TOL_M,
  DRAFT_CLOSE_SNAP_CSS_PX,
  draftCloseSnapM,
  pointerPrefersDraftClose,
} from "./geometry";
export { mmToM, mToMm, parseLengthToM } from "./units";
export {
  ADD_WINDOW_HINT_STATUS,
  OFFICIAL_DEFAULT_WINDOW_HEIGHT_M,
  OFFICIAL_DEFAULT_WINDOW_SILL_M,
  OFFICIAL_DEFAULT_WINDOW_WIDTH_M,
  OFFICIAL_MIN_WINDOW_HEIGHT_M,
  OFFICIAL_MIN_WINDOW_SILL_M,
  OFFICIAL_MIN_WINDOW_WIDTH_M,
  WINDOW_ADDED_STATUS,
  WINDOW_DELETED_STATUS,
  WINDOW_REFUSE_FIT_STATUS,
  WINDOW_REFUSE_HEIGHT_STATUS,
  WINDOW_REFUSE_OVERLAP_STATUS,
  WINDOW_REFUSE_SIZE_STATUS,
  WINDOW_REFUSE_WALL_STATUS,
  officialAddWindowAt,
  officialClampWindowOffsetM,
  officialCopyWindowsForStorey,
  officialDeleteWindow,
  officialNormalizeWindows,
  officialPickWallAt,
  officialPruneWindows,
  officialRebindWindowsOnHost,
  officialUpdateWindow,
  officialValidateWindow,
  officialWallHeightM,
  officialWindowCentreOnWall,
  officialWindowEdge,
  officialWindowHostPolygon,
  officialWindowOpeningSpec,
  officialWindowPlanEnds,
  officialWindowRefuseStatus,
  officialWindowsForHost,
  officialWindowsOf,
  officialWindowsOnStorey,
} from "./official-windows";
export type {
  OfficialAddWindowInput,
  OfficialAddWindowResult,
  OfficialWallHit,
  OfficialWindowRefuseReason,
} from "./official-windows";

export {
  ADD_SKYLIGHT_HINT_STATUS,
  OFFICIAL_DEFAULT_SKYLIGHT_DEPTH_M,
  OFFICIAL_DEFAULT_SKYLIGHT_TAU,
  OFFICIAL_DEFAULT_SKYLIGHT_WIDTH_M,
  OFFICIAL_MAX_SKYLIGHT_TAU,
  OFFICIAL_MIN_SKYLIGHT_DEPTH_M,
  OFFICIAL_MIN_SKYLIGHT_TAU,
  OFFICIAL_MIN_SKYLIGHT_WIDTH_M,
  SKYLIGHT_ADDED_STATUS,
  SKYLIGHT_DELETED_STATUS,
  SKYLIGHT_REFUSE_FIT_STATUS,
  SKYLIGHT_REFUSE_OVERLAP_STATUS,
  SKYLIGHT_REFUSE_ROOM_STATUS,
  SKYLIGHT_REFUSE_SIZE_STATUS,
  clampSkylightVisibleLightTransmittance,
  officialAddSkylightAt,
  officialCopySkylightsForStorey,
  officialDeleteSkylight,
  officialNormalizeSkylights,
  officialPruneSkylights,
  officialSkylightPlanRect,
  officialSkylightRefuseStatus,
  officialSkylightTau,
  officialSkylightsForRoom,
  officialSkylightsOf,
  officialSkylightsOnStorey,
  officialUpdateSkylight,
  officialValidateSkylight,
} from "./official-skylights";

export {
  OFFICIAL_MAX_SHADE_DEPTH_M,
  clampOfficialShadeDepthM,
} from "./official-shade-depth";
export type {
  OfficialAddSkylightInput,
  OfficialAddSkylightResult,
  OfficialSkylightRefuseReason,
} from "./official-skylights";
export {
  DAYLIGHT_NO_WINDOWS_STATUS,
  DEFAULT_DESIGN_OUTDOOR_HORIZONTAL_LUX,
  DEFAULT_GROUND_REFLECTANCE,
  DEFAULT_DAYLIGHT_DATE_LOCAL,
  DEFAULT_DAYLIGHT_TIME_LOCAL,
  DEFAULT_DAYLIGHT_TIME_ZONE,
  DEFAULT_NORTH_DEG_CW_FROM_POS_Y,
  DEFAULT_SITE_LATITUDE_DEG,
  DEFAULT_SITE_LONGITUDE_DEG,
  OFFICIAL_DEFAULT_WINDOW_TAU,
  OFFICIAL_MAX_WINDOW_TAU,
  OFFICIAL_MIN_WINDOW_TAU,
  calculateOfficialRoomDaylight,
  clampWindowVisibleLightTransmittance,
  defaultOfficialDaylightSettings,
  officialDaylightIncluded,
  officialDaylightOf,
  officialDaylightSkylightSpec,
  officialDaylightWindowSpec,
  officialNormalizeDaylightSettings,
  officialRoomDaylightSkylights,
  officialRoomDaylightWindows,
  officialWindowTau,
  projectHasOfficialDaylightSources,
  projectHasOfficialDaylightWindows,
  roomHasOfficialDaylightSkylights,
  roomHasOfficialDaylightSources,
  roomHasOfficialDaylightWindows,
} from "./official-daylight";
export type { OfficialDaylightSettings } from "./types";
export {
  AUTOMATIC_DAYLIGHT_CONTROL_FACTOR,
  AUTOMATIC_ON_OFF_DAYLIGHT_CONTROL_FACTOR,
  DEFAULT_DAYLIGHT_CONTROL_TYPE,
  NO_DAYLIGHT_CONTROL_FACTOR,
  OFFICIAL_DAYLIGHT_CONTROL_TYPES,
  officialDaylightControlFactor,
  officialDaylightControlType,
  officialDaylightControlTypeLabel,
  officialDaylightControlTypeLabelEn,
  officialDaylightControlTypeLabelZh,
  officialDaylightControlTypeReportText,
  parseOfficialDaylightControlType,
  OFFICIAL_OCCUPANCY_CONTROL_TYPES,
  DEFAULT_OCCUPANCY_CONTROL_TYPE,
  officialOccupancyControlFactor,
  officialOccupancyControlType,
  officialOccupancyControlTypeLabel,
  officialOccupancyControlTypeLabelEn,
  officialOccupancyControlTypeLabelZh,
  officialOccupancyControlReportText,
  officialResolveOccupancyFactor,
  officialAbsenceFactor,
  parseOfficialAbsenceFactorInput,
  officialEnergyWithAbsenceFactor,
  officialRoomAbsenceFactor,
  officialRoomWithAbsenceFactor,
  officialAbsenceFactorForRoom,
  officialEnergySettingsForRoom,
  officialRoomsHaveAbsenceFactorOverride,
  officialResolveOccupancyFactorForRoom,
  officialAbsenceFactorScopeSummary,
  officialOccupancyControlRoomReportText,
  officialOccupancyControlScopeReportText,
  officialEffectiveOccupancyFactor,
  parseOfficialOccupancyControlType,
  OFFICIAL_CONSTANT_ILLUMINANCE_CONTROLS,
  DEFAULT_CONSTANT_ILLUMINANCE_CONTROL,
  parseOfficialConstantIlluminanceControl,
  officialConstantIlluminanceControl,
  officialConstantIlluminanceControlOn,
  officialConstantIlluminanceControlLabel,
  officialConstantIlluminanceControlLabelEn,
  officialConstantIlluminanceControlLabelZh,
  officialUsableRoomMaintenanceFactor,
  officialConstantIlluminanceFactorFromMaintenanceFactor,
  officialResolveConstantIlluminanceForRoom,
  officialEffectiveConstantIlluminanceFactorForRoom,
  officialEffectiveConstantIlluminanceFactorForRooms,
  officialConstantIlluminanceRoomReportText,
  officialConstantIlluminanceProjectReportText,
  AUTOMATIC_DAYLIGHT_SUPPLY_CAP,
  DEFAULT_ANNUAL_OPERATING_HOURS,
  DEFAULT_AUTOMATIC_DAYLIGHT_DIMMING,
  DEFAULT_CONSTANT_ILLUMINANCE_FACTOR,
  DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR,
  DEFAULT_DAYTIME_HOURS_SHARE,
  DEFAULT_MAINTAINED_TARGET_LUX,
  DEFAULT_OCCUPANCY_FACTOR,
  DEFAULT_CONTROL_STANDBY_POWER_DENSITY,
  DEFAULT_EMERGENCY_CHARGING_POWER_DENSITY,
  HOURS_PER_YEAR,
  MAX_PARASITIC_POWER_DENSITY,
  MIN_PARASITIC_POWER_DENSITY,
  clampOfficialParasiticPowerDensity,
  parseOfficialParasiticPowerDensityInput,
  officialParasiticEnergy,
  officialEnergyHasParasiticInputs,
  officialApplyParasiticEnergy,
  officialParasiticEnergyReportLines,
  officialUnadjustedOperatingEnergyKwh,
  officialOperatingEnergyAfterFactorsKwh,
  officialParasiticEnergyForBreakdown,
  formatOfficialEnergyBreakdownSub,
  officialEnergyBreakdownReportLines,
  officialEnergyMetricsForBreakdownPresentation,
  formatOfficialParasiticEnergySub,
  MAX_ANNUAL_OPERATING_HOURS,
  MAX_ENERGY_FACTOR,
  MIN_ANNUAL_OPERATING_HOURS,
  MIN_ENERGY_FACTOR,
  applyOfficialEnergyFactorsToCalcResults,
  clampAnnualOperatingHours,
  clampOfficialEnergyFactor,
  parseOfficialAnnualOperatingHoursInput,
  parseOfficialAutomaticDaylightDimming,
  parseOfficialEnergyFactorInput,
  defaultOfficialEnergySettings,
  formatAnnualEnergyKwh,
  formatInstalledPowerW,
  formatLeni,
  formatOfficialDaylightDependencyFactor,
  officialAnnualOperatingHours,
  officialAutomaticDaylightDimming,
  officialConstantIlluminanceFactor,
  officialDaylightDependencyFactor,
  officialEffectiveDaylightDependencyFactorForRooms,
  officialEnergyOf,
  officialEnergyHasUserHoursSplit,
  officialEnergyWithAnnualOperatingHours,
  officialEnergyWithDaytimeOperatingHours,
  officialEnergyWithHoursSplitCleared,
  officialEnergyWithHoursSplitEnabled,
  officialEnergyWithNighttimeOperatingHours,
  officialLightingEnergyMetricsForSettings,
  officialOperatingHoursSplit,
  formatOfficialHoursSplit,
  formatOfficialOperatingHours,
  officialLightingEnergyMetrics,
  officialMaintainedTargetLuxForRoom,
  officialNormalizeEnergySettings,
  officialOccupancyFactor,
  officialProjectLightingEnergyMetrics,
  officialProjectDaylightDependencyBasis,
  officialDaylightDependencyBasisLabel,
  officialDaylightDependencyBasisReportText,
  DAYLIGHT_SUPPLY_STRONG_DF_PERCENT,
  DAYLIGHT_SUPPLY_MEDIUM_DF_PERCENT,
  DAYLIGHT_SUPPLY_WEAK_DF_PERCENT,
  officialClassifyDaylightSupplyClass,
  officialDaylightSupplyClassWord,
  officialDaylightSupplyDfFraction,
  officialDaylightSupplyDfFractionFromInputs,
  officialResolveDaylightSupplyClassDisplay,
  officialDaylightSupplyClassDisplayLabel,
  officialDaylightSupplyClassReportText,
  officialDaylightSupplyClassDisplayForRoom,
  officialDaylightSupplyClassDisplayForRooms,
  officialProjectDaylightSupplyClassDisplay,
  officialResolveDaylightDependencyFactor,
  officialResolveDaylightDependencyForRoom,
  resultsStripEnergyMetrics,
  resultsStripEnergyMetricsFromMetrics,
} from "./official-energy";
export type {
  OfficialDaylightControlType,
  OfficialOccupancyControlType,
  OfficialOccupancyFactorResolution,
  OfficialOccupancyFactorSettings,
  OfficialConstantIlluminanceControl,
  OfficialConstantIlluminanceResolution,
  OfficialConstantIlluminanceRoomsResolution,
  OfficialConstantIlluminanceSource,
  OfficialDaylightDependencyResolution,
  OfficialDaylightDependencySource,
  OfficialDaylightDependencyBasis,
  OfficialDaylightSupplyClass,
  OfficialDaylightSupplyClassDisplay,
  OfficialEnergySettings,
  OfficialLightingEnergyMetrics,
  OfficialOperatingHoursSplit,
  OfficialParasiticEnergy,
} from "./official-energy";
export {
  combineElectricAndDaylight,
  officialDisplayIlluminanceResults,
  roomHasDisplayIlluminance,
} from "./official-combined-illuminance";
export type { CombinedIlluminanceResults, CombinedIlluminanceSource } from "./types";


export {
  ADD_DOOR_HINT_STATUS,
  DOOR_ADDED_STATUS,
  DOOR_DELETED_STATUS,
  DOOR_REFUSE_FIT_STATUS,
  DOOR_REFUSE_HEIGHT_STATUS,
  DOOR_REFUSE_OVERLAP_STATUS,
  DOOR_REFUSE_SIZE_STATUS,
  DOOR_REFUSE_WALL_STATUS,
  OFFICIAL_DEFAULT_DOOR_HEIGHT_M,
  OFFICIAL_DEFAULT_DOOR_THRESHOLD_M,
  OFFICIAL_DEFAULT_DOOR_WIDTH_M,
  OFFICIAL_MIN_DOOR_HEIGHT_M,
  OFFICIAL_MIN_DOOR_THRESHOLD_M,
  OFFICIAL_MIN_DOOR_WIDTH_M,
  officialAddDoorAt,
  officialCopyDoorsForStorey,
  officialDeleteDoor,
  officialDoorOpeningSpec,
  officialDoorPlanEnds,
  officialDoorRefuseStatus,
  officialDoorsForHost,
  officialDoorsOf,
  officialDoorsOnStorey,
  officialNormalizeDoors,
  officialPruneDoors,
  officialRebindDoorsOnHost,
  officialRebindOpeningsOnHost,
  officialUpdateDoor,
  officialValidateDoor,
} from "./official-doors";
export type {
  OfficialAddDoorInput,
  OfficialAddDoorResult,
  OfficialDoorRefuseReason,
} from "./official-doors";

export { roomToCalcOptions, clipResultsToPolygon, roomSpecFromV2 } from "./room-adapter";

export {
  findOfficialDoorRoomCouplings,
  doorOpeningOnPolygonBoundary,
  solveDoorCoupledRadiosityByRoom,
  measureDoorExitanceFromEnclosure,
  worldLuminairesForRoom,
  localAperturesFromBundle,
} from "./door-radiosity-exchange";
export type {
  OfficialDoorRoomCoupling,
  RoomRadiosityBundle,
  SolveDoorCoupledRadiosityInput,
} from "./door-radiosity-exchange";

export {
  ugrObserverPositionsInRoom,
  polygonCentroid,
  interiorTarget,
  officialUgrViewMode,
  officialUgrViewHeadingDeg,
  normalizeUgrViewHeadingDeg,
} from "./ugr-observers";
export type { OfficialUgrViewMode } from "./ugr-observers";
export {
  officialAddUgrUserObserver,
  officialMoveUgrUserObserver,
  officialUpdateUgrUserObserver,
  officialDeleteUgrUserObserver,
  officialUgrUserObserversOf,
  officialNormalizeUgrUserObservers,
  officialDefaultUgrUserObserverName,
  officialNextUgrUserObserverName,
  officialClampUgrUserObserverHeightM,
  officialUgrUserObserverLiesInRoom,
  officialUgrUserObserverToComputePosition,
  ugrAllObserverPositionsInRoom,
  UGR_EYE_HEIGHT_M,
  UGR_USER_OBSERVER_MIN_HEIGHT_M,
  UGR_USER_OBSERVER_ADDED_STATUS,
  UGR_USER_OBSERVER_MOVED_STATUS,
  UGR_USER_OBSERVER_UPDATED_STATUS,
  UGR_USER_OBSERVER_DELETED_STATUS,
} from "./official-ugr-user-observers";
export type { OfficialUgrUserObserverRefuseReason } from "./official-ugr-user-observers";


export {
  parseDxfEntities,
  parseDxfInsUnits,
  officialMetersPerUnitFromInsUnits,
  DXF_INSUNITS_METERS_PER_UNIT,
  isDxfLayoutBlockName,
  dxfBounds,
  officialRobustDxfBounds,
  officialRobustPointsBounds,
  DXF_CURVE_SEGMENTS_PER_TURN,
  dxfCurveSegmentCount,
  dxfCcwSweepRad,
  tessellateDxfBulgeIntermediates,
  tessellateCircularArc,
  tessellateCircularArcIntermediates,
} from "./dxf";
export {
  DRAW_CURVE_WALL_RADIUS_TOO_SMALL_STATUS,
  buildChordRadiusArcSegment,
  drawArcSegmentSideFromHint,
  expandDraftCornersWithArcs,
  previewArcIntermediates,
  previewCurveWallRefusalStatus,
} from "./official-draw-arc-segment";
export type {
  DrawArcSegmentMeta,
  DrawArcSegmentOk,
  DrawArcSegmentRefuse,
  DrawArcSegmentResult,
} from "./official-draw-arc-segment";
export {
  findOfficialCircularArcRuns,
  isOfficialCircularArcChordEdge,
  officialArcInteriorVertexIndices,
} from "./official-arc-vertex-handles";
export type { OfficialCircularArcRun } from "./official-arc-vertex-handles";
export {
  officialDxfMtextRotationDeg,
  officialDxfTextInsertionPoint,
  officialDxfTextLabelsToWorld,
  officialIsDxfTextLabelList,
  officialStripDxfText,
  officialVisibleDxfTextLabels,
  parseDxfTextLabels,
} from "./official-dxf-text";
export type { OfficialDxfTextKind, OfficialDxfTextLabel } from "./official-dxf-text";
export {
  DXF_CLOSED_VERTEX_EPS_M,
  officialDxfClosedRingVertices,
  officialDxfEntitySegments,
  officialDxfPointsCoincide,
  officialDxfPolylineClosed,
  officialDxfPolylineStrokePoints,
} from "./official-dxf-polyline";
export {
  officialDxfHasSimpleLineLoop,
  officialDxfOpenPathSegments,
  officialDxfSimpleLineLoopRings,
} from "./official-dxf-line-loops";
export {
  officialDxfDropContainingRings,
  officialDxfHasNetworkFace,
  officialDxfNetworkFaceRings,
  officialDxfNetworkSegments,
  officialDxfPointOnSegment,
  officialDxfRingFullyContains,
  officialDxfRingsMatch,
} from "./official-dxf-network-rooms";
export {
  DXF_CLOSED_ROOM_MIN_AREA_M2,
  DXF_CLOSED_ROOMS_NEED_DXF_STATUS,
  DXF_CLOSED_ROOMS_NONE_STATUS,
  formatDxfClosedRoomsCreatedStatus,
  officialAppendRoomsFromDxfClosedPolylines,
  officialCanCreateRoomsFromDxf,
  officialDxfWorldEntitiesForRooms,
} from "./official-dxf-closed-rooms";
export type {
  OfficialAppendDxfClosedRoomsInput,
  OfficialAppendDxfClosedRoomsResult,
  OfficialDxfRoomsUnderlay,
} from "./official-dxf-closed-rooms";
export {
  officialBuildStoreyAndRoomsFromPlan,
  officialBuildFromPlanGeometry,
  officialNewOutlineIsOversizedFrame,
  officialApplyFromPlanGeometry,
  officialEnsureActiveStoreyForPlanBuild,
  officialSuggestStoreyOutlineFromPlan,
} from "./official-build-from-plan";
export type {
  OfficialBuildFromPlanInput,
  OfficialBuildFromPlanResult,
  OfficialFromPlanGeometryResult,
  OfficialBuildFromPlanGeometryOptions,
  OfficialApplyFromPlanGeometryInput,
  OfficialApplyFromPlanGeometryResult,
} from "./official-build-from-plan";
export {
  DXF_FROM_PLAN_ROOM_MIN_AREA_M2,
  officialCheapStoreyOutlineFromLinework,
  officialConvexHullRing,
  officialFilterFromPlanRoomRings,
  officialFindLayoutRoomsFromPlan,
  officialIsLayoutPlanLayer,
  officialIsRcpOrLightingLayer,
  officialIsDoorSymbolLayer,
  officialIsCeilingGridLayer,
  officialIsNonRoomSymbolLayer,
  officialLooksLikeDoorSwingOrWallSlot,
  officialPlanLayerRole,
  officialValidateFromPlanRoomRing,
  officialDropRegularSmallGridRings,
  officialBuildRoomAnalysisSummary,
  officialContourBoundsWithMargin,
  officialLeftoverAreaInsideContourM2,
  officialShouldAnalyseLeftoverSpace,
  officialRoomRingsSubstantiallyOverlap,
  officialDropRoomsOverlappingAccepted,
  officialArchitecturalLayersHidden,
  formatOfficialFromPlanStatus,
  OFFICIAL_BUILD_FROM_PLAN_PROCESSING_FAILED_STATUS,
  OFFICIAL_BUILD_FROM_PLAN_NETWORK_FAILED_STATUS,
  officialDropNonArchitecturalBlockLinework,
  officialIsNonArchitecturalBlockLayer,
  officialClipEntitiesNearContour,
} from "./official-layout-plan";
export type {
  OfficialRoomAnalysisSummary,
  OfficialRoomAnalysisSourceUsed,
  OfficialRoomAnalysisTextLabel,
  OfficialBuildRoomAnalysisSummaryOptions,
  OfficialPlanLayerRole,
  OfficialPlanLayerSummary,
  OfficialFindLayoutRoomsResult,
  OfficialFromPlanStatusFlags,
  OfficialFromPlanAiFailReason,
} from "./official-layout-plan";
export { importIfcText } from "./ifc-import";
export type { IfcImportResult } from "./ifc-import";
export { buildFullReportPdf, buildFullReportPdfAsync, officialProductSheetColumns, officialTableCellLines, officialTableRowHeight, REPORT_TABLE_LINE_H, REPORT_TABLE_ROW_MIN_H } from "./report";
export { reportPdfPlainText, reportPdfPageText } from "./report-text-log";
export { TYPE, REPORT_FONT, REPORT_FONT_CJK, loadReportFontsSync, registerReportFonts, reportFontFamily } from "./report-style";
export { qrMatrixForUrl, drawQrCode } from "./qr-code";
export type { ReportInput } from "./report";
export {
  OFFICIAL_FULL_PDF_SECTION_IDS,
  defaultOfficialFullPdfSections,
  defaultOfficialFullPdfSelection,
  officialFullPdfIncludes,
  isFullOfficialPdfSelection,
  filterSceneForOfficialReport,
  officialFullPdfNeedsPhotometry,
  officialFullPdfNeedsFalseColorSnapshots,
  officialFullPdfNeedsIsoluxSnapshots,
  officialFullPdfNeedsProject3dViews,
  officialFullPdfNeedsProject3dIsolines,
  officialFullPdfNeedsRoom3dViews,
  officialFullPdfNeedsRoom3dIsolines,
  officialFullPdfNeedsAny3d,
  officialFullPdfNeedsCoverShare,
} from "./official-full-pdf-options";
export type { OfficialFullPdfSectionId, OfficialFullPdfSelection } from "./official-full-pdf-options";
export type { ReportLang } from "./report-lang";
export { reportChrome, reportText, resolveReportLang } from "./report-lang";
export { gridToFalseColorJpegDataUrl, gridToFalseColorJpegDataUrlAsync, gridToFalseColorPngDataUrl, gridToFalseColorPngDataUrlAsync, workplaneFalseColorRgb, FALSE_COLOR_JPEG_MAX_EDGE, FALSE_COLOR_JPEG_QUALITY, FALSE_COLOR_JPEG_MIN_SAMPLES, FALSE_COLOR_JPEG_YIELD_ROWS, FALSE_COLOR_PNG_YIELD_ROWS, FALSE_COLOR_PNG_MAX_EDGE, FALSE_COLOR_PNG_MIN_SAMPLES, sampleWorkplaneLuxBilinear, falseColorJpegPixelSize, falseColorPngPixelSize } from "./false-color-snapshot";
export {
  luxToRgb,
  luxToGrey,
  GREYSCALE_SRGB_MIN,
  GREYSCALE_SRGB_MAX,
  luxToRgbLinear,
  srgbToLinearChannel,
  rgbCss,
  legendStopsForRange,
  legendStopsForScale,
  officialChartLegendStops,
  officialChartRgbAtT,
  officialPaletteTForLux,
  normalizeFalseColorBar,
  normalizeFalseColorHandles,
  normalizeFalseColorAnchors,
  normalizeFalseColorMapping,
  storedFalseColorScale,
  parseStoredFalseColorScale,
  parseStoredFalseColorScaleTemplateId,
  falseColorScaleMemoryToUi,
  isoluxLevels,
  buildIsoluxModel,
  DIALUX_LUX_STOPS,
  OFFICIAL_FALSE_COLOR_BANDS,
  OFFICIAL_FALSE_COLOR_BAND_COUNT,
  officialFalseColorBandLuxes,
  officialFalseColorBandIndex,
  OFFICIAL_FALSE_COLOR_SCALE,
  OFFICIAL_FALSE_COLOR_CHART_TICKS,
  FALSE_COLOR_BAR_MIN,
  FALSE_COLOR_BAR_MAX,
  OFFICIAL_FALSE_COLOR_MIN_T_SPAN,
  falseColorBarTicks,
  normalizeFalseColorScale,
  isFalseColorScale,
  formatPointLux,
  isoluxPxToWorld,
  sampleLuxAtWorld,
  isoluxFieldScreenRect,
} from "./isolux-map";
export type { IsoluxMode, IsoluxPalette, IsoluxModel, IsoluxWorldFrame, IsoluxPoint, FalseColorScale } from "./isolux-map";
export {
  BUILTIN_ISOLINE_PRESETS,
  BUILTIN_ISOLINE_PRESET_OFFICE,
  BUILTIN_ISOLINE_PRESET_TASK,
  DEFAULT_ISOLINE_LEVEL_SETTINGS,
  ISOLINE_LEVELS_EMPTY_STATUS,
  ISOLINE_LEVELS_INVALID_STATUS,
  ISOLINE_PRESET_LEVELS_REQUIRED_STATUS,
  ISOLINE_PRESET_MISSING_STATUS,
  ISOLINE_PRESET_NAME_INVALID_STATUS,
  applyIsolinePreset,
  commitCustomIsolineLevels,
  commitIsolineLevelsMode,
  deleteIsolinePreset,
  findIsolinePreset,
  isolineLevelsEqual,
  isolineSettingsEqual,
  isolineSettingsFromUi,
  isolineSettingsToUi,
  listIsolinePresets,
  normalizeIsolineLevels,
  normalizeIsolineLevelsMode,
  parseIsolineLevelDraft,
  normalizeIsolinePresets,
  renameIsolinePreset,
  resolveIsolineLevels,
  saveIsolinePreset,
} from "./isoline-presets";
export type { IsolineLevelSettings, IsolineCommitResult } from "./isoline-presets";
export {
  hasCalcGrid,
  ISOLUX_DISPLAY_WALL_ZONE_M,
  officialIsoluxModelForRoom,
  officialIsoluxModelsByRoom,
  renderIsoluxModelPngDataUrl,
  isoluxFieldPngDataUrl,
  collectOfficialIsoluxSnapshots,
  collectOfficialIsoluxSnapshotsAsync,
  OFFICIAL_PDF_ISOLUX_RENDER,
} from "./isolux-snapshot";
export type { OfficialIsoluxRenderOpts } from "./isolux-snapshot";
export {
  GRID_SPACING_MIN_M,
  GRID_SPACING_MAX_M,
  DEFAULT_GRID_SPACING_M,
  WORKPLANE_CLEARANCE_M,
  clampGridSpacingM,
  wallZoneFromSpacingM,
  clampWorkplaneHeightM,
  clampReflectance,
} from "../../solver/src/grid-spacing";
export {
  aggregateProjectLuminaires,
  enrichSummaryWithPolygonArea,
  formatLux,
  formatLpd,
  formatLpdPer100Lx,
  maintainedAverageLux,
  resultsStripLpdMetric,
  roomLpdFromPolygon,
  roomMaintenanceFactor,
  roomPolygonArea,
  wallZoneM,
} from "./report-model";
export {
  DEFAULT_PLAN_SPAN_M,
  PROJECT_ASSET_KIND_EXT,
  underlayWorldSize,
  underlayCalibratedWorldSize,
  underlayFlipX,
  underlayFlipY,
  initialMetersPerPixel,
  initialUnderlayScale,
  legacyScaleToMetersPerPixel,
  inferProjectAssetKind,
  projectAssetKindAllowed,
  underlayKindFromAssetKind,
  isDisplayableRasterUnderlay,
  officialDwgHasConvertedLinework,
  officialHasParsedCadLinework,
  OFFICIAL_DWG_IMPORTED_STATUS,
  isUnderlayScaleCalibrated,
  officialImportedUnderlay,
  officialUnderlayDisplayVisible,
  applyUnderlayCalibration,
  officialDrawRoomAllowed,
  officialDrawRoomBlockedReason,
  UNCALIBRATED_DRAW_ROOM_STATUS,
} from "./underlay";
export type { OfficialUnderlayScaleFields } from "./underlay";
export type { UnderlayKind } from "./underlay";
export {
  officialDxfEntityToWorld,
  officialDxfEntitiesToWorld,
  officialDxfMetersPerUnit,
  officialDxfWorldOffset,
} from "./official-dxf-world";
export type { OfficialDxfWorldUnderlay } from "./official-dxf-world";

export {
  projectLuxRange,
  fitOverviewCamera,
  fitRoomCamera,
  defaultDisplay3d,
  storeyCenter,
  isLegacyNortheastOrbit,
  isInvertedPlanOrbit,
  isNearlyVerticalOrbit,
  enforcePlanAlignedOrbit,
  MIN_PLAN_POLAR,
  PLAN_ALIGN_POLAR,
  editorOverviewCamera,
  editorRoomCamera,
  resolveEditorCamera,
} from "./scene-3d";

export { aggregateStoreyResults } from "./storey-results";
export type { StoreyResultsAggregate } from "./storey-results";

export {
  DEFAULT_NEW_ROOM_MAINTENANCE_FACTOR,
  DEFAULT_NEW_ROOM_REFLECTANCE,
  DEFAULT_NEW_ROOM_WORKPLANE_HEIGHT_M,
  appendOfficialNewRoom,
  officialAppendDrawnRoom,
  defaultNewRoomCalc,
  officialNewRoom,
} from "./new-room-defaults";

export {
  DEFAULT_NEW_ROOM_HEIGHT_M,
  DEFAULT_NEW_ROOM_HEIGHT_MM,
  MIN_ROOM_HEIGHT_M,
  applyOfficialRoomHeightMm,
  resolveOfficialNewRoomHeightM,
} from "./official-room-height";

export { officialTranslateRoom, officialTranslateStorey, translatePlanPoint } from "./official-room-translate";

export {
  VERTEX_DELETE_NO_TARGET_STATUS,
  VERTEX_DELETE_REFUSE_STATUS,
  VERTEX_STRETCH_REVERT_STATUS,
  canDeleteRoomVertex,
  canInsertRoomVertex,
  commitDeletedRoomPolygon,
  commitStretchedRoomPolygon,
  deleteRoomVertex,
  insertRoomVertex,
  moveRoomVertex,
  officialClosestPointOnSegment,
  officialDeleteRoomVertex,
  officialInsertRoomVertex,
  officialRoomEdges,
  officialRoomPolygonSelfIntersects,
  officialRoomRingVertices,
  officialSegmentsIntersect,
  officialSetRoomPolygon,
  officialStretchRoomVertex,
  resolveOfficialEdgeInsert,
  validateStretchedRoomPolygon,
} from "./official-room-vertex";
export type {
  CommitStretchedRoomPolygonResult,
  OfficialEdgeInsert,
  OfficialRoomEdge,
  VertexStretchRejectReason,
  VertexStretchValidation,
} from "./official-room-vertex";

export {
  UNION_ROOMS_CANCELLED_STATUS,
  UNION_ROOMS_PICK_FIRST_STATUS,
  UNION_ROOMS_PICK_SECOND_STATUS,
  UNION_ROOMS_REFUSE_AREA_STATUS,
  UNION_ROOMS_REFUSE_CROSS_STATUS,
  UNION_ROOMS_REFUSE_DISJOINT_STATUS,
  UNION_ROOMS_REFUSE_HOLE_STATUS,
  UNION_ROOMS_REFUSE_INVALID_STATUS,
  UNION_ROOMS_REFUSE_MISSING_STATUS,
  UNION_ROOMS_REFUSE_SAME_STATUS,
  UNION_ROOMS_REFUSE_STOREY_STATUS,
  UNION_ROOMS_REFUSE_VERTICES_STATUS,
  formatUnionRoomsSuccessStatus,
  officialPointInPolygonInclusive,
  officialPointOnSegment,
  officialPointStrictlyInsidePolygon,
  officialPolygonsOverlapOrShareEdge,
  officialSharedBoundaryLengthM,
  officialUnionRooms,
  unionOfficialRoomPolygons,
} from "./official-room-union";
export type {
  OfficialPolygonUnionResult,
  OfficialUnionRoomsReason,
  OfficialUnionRoomsResult,
} from "./official-room-union";

export {
  SUBTRACT_ROOMS_CANCELLED_STATUS,
  SUBTRACT_ROOMS_PICK_FIRST_STATUS,
  SUBTRACT_ROOMS_PICK_SECOND_STATUS,
  SUBTRACT_ROOMS_REFUSE_AREA_STATUS,
  SUBTRACT_ROOMS_REFUSE_CROSS_STATUS,
  SUBTRACT_ROOMS_REFUSE_DISJOINT_STATUS,
  SUBTRACT_ROOMS_REFUSE_EMPTY_STATUS,
  SUBTRACT_ROOMS_REFUSE_HOLE_STATUS,
  SUBTRACT_ROOMS_REFUSE_INVALID_STATUS,
  SUBTRACT_ROOMS_REFUSE_MISSING_STATUS,
  SUBTRACT_ROOMS_REFUSE_SAME_STATUS,
  SUBTRACT_ROOMS_REFUSE_SPLIT_STATUS,
  SUBTRACT_ROOMS_REFUSE_STOREY_STATUS,
  SUBTRACT_ROOMS_REFUSE_VERTICES_STATUS,
  formatSubtractRoomsSuccessStatus,
  officialPointInSubtractInclusive,
  officialSubtractRooms,
  subtractOfficialRoomPolygons,
} from "./official-room-subtract";
export type {
  OfficialPolygonSubtractResult,
  OfficialSubtractRoomsReason,
  OfficialSubtractRoomsResult,
} from "./official-room-subtract";

export {
  INTERSECT_ROOMS_CANCELLED_STATUS,
  INTERSECT_ROOMS_PICK_FIRST_STATUS,
  INTERSECT_ROOMS_PICK_SECOND_STATUS,
  INTERSECT_ROOMS_REFUSE_AREA_STATUS,
  INTERSECT_ROOMS_REFUSE_CROSS_STATUS,
  INTERSECT_ROOMS_REFUSE_DISJOINT_STATUS,
  INTERSECT_ROOMS_REFUSE_EMPTY_STATUS,
  INTERSECT_ROOMS_REFUSE_HOLE_STATUS,
  INTERSECT_ROOMS_REFUSE_INVALID_STATUS,
  INTERSECT_ROOMS_REFUSE_MISSING_STATUS,
  INTERSECT_ROOMS_REFUSE_SAME_STATUS,
  INTERSECT_ROOMS_REFUSE_SPLIT_STATUS,
  INTERSECT_ROOMS_REFUSE_STOREY_STATUS,
  INTERSECT_ROOMS_REFUSE_VERTICES_STATUS,
  formatIntersectRoomsSuccessStatus,
  officialPointInIntersectInclusive,
  officialIntersectRooms,
  intersectOfficialRoomPolygons,
} from "./official-room-intersect";
export type {
  OfficialPolygonIntersectResult,
  OfficialIntersectRoomsReason,
  OfficialIntersectRoomsResult,
} from "./official-room-intersect";

export {
  XOR_ROOMS_CANCELLED_STATUS,
  XOR_ROOMS_PICK_FIRST_STATUS,
  XOR_ROOMS_PICK_SECOND_STATUS,
  XOR_ROOMS_REFUSE_AREA_STATUS,
  XOR_ROOMS_REFUSE_CROSS_STATUS,
  XOR_ROOMS_REFUSE_DISJOINT_STATUS,
  XOR_ROOMS_REFUSE_EMPTY_STATUS,
  XOR_ROOMS_REFUSE_HOLE_STATUS,
  XOR_ROOMS_REFUSE_INVALID_STATUS,
  XOR_ROOMS_REFUSE_MISSING_STATUS,
  XOR_ROOMS_REFUSE_SAME_STATUS,
  XOR_ROOMS_REFUSE_SPLIT_STATUS,
  XOR_ROOMS_REFUSE_STOREY_STATUS,
  XOR_ROOMS_REFUSE_VERTICES_STATUS,
  formatXorRoomsSuccessStatus,
  officialPointInXorInclusive,
  officialXorRooms,
  xorOfficialRoomPolygons,
} from "./official-room-xor";
export type {
  OfficialPolygonXorResult,
  OfficialXorRoomsReason,
  OfficialXorRoomsResult,
} from "./official-room-xor";

export {
  ALIGN_ROOMS_CANCELLED_STATUS,
  ALIGN_ROOMS_EPS_M,
  ALIGN_ROOMS_PICK_FIRST_STATUS,
  ALIGN_ROOMS_PICK_SECOND_STATUS,
  ALIGN_ROOMS_REFUSE_AREA_STATUS,
  ALIGN_ROOMS_REFUSE_CROSS_STATUS,
  ALIGN_ROOMS_REFUSE_INVALID_STATUS,
  ALIGN_ROOMS_REFUSE_MISSING_STATUS,
  ALIGN_ROOMS_REFUSE_NOOP_STATUS,
  ALIGN_ROOMS_REFUSE_SAME_STATUS,
  ALIGN_ROOMS_REFUSE_STOREY_STATUS,
  ALIGN_ROOMS_REFUSE_VERTICES_STATUS,
  DEFAULT_OFFICIAL_ROOM_ALIGN_AXIS,
  OFFICIAL_ROOM_ALIGN_AXES,
  OFFICIAL_ROOM_ALIGN_AXIS_LABELS,
  formatAlignRoomsSuccessStatus,
  officialAlignRooms,
  officialAlignTranslation,
  officialPolygonBounds,
  officialRoomAlignAxisLabel,
  officialRoomAlignAxisPhrase,
} from "./official-room-align";
export type {
  OfficialAlignRoomsReason,
  OfficialAlignRoomsResult,
  OfficialPolygonBounds,
  OfficialRoomAlignAxis,
} from "./official-room-align";

export {
  DEFAULT_OFFICIAL_ROOM_DISTRIBUTE_AXIS,
  DISTRIBUTE_ROOMS_CANCELLED_STATUS,
  DISTRIBUTE_ROOMS_EPS_M,
  DISTRIBUTE_ROOMS_MIN_COUNT,
  DISTRIBUTE_ROOMS_PICK_MORE_STATUS,
  DISTRIBUTE_ROOMS_PICK_READY_STATUS,
  DISTRIBUTE_ROOMS_PICK_STATUS,
  DISTRIBUTE_ROOMS_REFUSE_AREA_STATUS,
  DISTRIBUTE_ROOMS_REFUSE_COUNT_STATUS,
  DISTRIBUTE_ROOMS_REFUSE_CROSS_STATUS,
  DISTRIBUTE_ROOMS_REFUSE_INVALID_STATUS,
  DISTRIBUTE_ROOMS_REFUSE_MISSING_STATUS,
  DISTRIBUTE_ROOMS_REFUSE_NOOP_STATUS,
  DISTRIBUTE_ROOMS_REFUSE_SAME_STATUS,
  DISTRIBUTE_ROOMS_REFUSE_STOREY_STATUS,
  DISTRIBUTE_ROOMS_REFUSE_VERTICES_STATUS,
  OFFICIAL_ROOM_DISTRIBUTE_AXES,
  OFFICIAL_ROOM_DISTRIBUTE_AXIS_LABELS,
  formatDistributeRoomsSuccessStatus,
  officialDistributeRooms,
  officialDistributeTranslations,
  officialRoomDistributeAxisLabel,
  officialRoomDistributeAxisPhrase,
} from "./official-room-distribute";
export type {
  OfficialDistributeMove,
  OfficialDistributeRoomsReason,
  OfficialDistributeRoomsResult,
  OfficialRoomDistributeAxis,
} from "./official-room-distribute";


export {
  FILLET_ALL_CORNERS_CANCELLED_STATUS,
  FILLET_ALL_CORNERS_PICK_ROOM_STATUS,
  FILLET_ALL_CORNERS_REFUSE_AREA_STATUS,
  FILLET_ALL_CORNERS_REFUSE_CROSS_STATUS,
  FILLET_ALL_CORNERS_REFUSE_INVALID_STATUS,
  FILLET_ALL_CORNERS_REFUSE_MISSING_STATUS,
  FILLET_ALL_CORNERS_REFUSE_RADIUS_STATUS,
  FILLET_ALL_CORNERS_REFUSE_STRAIGHT_STATUS,
  FILLET_ALL_CORNERS_REFUSE_STOREY_STATUS,
  FILLET_ALL_CORNERS_REFUSE_TOO_LARGE_STATUS,
  FILLET_ALL_CORNERS_REFUSE_VERTICES_STATUS,
  FILLET_CORNER_CANCELLED_STATUS,
  FILLET_CORNER_PICK_CORNER_STATUS,
  FILLET_CORNER_PICK_ROOM_STATUS,
  FILLET_CORNER_REFUSE_AREA_STATUS,
  FILLET_CORNER_REFUSE_CORNER_STATUS,
  FILLET_CORNER_REFUSE_CROSS_STATUS,
  FILLET_CORNER_REFUSE_INVALID_STATUS,
  FILLET_CORNER_REFUSE_MISSING_STATUS,
  FILLET_CORNER_REFUSE_RADIUS_STATUS,
  FILLET_CORNER_REFUSE_STRAIGHT_STATUS,
  FILLET_CORNER_REFUSE_STOREY_STATUS,
  FILLET_CORNER_REFUSE_TOO_LARGE_STATUS,
  FILLET_CORNER_REFUSE_VERTICES_STATUS,
  FILLET_STRAIGHT_EPS_RAD,
  filletOfficialRoomAllCorners,
  filletOfficialRoomCorner,
  formatFilletAllCornersSuccessStatus,
  formatFilletCornerSuccessStatus,
  officialFilletRoomAllCorners,
  officialFilletRoomCorner,
  officialShortSweepRad,
} from "./official-room-fillet";
export type {
  OfficialFilletAllCornersReason,
  OfficialFilletCornerReason,
  OfficialFilletRoomAllCornersResult,
  OfficialFilletRoomCornerResult,
  OfficialPolygonFilletAllResult,
  OfficialPolygonFilletResult,
} from "./official-room-fillet";

export {
  DEFAULT_STOREY_HEIGHT_M,
  MIN_STOREY_HEIGHT_M,
  STOREY_METRICS_EXPLANATION,
  applyOfficialStoreyMetrics,
  officialAppendStorey,
  officialNewStorey,
  officialNextStoreyElevationM,
} from "./official-storey-metrics";

export {
  STOREY_OUTLINE_CREATED_STATUS,
  STOREY_OUTLINE_REFUSE_AREA_STATUS,
  STOREY_OUTLINE_REFUSE_CROSS_STATUS,
  STOREY_OUTLINE_REFUSE_MISSING_STATUS,
  STOREY_OUTLINE_REFUSE_VERTICES_STATUS,
  STOREY_OUTLINE_REPLACED_STATUS,
  officialSetStoreyOutline,
  officialStoreyOutlineRing,
  officialValidateSimplePolygon,
} from "./official-storey-outline";
export type {
  OfficialSetStoreyOutlineResult,
  OfficialStoreyOutlineReason,
} from "./official-storey-outline";

export {
  STOREY_CONTOUR_FROM_PLAN_CREATED_STATUS,
  STOREY_CONTOUR_FROM_PLAN_NO_OUTLINE_STATUS,
  STOREY_CONTOUR_FROM_PLAN_NO_RASTER_STATUS,
  STOREY_CONTOUR_FROM_PLAN_REPLACED_STATUS,
  STOREY_CONTOUR_FROM_PLAN_USE_DXF_STATUS,
  UNCALIBRATED_STOREY_CONTOUR_FROM_PLAN_STATUS,
  officialCanShowCreateStoreyContourFromPlan,
  officialInkMaskFromLuma,
  officialOtsuThreshold,
  officialPixelRingFromInkMask,
  officialRasterStoreyContourBlockedReason,
  officialSimplifyClosedRing,
  officialStoreyContourFromInkMask,
  officialStoreyContourFromLuma,
  officialTraceOuterInkRing,
  officialUnderlayPixelToWorldM,
} from "./official-storey-contour-from-raster";
export type {
  OfficialRasterStoreyContourFailure,
  OfficialRasterStoreyContourResult,
} from "./official-storey-contour-from-raster";

export {
  officialRasterRoomAnalysisSummary,
  officialRoomsFromInkMask,
  officialStoreyAndRoomsFromLuma,
  officialWorldToUnderlayPixel,
} from "./official-rooms-from-raster";
export type { OfficialRasterRoomsFromPlanResult } from "./official-rooms-from-raster";

export {
  OFFICIAL_DXF_DEFAULT_LAYER,
  officialCadEntitiesLackLayerNames,
  officialCadLayerMetaIncomplete,
  officialCadLayerNames,
  officialDxfLayerName,
  officialEnsureCadLayerTable,
  officialEntitiesHaveNonDefaultLayer,
  officialEntityLayer,
  officialExtractVisibleCadEntities,
  officialHasCadLayerTable,
  officialInsertExplodedLayer,
  parseDxfLayers,
} from "./official-dxf-layers";

export {
  OFFICIAL_CAD_LAYER_BACKFILL_FAILED,
  OFFICIAL_CAD_LAYER_BACKFILL_WRONG_KIND,
  OfficialCadLayerBackfillError,
  officialBackfillCadLayerMetaFromDxf,
} from "./official-cad-layer-backfill";

export {
  officialCadAssetMetaJsonWithoutSourceEntities,
  officialCadAssetMetaWithoutSourceEntities,
} from "./official-cad-asset-meta";

export {
  OFFICIAL_CAD_COMPRESS_TOL_M,
  officialCadEntityPointCount,
  officialCompressCadEntities,
} from "./official-cad-compress";

export {
  OFFICIAL_CAD_DISPLAY_MAX_ENTITIES,
  officialCadDefaultHiddenLayerNames,
  officialCadDisplayEntities,
} from "./official-cad-display";
export type { OfficialCadDisplayOptions } from "./official-cad-display";

export {
  officialMetersPerUnitFromAssetMeta,
  officialRecoverCadMetersPerUnit,
} from "./official-underlay-units";
export type { OfficialAssetUnitMeta } from "./official-underlay-units";

export {
  COPY_STOREY_ELEVATION_EPS_M,
  COPY_STOREY_REFUSE_BUILDING_STATUS,
  COPY_STOREY_REFUSE_INVALID_STATUS,
  COPY_STOREY_REFUSE_MISSING_STATUS,
  formatCopyStoreySuccessStatus,
  officialCopyStorey,
  officialCopyStoreyElevationM,
  officialCopyStoreyName,
} from "./official-copy-storey";
export type {
  OfficialCopyStoreyInput,
  OfficialCopyStoreyReason,
  OfficialCopyStoreyResult,
} from "./official-copy-storey";


export {
  buildWallChains,
  buildRoomCalcSurfaceRadiosity,
  calculateRoomWalls,
  gatherRoomCalcSurfaceIndirect,
  inwardNormal,
  locateOnPolyline,
  sampleWallGrid,
  sampleWallLux,
  signedPolygonArea,
  wallGridAxes,
} from "./wall-surfaces";
export type { RoomCalcSurfaceRadiosity, CalculateWallsInput } from "./wall-surfaces";

export {
  TASK_AREA_MIN_AREA_M2,
  TASK_AREA_ADDED_STATUS,
  TASK_AREA_RENAMED_STATUS,
  TASK_AREA_DELETED_STATUS,
  TASK_AREA_REFUSE_NO_ROOM_STATUS,
  TASK_AREA_REFUSE_VERTICES_STATUS,
  TASK_AREA_REFUSE_CROSS_STATUS,
  TASK_AREA_REFUSE_AREA_STATUS,
  TASK_AREA_REFUSE_OUTSIDE_STATUS,
  TASK_AREA_REFUSE_MISSING_STATUS,
  TASK_AREA_REFUSE_EMPTY_NAME_STATUS,
  officialTaskAreasOf,
  officialTaskAreasForRoom,
  officialDefaultTaskAreaName,
  officialNextTaskAreaName,
  officialTaskAreaLiesInRoom,
  officialValidateTaskArea,
  officialNormalizeTaskAreas,
  officialAddTaskArea,
  officialRenameTaskArea,
  officialDeleteTaskArea,
} from "./official-task-areas";
export type {
  OfficialTaskAreaRefuseReason,
  OfficialAddTaskAreaResult,
  OfficialUpdateTaskAreaResult,
} from "./official-task-areas";

export {
  taskAreaAsCalcRoom,
  clipResultsToTaskPolygon,
  taskAreaResultFromCalc,
  calculateRoomTaskAreas,
  calculateSceneRoomTaskAreas,
} from "./task-area-calc";
export type { CalculateTaskAreasInput } from "./task-area-calc";

export {
  CEILING_SURFACE_OFFSET_M,
  ceilingGridAxes,
  calculateRoomCeiling,
} from "./ceiling-surfaces";
export type { CalculateCeilingInput } from "./ceiling-surfaces";

export {
  CALC_SURFACE_MIN_AREA_M2,
  CALC_SURFACE_ADDED_STATUS,
  CALC_SURFACE_RENAMED_STATUS,
  CALC_SURFACE_HEIGHT_STATUS,
  CALC_SURFACE_DELETED_STATUS,
  CALC_SURFACE_REFUSE_NO_ROOM_STATUS,
  CALC_SURFACE_REFUSE_VERTICES_STATUS,
  CALC_SURFACE_REFUSE_CROSS_STATUS,
  CALC_SURFACE_REFUSE_AREA_STATUS,
  CALC_SURFACE_REFUSE_OUTSIDE_STATUS,
  CALC_SURFACE_REFUSE_MISSING_STATUS,
  CALC_SURFACE_REFUSE_EMPTY_NAME_STATUS,
  CALC_SURFACE_REFUSE_HEIGHT_STATUS,
  officialCalcSurfacesOf,
  officialCalcSurfacesForRoom,
  officialDefaultCalcSurfaceName,
  officialNextCalcSurfaceName,
  officialClampCalcSurfaceHeightM,
  officialCalcSurfaceLiesInRoom,
  officialValidateCalcSurface,
  officialNormalizeCalcSurfaces,
  officialAddCalcSurface,
  officialRenameCalcSurface,
  officialSetCalcSurfaceHeight,
  officialDeleteCalcSurface,
} from "./official-calc-surfaces";
export type {
  OfficialCalcSurfaceRefuseReason,
  OfficialAddCalcSurfaceResult,
  OfficialUpdateCalcSurfaceResult,
} from "./official-calc-surfaces";

export {
  calcSurfaceAsCalcRoom,
  calcSurfaceResultFromCalc,
  calculateRoomCalcSurfaces,
  calculateSceneRoomCalcSurfaces,
} from "./calc-surface-calc";
export type { CalculateCalcSurfacesInput } from "./calc-surface-calc";

export {
  VERTICAL_CALC_SURFACE_MIN_EDGE_M,
  VERTICAL_CALC_SURFACE_ADDED_STATUS,
  VERTICAL_CALC_SURFACE_RENAMED_STATUS,
  VERTICAL_CALC_SURFACE_HEIGHT_STATUS,
  VERTICAL_CALC_SURFACE_DELETED_STATUS,
  VERTICAL_CALC_SURFACE_REFUSE_NO_ROOM_STATUS,
  VERTICAL_CALC_SURFACE_REFUSE_VERTICES_STATUS,
  VERTICAL_CALC_SURFACE_REFUSE_CROSS_STATUS,
  VERTICAL_CALC_SURFACE_REFUSE_LENGTH_STATUS,
  VERTICAL_CALC_SURFACE_REFUSE_OUTSIDE_STATUS,
  VERTICAL_CALC_SURFACE_REFUSE_MISSING_STATUS,
  VERTICAL_CALC_SURFACE_REFUSE_EMPTY_NAME_STATUS,
  VERTICAL_CALC_SURFACE_REFUSE_HEIGHT_STATUS,
  officialVerticalCalcSurfacesOf,
  officialVerticalCalcSurfacesForRoom,
  officialDefaultVerticalCalcSurfaceName,
  officialNextVerticalCalcSurfaceName,
  officialClampVerticalCalcSurfaceHeightM,
  officialClampVerticalCalcSurfaceBand,
  officialNormalizeOpenPolyline,
  officialOpenPolylineLengthM,
  officialOpenPolylineSelfIntersects,
  officialVerticalCalcSurfaceLiesInRoom,
  officialValidateVerticalCalcSurface,
  officialNormalizeVerticalCalcSurfaces,
  officialAddVerticalCalcSurface,
  officialRenameVerticalCalcSurface,
  officialSetVerticalCalcSurfaceHeights,
  officialDeleteVerticalCalcSurface,
} from "./official-vertical-calc-surfaces";
export type {
  OfficialVerticalCalcSurfaceRefuseReason,
  OfficialAddVerticalCalcSurfaceResult,
  OfficialUpdateVerticalCalcSurfaceResult,
} from "./official-vertical-calc-surfaces";

export {
  verticalCalcSurfaceIntoRoomNormal,
  verticalCalcSurfaceAsWallChain,
  sampleVerticalCalcSurfaceGrid,
  calculateRoomVerticalCalcSurfaces,
  calculateSceneRoomVerticalCalcSurfaces,
} from "./vertical-calc-surface-calc";
export type { CalculateVerticalCalcSurfacesInput } from "./vertical-calc-surface-calc";

export {
  TILTED_CALC_SURFACE_MIN_AREA_M2,
  TILTED_CALC_SURFACE_MAX_TILT_DEG,
  TILTED_CALC_SURFACE_ADDED_STATUS,
  TILTED_CALC_SURFACE_RENAMED_STATUS,
  TILTED_CALC_SURFACE_PLANE_STATUS,
  TILTED_CALC_SURFACE_DELETED_STATUS,
  TILTED_CALC_SURFACE_REFUSE_NO_ROOM_STATUS,
  TILTED_CALC_SURFACE_REFUSE_VERTICES_STATUS,
  TILTED_CALC_SURFACE_REFUSE_CROSS_STATUS,
  TILTED_CALC_SURFACE_REFUSE_AREA_STATUS,
  TILTED_CALC_SURFACE_REFUSE_OUTSIDE_STATUS,
  TILTED_CALC_SURFACE_REFUSE_VOLUME_STATUS,
  TILTED_CALC_SURFACE_REFUSE_MISSING_STATUS,
  TILTED_CALC_SURFACE_REFUSE_EMPTY_NAME_STATUS,
  TILTED_CALC_SURFACE_REFUSE_HEIGHT_STATUS,
  TILTED_CALC_SURFACE_REFUSE_TILT_STATUS,
  TILTED_CALC_SURFACE_REFUSE_HEADING_STATUS,
  officialTiltedCalcSurfacesOf,
  officialTiltedCalcSurfacesForRoom,
  officialDefaultTiltedCalcSurfaceName,
  officialNextTiltedCalcSurfaceName,
  officialClampTiltedCalcSurfaceHeightM,
  officialClampTiltedCalcSurfaceTiltDeg,
  officialNormalizeTiltedCalcSurfaceHeadingDeg,
  officialTiltedCalcSurfaceCentroid,
  officialTiltedCalcSurfaceNormal,
  officialTiltedCalcSurfaceZAt,
  officialTiltedCalcSurfaceLiesInRoom,
  officialTiltedCalcSurfaceInRoomVolume,
  officialValidateTiltedCalcSurface,
  officialNormalizeTiltedCalcSurfaces,
  officialAddTiltedCalcSurface,
  officialRenameTiltedCalcSurface,
  officialSetTiltedCalcSurfacePlane,
  officialDeleteTiltedCalcSurface,
} from "./official-tilted-calc-surfaces";
export type {
  OfficialTiltedCalcSurfaceRefuseReason,
  OfficialAddTiltedCalcSurfaceResult,
  OfficialUpdateTiltedCalcSurfaceResult,
} from "./official-tilted-calc-surfaces";

export {
  tiltedCalcSurfaceGridAxes,
  calculateRoomTiltedCalcSurfaces,
  calculateSceneRoomTiltedCalcSurfaces,
} from "./tilted-calc-surface-calc";
export type { CalculateTiltedCalcSurfacesInput } from "./tilted-calc-surface-calc";


export {
  officialGridSnapUiFields,
  OFFICIAL_GRID_SNAP_MIN_SPACING_M,
  OFFICIAL_GRID_SNAP_MAX_SPACING_M,
} from "./official-grid-snap-ui";

export {
  officialPolarTrackingUiFields,
  OFFICIAL_POLAR_TRACKING_DEFAULT_INCREMENT_DEG,
  OFFICIAL_POLAR_TRACKING_MIN_INCREMENT_DEG,
  OFFICIAL_POLAR_TRACKING_MAX_INCREMENT_DEG,
} from "./official-polar-tracking-ui";

export { officialPerpendicularSnapUiFields } from "./official-perpendicular-snap-ui";
