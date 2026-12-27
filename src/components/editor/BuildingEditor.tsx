"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { flushSync } from "react-dom";
import { useSession } from "next-auth/react";
import type { PhotometricData } from "@luxsim/photometry";
import {
  defaultDisplay3d,
  findRoomAt,
  applyUnderlayCalibration,
  isDisplayableRasterUnderlay,
  officialImportedUnderlay,
  officialUnderlayDisplayVisible,
  OFFICIAL_DWG_IMPORTED_STATUS,
  officialDrawRoomAllowed,
  officialDrawRoomBlockedReason,
  officialAppendDrawnRoom,
  officialApplyFromPlanGeometry,
  OFFICIAL_BUILD_FROM_PLAN_NETWORK_FAILED_STATUS,
  OFFICIAL_BUILD_FROM_PLAN_PROCESSING_FAILED_STATUS,
  officialCanCreateRoomsFromDxf,
  officialCanShowCreateStoreyContourFromPlan,
  officialRasterStoreyContourBlockedReason,
  STOREY_CONTOUR_FROM_PLAN_NO_OUTLINE_STATUS,
  officialEnsureActiveStoreyForPlanBuild,
  formatOfficialFromPlanStatus,
  officialHasParsedCadLinework,
  officialTranslateRoom,
  officialTranslateStorey,
  officialSetRoomPolygon,
  officialAddWindowAt,
  officialDeleteWindow,
  officialUpdateWindow,
  officialWindowsOf,
  findOfficialDoorRoomCouplings,
  officialWindowHostPolygon,
  officialWindowEdge,
  officialClampWindowOffsetM,
  officialDaylightOf,
  officialNormalizeDaylightSettings,
  officialEnergyOf,
  officialEnergyWithAnnualOperatingHours,
  officialEnergyWithDaytimeOperatingHours,
  officialEnergyWithHoursSplitCleared,
  officialEnergyWithHoursSplitEnabled,
  officialEnergyWithNighttimeOperatingHours,
  officialOperatingHoursSplit,
  officialDaylightControlFactor,
  officialDaylightDependencyBasisLabel,
  officialDaylightControlTypeLabel,
  officialDaylightControlTypeLabelEn,
  officialDaylightControlTypeLabelZh,
  parseOfficialDaylightControlType,
  OFFICIAL_DAYLIGHT_CONTROL_TYPES,
  officialOccupancyControlFactor,
  officialOccupancyControlTypeLabel,
  officialResolveOccupancyFactor,
  parseOfficialOccupancyControlType,
  officialAbsenceFactor,
  officialEnergyWithAbsenceFactor,
  officialRoomAbsenceFactor,
  officialRoomWithAbsenceFactor,
  officialEnergySettingsForRoom,
  officialRoomsHaveAbsenceFactorOverride,
  officialRoomAnnualOperatingHours,
  officialRoomWithAnnualOperatingHours,
  officialRoomHasHoursSplitOverride,
  officialRoomEffectiveHoursSplit,
  officialRoomEffectiveAnnualOperatingHours,
  officialRoomsHaveHoursSplitOverride,
  officialRoomAppliedHoursSplit,
  officialRoomWithDaytimeOperatingHours,
  officialRoomWithNighttimeOperatingHours,
  parseOfficialRoomSplitHoursInput,
  parseOfficialRoomAnnualOperatingHoursInput,
  officialRoomsHaveEnergyOverride,
  officialEnergySettingsForRoomHours,
  officialRoomDaylightControlType,
  officialRoomWithDaylightControlType,
  officialDaylightControlTypeForRoom,
  officialRoomOccupancyControlType,
  officialRoomWithOccupancyControlType,
  officialOccupancyControlTypeForRoom,
  officialRoomConstantIlluminanceControl,
  officialRoomWithConstantIlluminanceControl,
  officialRoomsHaveConstantIlluminanceControlOverride,
  officialConstantIlluminanceControlForRoom,
  officialRoomDaylightDependencyFactor,
  officialRoomWithDaylightDependencyFactor,
  officialRoomControlStandbyPowerDensity,
  officialRoomEmergencyChargingPowerDensity,
  officialRoomWithControlStandbyPowerDensity,
  officialRoomWithEmergencyChargingPowerDensity,
  parseOfficialRoomParasiticPowerDensityInput,
  officialEnergySettingsForRoomParasitic,
  parseOfficialRoomDaylightDependencyFactorInput,
  officialDaylightDependencyFactorSourceForRoom,
  officialRoomsHaveDaylightDependencyFactorOverride,
  officialDaylightDependencyFactorScopeSummary,
  officialResolveOccupancyFactorForRoom,
  officialEnergyMetricsForBreakdownPresentation,
  parseOfficialAbsenceFactorInput,
  OFFICIAL_OCCUPANCY_CONTROL_TYPES,
  OFFICIAL_CONSTANT_ILLUMINANCE_CONTROLS,
  officialConstantIlluminanceControlLabel,
  officialConstantIlluminanceControlOn,
  officialResolveConstantIlluminanceForRoom,
  officialEffectiveConstantIlluminanceFactorForRooms,
  parseOfficialConstantIlluminanceControl,
  formatOfficialOperatingHours,
  officialResolveDaylightDependencyForRoom,
  officialEffectiveDaylightDependencyFactorForRooms,
  officialDaylightSupplyClassDisplayForRoom,
  officialDaylightSupplyClassDisplayForRooms,
  DEFAULT_ANNUAL_OPERATING_HOURS,
  DEFAULT_AUTOMATIC_DAYLIGHT_DIMMING,
  DEFAULT_CONSTANT_ILLUMINANCE_FACTOR,
  DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR,
  DEFAULT_OCCUPANCY_FACTOR,
  DEFAULT_CONTROL_STANDBY_POWER_DENSITY,
  DEFAULT_EMERGENCY_CHARGING_POWER_DENSITY,
  MAX_PARASITIC_POWER_DENSITY,
  officialParasiticEnergy,
  parseOfficialParasiticPowerDensityInput,
  formatOfficialDaylightDependencyFactor,
  parseOfficialAnnualOperatingHoursInput,
  parseOfficialEnergyFactorInput,
  DEFAULT_DESIGN_OUTDOOR_HORIZONTAL_LUX,
  DEFAULT_GROUND_REFLECTANCE,
  DEFAULT_SITE_LATITUDE_DEG,
  DEFAULT_SITE_LONGITUDE_DEG,
  DEFAULT_NORTH_DEG_CW_FROM_POS_Y,
  DEFAULT_DAYLIGHT_DATE_LOCAL,
  DEFAULT_DAYLIGHT_TIME_LOCAL,
  ADD_WINDOW_HINT_STATUS,
  OFFICIAL_DEFAULT_WINDOW_HEIGHT_M,
  OFFICIAL_DEFAULT_WINDOW_SILL_M,
  OFFICIAL_DEFAULT_WINDOW_WIDTH_M,
  officialAddDoorAt,
  officialDeleteDoor,
  officialUpdateDoor,
  officialDoorsOf,
  officialRebindOpeningsOnHost,
  ADD_DOOR_HINT_STATUS,
  OFFICIAL_DEFAULT_DOOR_HEIGHT_M,
  OFFICIAL_DEFAULT_DOOR_THRESHOLD_M,
  OFFICIAL_DEFAULT_DOOR_WIDTH_M,
  officialAddSkylightAt,
  officialDeleteSkylight,
  officialUpdateSkylight,
  officialSkylightsOf,
  ADD_FURNITURE_HINT_STATUS,
  parseOfficialObjMesh,
  guessOfficialDisplayModelUnit,
  officialDisplayModelsOf,
  officialPlaceDisplayModelAt,
  officialUpdateDisplayModel,
  officialDeleteDisplayModel,
  DISPLAY_MODEL_ONLY_NOTE,
  officialAddReportImage,
  officialUpdateReportImage,
  officialDeleteReportImage,
  officialMoveReportImage,
  officialReportImagesOf,
  officialMeasuringGridEnabled,
  officialMeasuringGridSpacingM,
  OFFICIAL_MEASURING_GRID_SPACINGS_M,
  PLACE_DISPLAY_MODEL_HINT_STATUS,
  OFFICIAL_FURNITURE_KIND_DEFAULTS,
  OFFICIAL_FURNITURE_KINDS,
  officialAddFurnitureAt,
  officialDeleteFurniture,
  officialFurnitureOf,
  officialUpdateFurniture,
  officialFurnitureKindOf,
  officialTaskAreasOf,
  officialTaskAreasForRoom,
  officialAddTaskArea,
  officialRenameTaskArea,
  officialDeleteTaskArea,
  TASK_AREA_REFUSE_NO_ROOM_STATUS,
  officialOutdoorAreasOf,
  officialOutdoorAreasForStorey,
  officialAddOutdoorArea,
  officialRenameOutdoorArea,
  officialUpdateOutdoorArea,
  officialDeleteOutdoorArea,
  OUTDOOR_AREA_DEFAULT_HEIGHT_M,
  OUTDOOR_AREA_DEFAULT_GRID_SPACING_M,
  OUTDOOR_AREA_DEFAULT_MAINTENANCE_FACTOR,
  OUTDOOR_AREA_REFUSE_NO_STOREY_STATUS,
  officialRoadsOf,
  officialRoadsForStorey,
  officialAddRoad,
  officialRenameRoad,
  officialSetRoadWidth,
  officialUpdateRoad,
  officialDeleteRoad,
  ROAD_DEFAULT_WIDTH_M,
  ROAD_DEFAULT_LANE_COUNT,
  ROAD_DEFAULT_HEIGHT_M,
  ROAD_DEFAULT_GRID_SPACING_M,
  ROAD_DEFAULT_MAINTENANCE_FACTOR,
  ROAD_DEFAULT_Q0,
  ROAD_DRAW_HINT_STATUS,
  ROAD_REFUSE_NO_STOREY_STATUS,
  officialEscapeRoutesOf,
  officialEscapeRoutesForStorey,
  officialEscapeRoutesForRoom,
  officialAddEscapeRoute,
  officialRenameEscapeRoute,
  officialSetEscapeRouteWidth,
  officialDeleteEscapeRoute,
  ESCAPE_ROUTE_DEFAULT_WIDTH_M,
  EMERGENCY_PLACEMENT_DEFAULT_SPACING_M,
  officialClampEmergencyPlacementSpacingM,
  officialEmergencyPointsAlongEscapeRoute,
  officialEmergencyGridInAntiPanicArea,
  ESCAPE_ROUTE_DRAW_HINT_STATUS,
  ESCAPE_ROUTE_REFUSE_NO_ROOM_STATUS,
  officialAntiPanicAreasOf,
  officialAntiPanicAreasForStorey,
  officialAddAntiPanicArea,
  officialAddObtrusiveObserver,
  officialDeleteObtrusiveObserver,
  officialUpdateObtrusiveObserver,
  officialMoveObtrusiveObserver,
  officialObtrusiveObserversOf,
  officialObtrusiveObserversForStorey,
  OBTRUSIVE_DRAW_HINT_STATUS,
  officialRenameAntiPanicArea,
  officialUpdateAntiPanicArea,
  officialDeleteAntiPanicArea,
  ANTI_PANIC_DEFAULT_GRID_SPACING_M,
  ANTI_PANIC_DRAW_HINT_STATUS,
  ANTI_PANIC_REFUSE_NO_ROOM_STATUS,
  officialLightingScenesOf,
  officialActiveLightingSceneId,
  officialActiveLightingScene,
  officialAddLightingScene,
  officialRenameLightingScene,
  officialDeleteLightingScene,
  officialSetActiveLightingScene,
  officialSetFixtureSceneDim,
  officialFixtureSceneDim,
  officialSceneDimByInstanceId,
  officialClampSceneDim,
  LIGHTING_SCENE_DEFAULT_DIM,
  officialLightingSensorsOf,
  officialLightingSensorsForRoom,
  officialAddLightingSensor,
  officialRenameLightingSensor,
  officialDeleteLightingSensor,
  officialSetLightingSensorKind,
  officialFixtureControlRole,
  officialSetFixtureControlRole,
  officialRoomSensorAssistSummary,
  officialSetLightingSensorCoverageRadius,
  officialSetLightingSensorHeight,
  officialMoveLightingSensor,
  officialSensorCoverageAssist,
  officialDaylightSensorControlAssist,
  LIGHTING_SENSOR_DEFAULT_COVERAGE_M,
  LIGHTING_SENSOR_DRAW_HINT_STATUS,
  LIGHTING_SENSOR_DEFAULT_HEIGHT_M,
  officialSportsAreasOf,
  officialSportsAreasForStorey,
  officialAddSportsArea,
  officialRenameSportsArea,
  officialDeleteSportsArea,
  officialSetSportsAreaTargetEm,
  SPORTS_AREA_DRAW_HINT_STATUS,
  SPORTS_AREA_DEFAULT_TARGET_EM,
  calculateSceneStoreySportsAreas,
  officialFixtureEmergencyMode,
  officialFixtureContributesToEmergency,
  officialFixtureContributesToNormal,
  officialFixtureEmergencyFluxFactor,
  officialClampEmergencyFluxFactor,
  officialClampAimTiltDeg,
  officialFixtureAimTiltDeg,
  officialCalcSurfacesOf,
  officialCalcSurfacesForRoom,
  officialAddCalcSurface,
  officialRenameCalcSurface,
  officialSetCalcSurfaceHeight,
  officialDeleteCalcSurface,
  officialVerticalCalcSurfacesOf,
  officialVerticalCalcSurfacesForRoom,
  officialAddVerticalCalcSurface,
  officialRenameVerticalCalcSurface,
  officialSetVerticalCalcSurfaceHeights,
  officialDeleteVerticalCalcSurface,
  VERTICAL_CALC_SURFACE_REFUSE_NO_ROOM_STATUS,
  VERTICAL_CALC_SURFACE_REFUSE_HEIGHT_STATUS,
  CALC_SURFACE_REFUSE_NO_ROOM_STATUS,
  CALC_SURFACE_REFUSE_HEIGHT_STATUS,
  officialTiltedCalcSurfacesOf,
  officialTiltedCalcSurfacesForRoom,
  officialAddTiltedCalcSurface,
  officialRenameTiltedCalcSurface,
  officialSetTiltedCalcSurfacePlane,
  officialDeleteTiltedCalcSurface,
  TILTED_CALC_SURFACE_REFUSE_NO_ROOM_STATUS,
  TILTED_CALC_SURFACE_REFUSE_HEIGHT_STATUS,
  TILTED_CALC_SURFACE_REFUSE_TILT_STATUS,
  TILTED_CALC_SURFACE_REFUSE_HEADING_STATUS,
  ADD_SKYLIGHT_HINT_STATUS,
  OFFICIAL_DEFAULT_SKYLIGHT_WIDTH_M,
  OFFICIAL_DEFAULT_SKYLIGHT_DEPTH_M,
  officialUnionRooms,
  officialSubtractRooms,
  officialIntersectRooms,
  officialXorRooms,
  UNION_ROOMS_CANCELLED_STATUS,
  UNION_ROOMS_PICK_FIRST_STATUS,
  UNION_ROOMS_PICK_SECOND_STATUS,
  SUBTRACT_ROOMS_CANCELLED_STATUS,
  SUBTRACT_ROOMS_PICK_FIRST_STATUS,
  SUBTRACT_ROOMS_PICK_SECOND_STATUS,
  INTERSECT_ROOMS_CANCELLED_STATUS,
  INTERSECT_ROOMS_PICK_FIRST_STATUS,
  INTERSECT_ROOMS_PICK_SECOND_STATUS,
  XOR_ROOMS_CANCELLED_STATUS,
  XOR_ROOMS_PICK_FIRST_STATUS,
  XOR_ROOMS_PICK_SECOND_STATUS,
  officialAlignRooms,
  ALIGN_ROOMS_CANCELLED_STATUS,
  ALIGN_ROOMS_PICK_FIRST_STATUS,
  ALIGN_ROOMS_PICK_SECOND_STATUS,
  DEFAULT_OFFICIAL_ROOM_ALIGN_AXIS,
  OFFICIAL_ROOM_ALIGN_AXES,
  officialRoomAlignAxisLabel,
  type OfficialRoomAlignAxis,
  officialDistributeRooms,
  officialFilletRoomAllCorners,
  officialFilletRoomCorner,
  DISTRIBUTE_ROOMS_CANCELLED_STATUS,
  FILLET_ALL_CORNERS_CANCELLED_STATUS,
  FILLET_ALL_CORNERS_PICK_ROOM_STATUS,
  FILLET_ALL_CORNERS_REFUSE_RADIUS_STATUS,
  FILLET_CORNER_CANCELLED_STATUS,
  FILLET_CORNER_REFUSE_RADIUS_STATUS,
  DEFAULT_OFFICIAL_ROOM_DISTRIBUTE_AXIS,
  OFFICIAL_ROOM_DISTRIBUTE_AXES,
  officialRoomDistributeAxisLabel,
  type OfficialRoomDistributeAxis,
  applyOfficialRoomHeightMm,
  resolveOfficialNewRoomHeightM,
  DEFAULT_NEW_ROOM_HEIGHT_M,
  DEFAULT_NEW_ROOM_HEIGHT_MM,
  officialAppendStorey,
  officialSetStoreyOutline,
  officialValidateSimplePolygon,
  officialCadLayerNames,
  officialCadLayerMetaIncomplete,
  officialCadEntitiesLackLayerNames,
  officialCadAssetMetaJsonWithoutSourceEntities,
  officialHasCadLayerTable,
  officialCompressCadEntities,
  officialExtractVisibleCadEntities,
  officialMetersPerUnitFromAssetMeta,
  officialRecoverCadMetersPerUnit,
  type OfficialDxfLayer,
  officialCopyStorey,
  applyOfficialStoreyMetrics,
  UNCALIBRATED_DRAW_ROOM_STATUS,
  legacyScaleToMetersPerPixel,
  mToMm,
  mmToM,
  parseLengthToM,
  OFFICIAL_FALSE_COLOR_SCALE,
  normalizeFalseColorMapping,
  rectPolygon,
  exportIfcText,
  buildCadPlanDxf,
  roomAreaM2,
  roomBounds,
  storeyWorldBounds,
  underlayWorldSize,
  collectReferencedAssetIds,
  type Camera3dView,
  type OfficialSectionBox3d,
  type Display3dMode,
  type DxfEntity,
  type OfficialDxfTextLabel,
  type OfficialFromPlanAiFailReason,
  type FalseColorScale,
  type ProjectSceneV2,
  type OfficialDisplayModelMesh,
  type OfficialDisplayModelUnit,
  type OfficialDisplayModelPatch,
  type ResultsV2,
  type Vec2,
  type ViewMode,
  assistTemplateBilingualLabel,
  assistTemplatesForStandard,
  enAssistPendingStatus,
  evaluateEn12464,
  lightingStandardAssistHeading,
  lightingStandardFromUi,
  clampMf,
  clampGridSpacingM,
  normalizeUgrViewHeadingDeg,
  officialUgrViewMode,
  officialAddUgrUserObserver,
  officialMoveUgrUserObserver,
  officialUpdateUgrUserObserver,
  officialDeleteUgrUserObserver,
  officialUgrUserObserversOf,
  UGR_EYE_HEIGHT_M,
  clampWorkplaneHeightM,
  clampReflectance,
  GRID_SPACING_MIN_M,
  GRID_SPACING_MAX_M,
  WORKPLANE_CLEARANCE_M,
  resolveMaintenanceFactor,
  aggregateStoreyResults,
  presentMfBreakdown,
  applyOverallMaintenanceFactor,
  applyMfComponentEdit,
  WORKFLOW_MODES,
  getDialuxPackWarnings,
  type EditorWorkflowMode,
  officialReportCompanyName,
  officialReportLogo,
  OFFICIAL_3D_BACKGROUNDS,
  normalizeOfficialContextModifierSteps,
  getAssistTemplate,
  officialApplyContextModifier,
  officialShiftIlluminanceBySteps,
  OFFICIAL_3D_BACKGROUND_LABELS,
  official3dBackgroundOf,
  normalizeOfficial3dBackgroundImage,
  OFFICIAL_3D_BACKGROUND_IMAGE_MAX_CHARS,
  normalizeOfficialReportLogo,
  OFFICIAL_REPORT_COMPANY_NAME_MAX,
  OFFICIAL_REPORT_LOGO_MAX_CHARS,
  officialReportLayoutText,
  officialReportLayoutFieldMax,
  type OfficialReportLayoutField,
} from "@luxsim/project-io";
import {
  buildLuxsimProject,
  exportDialuxPack,
  exportLuxsimFile,
} from "@/lib/exports-client";
import {
  collectOfficialExportSources,
  missingExportSourceStatus,
  officialExportLuminaireIds,
  type LuminaireExportPayload,
} from "@/lib/export-source-files";
import {
  collectOfficialExportAssets,
  fetchProjectAssetFile,
  fetchProjectAssetMeta,
  missingExportAssetStatus,
  type ExportAssetMeta,
} from "@/lib/export-underlay-assets";
import { takeImportLuxsimWarnings } from "@/lib/import-luxsim-warnings";
import { runSolverClient } from "@/lib/run-solver";
import { prefixedId } from "@/lib/random-id";
import { planFixtureArray } from "@/lib/arrange-array";
import type { ArrayParams } from "@/lib/arrange-array";
import { EMPTY_LINE_PICK, type LinePickState } from "@/lib/line-array-pick";
import { EMPTY_CIRCLE_PICK, type CirclePickState } from "@/lib/circle-array-pick";
import { EMPTY_POLYGON_PATH_PICK, type PolygonPathPickState } from "@/lib/polygon-array-pick";
import {
  EMPTY_OFFICIAL_TWO_ROOM_PICK,
  applyOfficialRoomIntersectPick,
  applyOfficialRoomSubtractPick,
  applyOfficialRoomUnionPick,
  applyOfficialRoomAlignPick,
  applyOfficialRoomXorPick,
  startOfficialRoomAlignPick,
  startOfficialRoomIntersectPick,
  startOfficialRoomSubtractPick,
  startOfficialRoomUnionPick,
  startOfficialRoomXorPick,
  type OfficialTwoRoomPickKind,
  type OfficialTwoRoomPickState,
} from "@/lib/room-union-pick";
import {
  EMPTY_ROOM_DISTRIBUTE_PICK,
  applyOfficialRoomDistributeCommit,
  applyOfficialRoomDistributePick,
  distributeRoomsPickHint,
  startOfficialRoomDistributePick,
  type RoomDistributePickState,
} from "@/lib/room-distribute-pick";
import {
  EMPTY_ROOM_FILLET_ALL_PICK,
  EMPTY_ROOM_FILLET_PICK,
  applyOfficialRoomFilletAllPick,
  applyOfficialRoomFilletCornerPick,
  applyOfficialRoomFilletPick,
  filletAllCornersPickHint,
  filletCornerPickHint,
  startOfficialRoomFilletAllPick,
  startOfficialRoomFilletPick,
  type RoomFilletAllPickState,
  type RoomFilletPickState,
} from "@/lib/room-fillet-pick";
import {
  formatArrayApplyStatus,
  prepareFixtureArrayApply,
} from "@/lib/array-occupied";
import {
  automaticPlacementInputFromParams,
  formatAutomaticPlacementRefusal,
  planAutomaticPlacement,
} from "@/lib/automatic-placement";
import {
  formatAreaM2,
  formatMetresXy,
  formatOriginMetres,
  shouldShowBoundingMin,
} from "@/lib/room-props-format";
import {
  clearAllOutdoorResults,
  clearOutdoorResultsForStoreys,
  clearAllRoadResults,
  clearRoadResultsForStoreys,
  clearAllEscapeRouteResults,
  clearEscapeRouteResultsForStoreys,
  clearAllAntiPanicAreaResults,
  clearAntiPanicAreaResultsForStoreys,
  clearAllObtrusiveObserverResults,
  clearObtrusiveObserverResultsForStoreys,
  clearAllSportsResults,
  clearSportsResultsForStoreys,
  clearResultsForRooms,
  writeFixtureInstances,
  type WriteInstancesCalcDeps,
} from "@/lib/write-instances";
import {
  DISCARD_RESULTS_COMMAND_BODY_EN,
  DISCARD_RESULTS_COMMAND_BODY_ZH,
  DISCARD_RESULTS_COMMAND_TITLE_EN,
  DISCARD_RESULTS_COMMAND_TITLE_ZH,
  DISCARD_RESULTS_SCOPE_ALL_EN,
  DISCARD_RESULTS_SCOPE_ALL_ZH,
  DISCARD_RESULTS_SCOPE_ROOM_EN,
  DISCARD_RESULTS_SCOPE_ROOM_ZH,
  decideFixtureChange,
  defaultDiscardResultsScope,
  formatDiscardResultsDoneStatus,
  formatDiscardResultsRefuseStatus,
  planDiscardResults,
  type DiscardResultsScope,
} from "@/lib/discard-results-confirm";
import { commitAcceptedRcpProposals, planRcpCommit } from "@/lib/rcp-commit";
import {
  commitScheduleImport,
  planScheduleCommit,
  scheduleCommitBlockedReason,
  type ScheduleImportRow,
} from "@/lib/schedule-csv";
import {
  PLAN_CODE_REFUSE_NO_PLAN,
  commitPlanCodePlacements,
  planCodeCommitBlockedReason,
  planPlanCodeCommit,
  scanPlanCodeLabels,
  type PlanCodePlaceRow,
} from "@/lib/plan-code-place";
import {
  focusActiveRoomAfterPlacement,
  postPlaceCalcStatusSuffix,
} from "@/lib/post-place-calc";
import {
  patchProjectMinimal,
  persistableScene,
  projectPatchDiff,
  snapshotProject,
  type ProjectSnapshot,
} from "@/lib/project-autosave";
import {
  officialReadCachedCadSourceEntities,
  officialWriteCachedCadSourceEntities,
  officialWriteCachedProjectOpen,
} from "@/lib/official-project-open-cache";
import { officialAssetCacheScope } from "@/lib/official-project-open-flow";
import { useOfficialCachedAssetObjectUrl } from "@/components/useOfficialCachedAssetObjectUrl";
import { useEditorPerformanceMonitor } from "@/lib/editor-display-quality";
import { saveReminderDue, startSaveReminderEpoch } from "@/lib/save-reminder";
import { shouldWarnBeforeLeaving } from "@/lib/unsaved-leave";
import { useAccountSettings } from "@/components/AccountSettingsProvider";
import {
  calcStatusTone,
  formatCalcBusyStatus,
  formatCalcEmptyError,
  planCalcRooms,
  type CalcScope,
  type CalcViewQuery,
} from "@/lib/editor-calc-rooms";
import { runOfficialClientCalc } from "@/lib/official-client-calc";
import type { TopViewQueryApi } from "@/components/editor/TopView2D";
import type { ElevationViewQueryApi } from "@/components/editor/ElevationView2D";
import type { Scene3dViewQueryApi } from "@/components/editor/OrbitViewBridge";
import {
  officialZoomSelectionTarget,
  updateOfficialSelectionOrder,
  type OfficialSelectionIds,
  type OfficialSelectionRef,
  officialSelectionCount,
} from "@/lib/official-zoom-selection";
import {
  createUndoStack,
  editorUndoKeyAction,
  isTypingField,
} from "@/lib/editor-undo";
import {
  loadEditorShortcutSettings,
  saveEditorShortcutSettings,
  shortcutBindingMatches,
  formatShortcutBinding,
  type EditorShortcutSettings,
} from "@/lib/editor-shortcut-settings";
import {
  crossProjectClipboardCount,
  emptyCrossProjectClipboard,
  fixtureToCrossProjectClip,
  furnitureToCrossProjectClip,
  displayModelToCrossProjectClip,
  roomToCrossProjectClip,
  loadCrossProjectClipboard,
  pasteCrossProjectClipboard,
  saveCrossProjectClipboard,
  type CrossProjectClipboard,
} from "@/lib/cross-project-clipboard";
import { FalseColorLegend } from "./FalseColorLegend";
import { useFalseColorScaleTemplates } from "./useFalseColorScaleTemplates";
import { templateScaleFromRecord } from "@/lib/false-color-scale-templates";
import {
  parseStoredFalseColorScale,
  parseStoredFalseColorScaleTemplateId,
  storedFalseColorScale,
} from "@luxsim/project-io";
import { FalseColorScaleApplyPrompt } from "./FalseColorScaleApplyPrompt";
import { EditorResultsStrip } from "./EditorResultsStrip";
import { MobileReviewResultsPanel } from "./MobileReviewResultsPanel";
import { EditorChromeToggle } from "./EditorChromeToggle";
import {
  DEFAULT_EDITOR_CHROME_MINIMIZED,
  readEditorChromeMinimized,
  writeEditorChromeMinimized,
  patchEditorChromeMinimized,
  editorChromeBodyClassName,
  type EditorChromeMinimized,
  type EditorChromePanel,
} from "@/lib/editor-chrome-minimize";
import { RcpDetectPanel } from "./RcpDetectPanel";
import { PlanCodePlacePanel } from "./PlanCodePlacePanel";
import { FixtureArrayPanel } from "./FixtureArrayPanel";
import { ScheduleImportPanel } from "./ScheduleImportPanel";
import { FixtureCodeMapPanel } from "./FixtureCodeMapPanel";
import { Display3dToggle } from "./Display3dToggle";
import { IsolineLevelsControls } from "./IsolineLevelsControls";
import { PlanIsoluxToggle } from "./PlanIsoluxToggle";
import { GridSnapControl } from "./GridSnapControl";
import { PolarTrackingControl } from "./PolarTrackingControl";
import { PerpendicularSnapControl } from "./PerpendicularSnapControl";
import { officialPerpendicularSnapEnabled } from "@/lib/official-top-perpendicular-snap";
import {
  EditorDisplaySnapButtons,
  type EditorViewPopoverKind,
} from "./EditorDisplaySnapButtons";
import { SectionBox3dSizePanel } from "./SectionBox3dSizePanel";
import { EditorShortcutSettingsDialog } from "./EditorShortcutSettingsDialog";
import {
  officialPolarTrackingEnabled,
  officialPolarTrackingIncrementDeg,
} from "@/lib/official-top-polar-tracking";
import {
  officialGridSnapEnabled,
  officialGridSnapSpacingM,
} from "@/lib/official-top-grid-snap";
import {
  planIsoluxControlState,
  planShowFalseColorFromUi,
  planShowIsolinesFromUi,
} from "@/lib/plan-isolux-display";
import {
  isolineSettingsEqual,
  isolineSettingsFromUi,
  isolineSettingsToUi,
  type IsolineLevelSettings,
} from "@luxsim/project-io";
import { showWorkplaneFromUi } from "@/lib/workplane-display";
import { showFixturesFromUi } from "@/lib/fixtures-display";
import {
  officialEffectiveObjectVisibility,
  officialObjectVisibilityFromUi,
  officialObjectVisibilityUiKey,
  type OfficialObjectVisibilityCategory,
} from "@/lib/official-object-visibility";
import { ObjectVisibilityToggles } from "@/components/editor/ObjectVisibilityToggles";
import { webglCaptureAvailable } from "@/lib/render-scene-3d";
import { TopView2D } from "./TopView2D";
import { PlanLayerPanel } from "./PlanLayerPanel";
import { ElevationView2D } from "./ElevationView2D";
import { editorWorkflowRailPlacement } from "@/lib/editor-workflow-panels";
import { officialShouldPromptBuildBefore3d } from "@/lib/official-needs-build-before-3d";
import { BuildModelFirstDialog } from "./BuildModelFirstDialog";
import { AskBuildAfterPlanDialog } from "./AskBuildAfterPlanDialog";
import { officialShouldAskBuildAfterPlanImport } from "@/lib/official-ask-build-after-plan";
import { DiscardResultsDialog } from "./DiscardResultsDialog";
import { useLocalizedText } from "@/components/AppLangProvider";
import { localizeBilingualText } from "@/lib/app-lang";
import { useMobileReviewLayout } from "@/lib/mobile-review-layout";
import {
  buildMobileReviewResultsList,
  findMobileReviewRow,
  projectHasCalcResults,
  resolveMobileReviewSelection,
  uiAfterMobileReviewSelection,
} from "@/lib/mobile-review-results";
import { pairOfficialEnAssistStatus } from "@/lib/official-en-assist-lang";
import { pairOfficialEditorStatus } from "@/lib/official-editor-status-lang";
import { SaveReminderDialog } from "./SaveReminderDialog";
import { UnsavedLeaveDialog } from "./UnsavedLeaveDialog";
import { useUnsavedLeaveGuard } from "./useUnsavedLeaveGuard";
import { FixtureLightConePreview } from "./FixtureLightConePreview";
import { PolarPreview } from "@/components/PolarPreview";
import { PhotometricColorQuality } from "@/components/PhotometricColorQuality";
import { GenerateLdtDialog } from "./GenerateLdtDialog";
import { OfficialWaitDialog } from "@/components/OfficialWaitDialog";
import { useOfficialWaitDialog } from "@/components/useOfficialWaitDialog";
import { OfficialSyncConflictDialog } from "@/components/editor/OfficialSyncConflictDialog";
import { OfficialSyncOverlapNotice } from "@/components/editor/OfficialSyncOverlapNotice";
import type { OfficialSyncOverlap } from "@/lib/official-scene-sync";
import { ProjectInvitePanel } from "@/components/editor/ProjectInvitePanel";
import { ProjectPresenceBar } from "@/components/editor/ProjectPresenceBar";
import { ProjectSharePanel } from "@/components/editor/ProjectSharePanel";
import { ProjectVersionHistoryPanel } from "@/components/editor/ProjectVersionHistoryPanel";
import {
  officialApplyVersionSceneToEditor,
  type OfficialVersionSnapshot,
} from "@/lib/official-project-version";
import { useOfficialSceneSync } from "@/lib/useOfficialSceneSync";
import { OfficialWindowPanel } from "@/components/editor/OfficialWindowPanel";
import { OfficialSkylightPanel } from "@/components/editor/OfficialSkylightPanel";
import { OfficialFurniturePanel } from "@/components/editor/OfficialFurniturePanel";
import { OfficialDisplayModelPanel } from "@/components/editor/OfficialDisplayModelPanel";
import {
  officialLuminaireScheduleCsv,
  officialLuminaireScheduleTable,
  officialRoomResultsCsv,
  officialRoomResultsTable,
} from "@/lib/official-csv-export";
import { OFFICIAL_XLSX_MIME, officialXlsxWorkbook } from "@/lib/official-xlsx-export";
import { OFFICIAL_DOCX_MIME, officialDocxDocument } from "@/lib/official-docx-export";
import { OFFICIAL_PPTX_MIME, officialPptxPresentation } from "@/lib/official-pptx-export";
import {
  officialDisplayModelFormatOf,
  parseOfficialDisplayModelFile,
  OFFICIAL_DISPLAY_MODEL_ACCEPT,
} from "@/lib/official-display-model-formats";
import { OfficialDoorPanel } from "@/components/editor/OfficialDoorPanel";
import { OFFICIAL_WAIT_COPY, officialWaitAfterPaint, officialWaitBeforeWork, officialWaitYield } from "@/lib/official-wait-dialog";
import { officialPickSaveDestination, officialSaveBlob, OFFICIAL_SAVE_TYPES } from "@/lib/official-save-file";
import { runOfficialFullPdfExport } from "@/lib/official-full-pdf-export";
import { OfficialFullPdfExportDialog } from "@/components/editor/OfficialFullPdfExportDialog";
import { OfficialReportImagesDialog } from "@/components/editor/OfficialReportImagesDialog";
import type { OfficialFullPdfSelection } from "@luxsim/project-io";
import { officialFormatPlanUploadAt } from "@/lib/official-plan-upload-label";
import { officialPlanAssetFileUrl } from "@/lib/official-content-disposition";
import { OfficialMaybeInput, OfficialMaybeSelect } from "@/components/editor/OfficialViewField";
import { OfficialDraftNumberInput } from "@/components/editor/OfficialDraftNumberInput";
import { formatRotationDegDisplay, normalizeRotationDeg } from "@/lib/fixture-rotation";
import { OfficialEnergyClampInput } from "@/components/editor/OfficialEnergyClampInput";
import { OfficialEnergyOptionalFactorInput } from "@/components/editor/OfficialEnergyOptionalFactorInput";
import { officialViewSwitchReady, shouldWaitForOfficialViewSwitch } from "@/lib/official-view-switch";
import { falseColorScalesEqual, shouldApplyViewFalseColorScale } from "@/lib/false-color-scale-commit";
import { HelpTip } from "@/components/HelpTip";
import { libraryConeLabel, luminaireListLabel } from "@/lib/luminaire-origin";
import {
  IconAddDoor,
  IconAddWindow,
  IconAddSkylight,
  IconAddFurniture,
  IconDrawTaskArea,
  IconDrawOutdoorArea,
  IconDrawRoad,
  IconDrawEscapeRoute,
  IconDrawAntiPanicArea,
  IconDrawCalcSurface,
  IconDrawVerticalCalcSurface,
  IconDrawTiltedCalcSurface,
  IconPlaceUgrObserver,
  IconCalibrate,
  IconDrawRoom,
  IconRect,
  IconSelect,
  IconModeCalculation,
  IconModeConstruction,
  IconModeExport,
  IconModeLight,
  IconView3d,
  IconViewElevation,
  IconViewTop,
} from "./EditorGlyphs";

const BuildingScene3D = dynamic(
  () => import("./BuildingScene3D").then((m) => m.BuildingScene3D),
  {
    ssr: false,
    loading: () => <OfficialWaitDialog {...OFFICIAL_WAIT_COPY.loading3d} />,
  }
);

function preloadOfficialScene3d() {
  void import("./BuildingScene3D");
}

const EMPTY_DXF_ENTITIES: DxfEntity[] = [];

type LumRow = {
  id: string;
  name: string;
  sourceFormat?: string;
  originalName?: string;
  watts: number | null;
  lumens: number | null;
  origin?: string | null;
  libraryFamily?: string | null;
  libraryBeamDeg?: number | null;
};

type AssetRow = {
  id: string;
  kind: string;
  fileName: string;
  metaJson: string;
  createdAt?: string;
};

function nid(prefix: string) {
  return prefixedId(prefix);
}

function assetRowWithoutCadSourceEntities(row: AssetRow): AssetRow {
  return {
    ...row,
    metaJson: officialCadAssetMetaJsonWithoutSourceEntities(row.metaJson),
  };
}

/** Read native pixel size so plan underlays keep the import aspect ratio. */
function readImagePixelSize(file: File): Promise<{ width: number; height: number } | null> {
  if (!file.type.startsWith("image/") && !/\.(png|jpe?g|webp|bmp|gif|tiff?)$/i.test(file.name)) {
    return Promise.resolve(null);
  }
  const url = URL.createObjectURL(file);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth;
      const height = img.naturalHeight;
      URL.revokeObjectURL(url);
      resolve(width > 0 && height > 0 ? { width, height } : null);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

type PendingDiscard =
  | { kind: "fixture"; roomIds: string[] }
  | { kind: "command"; scope: DiscardResultsScope };

type Props = {
  projectId: string;
  initialName: string;
  initialScene: ProjectSceneV2;
  initialResults: ResultsV2;
  initialAssets?: AssetRow[];
  initialLibrary?: LumRow[];
  initialPhotometry?: Record<string, PhotometricData>;
  /** When set, the editor is browse-only: no save, calc, or scene edits. */
  readOnly?: boolean;
  /** Official embed view of a view-only share (still browse-only). */
  embed?: boolean;
  /** Prefix for underlay/asset fetches, e.g. /api/share/<token>. */
  shareBasePath?: string;
  /** Server updatedAt of the snapshot this editor was opened from. */
  initialUpdatedAt?: string;
  /** Signed-in user, used to write the recent-project open cache after a save. */
  cacheUserId?: string;
  /** When true, do not PATCH/save: a cache-first open is still verifying the server revision. */
  holdServerPersist?: boolean;
};

export function BuildingEditor({
  projectId,
  initialName,
  initialScene,
  initialResults,
  initialAssets = [],
  initialLibrary = [],
  initialPhotometry = {},
  readOnly = false,
  embed = false,
  shareBasePath,
  cacheUserId,
  holdServerPersist = false,
}: Props) {
  const { lang, tx } = useLocalizedText();
  const { data: session } = useSession();
  const isSiteAdmin = Boolean(session?.user?.isSiteAdmin);
  const mobileReviewViewport = useMobileReviewLayout();
  const mobileReview = readOnly && mobileReviewViewport;
  const [name, setName] = useState(initialName);
  const [scene, setScene] = useState<ProjectSceneV2>(initialScene);
  const [results, setResults] = useState<ResultsV2>(initialResults);
  const [library, setLibrary] = useState<LumRow[]>(initialLibrary);
  const [assets, setAssets] = useState<AssetRow[]>(initialAssets);
  const [photoCache, setPhotoCache] = useState<Record<string, PhotometricData>>(initialPhotometry);
  const [sourceCache, setSourceCache] = useState<
    Record<string, { filename: string; text: string }>
  >({});
  const photoCacheRef = useRef(photoCache);
  const sourceCacheRef = useRef(sourceCache);
  photoCacheRef.current = photoCache;
  sourceCacheRef.current = sourceCache;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedWindowId, setSelectedWindowId] = useState<string | null>(null);
  const [selectedSkylightId, setSelectedSkylightId] = useState<string | null>(null);
  const [selectedFurnitureId, setSelectedFurnitureId] = useState<string | null>(null);
  const [selectedDisplayModelId, setSelectedDisplayModelId] = useState<string | null>(null);
  const displayModelFileRef = useRef<HTMLInputElement | null>(null);
  const reportLogoFileRef = useRef<HTMLInputElement | null>(null);
  const view3dBackgroundFileRef = useRef<HTMLInputElement | null>(null);
  const pendingDisplayModelRef = useRef<{
    fileName: string;
    mesh: OfficialDisplayModelMesh;
    unit: OfficialDisplayModelUnit;
    upAxis: "y" | "z";
  } | null>(null);
  const [selectedDoorId, setSelectedDoorId] = useState<string | null>(null);
  const [selectedTaskAreaId, setSelectedTaskAreaId] = useState<string | null>(null);
  const [selectedOutdoorAreaId, setSelectedOutdoorAreaId] = useState<string | null>(null);
  const [selectedRoadId, setSelectedRoadId] = useState<string | null>(null);
  const [roadWidthMm, setRoadWidthMm] = useState(() => String(Math.round(mToMm(ROAD_DEFAULT_WIDTH_M))));
  const [selectedEscapeRouteId, setSelectedEscapeRouteId] = useState<string | null>(null);
  const [escapeRouteWidthMm, setEscapeRouteWidthMm] = useState(() => String(Math.round(mToMm(ESCAPE_ROUTE_DEFAULT_WIDTH_M))));
  const [selectedAntiPanicAreaId, setSelectedAntiPanicAreaId] = useState<string | null>(null);
  const [emergencyPlacementSpacingM, setEmergencyPlacementSpacingM] = useState(
    EMERGENCY_PLACEMENT_DEFAULT_SPACING_M
  );
  const [emergencyPlacementLuminaireId, setEmergencyPlacementLuminaireId] = useState<string>("");
  const [selectedObtrusiveObserverId, setSelectedObtrusiveObserverId] = useState<string | null>(null);
  const [obtrusiveHeightMm, setObtrusiveHeightMm] = useState("1500");
  const [selectedLightingSceneId, setSelectedLightingSceneId] = useState<string | null>(null);
  const [selectedLightingSensorId, setSelectedLightingSensorId] = useState<string | null>(null);
  const [sensorKind, setSensorKind] = useState<"occupancy" | "daylight">("occupancy");
  const [sensorHeightMm, setSensorHeightMm] = useState("2500");
  const [selectedSportsAreaId, setSelectedSportsAreaId] = useState<string | null>(null);
  const [selectedCalcSurfaceId, setSelectedCalcSurfaceId] = useState<string | null>(null);
  const [calcSurfaceHeightMm, setCalcSurfaceHeightMm] = useState("750");
  const [selectedVerticalCalcSurfaceId, setSelectedVerticalCalcSurfaceId] = useState<string | null>(null);
  const [verticalCalcBottomMm, setVerticalCalcBottomMm] = useState("0");
  const [verticalCalcTopMm, setVerticalCalcTopMm] = useState("2800");
  const [selectedTiltedCalcSurfaceId, setSelectedTiltedCalcSurfaceId] = useState<string | null>(null);
  const [selectedUgrUserObserverId, setSelectedUgrUserObserverId] = useState<string | null>(null);
  const [ugrUserObserverHeightMm, setUgrUserObserverHeightMm] = useState("1200");
  const [tiltedCalcHeightMm, setTiltedCalcHeightMm] = useState("750");
  const [tiltedCalcTiltDeg, setTiltedCalcTiltDeg] = useState("30");
  const [tiltedCalcHeadingDeg, setTiltedCalcHeadingDeg] = useState("0");
  const [windowWidthMm, setWindowWidthMm] = useState(() => String(Math.round(mToMm(OFFICIAL_DEFAULT_WINDOW_WIDTH_M))));
  const [windowHeightMm, setWindowHeightMm] = useState(() => String(Math.round(mToMm(OFFICIAL_DEFAULT_WINDOW_HEIGHT_M))));
  const [windowSillMm, setWindowSillMm] = useState(() => String(Math.round(mToMm(OFFICIAL_DEFAULT_WINDOW_SILL_M))));
  const [skylightWidthMm, setSkylightWidthMm] = useState(() => String(Math.round(mToMm(OFFICIAL_DEFAULT_SKYLIGHT_WIDTH_M))));
  const [skylightDepthMm, setSkylightDepthMm] = useState(() => String(Math.round(mToMm(OFFICIAL_DEFAULT_SKYLIGHT_DEPTH_M))));
  const [furnitureKind, setFurnitureKind] = useState<"box" | "table" | "chair" | "cabinet">("table");
  const [furnitureWidthMm, setFurnitureWidthMm] = useState(() => String(Math.round(mToMm(OFFICIAL_FURNITURE_KIND_DEFAULTS.table.widthM))));
  const [furnitureDepthMm, setFurnitureDepthMm] = useState(() => String(Math.round(mToMm(OFFICIAL_FURNITURE_KIND_DEFAULTS.table.depthM))));
  const [furnitureHeightMm, setFurnitureHeightMm] = useState(() => String(Math.round(mToMm(OFFICIAL_FURNITURE_KIND_DEFAULTS.table.heightM))));
  const [doorWidthMm, setDoorWidthMm] = useState(() => String(Math.round(mToMm(OFFICIAL_DEFAULT_DOOR_WIDTH_M))));
  const [doorHeightMm, setDoorHeightMm] = useState(() => String(Math.round(mToMm(OFFICIAL_DEFAULT_DOOR_HEIGHT_M))));
  const [doorThresholdMm, setDoorThresholdMm] = useState(() => String(Math.round(mToMm(OFFICIAL_DEFAULT_DOOR_THRESHOLD_M))));
  const [status, setStatus] = useState<string | null>(null);
  const officialWait = useOfficialWaitDialog();
  const [fullPdfPickerOpen, setFullPdfPickerOpen] = useState(false);
  const [reportImagesOpen, setReportImagesOpen] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pendingDiscard, setPendingDiscard] = useState<PendingDiscard | null>(null);
  const [lastEditorTool, setLastEditorTool] = useState<ProjectSceneV2["ui"]["tool"] | null>(null);
  const lastEditorToolRef = useRef<ProjectSceneV2["ui"]["tool"] | null>(null);
  const repeatLastToolRef = useRef<() => void>(() => {});
  const pendingFixtureApplyRef = useRef<(() => void) | null>(null);
  const [saveReminderOpen, setSaveReminderOpen] = useState(false);
  const [buildModelFirstOpen, setBuildModelFirstOpen] = useState(false);
  const [askBuildAfterPlanOpen, setAskBuildAfterPlanOpen] = useState(false);
  const reminderEpochRef = useRef<number | null>(null);
  const [reminderGeneration, setReminderGeneration] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [generateLdtOpen, setGenerateLdtOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [chromeMin, setChromeMin] = useState<EditorChromeMinimized>(
    DEFAULT_EDITOR_CHROME_MINIMIZED,
  );
  useEffect(() => {
    setChromeMin(readEditorChromeMinimized());
  }, []);
  function setChromePanelMinimized(panel: EditorChromePanel, minimized: boolean) {
    setChromeMin((prev) => {
      const next = patchEditorChromeMinimized(prev, panel, minimized);
      writeEditorChromeMinimized(next);
      return next;
    });
  }
  const [calcAfterPlace, setCalcAfterPlace] = useState(false);
  const [arrayPreview, setArrayPreview] = useState<{ x: number; y: number; rotationDeg: number }[] | null>(
    null
  );
  const [arrayApplying, setArrayApplying] = useState(false);
  const [linePick, setLinePick] = useState<LinePickState>(EMPTY_LINE_PICK);
  const [linePickActive, setLinePickActive] = useState(false);
  const [circlePick, setCirclePick] = useState<CirclePickState>(EMPTY_CIRCLE_PICK);
  const [circlePickActive, setCirclePickActive] = useState(false);
  const [polygonPick, setPolygonPick] = useState<PolygonPathPickState>(EMPTY_POLYGON_PATH_PICK);
  const [polygonPickActive, setPolygonPickActive] = useState(false);
  const [booleanPick, setBooleanPick] = useState<OfficialTwoRoomPickState>(
    EMPTY_OFFICIAL_TWO_ROOM_PICK
  );
  const [distributePick, setDistributePick] = useState<RoomDistributePickState>(
    EMPTY_ROOM_DISTRIBUTE_PICK
  );
  const unionPickActive = booleanPick.active || distributePick.active;
  const unionPickMode = distributePick.active
    ? "distribute"
    : booleanPick.active
      ? booleanPick.kind
      : undefined;
  const [alignAxis, setAlignAxis] = useState<OfficialRoomAlignAxis>(
    DEFAULT_OFFICIAL_ROOM_ALIGN_AXIS
  );
  const [distributeAxis, setDistributeAxis] = useState<OfficialRoomDistributeAxis>(
    DEFAULT_OFFICIAL_ROOM_DISTRIBUTE_AXIS
  );
  const [filletPick, setFilletPick] = useState<RoomFilletPickState>(EMPTY_ROOM_FILLET_PICK);
  const [filletAllPick, setFilletAllPick] = useState<RoomFilletAllPickState>(EMPTY_ROOM_FILLET_ALL_PICK);
  const [filletRadiusMm, setFilletRadiusMm] = useState("500");
  /** Curve-wall radius while Draw room / storey contour draft has ≥1 corner. */
  const [wallCurveRadiusMm, setWallCurveRadiusMm] = useState("");
  /** Curve-wall bulge side, relative to previous draft point → next point. +1 = left (default). */
  const [wallCurveBulgeSide, setWallCurveBulgeSide] = useState<1 | -1>(1);
  const [drawingDraftCornerCount, setDrawingDraftCornerCount] = useState(0);
  const [viewPopover, setViewPopover] = useState<EditorViewPopoverKind>(null);
  const [sectionBoxPopoverOpen, setSectionBoxPopoverOpen] = useState(false);
  const [shortcutSettingsOpen, setShortcutSettingsOpen] = useState(false);
  const [crossProjectClipCount, setCrossProjectClipCount] = useState(0);
  useEffect(() => {
    const refresh = () => setCrossProjectClipCount(crossProjectClipboardCount(loadCrossProjectClipboard()));
    refresh();
    const onStorage = (e: StorageEvent) => {
      if (e.key && e.key !== "luxsim.crossProjectClipboard.v1") return;
      refresh();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  const [editorShortcuts, setEditorShortcuts] = useState<EditorShortcutSettings>(() =>
    loadEditorShortcutSettings()
  );
  const editorShortcutsRef = useRef(editorShortcuts);
  editorShortcutsRef.current = editorShortcuts;
  const [moreRoomToolsOpen, setMoreRoomToolsOpen] = useState(false);
  const [calcPropsOpen, setCalcPropsOpen] = useState<string | null>(null);
  const [scheduleRows, setScheduleRows] = useState<ScheduleImportRow[]>([]);
  const [scheduleParseErrors, setScheduleParseErrors] = useState<string[]>([]);
  const [scheduleCommitting, setScheduleCommitting] = useState(false);
  const [calcAfterSchedule, setCalcAfterSchedule] = useState(false);
  const [planCodeRows, setPlanCodeRows] = useState<PlanCodePlaceRow[]>([]);
  const [planCodeScanning, setPlanCodeScanning] = useState(false);
  const [planCodeCommitting, setPlanCodeCommitting] = useState(false);
  const [calcAfterPlanCode, setCalcAfterPlanCode] = useState(false);
  const [replacePlanCodeFixtures, setReplacePlanCodeFixtures] = useState(false);
  const [rcpDetecting, setRcpDetecting] = useState(false);
  const [rcpCommitting, setRcpCommitting] = useState(false);
  const [rcpWarnings, setRcpWarnings] = useState<string[]>([]);
  const [showRcpOverlay, setShowRcpOverlay] = useState(true);
  const [selectedRcpId, setSelectedRcpId] = useState<string | null>(null);
  const [calibDist, setCalibDist] = useState("5");
  const [rectLenMm, setRectLenMm] = useState("6000");
  const [rectWidMm, setRectWidMm] = useState("4000");
  const [roomHeightMm, setRoomHeightMm] = useState(() => {
    const first = initialScene.rooms.find((r) => r.id === initialScene.ui.activeRoomId)
      ?? initialScene.rooms[0];
    return first ? String(Math.round(mToMm(first.heightM))) : DEFAULT_NEW_ROOM_HEIGHT_MM;
  });
  const fileRef = useRef<HTMLInputElement>(null);
  const planRef = useRef<HTMLInputElement>(null);
  const [planPickName, setPlanPickName] = useState<string | null>(null);
  const cadLayerBackfillAttemptedRef = useRef<Set<string>>(new Set());
  const cadSourceEntitiesByAssetRef = useRef<Map<string, DxfEntity[]>>(new Map());
  /** Live 3D orbit; flushed into scene.ui.camera3d on save */
  const camera3dRef = useRef<Camera3dView | null>(initialScene.ui.camera3d ?? null);
  const topViewQueryApiRef = useRef<TopViewQueryApi | null>(null);
  const elevViewQueryApiRef = useRef<ElevationViewQueryApi | null>(null);
  const scene3dViewQueryApiRef = useRef<Scene3dViewQueryApi | null>(null);
  const lastSavedRef = useRef<ProjectSnapshot>(
    snapshotProject(initialName, initialScene, initialResults)
  );
  const latestRef = useRef({ name: initialName, scene: initialScene, results: initialResults });
  const saveInFlight = useRef(false);
  const saveQueued = useRef(false);
  const syncFlushRef = useRef<(() => Promise<OfficialSyncOverlap[]>) | null>(null);
  const syncMarkSavedRef = useRef<(() => Promise<void>) | null>(null);
  const [syncConflictOpen, setSyncConflictOpen] = useState(false);
  const [versionRefreshKey, setVersionRefreshKey] = useState(0);

  const { autosaveMs, loaded: accountLoaded } = useAccountSettings();
  const [calcTarget, setCalcTarget] = useState<CalcScope | null>(null);
  const undoStackRef = useRef(
    createUndoStack<{ name: string; scene: ProjectSceneV2; results: ResultsV2 }>(50)
  );
  const [undoRevision, setUndoRevision] = useState(0);
  const bumpUndoUi = () => setUndoRevision((n) => n + 1);
  const canUndo = !readOnly && undoStackRef.current.canUndo();
  const canRedo = !readOnly && undoStackRef.current.canRedo();
  void undoRevision;
  const coalesceRef = useRef<string | null>(null);
  const [layerDraftHidden, setLayerDraftHidden] = useState<string[] | null>(null);


  const selected = scene.instances.find((l) => l.instanceId === selectedId) ?? null;
  const selectedWindow = officialWindowsOf(scene).find((w) => w.id === selectedWindowId) ?? null;
  const selectedSkylight = officialSkylightsOf(scene).find((s) => s.id === selectedSkylightId) ?? null;
  const selectedFurniture = officialFurnitureOf(scene).find((f) => f.id === selectedFurnitureId) ?? null;
  const selectedDoor = officialDoorsOf(scene).find((d) => d.id === selectedDoorId) ?? null;
  const selectedTaskArea =
    officialTaskAreasOf(scene).find((t) => t.id === selectedTaskAreaId) ?? null;
  const selectedCalcSurface =
    officialCalcSurfacesOf(scene).find((s) => s.id === selectedCalcSurfaceId) ?? null;
  const selectedVerticalCalcSurface =
    officialVerticalCalcSurfacesOf(scene).find((s) => s.id === selectedVerticalCalcSurfaceId) ?? null;
  const selectedTiltedCalcSurface =
    officialTiltedCalcSurfacesOf(scene).find((s) => s.id === selectedTiltedCalcSurfaceId) ?? null;
  const activeRoom = scene.rooms.find((r) => r.id === scene.ui.activeRoomId) ?? null;
  const selectedUgrUserObserver =
    activeRoom != null
      ? officialUgrUserObserversOf(activeRoom).find((o) => o.id === selectedUgrUserObserverId) ?? null
      : null;
  const activeRoomTaskAreas = activeRoom
    ? officialTaskAreasForRoom(scene, activeRoom.id)
    : [];

  const activeRoomCalcSurfaces = activeRoom
    ? officialCalcSurfacesForRoom(scene, activeRoom.id)
    : [];
  const activeRoomVerticalCalcSurfaces = activeRoom
    ? officialVerticalCalcSurfacesForRoom(scene, activeRoom.id)
    : [];
  const activeRoomTiltedCalcSurfaces = activeRoom
    ? officialTiltedCalcSurfacesForRoom(scene, activeRoom.id)
    : [];
  const activeStorey = scene.storeys.find((st) => st.id === scene.ui.activeStoreyId) ?? null;
  const selectedOutdoorArea =
    officialOutdoorAreasOf(scene).find((a) => a.id === selectedOutdoorAreaId) ?? null;
  const selectedRoad =
    officialRoadsOf(scene).find((r) => r.id === selectedRoadId) ?? null;
  const activeStoreyOutdoorAreas = activeStorey
    ? officialOutdoorAreasForStorey(scene, activeStorey.id)
    : [];
  const activeStoreyRoads = activeStorey
    ? officialRoadsForStorey(scene, activeStorey.id)
    : [];
  const selectedEscapeRoute =
    officialEscapeRoutesOf(scene).find((r) => r.id === selectedEscapeRouteId) ?? null;
  const activeStoreyEscapeRoutes = activeStorey
    ? officialEscapeRoutesForStorey(scene, activeStorey.id)
    : [];
  const selectedAntiPanicArea =
    officialAntiPanicAreasOf(scene).find((a) => a.id === selectedAntiPanicAreaId) ?? null;
  const activeStoreyAntiPanicAreas = activeStorey
    ? officialAntiPanicAreasForStorey(scene, activeStorey.id)
    : [];
  const activeStoreyObtrusiveObservers = activeStorey
    ? officialObtrusiveObserversForStorey(scene, activeStorey.id)
    : [];
  const selectedObtrusiveObserver = officialObtrusiveObserversOf(scene).find((o) => o.id === selectedObtrusiveObserverId) ?? null;
  const lightingScenes = officialLightingScenesOf(scene);
  const activeLightingScene = officialActiveLightingScene(scene);
  const selectedLightingScene =
    lightingScenes.find((s) => s.id === selectedLightingSceneId) ??
    activeLightingScene ??
    lightingScenes[0] ??
    null;
  const lightingSensors = officialLightingSensorsOf(scene);
  const selectedLightingSensor =
    lightingSensors.find((s) => s.id === selectedLightingSensorId) ?? null;
  const activeRoomSensors = scene.ui.activeRoomId
    ? officialLightingSensorsForRoom(scene, scene.ui.activeRoomId)
    : [];
  const sportsAreas = officialSportsAreasOf(scene);
  const activeStoreySportsAreas = activeStorey
    ? officialSportsAreasForStorey(scene, activeStorey.id)
    : [];
  const selectedSportsArea = sportsAreas.find((a) => a.id === selectedSportsAreaId) ?? null;
  // Zoom to selection: remember which selection the user made last.
  const zoomSelectionIds: OfficialSelectionIds = {
    fixture: selectedId,
    window: selectedWindowId,
    door: selectedDoorId,
    skylight: selectedSkylightId,
    furniture: selectedFurnitureId,
    taskArea: selectedTaskAreaId,
    outdoorArea: selectedOutdoorAreaId,
    road: selectedRoadId,
    escapeRoute: selectedEscapeRouteId,
    antiPanicArea: selectedAntiPanicAreaId,
    sportsArea: selectedSportsAreaId,
    calcSurface: selectedCalcSurfaceId,
    verticalCalcSurface: selectedVerticalCalcSurfaceId,
    tiltedCalcSurface: selectedTiltedCalcSurfaceId,
    ugrObserver: selectedUgrUserObserverId,
    obtrusiveObserver: selectedObtrusiveObserverId,
    lightingSensor: selectedLightingSensorId,
    room: scene.ui.activeRoomId ?? null,
  };
  const zoomSelectionOrderRef = useRef<readonly OfficialSelectionRef[]>([]);
  const zoomSelectionPrevRef = useRef<OfficialSelectionIds | null>(null);
  zoomSelectionOrderRef.current = updateOfficialSelectionOrder(
    zoomSelectionOrderRef.current,
    zoomSelectionPrevRef.current,
    zoomSelectionIds
  );
  zoomSelectionPrevRef.current = zoomSelectionIds;
  const energySettings = officialEnergyOf(scene);
  const hoursSplit = officialOperatingHoursSplit(energySettings);
  const parasiticInfo = officialParasiticEnergy(energySettings, 0);
  const storeyAggregate = useMemo(() => {
    if (activeRoom) return null;
    return aggregateStoreyResults(scene.rooms, results, scene.ui.activeStoreyId, {
      settings: officialEnergyOf(scene),
      lightingStandardId: scene.ui.lightingStandard,
    });
  }, [activeRoom, scene, results]);
  const activeResults = activeRoom ? results.byRoomId[activeRoom.id] ?? null : null;
  const activeDaylightResults = activeRoom
    ? results.daylightByRoomId?.[activeRoom.id] ?? null
    : null;
  const activeCombinedResults = activeRoom
    ? results.combinedByRoomId?.[activeRoom.id] ?? null
    : null;
  const stripResults = activeResults ?? storeyAggregate?.results ?? null;
  const daylightSettings = officialDaylightOf(scene);
  const stripFdResolution = useMemo(() => {
    const energy = officialEnergyOf(scene);
    if (activeRoom) {
      return officialResolveDaylightDependencyForRoom(
        energy,
        activeRoom,
        activeDaylightResults,
        scene.ui.lightingStandard
      );
    }
    return officialEffectiveDaylightDependencyFactorForRooms(
      scene.rooms,
      results,
      energy,
      {
        storeyId: scene.ui.activeStoreyId,
        lightingStandardId: scene.ui.lightingStandard,
      }
    );
  }, [activeRoom, activeDaylightResults, results, scene]);
  const stripDaylightDependencyFactor = stripFdResolution.daylightDependencyFactor;
  const stripSupplyClassDisplay = useMemo(() => {
    const energy = officialEnergyOf(scene);
    if (activeRoom) {
      return officialDaylightSupplyClassDisplayForRoom(
        energy,
        activeRoom,
        activeDaylightResults,
        scene.ui.lightingStandard
      );
    }
    return officialDaylightSupplyClassDisplayForRooms(scene.rooms, results, energy, {
      storeyId: scene.ui.activeStoreyId,
      lightingStandardId: scene.ui.lightingStandard,
    });
  }, [activeRoom, activeDaylightResults, results, scene]);
  const en12464Check = useMemo(() => {
    if (!activeRoom || !activeResults) return null;
    return evaluateEn12464({
      templateId: activeRoom.calc.en12464TemplateId,
      contextModifierSteps: activeRoom.calc.contextModifierSteps,
      standardId: lightingStandardFromUi(scene.ui),
      maintenanceFactor: activeRoom.calc.maintenanceFactor,
      mfBreakdown: activeRoom.calc.mfBreakdown,
      taskResults: activeResults,
    });
  }, [activeRoom, activeResults, scene.ui.lightingStandard]);
  const mfResolved = activeRoom
    ? resolveMaintenanceFactor({
        maintenanceFactor: activeRoom.calc.maintenanceFactor,
        mfBreakdown: activeRoom.calc.mfBreakdown,
      })
    : null;
  const activeMfBreakdown = activeRoom
    ? presentMfBreakdown({
        maintenanceFactor: activeRoom.calc.maintenanceFactor,
        mfBreakdown: activeRoom.calc.mfBreakdown,
      })
    : undefined;

  const underlay = scene.underlays.find((u) => u.storeyId === scene.ui.activeStoreyId);
  const underlayDisplayAssetId =
    underlay && isDisplayableRasterUnderlay(underlay)
      ? (underlay.pageRasterAssetId ?? underlay.assetId)
      : null;
  const assetApiBase = shareBasePath ?? `/api/projects/${projectId}`;
  const networkUnderlayUrl = underlayDisplayAssetId
    ? `${assetApiBase}/assets/${underlayDisplayAssetId}/file`
    : null;
  const assetCacheScope = officialAssetCacheScope({ cacheUserId, shareBasePath });
  const underlayUrl = useOfficialCachedAssetObjectUrl({
    scopeUserId: assetCacheScope,
    projectId,
    assetId: underlayDisplayAssetId,
    networkUrl: networkUnderlayUrl,
  });
  const dxfEntities: DxfEntity[] = underlay?.dxfEntities ?? EMPTY_DXF_ENTITIES;

  useEffect(() => {
    const warnings = takeImportLuxsimWarnings(projectId);
    if (warnings.length) setStatus(warnings.join(" "));
  }, [projectId]);

  useEffect(() => {
    if (scene.ui.tool !== "drawRoom") return;
    const blocked = officialDrawRoomBlockedReason(underlay);
    if (!blocked) return;
    patchSceneUi((s) =>
      s.ui.tool === "drawRoom" ? { ...s, ui: { ...s.ui, tool: "select" } } : s
    );
    setStatus(blocked);
  }, [underlay, scene.ui.tool]);

  const loadLibrary = useCallback(async () => {
    if (readOnly) {
      if (initialLibrary.length) setLibrary(initialLibrary);
      return;
    }
    const res = await fetch("/api/luminaires");
    if (res.ok) setLibrary(await res.json());
  }, [readOnly, initialLibrary]);

  useEffect(() => {
    void loadLibrary();
  }, [loadLibrary]);

  useEffect(() => {
    setPlanCodeRows([]);
  }, [scene.ui.activeStoreyId]);

  useEffect(() => {
    if (!assets.length) return;
    setScene((s) => {
      let changed = false;
      const underlays = s.underlays.map((u) => {
        if (u.kind !== "dxf" && u.kind !== "dwg") return u;
        const planAsset = assets.find((a) => a.id === u.assetId);
        if (!planAsset) return u;
        let meta: { metersPerUnit?: number; insunits?: number | null } = {};
        try {
          meta = JSON.parse(planAsset.metaJson || "{}") as typeof meta;
        } catch {
          return u;
        }
        const recovered = officialRecoverCadMetersPerUnit(u.metersPerUnit, meta);
        if (recovered == null) return u;
        changed = true;
        return { ...u, metersPerUnit: recovered };
      });
      return changed ? { ...s, underlays } : s;
    });
  }, [assets]);

  // One-time: undo previous mistaken X-handedness pass if present.
  useEffect(() => {
    setScene((s) => {
      const undoX = new Map<string, (x: number) => number>();
      let changed = false;
      const underlays = s.underlays.map((u) => {
        if (u.orientationMigrated) return u;
        const legacy = u as typeof u & { topHandednessCorrected?: boolean };
        const size = underlayWorldSize(u);
        if (legacy.topHandednessCorrected && !size && u.kind === "image") {
          return u;
        }
        changed = true;
        if (legacy.topHandednessCorrected && size) {
          const midX = u.offsetX + size.widthM / 2;
          undoX.set(u.storeyId, (x) => 2 * midX - x);
        }
        const flipXn = undoX.get(u.storeyId);
        return {
          ...u,
          flipX: false,
          flipY: false,
          orientationMigrated: true,
          dxfEntities: flipXn
            ? u.dxfEntities?.map((e) => ({
                ...e,
                points: e.points.map((p) => ({ x: flipXn(p.x), y: p.y })),
              }))
            : u.dxfEntities,
        };
      });
      if (!changed) return s;
      if (undoX.size === 0) return { ...s, underlays };

      return {
        ...s,
        underlays,
        rooms: s.rooms.map((r) => {
          const flip = undoX.get(r.storeyId);
          if (!flip) return r;
          return {
            ...r,
            polygon: r.polygon.map((p) => ({ x: flip(p.x), y: p.y })),
          };
        }),
        instances: s.instances.map((i) => {
          const flip = undoX.get(i.storeyId);
          if (!flip) return i;
          return {
            ...i,
            position: { ...i.position, x: flip(i.position.x) },
          };
        }),
      };
    });
  }, [scene.underlays]);

  async function fetchLuminaireExport(id: string): Promise<LuminaireExportPayload> {
    const listed = library.find((row) => row.id === id);
    const listedMeta = {
      origin: listed?.origin,
      libraryFamily: listed?.libraryFamily,
      libraryBeamDeg: listed?.libraryBeamDeg,
    };
    const res = await fetch(`/api/luminaires/${id}`);
    if (!res.ok) {
      return {
        photometric: photoCacheRef.current[id] ?? null,
        source: sourceCacheRef.current[id] ?? null,
        ...listedMeta,
      };
    }
    const data = await res.json();
    const photometric = (data.photometric ?? null) as PhotometricData | null;
    const source =
      typeof data.sourceText === "string" && data.sourceText.length
        ? { filename: String(data.originalName || `${id}.ies`), text: data.sourceText as string }
        : null;
    if (photometric) {
      photoCacheRef.current = { ...photoCacheRef.current, [id]: photometric };
      setPhotoCache((c) => ({ ...c, [id]: photometric }));
    }
    if (source) {
      sourceCacheRef.current = { ...sourceCacheRef.current, [id]: source };
      setSourceCache((c) => ({ ...c, [id]: source }));
    }
    return {
      photometric,
      source,
      origin: typeof data.origin === "string" ? data.origin : listedMeta.origin,
      libraryFamily:
        data.libraryFamily === null || typeof data.libraryFamily === "string"
          ? data.libraryFamily
          : listedMeta.libraryFamily,
      libraryBeamDeg:
        data.libraryBeamDeg === null || typeof data.libraryBeamDeg === "number"
          ? data.libraryBeamDeg
          : listedMeta.libraryBeamDeg,
    };
  }

  async function ensurePhotometry(id: string) {
    if (photoCacheRef.current[id]) return photoCacheRef.current[id]!;
    const loaded = await fetchLuminaireExport(id);
    return loaded.photometric;
  }

  async function loadOfficialExportAssetMeta(ids: string[]): Promise<ExportAssetMeta[]> {
    const byId = new Map<string, ExportAssetMeta>();
    for (const row of assets) {
      byId.set(row.id, {
        id: row.id,
        fileName: row.fileName,
        kind: row.kind,
        metaJson: row.metaJson,
      });
    }
    if (ids.some((id) => !byId.has(id))) {
      for (const row of await fetchProjectAssetMeta(projectId)) {
        byId.set(row.id, row);
      }
    }
    return ids.map((id) => byId.get(id)).filter((row): row is ExportAssetMeta => Boolean(row));
  }

  async function saveOfficialLuxFile() {
    const lxmName = `${name.replace(/[^\w\-]+/g, "_") || "luxsim-project"}.lxm`;
    const picked = await officialPickSaveDestination({
      suggestedName: lxmName,
      types: [OFFICIAL_SAVE_TYPES.lxm],
    });
    if (picked.kind === "cancelled") return;
    await officialWait.run(OFFICIAL_WAIT_COPY.savingProjectFile, async () => {
      const toExport = sceneWithView(scene);
      const names: Record<string, string> = {};
      for (const l of library) names[l.id] = l.name;
      const collected = await collectSourcesForOfficialExport(
        officialExportLuminaireIds(toExport)
      );
      const assetIds = collectReferencedAssetIds(toExport);
      const assetMeta = await loadOfficialExportAssetMeta(assetIds);
      const assetNames: Record<string, string> = {};
      for (const row of assetMeta) assetNames[row.id] = row.fileName;
      const packedAssets = await collectOfficialExportAssets({
        assetIds,
        assetMeta,
        loadAssetFile: (id, meta) => fetchProjectAssetFile(projectId, id, meta?.kind),
      });
      await exportLuxsimFile(
        buildLuxsimProject({
          name,
          scene: toExport as never,
          results: results as never,
          photometry: collected.photometry,
          sourceFiles: collected.sourceFiles,
          assets: packedAssets.assets,
          luminaireLibrary: collected.luminaireLibrary,
        }),
        undefined,
        picked.destination
      );
      const messages: string[] = [];
      if (collected.missingSourceIds.length) {
        messages.push(missingExportSourceStatus("luxsim", collected.missingSourceIds, names));
      }
      if (packedAssets.missingAssetIds.length) {
        messages.push(missingExportAssetStatus(packedAssets.missingAssetIds, assetNames));
      }
      if (messages.length) setStatus(messages.join(" "));
    });
  }


  async function onReportLogoChosen(file: File | null) {
    if (readOnly || !file) return;
    if (!/^(image\/png|image\/jpeg)$/i.test(file.type) && !/\.(png|jpe?g)$/i.test(file.name)) {
      setStatus("Choose a PNG or JPEG logo. / 請選擇 PNG 或 JPEG 標誌。");
      return;
    }
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("image"));
        el.src = url;
      });
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      if (!(w > 0 && h > 0)) throw new Error("size");
      const scale = Math.min(1, 600 / Math.max(w, h));
      const ow = Math.max(1, Math.round(w * scale));
      const oh = Math.max(1, Math.round(h * scale));
      const canvas = document.createElement("canvas");
      canvas.width = ow;
      canvas.height = oh;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("canvas");
      const png = /png$/i.test(file.type) || /\.png$/i.test(file.name);
      if (!png) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, ow, oh);
      }
      ctx.drawImage(img, 0, 0, ow, oh);
      const dataUrl = png ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.9);
      if (!normalizeOfficialReportLogo(dataUrl) || dataUrl.length > OFFICIAL_REPORT_LOGO_MAX_CHARS) {
        setStatus("The logo image is too large to store. Use a smaller image. / 標誌影像太大，無法儲存。請使用較小的影像。");
        return;
      }
      endCoalesce();
      patchScene((sc) => ({ ...sc, ui: { ...sc.ui, reportCompanyLogo: dataUrl } }));
      setStatus("Company logo saved for the Full PDF. / 已儲存完整 PDF 用的公司標誌。");
    } catch {
      setStatus("The logo image could not be read. / 無法讀取標誌影像。");
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function onView3dBackgroundImageChosen(file: File | null) {
    if (!file) return;
    if (!/^(image\/png|image\/jpeg|image\/webp)$/i.test(file.type) && !/\.(png|jpe?g|webp)$/i.test(file.name)) {
      setStatus("Choose a PNG, JPEG, or WebP image for the 3D background. / 請選擇 PNG、JPEG 或 WebP 圖片作為 3D 背景。");
      return;
    }
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("image"));
        el.src = url;
      });
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      if (!(w > 0 && h > 0)) throw new Error("size");
      const scale = Math.min(1, 2048 / Math.max(w, h));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("canvas");
      const png = /png$/i.test(file.type) || /\.png$/i.test(file.name);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = png ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.88);
      if (!normalizeOfficial3dBackgroundImage(dataUrl) || dataUrl.length > OFFICIAL_3D_BACKGROUND_IMAGE_MAX_CHARS) {
        setStatus("The background image is too large to store. Use a smaller image. / 背景圖片太大，無法儲存。請使用較小的圖片。");
        return;
      }
      endCoalesce();
      patchScene((sc) => ({
        ...sc,
        ui: { ...sc.ui, view3dBackgroundImage: dataUrl, view3dBackground: "image" },
      }));
      setStatus("3D background image set (display only). / 已設定 3D 背景圖片（僅供顯示）。");
    } catch {
      setStatus("The background image could not be read. / 無法讀取背景圖片。");
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function exportOfficialCsv(kind: "schedule" | "rooms") {
    const base = name.replace(/[^\w\-]+/g, "_") || "luxsim-project";
    const csvName = `${base}-${kind === "schedule" ? "luminaire-schedule" : "room-results"}.csv`;
    const csvType = { description: "CSV", accept: { "text/csv": [".csv"] } };
    const picked = await officialPickSaveDestination({ suggestedName: csvName, types: [csvType] });
    if (picked.kind === "cancelled") return;
    const schedule = kind === "schedule" ? officialLuminaireScheduleCsv(scene, luminaireNameMap()) : null;
    const rooms = kind === "rooms" ? officialRoomResultsCsv(scene, results) : null;
    const text = schedule ? schedule.text : rooms!.text;
    const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
    const result = await officialSaveBlob(blob, {
      suggestedName: csvName,
      types: [csvType],
      destination: picked.destination,
    });
    if (result === "cancelled") return;
    if (kind === "schedule") {
      setStatus(
        `Luminaire schedule CSV saved (${schedule?.rowCount ?? 0} fixtures). / 已儲存燈具表 CSV（${schedule?.rowCount ?? 0} 個燈具）。`
      );
    } else {
      const calc = rooms?.calculatedCount ?? 0;
      setStatus(
        `Room results CSV saved (${rooms?.rowCount ?? 0} rooms, ${calc} with results). / 已儲存房間結果 CSV（${rooms?.rowCount ?? 0} 個房間，其中 ${calc} 個有結果）。`
      );
    }
  }

  async function exportOfficialOffice(
    format: "docx" | "pptx",
    kind: "schedule" | "rooms" | "all"
  ) {
    const base = name.replace(/[^\w\-]+/g, "_") || "luxsim-project";
    const suffix =
      kind === "schedule" ? "luminaire-schedule" : kind === "rooms" ? "room-results" : "tables";
    const ext = format;
    const fileName = `${base}-${suffix}.${ext}`;
    const mime = format === "docx" ? OFFICIAL_DOCX_MIME : OFFICIAL_PPTX_MIME;
    const label = format === "docx" ? "Word document" : "PowerPoint presentation";
    const fileType = { description: label, accept: { [mime]: [`.${ext}`] } };
    const picked = await officialPickSaveDestination({ suggestedName: fileName, types: [fileType] });
    if (picked.kind === "cancelled") return;
    const schedule = kind !== "rooms" ? officialLuminaireScheduleTable(scene, luminaireNameMap()) : null;
    const rooms = kind !== "schedule" ? officialRoomResultsTable(scene, results) : null;
    let bytes: Uint8Array;
    try {
      const tables = [schedule, rooms].filter((t) => t != null);
      bytes =
        format === "docx"
          ? await officialDocxDocument(tables)
          : await officialPptxPresentation(tables);
    } catch {
      setStatus(
        format === "docx"
          ? "DOCX export failed; no file was saved. / DOCX 匯出失敗，沒有儲存任何檔案。"
          : "PPTX export failed; no file was saved. / PPTX 匯出失敗，沒有儲存任何檔案。"
      );
      return;
    }
    const blob = new Blob([bytes as BlobPart], { type: mime });
    const result = await officialSaveBlob(blob, {
      suggestedName: fileName,
      types: [fileType],
      destination: picked.destination,
    });
    if (result === "cancelled") return;
    const tag = format.toUpperCase();
    if (kind === "schedule") {
      setStatus(
        `Luminaire schedule ${tag} saved (${schedule?.rowCount ?? 0} fixtures). / 已儲存燈具表 ${tag}（${schedule?.rowCount ?? 0} 個燈具）。`
      );
    } else if (kind === "rooms") {
      const calc = rooms?.calculatedCount ?? 0;
      setStatus(
        `Room results ${tag} saved (${rooms?.rowCount ?? 0} rooms, ${calc} with results). / 已儲存房間結果 ${tag}（${rooms?.rowCount ?? 0} 個房間，其中 ${calc} 個有結果）。`
      );
    } else {
      setStatus(
        format === "docx"
          ? `Document DOCX saved (${schedule?.rowCount ?? 0} fixtures, ${rooms?.rowCount ?? 0} rooms). / 已儲存文件 DOCX（${schedule?.rowCount ?? 0} 個燈具，${rooms?.rowCount ?? 0} 個房間）。`
          : `Presentation PPTX saved (${schedule?.rowCount ?? 0} fixtures, ${rooms?.rowCount ?? 0} rooms). / 已儲存簡報 PPTX（${schedule?.rowCount ?? 0} 個燈具，${rooms?.rowCount ?? 0} 個房間）。`
      );
    }
  }


  async function exportOfficialXlsx(kind: "schedule" | "rooms" | "all") {
    const base = name.replace(/[^\w\-]+/g, "_") || "luxsim-project";
    const suffix =
      kind === "schedule" ? "luminaire-schedule" : kind === "rooms" ? "room-results" : "spreadsheets";
    const xlsxName = `${base}-${suffix}.xlsx`;
    const xlsxType = { description: "Excel workbook", accept: { [OFFICIAL_XLSX_MIME]: [".xlsx"] } };
    const picked = await officialPickSaveDestination({ suggestedName: xlsxName, types: [xlsxType] });
    if (picked.kind === "cancelled") return;
    const schedule = kind !== "rooms" ? officialLuminaireScheduleTable(scene, luminaireNameMap()) : null;
    const rooms = kind !== "schedule" ? officialRoomResultsTable(scene, results) : null;
    let bytes: Uint8Array;
    try {
      bytes = await officialXlsxWorkbook([schedule, rooms].filter((t) => t != null));
    } catch {
      setStatus("XLSX export failed; no file was saved. / XLSX 匯出失敗，沒有儲存任何檔案。");
      return;
    }
    const blob = new Blob([bytes as BlobPart], { type: OFFICIAL_XLSX_MIME });
    const result = await officialSaveBlob(blob, {
      suggestedName: xlsxName,
      types: [xlsxType],
      destination: picked.destination,
    });
    if (result === "cancelled") return;
    if (kind === "schedule") {
      setStatus(
        `Luminaire schedule XLSX saved (${schedule?.rowCount ?? 0} fixtures). / 已儲存燈具表 XLSX（${schedule?.rowCount ?? 0} 個燈具）。`
      );
    } else if (kind === "rooms") {
      const calc = rooms?.calculatedCount ?? 0;
      setStatus(
        `Room results XLSX saved (${rooms?.rowCount ?? 0} rooms, ${calc} with results). / 已儲存房間結果 XLSX（${rooms?.rowCount ?? 0} 個房間，其中 ${calc} 個有結果）。`
      );
    } else {
      setStatus(
        `Workbook XLSX saved (${schedule?.rowCount ?? 0} fixtures, ${rooms?.rowCount ?? 0} rooms). / 已儲存活頁簿 XLSX（${schedule?.rowCount ?? 0} 個燈具，${rooms?.rowCount ?? 0} 個房間）。`
      );
    }
  }

  async function exportOfficialCadDxf() {
    const dxfName = `${name.replace(/[^\w\-]+/g, "_") || "luxsim-project"}-plan.dxf`;
    const picked = await officialPickSaveDestination({
      suggestedName: dxfName,
      types: [OFFICIAL_SAVE_TYPES.dxf],
    });
    if (picked.kind === "cancelled") return;
    await officialWait.run(OFFICIAL_WAIT_COPY.savingProjectFile, async () => {
      const exported = buildCadPlanDxf(sceneWithView(scene));
      const blob = new Blob([exported.text], { type: "image/vnd.dxf" });
      const result = await officialSaveBlob(blob, {
        suggestedName: dxfName,
        types: [OFFICIAL_SAVE_TYPES.dxf],
        destination: picked.destination,
      });
      if (result === "cancelled") return;
      const partsEn: string[] = [];
      const partsZh: string[] = [];
      if (exported.roomCount) {
        partsEn.push(`${exported.roomCount} rooms`);
        partsZh.push(`${exported.roomCount} 房間`);
      }
      if (exported.fixtureCount) {
        partsEn.push(`${exported.fixtureCount} fixtures`);
        partsZh.push(`${exported.fixtureCount} 燈具`);
      }
      if (exported.furnitureCount) {
        partsEn.push(`${exported.furnitureCount} furniture`);
        partsZh.push(`${exported.furnitureCount} 傢俬`);
      }
      if (exported.outdoorCount) {
        partsEn.push(`${exported.outdoorCount} outdoor`);
        partsZh.push(`${exported.outdoorCount} 室外`);
      }
      if (exported.roadCount) {
        partsEn.push(`${exported.roadCount} roads`);
        partsZh.push(`${exported.roadCount} 道路`);
      }
      if (exported.escapeCount) {
        partsEn.push(`${exported.escapeCount} escape`);
        partsZh.push(`${exported.escapeCount} 逃生`);
      }
      if (exported.displayModelCount) {
        partsEn.push(`${exported.displayModelCount} 3D model outlines (display only)`);
        partsZh.push(`${exported.displayModelCount} 個 3D 模型輪廓（僅供顯示）`);
      }
      const detailEn = partsEn.length ? partsEn.join(", ") : "empty plan";
      const detailZh = partsZh.length ? partsZh.join("、") : "空白平面";
      setStatus(`Exported CAD DXF (${detailEn}) / 已匯出 CAD DXF（${detailZh}）`);
    });
  }

  async function exportOfficialCadDwg() {
    const dxfName = (name.replace(/[^\w\-]+/g, "_") || "luxsim-project") + "-plan";
    const picked = await officialPickSaveDestination({
      suggestedName: dxfName + ".dwg",
      types: [OFFICIAL_SAVE_TYPES.dwg],
    });
    if (picked.kind === "cancelled") return;
    await officialWait.run(OFFICIAL_WAIT_COPY.savingProjectFile, async () => {
      const exported = buildCadPlanDxf(sceneWithView(scene));
      let response: Response;
      try {
        response = await fetch("/api/export/cad-dwg", {
          method: "POST",
          headers: (() => {
            const h: Record<string, string> = { "Content-Type": "text/plain; charset=utf-8" };
            // View-only share / embed links identify the project with the share token.
            const shareToken = shareBasePath?.startsWith("/api/share/")
              ? decodeURIComponent(shareBasePath.slice("/api/share/".length))
              : "";
            if (shareToken) h["x-luxsim-share-token"] = shareToken;
            return h;
          })(),
          body: exported.text,
        });
      } catch {
        setStatus(
          "DWG export failed: the server could not be reached. / DWG 匯出失敗：無法連接伺服器。"
        );
        return;
      }
      if (!response.ok) {
        let message = "DWG export failed. / DWG 匯出失敗。";
        try {
          const data = (await response.json()) as { error?: string };
          if (data?.error) message = data.error;
        } catch {
          // keep default message
        }
        setStatus(message);
        return;
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      const sig = String.fromCharCode(...bytes.subarray(0, 6));
      if (bytes.length < 6 || !/^AC10\d\d$/.test(sig)) {
        setStatus(
          "DWG export failed: the server did not return a DWG file. / DWG 匯出失敗：伺服器沒有傳回 DWG 檔案。"
        );
        return;
      }
      const blob = new Blob([bytes], { type: "application/acad" });
      const result = await officialSaveBlob(blob, {
        suggestedName: dxfName + ".dwg",
        types: [OFFICIAL_SAVE_TYPES.dwg],
        destination: picked.destination,
      });
      if (result === "cancelled") return;
      const counts: string[] = [];
      const countsZh: string[] = [];
      const add = (n: number, en: string, zh: string) => {
        if (n) {
          counts.push(n + " " + en);
          countsZh.push(n + " " + zh);
        }
      };
      add(exported.roomCount, "rooms", "房間");
      add(exported.fixtureCount, "fixtures", "燈具");
      add(exported.furnitureCount, "furniture", "傢俬");
      add(exported.outdoorCount, "outdoor", "室外");
      add(exported.roadCount, "roads", "道路");
      add(exported.escapeCount, "escape", "逃生");
      add(exported.displayModelCount, "3D model outlines (display only)", "個 3D 模型輪廓（僅供顯示）");
      setStatus(
        "Exported CAD DWG " + sig + " (" + (counts.length ? counts.join(", ") : "empty plan") +
          ") / 已匯出 CAD DWG " + sig + "（" + (countsZh.length ? countsZh.join("、") : "空白平面") + "）"
      );
    });
  }


  async function exportOfficialEvoAdminTrial() {
    if (!isSiteAdmin) {
      setStatus("Admin .evo trial export is only available to site administrators. / 管理員 .evo 試用匯出只供網站管理員使用。");
      return;
    }
    const suggested = (name.replace(/[^\w\-]+/g, "_") || "luxsim-project") + "-admin-trial.evo";
    const picked = await officialPickSaveDestination({
      suggestedName: suggested,
      types: [{ description: ".evo project", accept: { "application/octet-stream": [".evo"] } }],
    });
    if (picked.kind === "cancelled") return;
    await officialWait.run(OFFICIAL_WAIT_COPY.savingProjectFile, async () => {
      let response: Response;
      try {
        response = await fetch("/api/export/evo-admin-trial", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, scene: sceneWithView(scene) }),
        });
      } catch {
        setStatus(
          "Admin .evo trial export failed: the server could not be reached. / 管理員 .evo 試用匯出失敗：無法連接伺服器。"
        );
        return;
      }
      if (!response.ok) {
        let message =
          "Admin .evo trial export failed. / 管理員 .evo 試用匯出失敗。";
        try {
          const data = (await response.json()) as { error?: string };
          if (data?.error) message = data.error;
        } catch {
          // keep default
        }
        setStatus(message);
        return;
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
        setStatus(
          "Admin .evo trial export failed: the server did not return an .evo file. / 管理員 .evo 試用匯出失敗：伺服器沒有傳回 .evo 檔案。"
        );
        return;
      }
      const blob = new Blob([bytes], { type: "application/octet-stream" });
      const result = await officialSaveBlob(blob, {
        suggestedName: suggested,
        types: [{ description: ".evo project", accept: { "application/octet-stream": [".evo"] } }],
        destination: picked.destination,
      });
      if (result === "cancelled") return;
      let metaNote = "";
      const metaHeader = response.headers.get("X-LUXSIM-Evo-Admin-Trial");
      if (metaHeader) {
        try {
          const meta = JSON.parse(metaHeader) as {
            lengthM?: number;
            widthM?: number;
            gridNx?: number;
            gridNy?: number;
          };
          if (meta.lengthM && meta.widthM && meta.gridNx && meta.gridNy) {
            metaNote =
              " " +
              meta.lengthM.toFixed(2) +
              "×" +
              meta.widthM.toFixed(2) +
              " m, grid " +
              meta.gridNx +
              "×" +
              meta.gridNy;
          }
        } catch {
          // ignore
        }
      }
      setStatus(
        "Exported admin .evo trial" +
          metaNote +
          " (single rectangular room). Not yet opened for verification. / 已匯出管理員 .evo 試用" +
          metaNote +
          "（單一矩形房間）。尚未開啟核實。"
      );
    });
  }

  async function exportOfficial3dViewImage() {
    if (!mountScene3d || !scene3dActive) {
      setStatus("Open the 3D view first, then save the 3D view image. / 請先開啟 3D 視圖，再儲存 3D 視圖影像。");
      return;
    }
    const canvas = document.querySelector<HTMLCanvasElement>("[data-luxsim-3d-view] canvas");
    if (!canvas || canvas.width < 2 || canvas.height < 2) {
      setStatus("3D view is not ready to save. / 3D 視圖尚未準備好儲存。");
      return;
    }
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) {
      setStatus("Could not save the 3D view image. / 無法儲存 3D 視圖影像。");
      return;
    }
    const pngName = `${name.replace(/[^\w\-]+/g, "_") || "luxsim-project"}-3d-view.png`;
    const result = await officialSaveBlob(blob, {
      suggestedName: pngName,
      types: [{ description: "PNG image", accept: { "image/png": [".png"] } }],
    });
    if (result === "cancelled") return;
    setStatus("Saved 3D view image (PNG of the current 3D view; not ray tracing). / 已儲存 3D 視圖影像（目前 3D 視圖的 PNG；非光線追蹤）。");
  }

  async function exportOfficialIfc() {
    const ifcName = `${name.replace(/[^\w\-]+/g, "_") || "luxsim-project"}.ifc`;
    const picked = await officialPickSaveDestination({
      suggestedName: ifcName,
      types: [OFFICIAL_SAVE_TYPES.ifc],
    });
    if (picked.kind === "cancelled") return;
    await officialWait.run(OFFICIAL_WAIT_COPY.savingProjectFile, async () => {
      const exported = exportIfcText(sceneWithView(scene), name);
      const blob = new Blob([exported.text], { type: "application/x-step" });
      const result = await officialSaveBlob(blob, {
        suggestedName: ifcName,
        types: [OFFICIAL_SAVE_TYPES.ifc],
        destination: picked.destination,
      });
      if (result === "cancelled") return;
      const partsEn: string[] = [];
      const partsZh: string[] = [];
      if (exported.roomCount) {
        partsEn.push(`${exported.roomCount} spaces`);
        partsZh.push(`${exported.roomCount} 空間`);
      }
      if (exported.furnitureCount) {
        partsEn.push(`${exported.furnitureCount} furniture`);
        partsZh.push(`${exported.furnitureCount} 傢俬`);
      }
      if (exported.fixtureCount) {
        partsEn.push(`${exported.fixtureCount} fixtures`);
        partsZh.push(`${exported.fixtureCount} 燈具`);
      }
      const detailEn = partsEn.length ? partsEn.join(", ") : "empty";
      const detailZh = partsZh.length ? partsZh.join("、") : "空白";
      setStatus(`Exported IFC (${detailEn}) / 已匯出 IFC（${detailZh}）`);
    });
  }


  async function collectSourcesForOfficialExport(ids: string[]) {
    const libraryCache: Record<
      string,
      { origin?: string | null; libraryFamily?: string | null; libraryBeamDeg?: number | null }
    > = {};
    for (const row of library) {
      libraryCache[row.id] = {
        origin: row.origin,
        libraryFamily: row.libraryFamily,
        libraryBeamDeg: row.libraryBeamDeg,
      };
    }
    return collectOfficialExportSources({
      luminaireIds: ids,
      photoCache: photoCacheRef.current,
      sourceCache: sourceCacheRef.current,
      libraryCache,
      loadLuminaire: fetchLuminaireExport,
    });
  }

  const writeCalcDeps = useCallback((): WriteInstancesCalcDeps => {
    return {
      ensurePhotometry,
      getWatts: (luminaireId) => library.find((l) => l.id === luminaireId)?.watts,
      runSolver: runSolverClient,
    };
  }, [library, photoCache]);

  const luminaireNameMap = useCallback((): Record<string, string> => {
    const names: Record<string, string> = {};
    for (const l of library) names[l.id] = l.name;
    return names;
  }, [library]);

  useEffect(() => {
    for (const id of scene.fixtureLibraryIds) {
      if (!photoCache[id]) void ensurePhotometry(id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene.fixtureLibraryIds]);

  function sceneWithView(nextScene: ProjectSceneV2): ProjectSceneV2 {
    return {
      ...nextScene,
      ui: {
        ...nextScene.ui,
        camera3d: camera3dRef.current ?? nextScene.ui.camera3d ?? null,
      },
    };
  }

  latestRef.current = { name, scene, results };

  function snapshotNow() {
    const latest = latestRef.current;
    return {
      name: latest.name,
      scene: structuredClone(latest.scene),
      results: structuredClone(latest.results),
    };
  }

  function recordUndoFromLatest() {
    undoStackRef.current.push(snapshotNow());
    bumpUndoUi();
  }

  function applyEditorSnapshot(snap: {
    name: string;
    scene: ProjectSceneV2;
    results: ResultsV2;
  }) {
    latestRef.current = snap;
    setName(snap.name);
    setScene(snap.scene);
    setResults(snap.results);
  }

  function undoEdit() {
    if (readOnly) return;
    const next = undoStackRef.current.undo(snapshotNow());
    if (!next) return;
    coalesceRef.current = null;
    applyEditorSnapshot(next);
    bumpUndoUi();
    setStatus("Undid");
  }

  function redoEdit() {
    if (readOnly) return;
    const next = undoStackRef.current.redo(snapshotNow());
    if (!next) return;
    coalesceRef.current = null;
    applyEditorSnapshot(next);
    bumpUndoUi();
    setStatus("Redid");
  }

  function beginCoalesce(key: string) {
    if (coalesceRef.current === key) return;
    recordUndoFromLatest();
    coalesceRef.current = key;
  }

  function endCoalesce() {
    coalesceRef.current = null;
  }


  const [purgingUnused, setPurgingUnused] = useState(false);

  async function purgeUnusedPlanFiles() {
    if (readOnly || purgingUnused) return;
    setPurgingUnused(true);
    try {
      const saved = await save();
      if (!saved) {
        setStatus(
          "Save the project before purging unused plan files. / 請先儲存專案，再清除未使用的圖則檔案。"
        );
        return;
      }
      const keep = new Set<string>(collectReferencedAssetIds(latestRef.current.scene));
      for (const snap of undoStackRef.current.entries()) {
        for (const aid of collectReferencedAssetIds(snap.scene)) keep.add(aid);
      }
      const keepAssetIds = [...keep];
      const previewRes = await fetch(assetApiBase + "/assets/purge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dryRun: true, keepAssetIds }),
      });
      const preview = (await previewRes.json()) as {
        count?: number;
        fileNames?: string[];
        error?: string;
      };
      if (!previewRes.ok) {
        setStatus(preview.error || "Could not check unused plan files. / 無法檢查未使用的圖則檔案。");
        return;
      }
      const count = preview.count ?? 0;
      if (count === 0) {
        setStatus("No unused plan files to purge. / 沒有未使用的圖則檔案可清除。");
        return;
      }
      const names = (preview.fileNames ?? []).slice(0, 8).join(", ");
      const more = count > 8 ? " …" : "";
      const ok = window.confirm(
        tx(
          "Delete " +
            count +
            " unused plan file(s) permanently? " +
            names +
            more +
            " / 永久刪除 " +
            count +
            " 個未使用的圖則檔案？" +
            names +
            more
        )
      );
      if (!ok) return;
      const res = await fetch(assetApiBase + "/assets/purge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keepAssetIds }),
      });
      const data = (await res.json()) as { count?: number; removedIds?: string[]; error?: string };
      if (!res.ok) {
        setStatus(data.error || "Purge failed. / 清除失敗。");
        return;
      }
      const removed = new Set(data.removedIds ?? []);
      setAssets((rows) => rows.filter((row) => !removed.has(row.id)));
      setStatus(
        "Purged " + (data.count ?? removed.size) + " unused plan file(s). / 已清除 " + (data.count ?? removed.size) + " 個未使用的圖則檔案。"
      );
    } catch {
      setStatus("Purge failed. / 清除失敗。");
    } finally {
      setPurgingUnused(false);
    }
  }

  async function save(nextScene = scene, nextResults = results, nextName = name): Promise<boolean> {
    if (readOnly || holdServerPersist) return false;
    if (saveInFlight.current) {
      saveQueued.current = true;
      return false;
    }
    const flushedOverlaps = (await syncFlushRef.current?.()) ?? [];
    if (flushedOverlaps.length > 0) {
      setSyncConflictOpen(true);
      setStatus("Resolve overlapping edits before saving / 請先解決重疊的編輯再儲存");
      return false;
    }
    const latestAfterSync = latestRef.current;
    const toSave = sceneWithView(latestAfterSync.scene);
    const current = snapshotProject(latestAfterSync.name, toSave, latestAfterSync.results);
    const body = projectPatchDiff(current, lastSavedRef.current, toSave, latestAfterSync.results);
    if (!body) {
      await syncMarkSavedRef.current?.();
      return true;
    }

    saveInFlight.current = true;
    setSaving(true);
    setScene(toSave);
    let saved = false;
    try {
      await officialWait.run(OFFICIAL_WAIT_COPY.saving, async () => {
        const { ok, updatedAt } = await patchProjectMinimal(projectId, body);
        if (ok) {
          saved = true;
          lastSavedRef.current = current;
          reminderEpochRef.current = null;
          setSaveReminderOpen(false);
          setStatus("Saved");
          setVersionRefreshKey((n) => n + 1);
          await syncMarkSavedRef.current?.();
          if (updatedAt && cacheUserId) {
            void officialWriteCachedProjectOpen({
              userId: cacheUserId,
              projectId,
              name: nextName,
              updatedAt,
              scene: persistableScene(toSave),
              results: nextResults,
              assets: assets.map((asset) => ({
                id: asset.id,
                kind: asset.kind,
                fileName: asset.fileName,
                metaJson: asset.metaJson,
                createdAt: asset.createdAt ?? "",
              })),
            });
          }
        } else {
          setStatus("Save failed");
        }
      });
    } finally {
      saveInFlight.current = false;
      setSaving(false);
    }
    if (saveQueued.current) {
      saveQueued.current = false;
      const latest = latestRef.current;
      void save(latest.scene, latest.results, latest.name);
    }
    return saved;
  }

  useEffect(() => {
    if (readOnly || holdServerPersist) return;
    if (!accountLoaded) return;
    const toSave = sceneWithView(scene);
    const current = snapshotProject(name, toSave, results);
    const dirty = Boolean(projectPatchDiff(current, lastSavedRef.current, toSave, results));
    const epoch = startSaveReminderEpoch(dirty, reminderEpochRef.current, Date.now());
    reminderEpochRef.current = epoch;
    const due = saveReminderDue({
      dirty,
      intervalMs: autosaveMs,
      epochMs: epoch,
      nowMs: Date.now(),
    });
    if (!dirty || autosaveMs === 0) {
      setSaveReminderOpen(false);
      return;
    }
    if (due.due) {
      setSaveReminderOpen(true);
      return;
    }
    const timer = window.setTimeout(() => setSaveReminderOpen(true), due.remainingMs);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reminder interval on persistable data
  }, [name, scene, results, autosaveMs, accountLoaded, reminderGeneration, holdServerPersist]);

  function deferSaveReminder() {
    setSaveReminderOpen(false);
    reminderEpochRef.current = Date.now();
    setReminderGeneration((n) => n + 1);
  }

  function saveFromReminder() {
    const latest = latestRef.current;
    void save(latest.scene, latest.results, latest.name);
  }

  const sceneSync = useOfficialSceneSync({
    projectId,
    enabled: !readOnly && !holdServerPersist,
    getLatest: () => ({
      name: latestRef.current.name,
      scene: latestRef.current.scene,
      results: latestRef.current.results,
      assets: assets.map((asset) => ({
        id: asset.id,
        kind: asset.kind,
        fileName: asset.fileName,
        metaJson: asset.metaJson,
        createdAt: asset.createdAt ?? "",
      })),
    }),
    apply: (next) => {
      applyEditorSnapshot({ name: next.name, scene: next.scene, results: next.results });
      setAssets(next.assets);
      if (next.fromOthers) {
        undoStackRef.current.clear();
        bumpUndoUi();
        coalesceRef.current = null;
        setStatus("Updated from other editors / 已從其他編輯者更新");
      }
    },
  });
  syncFlushRef.current = sceneSync.flush;
  syncMarkSavedRef.current = sceneSync.markSaved;

  function restoreOfficialVersion(snapshot: OfficialVersionSnapshot) {
    if (readOnly || holdServerPersist) return;
    const local = latestRef.current.scene;
    const nextScene = officialApplyVersionSceneToEditor(local, snapshot.scene);
    applyEditorSnapshot({
      name: snapshot.name,
      scene: nextScene,
      results: snapshot.results,
    });
    undoStackRef.current.clear();
    bumpUndoUi();
    coalesceRef.current = null;
    setStatus(
      "Version loaded — Save to keep it / 已載入版本 — 請儲存以寫入專案檔"
    );
  }


  const persistableDirty = Boolean(
    projectPatchDiff(
      snapshotProject(name, sceneWithView(scene), results),
      lastSavedRef.current,
      sceneWithView(scene),
      results
    )
  );
  const shouldWarnLeave = shouldWarnBeforeLeaving({
    persistableDirty,
    readOnly,
    holdServerPersist,
    lastEditorLiveUnsaved: sceneSync.lastEditorLiveUnsaved,
  });
  const leaveGuard = useUnsavedLeaveGuard(shouldWarnLeave);

  async function saveFromLeave() {
    const latest = latestRef.current;
    const saved = await save(latest.scene, latest.results, latest.name);
    if (saved) leaveGuard.confirmLeave();
  }

  useEffect(() => {
    if (!activeRoom) return;
    setRoomHeightMm(String(Math.round(mToMm(activeRoom.heightM))));
  }, [activeRoom?.id, activeRoom?.heightM]);

  function patchScene(
    updater: (s: ProjectSceneV2) => ProjectSceneV2,
    opts?: { recordUndo?: boolean; coalesce?: string; viewOnlySafe?: boolean }
  ) {
    if (readOnly && !opts?.viewOnlySafe) return;
    if (opts?.recordUndo !== false) {
      if (opts?.coalesce) beginCoalesce(opts.coalesce);
      else if (coalesceRef.current !== "drag") {
        recordUndoFromLatest();
        coalesceRef.current = null;
      }
    }
    setScene((s) => updater(s));
  }

  function patchSceneUi(updater: (s: ProjectSceneV2) => ProjectSceneV2) {
    patchScene(updater, { recordUndo: false, viewOnlySafe: true });
  }


  function addStorey() {
    if (readOnly) return;
    const id = nid("storey");
    patchScene((s) => officialAppendStorey(s, { id }));
  }

  function copyStorey() {
    if (readOnly) return;
    endCoalesce();
    const result = officialCopyStorey(scene, {
      storeyId: nid("storey"),
      nextRoomId: () => nid("room"),
      nextInstanceId: () => nid("fix"),
      nextWindowId: () => nid("win"),
      nextDoorId: () => nid("door"),
      nextSkylightId: () => nid("skylight"),
    });
    setStatus(result.status);
    if (result.ok) {
      patchScene(() => result.scene);
    }
  }

  function applyStoreyMetrics(patch: { elevationM?: number; heightM?: number }) {
    if (readOnly) return;
    const storeyId = activeStorey?.id;
    if (!storeyId) return;
    patchScene((s) => applyOfficialStoreyMetrics(s, storeyId, patch));
  }

  /** UGR viewing mode / heading changes the room's stored UGR only; drop that room's stored UGR until the next Calculate. */
  function clearStaleRoomUgr(roomId: string) {
    setResults((r) => {
      const roomRes = r.byRoomId?.[roomId];
      if (!roomRes) return r;
      if (roomRes.summary.ugr == null && !roomRes.ugrObservers?.length) return r;
      const nextRoom = {
        ...roomRes,
        summary: { ...roomRes.summary, ugr: null },
        ugrObservers: undefined,
      };
      return { ...r, byRoomId: { ...r.byRoomId, [roomId]: nextRoom } };
    });
  }

  function officialRoomUgrViewKey(room: ProjectSceneV2["rooms"][number]): string {
    return officialUgrViewMode(room) === "heading"
      ? "heading:" + normalizeUgrViewHeadingDeg(room.calc.ugrViewHeadingDeg, 0)
      : "towardRoomCentre";
  }

  /** Room height changes the enclosure, so the room's results and its door-connected rooms' results go stale. */
  function clearResultsForRoomSettingChange(roomId: string, includeDoorConnected: boolean) {
    const ids = includeDoorConnected ? doorConnectedRoomIds([roomId], [scene]) : [roomId];
    if (ids.length) setResults((r) => clearResultsForRooms(r, ids));
  }

  function applyRoomHeightMm(raw: string) {
    if (readOnly) return;
    setRoomHeightMm(raw);
    const selectedId = activeRoom?.id ?? null;
    if (!selectedId) return;
    const updatedRoomId = applyOfficialRoomHeightMm(scene, raw, selectedId).updatedRoomId;
    patchScene((s) => applyOfficialRoomHeightMm(s, raw, selectedId).scene);
    if (updatedRoomId) clearResultsForRoomSettingChange(updatedRoomId, true);
  }

  function resolveNewRoomHeightM(): number {
    const storey = scene.storeys.find((st) => st.id === scene.ui.activeStoreyId);
    return resolveOfficialNewRoomHeightM(
      roomHeightMm,
      storey?.heightM ?? DEFAULT_NEW_ROOM_HEIGHT_M
    );
  }

  function refuseUncalibratedDrawRoom(): boolean {
    const blocked = officialDrawRoomBlockedReason(underlay);
    if (!blocked) return false;
    setStatus(blocked);
    return true;
  }

  function selectEditorTool(tool: ProjectSceneV2["ui"]["tool"]) {
    if (readOnly && tool !== "select") return;
    if ((tool === "drawRoom" || tool === "drawStoreyContour") && refuseUncalibratedDrawRoom()) return;
    if (booleanPick.active && tool !== "select") {
      setBooleanPick(EMPTY_OFFICIAL_TWO_ROOM_PICK);
    }
    if (distributePick.active && tool !== "select") {
      setDistributePick(EMPTY_ROOM_DISTRIBUTE_PICK);
    }
    if (filletPick.active && tool !== "select") {
      setFilletPick(EMPTY_ROOM_FILLET_PICK);
    }
    if (filletAllPick.active && tool !== "select") {
      setFilletAllPick(EMPTY_ROOM_FILLET_ALL_PICK);
    }
    if (tool !== "select") {
      lastEditorToolRef.current = tool;
      setLastEditorTool(tool);
    }
    patchSceneUi((s) => ({ ...s, ui: { ...s.ui, tool } }));
    if (tool === "addWindow") setStatus(ADD_WINDOW_HINT_STATUS);
    if (tool === "addDoor") setStatus(ADD_DOOR_HINT_STATUS);
    if (tool === "addSkylight") setStatus(ADD_SKYLIGHT_HINT_STATUS);
    if (tool === "addFurniture") setStatus(ADD_FURNITURE_HINT_STATUS);
    if (tool !== "placeDisplayModel") pendingDisplayModelRef.current = null;
    if (tool === "placeUgrObserver") {
      if (!scene.ui.activeRoomId) {
        setStatus(
          tx("Select a room before placing a UGR observer. / 請先選取房間再放置 UGR 觀測點。")
        );
      } else {
        setStatus(
          tx(
            "Click inside the room on the Top plan to place a UGR observer. Esc cancels. / 在俯視圖房間內點一下放置 UGR 觀測點。Esc 取消。"
          )
        );
      }
    }
    if (tool === "drawTaskArea") {
      if (!scene.ui.activeRoomId) {
        setStatus(TASK_AREA_REFUSE_NO_ROOM_STATUS);
      } else {
        setStatus(
          "Click corners on the Top plan to draw a task area. Close on the start. Esc cancels. / 在俯視圖點選角點畫作業區。閉合起點。Esc 取消。"
        );
      }
    }
    if (tool === "drawOutdoorArea") {
      if (!scene.ui.activeStoreyId) {
        setStatus(OUTDOOR_AREA_REFUSE_NO_STOREY_STATUS);
      } else {
        setStatus(
          "Click corners on the Top plan to draw an outdoor area. Close on the start. Esc cancels. / 在俯視圖點選角點畫室外區域。閉合起點。Esc 取消。"
        );
      }
    }
    if (tool === "placeObtrusiveObserver") {
      if (!scene.ui.activeStoreyId) {
        setStatus("Select a storey first. / 請先選取樓層。");
      } else {
        setStatus(OBTRUSIVE_DRAW_HINT_STATUS);
      }
    }
    if (tool === "placeLightingSensor") {
      setStatus(LIGHTING_SENSOR_DRAW_HINT_STATUS);
      setCalcPropsOpen("sensors");
    }
    if (tool === "drawSportsArea") {
      if (!scene.ui.activeStoreyId) {
        setStatus("Select a storey first. / 請先選取樓層。");
      } else {
        setStatus(SPORTS_AREA_DRAW_HINT_STATUS);
      }
      setCalcPropsOpen("sports");
    }
    if (tool === "drawRoad") {
      if (!scene.ui.activeStoreyId) {
        setStatus(ROAD_REFUSE_NO_STOREY_STATUS);
      } else {
        setStatus(ROAD_DRAW_HINT_STATUS);
      }
    }
    if (tool === "drawEscapeRoute") {
      if (!scene.ui.activeRoomId) {
        setStatus(ESCAPE_ROUTE_REFUSE_NO_ROOM_STATUS);
      } else {
        setStatus(ESCAPE_ROUTE_DRAW_HINT_STATUS);
      }
    }
    if (tool === "drawAntiPanicArea") {
      if (!scene.ui.activeRoomId) {
        setStatus(ANTI_PANIC_REFUSE_NO_ROOM_STATUS);
      } else {
        setStatus(ANTI_PANIC_DRAW_HINT_STATUS);
      }
    }
    if (tool === "drawCalcSurface") {
      if (!scene.ui.activeRoomId) {
        setStatus(CALC_SURFACE_REFUSE_NO_ROOM_STATUS);
      } else {
        const room = scene.rooms.find((r) => r.id === scene.ui.activeRoomId);
        if (room) {
          setCalcSurfaceHeightMm(String(Math.round(mToMm(room.workplaneHeightM))));
        }
        setStatus(
          "Click corners on the Top plan to draw a calculation surface. Close on the start. Esc cancels. / 在俯視圖點選角點畫計算面。閉合起點。Esc 取消。"
        );
      }
    }
    if (tool === "drawVerticalCalcSurface") {
      if (!scene.ui.activeRoomId) {
        setStatus(VERTICAL_CALC_SURFACE_REFUSE_NO_ROOM_STATUS);
      } else {
        const room = scene.rooms.find((r) => r.id === scene.ui.activeRoomId);
        if (room) {
          setVerticalCalcBottomMm("0");
          setVerticalCalcTopMm(String(Math.round(mToMm(room.heightM))));
        }
        setStatus(
          "Click an open plan line or polyline for a vertical calculation surface. Enter or double-click finishes. Esc cancels. / 點選開放平面線或折線畫垂直計算面。Enter 或雙擊完成。Esc 取消。"
        );
      }
    }
    if (tool === "drawTiltedCalcSurface") {
      if (!scene.ui.activeRoomId) {
        setStatus(TILTED_CALC_SURFACE_REFUSE_NO_ROOM_STATUS);
      } else {
        const room = scene.rooms.find((r) => r.id === scene.ui.activeRoomId);
        if (room) {
          setTiltedCalcHeightMm(String(Math.round(mToMm(room.workplaneHeightM))));
        }
        setStatus(
          "Click corners on the Top plan to draw a tilted calculation surface. Close on the start. Esc cancels. / 在俯視圖點選角點畫傾斜計算面。閉合起點。Esc 取消。"
        );
      }
    }
  }

  function repeatLastEditorTool() {
    if (readOnly) return;
    const last = lastEditorToolRef.current;
    if (!last) {
      setStatus(
        tx(
          "No drawing or placement tool has been used yet. / 尚未使用過繪圖或放置工具。"
        )
      );
      return;
    }
    selectEditorTool(last);
  }
  repeatLastToolRef.current = repeatLastEditorTool;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (readOnly || isTypingField(e.target)) return;
      if (!shortcutBindingMatches(e, editorShortcutsRef.current.repeatLastTool)) return;
      const target = e.target as HTMLElement | null;
      const tag = target && typeof target.tagName === "string" ? target.tagName : "";
      if (tag === "BUTTON" || tag === "A" || tag === "SUMMARY") return;
      if (scene.ui.tool !== "select" || !lastEditorToolRef.current) return;
      if (pendingDiscard != null) return;
      if (typeof document !== "undefined" && document.querySelector('[role="dialog"], [aria-modal="true"]')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      repeatLastToolRef.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [readOnly, scene.ui.tool, pendingDiscard]);


  function windowPlaceDims() {
    return {
      widthM: parseLengthToM(windowWidthMm) ?? OFFICIAL_DEFAULT_WINDOW_WIDTH_M,
      heightM: parseLengthToM(windowHeightMm) ?? OFFICIAL_DEFAULT_WINDOW_HEIGHT_M,
      sillHeightM: parseLengthToM(windowSillMm) ?? OFFICIAL_DEFAULT_WINDOW_SILL_M,
    };
  }

  function addWindowAtPoint(point: { x: number; y: number }, maxDistanceM: number) {
    if (readOnly) return;
    const dims = windowPlaceDims();
    const windowId = nid("win");
    const addedWindow = officialAddWindowAt(scene, {
      id: windowId,
      storeyId: scene.ui.activeStoreyId,
      point,
      maxDistanceM,
      preferHostId: scene.ui.activeRoomId,
      ...dims,
    });
    patchScene((s) => {
      const result = officialAddWindowAt(s, {
        id: windowId,
        storeyId: s.ui.activeStoreyId,
        point,
        maxDistanceM,
        preferHostId: s.ui.activeRoomId,
        ...dims,
      });
      setStatus(result.status);
      if (result.ok) {
        setSelectedWindowId(result.window.id);
        setSelectedDoorId(null);
        setSelectedSkylightId(null);
        setSelectedId(null);
        return result.scene;
      }
      return s;
    });
    if (addedWindow.ok && addedWindow.window.hostKind === "room") {
      clearDaylightResultsForOpeningRooms([addedWindow.window.hostId], addedWindow.scene);
    }
  }

  function updateSelectedWindow(
    patch: Partial<{
      widthM: number;
      heightM: number;
      sillHeightM: number;
      offsetM: number;
      visibleLightTransmittance: number;
      overhangDepthM: number;
      finDepthM: number;
    }>
  ) {
    if (readOnly || !selectedWindowId) return;
    const windowBefore = officialWindowsOf(scene).find((w) => w.id === selectedWindowId) ?? null;
    const windowPreview = officialUpdateWindow(scene, selectedWindowId, patch);
    patchScene((s) => {
      const result = officialUpdateWindow(s, selectedWindowId, patch);
      if (!result.ok) {
        setStatus(result.status);
        return s;
      }
      return result.scene;
    });
    if (
      windowBefore &&
      windowPreview.ok &&
      windowBefore.hostKind === "room" &&
      !sameStoredOpening(windowBefore, windowPreview.window)
    ) {
      clearDaylightResultsForOpeningRooms([windowBefore.hostId], windowPreview.scene);
    }
  }

  function moveWindowOffset(windowId: string, offsetM: number, opts?: { discrete?: boolean }) {
    if (readOnly) return;
    const windowMoved = officialWindowsOf(scene).find((w) => w.id === windowId) ?? null;
    const windowMovePreview = (() => {
      if (!windowMoved) return null;
      const polygon = officialWindowHostPolygon(scene, windowMoved);
      if (!polygon) return null;
      const edge = officialWindowEdge(polygon, windowMoved.wallIndex);
      if (!edge) return null;
      return officialUpdateWindow(scene, windowId, {
        offsetM: officialClampWindowOffsetM(offsetM, windowMoved.widthM, edge.lengthM),
      });
    })();
    const clearWindowMove = () => {
      if (
        windowMoved &&
        windowMovePreview?.ok &&
        windowMoved.hostKind === "room" &&
        !sameStoredOpening(windowMoved, windowMovePreview.window)
      ) {
        clearDaylightResultsForOpeningRooms([windowMoved.hostId], windowMovePreview.scene);
      }
    };
    const apply = (s: ProjectSceneV2) => {
      const current = officialWindowsOf(s).find((w) => w.id === windowId);
      if (!current) return s;
      const polygon = officialWindowHostPolygon(s, current);
      if (!polygon) return s;
      const edge = officialWindowEdge(polygon, current.wallIndex);
      if (!edge) return s;
      const clamped = officialClampWindowOffsetM(offsetM, current.widthM, edge.lengthM);
      const result = officialUpdateWindow(s, windowId, { offsetM: clamped });
      if (!result.ok) {
        if (opts?.discrete) setStatus(result.status);
        return s;
      }
      return result.scene;
    };
    if (opts?.discrete) {
      endCoalesce();
      patchScene(apply);
      clearWindowMove();
      return;
    }
    if (coalesceRef.current !== "drag") {
      beginCoalesce("drag");
      const end = () => {
        if (coalesceRef.current === "drag") coalesceRef.current = null;
        window.removeEventListener("mouseup", end);
      };
      window.addEventListener("mouseup", end);
    }
    patchScene(apply);
    clearWindowMove();
  }

  function deleteWindowById(windowId: string) {
    if (readOnly) return;
    endCoalesce();
    const windowRemoved = officialWindowsOf(scene).find((w) => w.id === windowId) ?? null;
    const windowDeleted = officialDeleteWindow(scene, windowId).ok;
    patchScene((s) => {
      const result = officialDeleteWindow(s, windowId);
      setStatus(result.status);
      return result.ok ? result.scene : s;
    });
    setSelectedWindowId((id) => (id === windowId ? null : id));
    if (windowRemoved && windowDeleted && windowRemoved.hostKind === "room") {
      clearDaylightResultsForOpeningRooms([windowRemoved.hostId]);
    }
  }

  function doorPlaceDims() {
    return {
      widthM: parseLengthToM(doorWidthMm) ?? OFFICIAL_DEFAULT_DOOR_WIDTH_M,
      heightM: parseLengthToM(doorHeightMm) ?? OFFICIAL_DEFAULT_DOOR_HEIGHT_M,
      sillHeightM: parseLengthToM(doorThresholdMm) ?? OFFICIAL_DEFAULT_DOOR_THRESHOLD_M,
    };
  }

  function addDoorAtPoint(point: { x: number; y: number }, maxDistanceM: number) {
    if (readOnly) return;
    const dims = doorPlaceDims();
    const doorId = nid("door");
    const addedDoor = officialAddDoorAt(scene, {
      id: doorId,
      storeyId: scene.ui.activeStoreyId,
      point,
      maxDistanceM,
      preferHostId: scene.ui.activeRoomId,
      ...dims,
    });
    patchScene((s) => {
      const result = officialAddDoorAt(s, {
        id: doorId,
        storeyId: s.ui.activeStoreyId,
        point,
        maxDistanceM,
        preferHostId: s.ui.activeRoomId,
        ...dims,
      });
      setStatus(result.status);
      if (result.ok) {
        setSelectedDoorId(result.door.id);
        setSelectedWindowId(null);
        setSelectedSkylightId(null);
        setSelectedId(null);
        return result.scene;
      }
      return s;
    });
    if (addedDoor.ok) {
      const coupled = roomsCoupledByDoor(addedDoor.scene, addedDoor.door.id, addedDoor.door.storeyId);
      if (coupled.length) clearResultsForDoorRooms(coupled, addedDoor.scene);
    }
  }

  function updateSelectedDoor(
    patch: Partial<{ widthM: number; heightM: number; sillHeightM: number; offsetM: number }>
  ) {
    if (readOnly || !selectedDoorId) return;
    const doorBefore = officialDoorsOf(scene).find((d) => d.id === selectedDoorId) ?? null;
    const doorPreview = officialUpdateDoor(scene, selectedDoorId, patch);
    patchScene((s) => {
      const result = officialUpdateDoor(s, selectedDoorId, patch);
      if (!result.ok) {
        setStatus(result.status);
        return s;
      }
      return result.scene;
    });
    if (doorBefore && doorPreview.ok && !sameStoredOpening(doorBefore, doorPreview.door)) {
      clearResultsForDoorRooms(
        [
          ...roomsCoupledByDoor(scene, doorBefore.id, doorBefore.storeyId),
          ...roomsCoupledByDoor(doorPreview.scene, doorBefore.id, doorBefore.storeyId),
        ],
        doorPreview.scene
      );
    }
  }

  function moveDoorOffset(doorId: string, offsetM: number, opts?: { discrete?: boolean }) {
    if (readOnly) return;
    const doorMoved = officialDoorsOf(scene).find((d) => d.id === doorId) ?? null;
    const doorMovePreview = (() => {
      if (!doorMoved) return null;
      const polygon = officialWindowHostPolygon(scene, doorMoved);
      if (!polygon) return null;
      const edge = officialWindowEdge(polygon, doorMoved.wallIndex);
      if (!edge) return null;
      return officialUpdateDoor(scene, doorId, {
        offsetM: officialClampWindowOffsetM(offsetM, doorMoved.widthM, edge.lengthM),
      });
    })();
    const clearDoorMove = () => {
      if (doorMoved && doorMovePreview?.ok && !sameStoredOpening(doorMoved, doorMovePreview.door)) {
        clearResultsForDoorRooms(
          [
            ...roomsCoupledByDoor(scene, doorMoved.id, doorMoved.storeyId),
            ...roomsCoupledByDoor(doorMovePreview.scene, doorMoved.id, doorMoved.storeyId),
          ],
          doorMovePreview.scene
        );
      }
    };
    const apply = (s: ProjectSceneV2) => {
      const current = officialDoorsOf(s).find((d) => d.id === doorId);
      if (!current) return s;
      const polygon = officialWindowHostPolygon(s, current);
      if (!polygon) return s;
      const edge = officialWindowEdge(polygon, current.wallIndex);
      if (!edge) return s;
      const clamped = officialClampWindowOffsetM(offsetM, current.widthM, edge.lengthM);
      const result = officialUpdateDoor(s, doorId, { offsetM: clamped });
      if (!result.ok) {
        if (opts?.discrete) setStatus(result.status);
        return s;
      }
      return result.scene;
    };
    if (opts?.discrete) {
      endCoalesce();
      patchScene(apply);
      clearDoorMove();
      return;
    }
    if (coalesceRef.current !== "drag") {
      beginCoalesce("drag");
      const end = () => {
        if (coalesceRef.current === "drag") coalesceRef.current = null;
        window.removeEventListener("mouseup", end);
      };
      window.addEventListener("mouseup", end);
    }
    patchScene(apply);
    clearDoorMove();
  }

  function deleteDoorById(doorId: string) {
    if (readOnly) return;
    endCoalesce();
    const doorRemoved = officialDoorsOf(scene).find((d) => d.id === doorId) ?? null;
    const doorDeleted = officialDeleteDoor(scene, doorId).ok;
    const doorCoupledBefore = doorRemoved ? roomsCoupledByDoor(scene, doorRemoved.id, doorRemoved.storeyId) : [];
    patchScene((s) => {
      const result = officialDeleteDoor(s, doorId);
      setStatus(result.status);
      return result.ok ? result.scene : s;
    });
    setSelectedDoorId((id) => (id === doorId ? null : id));
    if (doorRemoved && doorDeleted && doorCoupledBefore.length) clearResultsForDoorRooms(doorCoupledBefore);
  }

  function skylightPlaceDims() {
    return {
      widthM: parseLengthToM(skylightWidthMm) ?? OFFICIAL_DEFAULT_SKYLIGHT_WIDTH_M,
      depthM: parseLengthToM(skylightDepthMm) ?? OFFICIAL_DEFAULT_SKYLIGHT_DEPTH_M,
    };
  }

  function addSkylightAtPoint(point: { x: number; y: number }) {
    if (readOnly) return;
    const dims = skylightPlaceDims();
    const skylightId = nid("skylight");
    const addedSkylight = officialAddSkylightAt(scene, {
      id: skylightId,
      storeyId: scene.ui.activeStoreyId,
      point,
      preferRoomId: scene.ui.activeRoomId,
      ...dims,
    });
    patchScene((s) => {
      const result = officialAddSkylightAt(s, {
        id: skylightId,
        storeyId: s.ui.activeStoreyId,
        point,
        preferRoomId: s.ui.activeRoomId,
        ...dims,
      });
      setStatus(result.status);
      if (result.ok) {
        setSelectedSkylightId(result.skylight.id);
        setSelectedWindowId(null);
        setSelectedDoorId(null);
        setSelectedFurnitureId(null);
        setSelectedId(null);
        return result.scene;
      }
      return s;
    });
    if (addedSkylight.ok) clearDaylightResultsForOpeningRooms([addedSkylight.skylight.roomId], addedSkylight.scene);
  }

  function updateSelectedSkylight(
    patch: Partial<{
      widthM: number;
      depthM: number;
      center: { x: number; y: number };
      visibleLightTransmittance: number;
      revealDepthM: number;
    }>
  ) {
    if (readOnly || !selectedSkylightId) return;
    const skylightBefore = officialSkylightsOf(scene).find((k) => k.id === selectedSkylightId) ?? null;
    const skylightPreview = officialUpdateSkylight(scene, selectedSkylightId, patch);
    patchScene((s) => {
      const result = officialUpdateSkylight(s, selectedSkylightId, patch);
      if (!result.ok) {
        setStatus(result.status);
        return s;
      }
      return result.scene;
    });
    if (
      skylightBefore &&
      skylightPreview.ok &&
      !sameStoredOpening(skylightBefore, skylightPreview.skylight)
    ) {
      clearDaylightResultsForOpeningRooms([skylightBefore.roomId], skylightPreview.scene);
    }
  }

  function moveSkylightCenter(
    skylightId: string,
    center: { x: number; y: number },
    opts?: { discrete?: boolean }
  ) {
    if (readOnly) return;
    const skylightMoved = officialSkylightsOf(scene).find((k) => k.id === skylightId) ?? null;
    const skylightMovePreview = officialUpdateSkylight(scene, skylightId, { center });
    const clearSkylightMove = () => {
      if (skylightMoved && skylightMovePreview.ok && !sameStoredOpening(skylightMoved, skylightMovePreview.skylight)) {
        clearDaylightResultsForOpeningRooms([skylightMoved.roomId], skylightMovePreview.scene);
      }
    };
    const apply = (s: ProjectSceneV2) => {
      const result = officialUpdateSkylight(s, skylightId, { center });
      if (!result.ok) {
        if (opts?.discrete) setStatus(result.status);
        return s;
      }
      return result.scene;
    };
    if (opts?.discrete) {
      endCoalesce();
      patchScene(apply);
      clearSkylightMove();
      return;
    }
    if (coalesceRef.current !== "drag") {
      beginCoalesce("drag");
      const end = () => {
        if (coalesceRef.current === "drag") coalesceRef.current = null;
        window.removeEventListener("mouseup", end);
      };
      window.addEventListener("mouseup", end);
    }
    patchScene(apply);
    clearSkylightMove();
  }

  function deleteSkylightById(skylightId: string) {
    if (readOnly) return;
    endCoalesce();
    const skylightRemoved = officialSkylightsOf(scene).find((k) => k.id === skylightId) ?? null;
    const skylightDeleted = officialDeleteSkylight(scene, skylightId).deleted;
    patchScene((s) => {
      const result = officialDeleteSkylight(s, skylightId);
      setStatus(result.status);
      return result.deleted ? result.scene : s;
    });
    setSelectedSkylightId((id) => (id === skylightId ? null : id));
    if (skylightRemoved && skylightDeleted) clearDaylightResultsForOpeningRooms([skylightRemoved.roomId]);
  }

  function furniturePlaceDims() {
    const kind = officialFurnitureKindOf(furnitureKind);
    const defaults = OFFICIAL_FURNITURE_KIND_DEFAULTS[kind];
    return {
      kind,
      widthM: parseLengthToM(furnitureWidthMm) ?? defaults.widthM,
      depthM: parseLengthToM(furnitureDepthMm) ?? defaults.depthM,
      heightM: parseLengthToM(furnitureHeightMm) ?? defaults.heightM,
    };
  }

  /**
   * Rooms joined to the seed rooms, directly or through a chain, by official doors that couple rooms.
   * Door exchange carries electric light and daylight IRC across those doors.
   */
  function doorConnectedRoomIds(rooms: (string | null | undefined)[], scenes: ProjectSceneV2[]) {
    const seeds = rooms.filter((id): id is string => Boolean(id));
    if (!seeds.length) return [];
    const out = new Set(seeds);
    const adjacency = new Map<string, string[]>();
    for (const sc of scenes) {
      const storeys = new Set(sc.rooms.filter((r) => out.has(r.id) || seeds.includes(r.id)).map((r) => r.storeyId));
      for (const r of sc.rooms) if (seeds.includes(r.id)) storeys.add(r.storeyId);
      for (const sid of storeys) {
        for (const c of findOfficialDoorRoomCouplings(sc, sid)) {
          adjacency.set(c.roomIdA, [...(adjacency.get(c.roomIdA) ?? []), c.roomIdB]);
          adjacency.set(c.roomIdB, [...(adjacency.get(c.roomIdB) ?? []), c.roomIdA]);
        }
      }
    }
    const queue = [...seeds];
    while (queue.length) {
      const id = queue.pop()!;
      for (const n of adjacency.get(id) ?? []) {
        if (!out.has(n)) {
          out.add(n);
          queue.push(n);
        }
      }
    }
    return [...out];
  }

  /** Windows and skylights feed daylight only: clear daylight and combined results of the host room and its door-connected rooms. */
  function clearDaylightResultsForOpeningRooms(roomIds: (string | null | undefined)[], after?: ProjectSceneV2) {
    const ids = doorConnectedRoomIds(roomIds, after ? [scene, after] : [scene]);
    if (!ids.length) return;
    setResults((r) => {
      const next: ResultsV2 = { ...r };
      if (r.daylightByRoomId) {
        const d = { ...r.daylightByRoomId };
        for (const id of ids) delete d[id];
        if (Object.keys(d).length) next.daylightByRoomId = d;
        else delete next.daylightByRoomId;
      }
      if (r.combinedByRoomId) {
        const c = { ...r.combinedByRoomId };
        for (const id of ids) delete c[id];
        if (Object.keys(c).length) next.combinedByRoomId = c;
        else delete next.combinedByRoomId;
      }
      return next;
    });
  }

  /** Project daylight settings feed every room: drop all stored daylight and combined results. Electric byRoomId stays. */
  function clearAllStoredDaylightAndCombinedResults() {
    setResults((r) => {
      if (!r.daylightByRoomId && !r.combinedByRoomId) return r;
      const next: ResultsV2 = { ...r };
      delete next.daylightByRoomId;
      delete next.combinedByRoomId;
      return next;
    });
  }

  /** Patch project daylight settings; clear stored daylight/combined only when the normalized settings actually change. */
  function applyOfficialDaylightPatch(patch: Partial<ReturnType<typeof officialDaylightOf>>) {
    const before = officialDaylightOf(scene);
    const after = officialNormalizeDaylightSettings({ ...before, ...patch });
    const changed = JSON.stringify(before) !== JSON.stringify(after);
    patchScene((s) => ({
      ...s,
      daylight: {
        ...officialDaylightOf(s),
        ...patch,
      },
    }));
    if (changed) clearAllStoredDaylightAndCombinedResults();
  }

  /** Doors couple rooms for electric light and daylight IRC: clear every room result of the coupled rooms, before and after the change. */
  function clearResultsForDoorRooms(roomIds: (string | null | undefined)[], after?: ProjectSceneV2) {
    const ids = doorConnectedRoomIds(roomIds, after ? [scene, after] : [scene]);
    if (ids.length) setResults((r) => clearResultsForRooms(r, ids));
  }

  /** Rooms a door couples (empty when the door opens to the outside or to no neighbouring room). */
  function roomsCoupledByDoor(sc: ProjectSceneV2, doorId: string, storeyId: string) {
    return findOfficialDoorRoomCouplings(sc, storeyId)
      .filter((c) => c.doorId === doorId)
      .flatMap((c) => [c.roomIdA, c.roomIdB]);
  }

  function sameStoredOpening(a: unknown, b: unknown) {
    return JSON.stringify(a) === JSON.stringify(b);
  }

  /** Furniture blocks light and reflects it, so its room results and the storey's emergency results go stale. */
  function clearResultsForFurnitureChange(roomIds: (string | null | undefined)[], storeyIds: (string | null | undefined)[]) {
    const rooms = [...new Set(roomIds.filter((id): id is string => Boolean(id)))];
    const storeys = [...new Set(storeyIds.filter((id): id is string => Boolean(id)))];
    if (!rooms.length && !storeys.length) return;
    setResults((r) => {
      let next = rooms.length ? clearResultsForRooms(r, rooms) : r;
      if (storeys.length) {
        next = clearEscapeRouteResultsForStoreys(next, storeys);
        next = clearAntiPanicAreaResultsForStoreys(next, storeys);
      }
      return next;
    });
  }

  function addFurnitureAtPoint(point: { x: number; y: number }) {
    if (readOnly) return;
    const dims = furniturePlaceDims();
    const furnitureId = nid("furniture");
    const added = officialAddFurnitureAt(scene, {
      id: furnitureId,
      storeyId: scene.ui.activeStoreyId,
      point,
      preferRoomId: scene.ui.activeRoomId,
      ...dims,
    });
    patchScene((s) => {
      const result = officialAddFurnitureAt(s, {
        id: furnitureId,
        storeyId: s.ui.activeStoreyId,
        point,
        preferRoomId: s.ui.activeRoomId,
        ...dims,
      });
      setStatus(result.status);
      if (result.ok) {
        setSelectedFurnitureId(result.furniture.id);
        setSelectedSkylightId(null);
        setSelectedWindowId(null);
        setSelectedDoorId(null);
        setSelectedId(null);
        return result.scene;
      }
      return s;
    });
    if (added.ok) clearResultsForFurnitureChange([added.furniture.roomId], [added.furniture.storeyId]);
  }

  function updateSelectedFurniture(
    patch: Partial<{
      name: string;
      kind: "box" | "table" | "chair" | "cabinet";
      widthM: number;
      depthM: number;
      heightM: number;
      center: { x: number; y: number };
      rotationDeg: number;
      reflectance: number;
    }>
  ) {
    if (readOnly || !selectedFurnitureId) return;
    const before = officialFurnitureOf(scene).find((f) => f.id === selectedFurnitureId) ?? null;
    const preview = officialUpdateFurniture(scene, selectedFurnitureId, patch);
    let changedCalc = false;
    if (before && preview.ok) {
      const a = before;
      const b = preview.furniture;
      changedCalc =
        a.kind !== b.kind ||
        a.widthM !== b.widthM ||
        a.depthM !== b.depthM ||
        a.heightM !== b.heightM ||
        a.rotationDeg !== b.rotationDeg ||
        a.reflectance !== b.reflectance ||
        a.center.x !== b.center.x ||
        a.center.y !== b.center.y;
    }
    patchScene((s) => {
      const result = officialUpdateFurniture(s, selectedFurnitureId, patch);
      if (!result.ok) {
        setStatus(result.status);
        return s;
      }
      return result.scene;
    });
    if (before && changedCalc) clearResultsForFurnitureChange([before.roomId], [before.storeyId]);
  }

  function moveFurnitureCenter(
    furnitureId: string,
    center: { x: number; y: number },
    opts?: { discrete?: boolean }
  ) {
    if (readOnly) return;
    const moved = officialFurnitureOf(scene).find((f) => f.id === furnitureId) ?? null;
    const preview = officialUpdateFurniture(scene, furnitureId, { center });
    const movedActually =
      !!moved &&
      preview.ok &&
      (Math.abs(moved.center.x - preview.furniture.center.x) > 1e-9 ||
        Math.abs(moved.center.y - preview.furniture.center.y) > 1e-9);
    const clearMoved = () => {
      if (!moved || !movedActually || !preview.ok) return;
      clearResultsForFurnitureChange(
        [moved.roomId, preview.furniture.roomId],
        [moved.storeyId, preview.furniture.storeyId]
      );
    };
    const apply = (s: ProjectSceneV2) => {
      const result = officialUpdateFurniture(s, furnitureId, { center });
      if (!result.ok) {
        if (opts?.discrete) setStatus(result.status);
        return s;
      }
      return result.scene;
    };
    if (opts?.discrete) {
      endCoalesce();
      patchScene(apply);
      clearMoved();
      return;
    }
    if (coalesceRef.current !== "drag") {
      beginCoalesce("drag");
      const end = () => {
        if (coalesceRef.current === "drag") coalesceRef.current = null;
        window.removeEventListener("mouseup", end);
      };
      window.addEventListener("mouseup", end);
    }
    patchScene(apply);
    clearMoved();
  }

  async function onDisplayModelFileChosen(file: File | null) {
    if (readOnly || !file) return;
    const format = officialDisplayModelFormatOf(file.name);
    if (!format) {
      setStatus(
        "Choose an OBJ, STL, glTF, GLB, DAE, FBX, ASE, PLY, or 3MF file. Other 3D formats are not imported. / 請選擇 OBJ、STL、glTF、GLB、DAE、FBX、ASE、PLY 或 3MF 檔案。不會匯入其他 3D 格式。"
      );
      return;
    }
    let mesh: OfficialDisplayModelMesh;
    let triangleCount: number;
    let unit: OfficialDisplayModelUnit;
    let upAxis: "y" | "z" = "y";
    if (format === "obj") {
      let text = "";
      try {
        text = await file.text();
      } catch {
        setStatus("The OBJ file could not be read. / 無法讀取 OBJ 檔案。");
        return;
      }
      const parsed = parseOfficialObjMesh(text);
      if (!parsed.ok) {
        setStatus(parsed.status);
        return;
      }
      mesh = parsed.mesh;
      triangleCount = parsed.triangleCount;
      unit = guessOfficialDisplayModelUnit(parsed.mesh);
    } else {
      let buffer: ArrayBuffer;
      try {
        buffer = await file.arrayBuffer();
      } catch {
        setStatus("The 3D model file could not be read. / 無法讀取 3D 模型檔案。");
        return;
      }
      const parsed = await parseOfficialDisplayModelFile(format, buffer);
      if (!parsed.ok) {
        setStatus(parsed.status);
        return;
      }
      mesh = parsed.mesh;
      triangleCount = parsed.triangleCount;
      unit = parsed.unit ?? guessOfficialDisplayModelUnit(parsed.mesh);
      upAxis = parsed.upAxis;
    }
    pendingDisplayModelRef.current = {
      fileName: file.name,
      mesh,
      unit,
      upAxis,
    };
    selectEditorTool("placeDisplayModel");
    setStatus(
      `${file.name}: ${triangleCount} triangles. ${PLACE_DISPLAY_MODEL_HINT_STATUS}`
    );
  }

  function placeDisplayModelAtPoint(point: { x: number; y: number }) {
    if (readOnly) return;
    const pending = pendingDisplayModelRef.current;
    if (!pending) {
      setStatus("Choose a 3D model file first. / 請先選擇 3D 模型檔案。");
      selectEditorTool("select");
      return;
    }
    const id = nid("model3d");
    patchScene((s) => {
      const result = officialPlaceDisplayModelAt(s, {
        id,
        storeyId: s.ui.activeStoreyId,
        point,
        preferRoomId: s.ui.activeRoomId,
        fileName: pending.fileName,
        mesh: pending.mesh,
        upAxis: pending.upAxis,
        unit: pending.unit,
      });
      setStatus(result.status);
      if (!result.ok) return s;
      setSelectedDisplayModelId(result.model.id);
      setSelectedFurnitureId(null);
      setSelectedSkylightId(null);
      setSelectedWindowId(null);
      setSelectedDoorId(null);
      setSelectedId(null);
      return result.scene;
    });
  }

  function updateSelectedDisplayModel(patch: OfficialDisplayModelPatch) {
    if (readOnly || !selectedDisplayModelId) return;
    const id = selectedDisplayModelId;
    endCoalesce();
    patchScene((s) => {
      const result = officialUpdateDisplayModel(s, id, patch);
      if (!result.ok) {
        setStatus(result.status);
        return s;
      }
      return result.scene;
    });
  }

  function moveDisplayModelCenter(
    modelId: string,
    center: { x: number; y: number },
    opts?: { discrete?: boolean }
  ) {
    if (readOnly) return;
    const apply = (s: ProjectSceneV2) => {
      const result = officialUpdateDisplayModel(s, modelId, { center });
      if (!result.ok) {
        if (opts?.discrete) setStatus(result.status);
        return s;
      }
      return result.scene;
    };
    if (opts?.discrete) {
      endCoalesce();
      patchScene(apply);
      return;
    }
    if (coalesceRef.current !== "drag") {
      beginCoalesce("drag");
      const end = () => {
        if (coalesceRef.current === "drag") coalesceRef.current = null;
        window.removeEventListener("mouseup", end);
      };
      window.addEventListener("mouseup", end);
    }
    patchScene(apply);
  }

  function deleteDisplayModelById(modelId: string) {
    if (readOnly) return;
    endCoalesce();
    patchScene((s) => {
      const result = officialDeleteDisplayModel(s, modelId);
      setStatus(result.status);
      return result.deleted ? result.scene : s;
    });
    setSelectedDisplayModelId((id) => (id === modelId ? null : id));
  }

  function deleteFurnitureById(furnitureId: string) {
    if (readOnly) return;
    endCoalesce();
    const removed = officialFurnitureOf(scene).find((f) => f.id === furnitureId) ?? null;
    const deleted = officialDeleteFurniture(scene, furnitureId).deleted;
    patchScene((s) => {
      const result = officialDeleteFurniture(s, furnitureId);
      setStatus(result.status);
      return result.deleted ? result.scene : s;
    });
    setSelectedFurnitureId((id) => (id === furnitureId ? null : id));
    if (removed && deleted) clearResultsForFurnitureChange([removed.roomId], [removed.storeyId]);
  }



  function drawRoomPolygon(points: Vec2[]) {
    if (refuseUncalibratedDrawRoom()) return;
    const valid = officialValidateSimplePolygon(points);
    if (!valid.ok) {
      setStatus(
        valid.reason === "self-crossing"
          ? "Room refused: the outline would cross itself."
          : valid.reason === "area"
            ? "Room refused: the area would be below 0.01 m²."
            : "Need at least 3 unique corners to close a room"
      );
      return;
    }
    const id = nid("room");
    const heightM = resolveNewRoomHeightM();
    const preview = officialAppendDrawnRoom(scene, { id, polygon: points, heightM });
    setStatus(preview.status);
    if (!preview.created) return;
    patchScene((s) => officialAppendDrawnRoom(s, { id, polygon: points, heightM }).scene);
  }

  function drawTaskAreaPolygon(points: Vec2[]) {
    if (readOnly) return;
    const roomId = scene.ui.activeRoomId;
    if (!roomId) {
      setStatus(TASK_AREA_REFUSE_NO_ROOM_STATUS);
      return;
    }
    const id = nid("task");
    const preview = officialAddTaskArea(scene, { id, roomId, polygon: points });
    setStatus(preview.status);
    if (!preview.ok) return;
    patchScene((s) => {
      const result = officialAddTaskArea(s, { id, roomId, polygon: points });
      return result.ok ? result.scene : s;
    });
    setSelectedTaskAreaId(id);
    setSelectedWindowId(null);
    setSelectedDoorId(null);
    setSelectedSkylightId(null);
  }

  function renameSelectedTaskArea(name: string) {
    if (readOnly || !selectedTaskAreaId) return;
    const preview = officialRenameTaskArea(scene, selectedTaskAreaId, name);
    if (!preview.ok) {
      setStatus(preview.status);
      return;
    }
    patchScene(
      (s) => {
        const result = officialRenameTaskArea(s, selectedTaskAreaId, name);
        return result.ok ? result.scene : s;
      },
      { coalesce: "task-area-name" }
    );
  }

  /** Remove one calculation object's stored results (after delete or a geometry/setting edit), leaving other objects' results in place. */
  function dropDeletedObjectResults<T>(
    map: Record<string, T[]> | undefined,
    ownerId: string,
    matches: (item: T) => boolean
  ): Record<string, T[]> | undefined {
    const list = map?.[ownerId];
    if (!map || !list || !list.some(matches)) return map;
    const kept = list.filter((item) => !matches(item));
    const next = { ...map };
    if (kept.length) next[ownerId] = kept;
    else delete next[ownerId];
    return next;
  }

  function clearResultsForDeletedObject(
    kind:
      | "taskArea"
      | "outdoorArea"
      | "road"
      | "escapeRoute"
      | "antiPanicArea"
      | "obtrusiveObserver"
      | "sportsArea"
      | "calcSurface"
      | "verticalCalcSurface"
      | "tiltedCalcSurface",
    objectId: string,
    ownerId: string
  ) {
    setResults((r) => {
      const next: ResultsV2 = { ...r };
      const put = <K extends keyof ResultsV2>(key: K, value: ResultsV2[K] | undefined) => {
        if (value && Object.keys(value as object).length) next[key] = value as ResultsV2[K];
        else delete next[key];
      };
      if (kind === "taskArea") put("taskAreasByRoomId", dropDeletedObjectResults(r.taskAreasByRoomId, ownerId, (t) => t.taskAreaId === objectId || t.id === objectId));
      else if (kind === "outdoorArea") put("outdoorAreasByStoreyId", dropDeletedObjectResults(r.outdoorAreasByStoreyId, ownerId, (t) => t.outdoorAreaId === objectId || t.id === objectId));
      else if (kind === "road") put("roadsByStoreyId", dropDeletedObjectResults(r.roadsByStoreyId, ownerId, (t) => t.roadId === objectId || t.id === objectId));
      else if (kind === "escapeRoute") put("escapeRoutesByStoreyId", dropDeletedObjectResults(r.escapeRoutesByStoreyId, ownerId, (t) => t.escapeRouteId === objectId || t.id === objectId));
      else if (kind === "antiPanicArea") put("antiPanicAreasByStoreyId", dropDeletedObjectResults(r.antiPanicAreasByStoreyId, ownerId, (t) => t.antiPanicAreaId === objectId || t.id === objectId));
      else if (kind === "obtrusiveObserver") put("obtrusiveObserversByStoreyId", dropDeletedObjectResults(r.obtrusiveObserversByStoreyId, ownerId, (t) => t.observerId === objectId || t.id === objectId));
      else if (kind === "sportsArea") put("sportsAreasByStoreyId", dropDeletedObjectResults(r.sportsAreasByStoreyId, ownerId, (t) => t.sportsAreaId === objectId || t.id === objectId));
      else if (kind === "calcSurface") put("calcSurfacesByRoomId", dropDeletedObjectResults(r.calcSurfacesByRoomId, ownerId, (t) => t.calcSurfaceId === objectId || t.id === objectId));
      else if (kind === "verticalCalcSurface") put("verticalCalcSurfacesByRoomId", dropDeletedObjectResults(r.verticalCalcSurfacesByRoomId, ownerId, (t) => t.verticalCalcSurfaceId === objectId || t.id === objectId));
      else if (kind === "tiltedCalcSurface") put("tiltedCalcSurfacesByRoomId", dropDeletedObjectResults(r.tiltedCalcSurfacesByRoomId, ownerId, (t) => t.tiltedCalcSurfaceId === objectId || t.id === objectId));
      return next;
    });
  }

  function deleteTaskAreaById(taskAreaId: string) {
    if (readOnly) return;
    const preview = officialDeleteTaskArea(scene, taskAreaId);
    setStatus(preview.status);
    if (!preview.ok) return;
    patchScene((s) => {
      const result = officialDeleteTaskArea(s, taskAreaId);
      return result.ok ? result.scene : s;
    });
    if (selectedTaskAreaId === taskAreaId) setSelectedTaskAreaId(null);
    const deletedTaskArea = officialTaskAreasOf(scene).find((t) => t.id === taskAreaId);
    if (deletedTaskArea) clearResultsForDeletedObject("taskArea", taskAreaId, deletedTaskArea.roomId);
  }

  
  function drawOutdoorAreaPolygon(points: Vec2[]) {
    if (readOnly) return;
    const storeyId = scene.ui.activeStoreyId;
    if (!storeyId) {
      setStatus(OUTDOOR_AREA_REFUSE_NO_STOREY_STATUS);
      return;
    }
    const id = nid("outdoor");
    const preview = officialAddOutdoorArea(scene, { id, storeyId, polygon: points });
    setStatus(preview.status);
    if (!preview.ok) return;
    patchScene((s) => {
      const result = officialAddOutdoorArea(s, { id, storeyId, polygon: points });
      return result.ok ? result.scene : s;
    });
    setSelectedOutdoorAreaId(id);
    setSelectedTaskAreaId(null);
    setSelectedWindowId(null);
    setSelectedDoorId(null);
    setSelectedSkylightId(null);
  }

  function renameSelectedOutdoorArea(name: string) {
    if (readOnly || !selectedOutdoorAreaId) return;
    const preview = officialRenameOutdoorArea(scene, selectedOutdoorAreaId, name);
    if (!preview.ok) {
      setStatus(preview.status);
      return;
    }
    patchScene(
      (s) => {
        const result = officialRenameOutdoorArea(s, selectedOutdoorAreaId, name);
        return result.ok ? result.scene : s;
      },
      { coalesce: "outdoor-area-name" }
    );
  }

  function updateSelectedOutdoorArea(
    patch: { heightM?: number; gridSpacingM?: number; maintenanceFactor?: number }
  ) {
    if (readOnly || !selectedOutdoorArea) return;
    const id = selectedOutdoorArea.id;
    const storeyId = selectedOutdoorArea.storeyId;
    const preview = officialUpdateOutdoorArea(scene, id, patch);
    setStatus(preview.status);
    if (!preview.ok) return;
    patchScene((s) => {
      const result = officialUpdateOutdoorArea(s, id, patch);
      return result.ok ? result.scene : s;
    });
    if (
      patch.heightM != null ||
      patch.gridSpacingM != null ||
      patch.maintenanceFactor != null
    ) {
      setResults((r) => clearOutdoorResultsForStoreys(r, [storeyId]));
    }
  }

  function deleteOutdoorAreaById(outdoorAreaId: string) {
    if (readOnly) return;
    const preview = officialDeleteOutdoorArea(scene, outdoorAreaId);
    setStatus(preview.status);
    if (!preview.ok) return;
    patchScene((s) => {
      const result = officialDeleteOutdoorArea(s, outdoorAreaId);
      return result.ok ? result.scene : s;
    });
    if (selectedOutdoorAreaId === outdoorAreaId) setSelectedOutdoorAreaId(null);
    const deletedOutdoorArea = officialOutdoorAreasOf(scene).find((a) => a.id === outdoorAreaId);
    if (deletedOutdoorArea) clearResultsForDeletedObject("outdoorArea", outdoorAreaId, deletedOutdoorArea.storeyId);
  }

  function drawRoadCentreLine(start: Vec2, end: Vec2) {
    if (readOnly) return;
    const storeyId = scene.ui.activeStoreyId;
    if (!storeyId) {
      setStatus(ROAD_REFUSE_NO_STOREY_STATUS);
      return;
    }
    const parsed = Number(roadWidthMm);
    const widthM = Number.isFinite(parsed) ? mmToM(parsed) : ROAD_DEFAULT_WIDTH_M;
    const id = nid("road");
    const preview = officialAddRoad(scene, {
      id,
      storeyId,
      centreStart: start,
      centreEnd: end,
      widthM,
      laneCount: ROAD_DEFAULT_LANE_COUNT,
    });
    setStatus(preview.status);
    if (!preview.ok) return;
    patchScene((s) => {
      const result = officialAddRoad(s, {
        id,
        storeyId,
        centreStart: start,
        centreEnd: end,
        widthM,
        laneCount: ROAD_DEFAULT_LANE_COUNT,
      });
      return result.ok ? result.scene : s;
    });
    setSelectedRoadId(id);
    setSelectedOutdoorAreaId(null);
    setSelectedTaskAreaId(null);
    setSelectedWindowId(null);
    setSelectedDoorId(null);
    setSelectedSkylightId(null);
  }

  function renameSelectedRoad(name: string) {
    if (readOnly || !selectedRoadId) return;
    const preview = officialRenameRoad(scene, selectedRoadId, name);
    if (!preview.ok) {
      setStatus(preview.status);
      return;
    }
    patchScene(
      (s) => {
        const result = officialRenameRoad(s, selectedRoadId, name);
        return result.ok ? result.scene : s;
      },
      { coalesce: "road-name" }
    );
  }

  function setSelectedRoadWidthFromMm(raw: string) {
    setRoadWidthMm(raw);
    if (readOnly || !selectedRoadId) return;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    const widthM = mmToM(parsed);
    const storeyId = selectedRoad?.storeyId;
    const preview = officialSetRoadWidth(scene, selectedRoadId, widthM);
    if (!preview.ok) {
      setStatus(preview.status);
      return;
    }
    patchScene(
      (s) => {
        const result = officialSetRoadWidth(s, selectedRoadId, widthM);
        return result.ok ? result.scene : s;
      },
      { coalesce: "road-width" }
    );
    if (storeyId) setResults((r) => clearRoadResultsForStoreys(r, [storeyId]));
  }

  function updateSelectedRoad(
    patch: {
      heightM?: number;
      gridSpacingM?: number;
      maintenanceFactor?: number;
      q0ReducedLuminance?: number;
      laneCount?: number;
    }
  ) {
    if (readOnly || !selectedRoad) return;
    const id = selectedRoad.id;
    const storeyId = selectedRoad.storeyId;
    const preview = officialUpdateRoad(scene, id, patch);
    setStatus(preview.status);
    if (!preview.ok) return;
    patchScene((s) => {
      const result = officialUpdateRoad(s, id, patch);
      return result.ok ? result.scene : s;
    });
    if (
      patch.heightM != null ||
      patch.gridSpacingM != null ||
      patch.maintenanceFactor != null ||
      patch.q0ReducedLuminance != null ||
      patch.laneCount != null
    ) {
      setResults((r) => clearRoadResultsForStoreys(r, [storeyId]));
    }
  }

  function deleteRoadById(roadId: string) {
    if (readOnly) return;
    const preview = officialDeleteRoad(scene, roadId);
    setStatus(preview.status);
    if (!preview.ok) return;
    patchScene((s) => {
      const result = officialDeleteRoad(s, roadId);
      return result.ok ? result.scene : s;
    });
    if (selectedRoadId === roadId) setSelectedRoadId(null);
    const deletedRoad = officialRoadsOf(scene).find((a) => a.id === roadId);
    if (deletedRoad) clearResultsForDeletedObject("road", roadId, deletedRoad.storeyId);
  }


  function drawEscapeRoutePolyline(points: Vec2[]) {
    if (readOnly) return;
    const roomId = scene.ui.activeRoomId;
    if (!roomId) {
      setStatus(ESCAPE_ROUTE_REFUSE_NO_ROOM_STATUS);
      return;
    }
    const parsed = Number(escapeRouteWidthMm);
    const widthM = Number.isFinite(parsed) ? mmToM(parsed) : ESCAPE_ROUTE_DEFAULT_WIDTH_M;
    const id = nid("escape");
    const preview = officialAddEscapeRoute(scene, { id, roomId, centreLine: points, widthM });
    setStatus(preview.status);
    if (!preview.ok) return;
    patchScene((s) => {
      const result = officialAddEscapeRoute(s, { id, roomId, centreLine: points, widthM });
      return result.ok ? result.scene : s;
    });
    setSelectedEscapeRouteId(id);
    setSelectedRoadId(null);
    setSelectedOutdoorAreaId(null);
    setSelectedTaskAreaId(null);
  }

  function renameSelectedEscapeRoute(name: string) {
    if (readOnly || !selectedEscapeRouteId) return;
    const preview = officialRenameEscapeRoute(scene, selectedEscapeRouteId, name);
    if (!preview.ok) {
      setStatus(preview.status);
      return;
    }
    patchScene(
      (s) => {
        const result = officialRenameEscapeRoute(s, selectedEscapeRouteId, name);
        return result.ok ? result.scene : s;
      },
      { coalesce: "escape-route-name" }
    );
  }

  function setSelectedEscapeRouteWidthFromMm(raw: string) {
    setEscapeRouteWidthMm(raw);
    if (readOnly || !selectedEscapeRouteId) return;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    const widthM = mmToM(parsed);
    const storeyId = selectedEscapeRoute?.storeyId;
    const preview = officialSetEscapeRouteWidth(scene, selectedEscapeRouteId, widthM);
    if (!preview.ok) {
      setStatus(preview.status);
      return;
    }
    patchScene(
      (s) => {
        const result = officialSetEscapeRouteWidth(s, selectedEscapeRouteId, widthM);
        return result.ok ? result.scene : s;
      },
      { coalesce: "escape-route-width" }
    );
    if (storeyId) setResults((r) => clearEscapeRouteResultsForStoreys(r, [storeyId]));
  }

  function deleteEscapeRouteById(routeId: string) {
    if (readOnly) return;
    const preview = officialDeleteEscapeRoute(scene, routeId);
    setStatus(preview.status);
    if (!preview.ok) return;
    patchScene((s) => {
      const result = officialDeleteEscapeRoute(s, routeId);
      return result.ok ? result.scene : s;
    });
    if (selectedEscapeRouteId === routeId) setSelectedEscapeRouteId(null);
    const deletedRoute = officialEscapeRoutesOf(scene).find((a) => a.id === routeId);
    if (deletedRoute) clearResultsForDeletedObject("escapeRoute", routeId, deletedRoute.storeyId);
  }

  function emergencyPlacementLuminaire(): { id: string; name: string } | null {
    const chosen = emergencyPlacementLuminaireId
      ? projectFixtures.find((l) => l.id === emergencyPlacementLuminaireId)
      : null;
    if (chosen) return { id: chosen.id, name: chosen.name };
    const sel = selectedId ? scene.instances.find((i) => i.instanceId === selectedId) : null;
    const fromSel = sel ? projectFixtures.find((l) => l.id === sel.luminaireId) : null;
    const pick = fromSel ?? projectFixtures[0] ?? null;
    return pick ? { id: pick.id, name: pick.name } : null;
  }

  function placeEmergencyFixtures(target: "route" | "antiPanic") {
    if (readOnly) return;
    const latest = latestRef.current;
    const route =
      target === "route" && selectedEscapeRouteId
        ? officialEscapeRoutesOf(latest.scene).find((r) => r.id === selectedEscapeRouteId) ?? null
        : null;
    const area =
      target === "antiPanic" && selectedAntiPanicAreaId
        ? officialAntiPanicAreasOf(latest.scene).find((a) => a.id === selectedAntiPanicAreaId) ?? null
        : null;
    const owner = route ?? area;
    if (!owner) {
      setStatus(
        "Select an escape route or anti-panic area first. / 請先選取逃生路線或防恐慌區域。"
      );
      return;
    }
    const room = latest.scene.rooms.find((r) => r.id === owner.roomId);
    if (!room) {
      setStatus("The room of this emergency object is missing. / 此緊急物件所在房間不存在。");
      return;
    }
    const lum = emergencyPlacementLuminaire();
    if (!lum) {
      setStatus(
        "Add a luminaire to the project fixture list before placing emergency fixtures. / 請先將燈具加入專案燈具清單，再放置緊急燈具。"
      );
      return;
    }
    const spacing = officialClampEmergencyPlacementSpacingM(emergencyPlacementSpacingM);
    const points = route
      ? officialEmergencyPointsAlongEscapeRoute(route, spacing)
      : area
        ? officialEmergencyGridInAntiPanicArea(area, spacing)
        : [];
    if (!points.length) {
      setStatus("No emergency fixture positions found. / 找不到緊急燈具位置。");
      return;
    }
    const mountZ = Math.max(0.1, room.heightM - 0.1);
    requestFixtureWrite([room.id], () => {
      void (async () => {
        try {
          const cur = latestRef.current;
          const out = await writeFixtureInstances(
            {
              scene: cur.scene,
              results: cur.results,
              drafts: points.map((p) => ({
                luminaireId: lum.id,
                storeyId: owner.storeyId,
                roomId: room.id,
                name: lum.name,
                position: { x: p.x, y: p.y, z: mountZ },
                rotationDeg: 0,
              })),
              options: { runCalc: false, calcScope: "room" },
            },
            writeCalcDeps()
          );
          const ids = new Set(out.instanceIds);
          const nextScene: ProjectSceneV2 = {
            ...out.scene,
            instances: out.scene.instances.map((i) =>
              ids.has(i.instanceId) ? { ...i, emergencyMode: "emergency" as const } : i
            ),
          };
          recordUndoFromLatest();
          setScene(nextScene);
          setResults(out.results);
          setStatus(
            "Placed " +
              out.instanceIds.length +
              " emergency-only fixture(s) of " +
              lum.name +
              " at " +
              spacing.toFixed(2) +
              " m spacing in " +
              owner.name +
              ". Planning aid — run Calc to check emergency results. / 已在 " +
              owner.name +
              " 以 " +
              spacing.toFixed(2) +
              " m 間距放置 " +
              out.instanceIds.length +
              " 盞「只作緊急」燈具（" +
              lum.name +
              "）。僅規劃輔助 — 請執行計算檢查緊急結果。"
          );
        } catch (e) {
          setStatus(e instanceof Error ? e.message : "Emergency placement failed");
        }
      })();
    });
  }

  function drawAntiPanicAreaPolygon(points: Vec2[]) {
    if (readOnly) return;
    const roomId = scene.ui.activeRoomId;
    if (!roomId) {
      setStatus(ANTI_PANIC_REFUSE_NO_ROOM_STATUS);
      return;
    }
    const id = nid("antipanic");
    const preview = officialAddAntiPanicArea(scene, { id, roomId, polygon: points });
    setStatus(preview.status);
    if (!preview.ok) return;
    patchScene((s) => {
      const result = officialAddAntiPanicArea(s, { id, roomId, polygon: points });
      return result.ok ? result.scene : s;
    });
    setSelectedAntiPanicAreaId(id);
    setSelectedEscapeRouteId(null);
    setSelectedTaskAreaId(null);
    setSelectedOutdoorAreaId(null);
    setSelectedWindowId(null);
    setSelectedDoorId(null);
    setSelectedSkylightId(null);
  }

  function renameSelectedAntiPanicArea(name: string) {
    if (readOnly || !selectedAntiPanicAreaId) return;
    const preview = officialRenameAntiPanicArea(scene, selectedAntiPanicAreaId, name);
    if (!preview.ok) {
      setStatus(preview.status);
      return;
    }
    patchScene(
      (s) => {
        const result = officialRenameAntiPanicArea(s, selectedAntiPanicAreaId, name);
        return result.ok ? result.scene : s;
      },
      { coalesce: "anti-panic-area-name" }
    );
  }

  function updateSelectedAntiPanicArea(patch: { gridSpacingM?: number }) {
    if (readOnly || !selectedAntiPanicArea) return;
    const id = selectedAntiPanicArea.id;
    const storeyId = selectedAntiPanicArea.storeyId;
    const preview = officialUpdateAntiPanicArea(scene, id, patch);
    setStatus(preview.status);
    if (!preview.ok) return;
    patchScene((s) => {
      const result = officialUpdateAntiPanicArea(s, id, patch);
      return result.ok ? result.scene : s;
    });
    if (patch.gridSpacingM != null) {
      setResults((r) => clearAntiPanicAreaResultsForStoreys(r, [storeyId]));
    }
  }

  function deleteAntiPanicAreaById(areaId: string) {
    if (readOnly) return;
    const preview = officialDeleteAntiPanicArea(scene, areaId);
    setStatus(preview.status);
    if (!preview.deleted) return;
    patchScene((s) => officialDeleteAntiPanicArea(s, areaId).scene);
    if (selectedAntiPanicAreaId === areaId) setSelectedAntiPanicAreaId(null);
    const deletedAntiPanic = officialAntiPanicAreasOf(scene).find((a) => a.id === areaId);
    if (deletedAntiPanic) clearResultsForDeletedObject("antiPanicArea", areaId, deletedAntiPanic.storeyId);
  }


  /** Escape-route and anti-panic results use emergency-marked fixtures and their flux factor. */
  function clearEmergencyResultsForStorey(storeyId: string | null | undefined) {
    if (!storeyId) return;
    setResults((r) => {
      let next = clearEscapeRouteResultsForStoreys(r, [storeyId]);
      next = clearAntiPanicAreaResultsForStoreys(next, [storeyId]);
      return next;
    });
  }

  /** Normal room / outdoor / road / sports / obtrusive results exclude emergency-only fixtures. */
  function clearNormalResultsForFixtureMembershipChange(
    storeyId: string | null | undefined,
    roomId: string | null | undefined
  ) {
    if (!storeyId && !roomId) return;
    const roomIds = roomId ? doorConnectedRoomIds([roomId], [scene]) : [];
    setResults((r) => {
      let next = roomIds.length ? clearResultsForRooms(r, roomIds) : r;
      if (storeyId) {
        next = clearOutdoorResultsForStoreys(next, [storeyId]);
        next = clearRoadResultsForStoreys(next, [storeyId]);
        next = clearSportsResultsForStoreys(next, [storeyId]);
        next = clearObtrusiveObserverResultsForStoreys(next, [storeyId]);
      }
      return next;
    });
  }

  function setSelectedFixtureEmergencyMode(mode: "normal" | "emergency" | "both") {
    if (readOnly || !selectedId) return;
    const current = latestRef.current.scene.instances.find((i) => i.instanceId === selectedId);
    if (!current) return;
    const beforeMode = officialFixtureEmergencyMode(current);
    if (beforeMode === mode) return;
    const beforeEmergency = officialFixtureContributesToEmergency(current);
    const afterEmergency = mode === "emergency" || mode === "both";
    const beforeNormal = officialFixtureContributesToNormal(current);
    const afterNormal = mode !== "emergency";
    patchScene((s) => ({
      ...s,
      instances: s.instances.map((i) => {
        if (i.instanceId !== selectedId) return i;
        if (mode === "normal") {
          const { emergencyMode: _drop, ...rest } = i;
          return rest;
        }
        return { ...i, emergencyMode: mode };
      }),
    }));
    if (beforeEmergency !== afterEmergency) clearEmergencyResultsForStorey(current.storeyId);
    if (beforeNormal !== afterNormal) {
      clearNormalResultsForFixtureMembershipChange(current.storeyId, current.roomId);
    }
  }

  function setSelectedFixtureEmergencyFluxFactor(raw: string) {
    if (readOnly || !selectedId) return;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    const factor = officialClampEmergencyFluxFactor(parsed);
    const current = latestRef.current.scene.instances.find((i) => i.instanceId === selectedId);
    if (!current) return;
    const beforeFactor = officialFixtureEmergencyFluxFactor(current);
    if (Math.abs(beforeFactor - factor) < 1e-12) return;
    patchScene(
      (s) => ({
        ...s,
        instances: s.instances.map((i) => {
          if (i.instanceId !== selectedId) return i;
          if (Math.abs(factor - 1) < 1e-12) {
            const { emergencyFluxFactor: _drop, ...rest } = i;
            return rest;
          }
          return { ...i, emergencyFluxFactor: factor };
        }),
      }),
      { coalesce: "emergency-flux" }
    );
    if (officialFixtureContributesToEmergency(current)) {
      clearEmergencyResultsForStorey(current.storeyId);
    }
  }

function drawCalcSurfacePolygon(points: Vec2[]) {
    if (readOnly) return;
    const roomId = scene.ui.activeRoomId;
    if (!roomId) {
      setStatus(CALC_SURFACE_REFUSE_NO_ROOM_STATUS);
      return;
    }
    const heightM = parseLengthToM(calcSurfaceHeightMm);
    if (heightM == null) {
      setStatus(CALC_SURFACE_REFUSE_HEIGHT_STATUS);
      return;
    }
    const id = nid("csurf");
    const preview = officialAddCalcSurface(scene, {
      id,
      roomId,
      polygon: points,
      heightM,
    });
    setStatus(preview.status);
    if (!preview.ok) return;
    patchScene((s) => {
      const result = officialAddCalcSurface(s, {
        id,
        roomId,
        polygon: points,
        heightM,
      });
      return result.ok ? result.scene : s;
    });
    setSelectedCalcSurfaceId(id);
    setSelectedTaskAreaId(null);
    setSelectedWindowId(null);
    setSelectedDoorId(null);
    setSelectedSkylightId(null);
  }

  function setSelectedFixtureAimTiltDeg(raw: string) {
    if (readOnly || !selectedId) return;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return;
    const tilt = officialClampAimTiltDeg(parsed);
    const current = latestRef.current.scene.instances.find((i) => i.instanceId === selectedId);
    if (!current) return;
    const beforeTilt = officialFixtureAimTiltDeg(current);
    if (Math.abs(beforeTilt - tilt) < 1e-9) return;
    patchScene(
      (s) => ({
        ...s,
        instances: s.instances.map((i) =>
          i.instanceId === selectedId
            ? { ...i, aimTiltDeg: tilt === 0 ? undefined : tilt }
            : i
        ),
      }),
      { coalesce: "fixture-aim-tilt" }
    );
    if (officialFixtureContributesToNormal(current)) {
      clearNormalResultsForFixtureMembershipChange(current.storeyId, current.roomId);
    }
    if (officialFixtureContributesToEmergency(current)) {
      clearEmergencyResultsForStorey(current.storeyId);
    }
  }

  function placeObtrusiveObserverAt(point: { x: number; y: number }) {
    if (readOnly) return;
    const storeyId = scene.ui.activeStoreyId;
    if (!storeyId) {
      setStatus("Select a storey first. / 請先選取樓層。");
      return;
    }
    const id = nid("obtrusive");
    const heightM = Math.max(0, Number(obtrusiveHeightMm) / 1000);
    const preview = officialAddObtrusiveObserver(scene, {
      id,
      storeyId,
      position: point,
      heightM: Number.isFinite(heightM) ? heightM : 1.5,
    });
    setStatus(preview.status);
    if (!preview.ok) return;
    patchScene((s) => {
      const result = officialAddObtrusiveObserver(s, {
        id,
        storeyId,
        position: point,
        heightM: Number.isFinite(heightM) ? heightM : 1.5,
      });
      return result.ok ? result.scene : s;
    });
    setSelectedObtrusiveObserverId(id);
    selectEditorTool("select");
  }

  function deleteObtrusiveObserverById(observerId: string) {
    if (readOnly) return;
    const preview = officialDeleteObtrusiveObserver(scene, observerId);
    setStatus(preview.status);
    if (!preview.deleted) return;
    patchScene((s) => officialDeleteObtrusiveObserver(s, observerId).scene);
    if (selectedObtrusiveObserverId === observerId) setSelectedObtrusiveObserverId(null);
    const deletedObserver = officialObtrusiveObserversOf(scene).find((a) => a.id === observerId);
    if (deletedObserver) clearResultsForDeletedObject("obtrusiveObserver", observerId, deletedObserver.storeyId);
  }

  /** Drag a placed lighting sensor on Top. It must stay inside its own room. Planning only: no stored results depend on it. */
  function moveLightingSensorTo(sensorId: string, point: { x: number; y: number }) {
    if (readOnly) return;
    const preview = officialMoveLightingSensor(scene, sensorId, point);
    if (preview.status) setStatus(preview.status);
    if (!preview.ok) return;
    if (preview.scene === scene) return;
    patchScene((s) => {
      const result = officialMoveLightingSensor(s, sensorId, point);
      return result.ok ? result.scene : s;
    });
    setSelectedLightingSensorId(sensorId);
  }

  /** Drag a placed obtrusive observer on Top. Its stored Ev is for the old position, so drop that storey's obtrusive results. */
  function moveObtrusiveObserverTo(observerId: string, point: { x: number; y: number }) {
    if (readOnly) return;
    const before = officialObtrusiveObserversOf(scene).find((o) => o.id === observerId) ?? null;
    if (!before) return;
    const preview = officialMoveObtrusiveObserver(scene, observerId, point);
    setStatus(preview.status);
    if (!preview.ok) return;
    const moved =
      Math.abs(before.position.x - point.x) > 1e-9 || Math.abs(before.position.y - point.y) > 1e-9;
    if (!moved) return;
    patchScene((s) => {
      const result = officialMoveObtrusiveObserver(s, observerId, point);
      return result.ok ? result.scene : s;
    });
    setSelectedObtrusiveObserverId(observerId);
    setResults((r) => clearObtrusiveObserverResultsForStoreys(r, [before.storeyId]));
  }

  function updateSelectedObtrusiveObserver(
    patch: { name?: string; heightM?: number; facingDeg?: number },
    coalesce?: string
  ) {
    if (readOnly || !selectedObtrusiveObserver) return;
    const id = selectedObtrusiveObserver.id;
    const storeyId = selectedObtrusiveObserver.storeyId;
    const preview = officialUpdateObtrusiveObserver(scene, id, patch);
    setStatus(preview.status);
    if (!preview.ok) return;
    patchScene((s) => {
      const result = officialUpdateObtrusiveObserver(s, id, patch);
      return result.ok ? result.scene : s;
    }, coalesce ? { coalesce } : undefined);
    if (patch.heightM != null || patch.facingDeg != null) {
      setResults((r) => clearObtrusiveObserverResultsForStoreys(r, [storeyId]));
    }
  }

  function addLightingScene() {
    if (readOnly) return;
    const id = nid("lightscene");
    const preview = officialAddLightingScene(scene, { id });
    setStatus(preview.status);
    patchScene((s) => officialAddLightingScene(s, { id }).scene);
    setSelectedLightingSceneId(id);
    setCalcPropsOpen("lightingScenes");
  }

  function renameSelectedLightingScene(name: string) {
    if (readOnly || !selectedLightingScene) return;
    const preview = officialRenameLightingScene(scene, selectedLightingScene.id, name);
    if (!preview.ok) {
      setStatus(preview.status);
      return;
    }
    patchScene(
      (s) => officialRenameLightingScene(s, selectedLightingScene.id, name).scene,
      { coalesce: "lighting-scene-name" }
    );
  }

  /** Active scene dims scale room / outdoor / road / sports intensity; emergency paths do not use the dim map. */
  function clearResultsForActiveSceneDimChange(
    roomIds: (string | null | undefined)[],
    storeyIds: (string | null | undefined)[]
  ) {
    const rooms = [...new Set(roomIds.filter((id): id is string => Boolean(id)))];
    const storeys = [...new Set(storeyIds.filter((id): id is string => Boolean(id)))];
    const connected = rooms.length ? doorConnectedRoomIds(rooms, [scene]) : [];
    if (!connected.length && !storeys.length) return;
    setResults((r) => {
      let next = connected.length ? clearResultsForRooms(r, connected) : r;
      if (storeys.length) {
        next = clearOutdoorResultsForStoreys(next, storeys);
        next = clearRoadResultsForStoreys(next, storeys);
        next = clearSportsResultsForStoreys(next, storeys);
      }
      return next;
    });
  }

  function sceneDimMapEqual(
    a: Record<string, number> | null | undefined,
    b: Record<string, number> | null | undefined
  ) {
    const norm = (m: Record<string, number> | null | undefined) => {
      const out: Record<string, number> = {};
      if (!m) return out;
      for (const [k, v] of Object.entries(m)) {
        const d = officialClampSceneDim(v);
        if (Math.abs(d - 1) > 1e-9) out[k] = d;
      }
      return out;
    };
    const A = norm(a);
    const B = norm(b);
    const keys = new Set([...Object.keys(A), ...Object.keys(B)]);
    for (const k of keys) {
      if (Math.abs((A[k] ?? 1) - (B[k] ?? 1)) > 1e-9) return false;
    }
    return true;
  }

  function clearResultsForChangedSceneDims(
    before: Record<string, number> | null | undefined,
    after: Record<string, number> | null | undefined
  ) {
    const dimOf = (m: Record<string, number> | null | undefined, id: string) =>
      m && m[id] != null ? officialClampSceneDim(m[id]!) : 1;
    const ids = new Set([
      ...Object.keys(before ?? {}),
      ...Object.keys(after ?? {}),
    ]);
    const roomIds: string[] = [];
    const storeyIds: string[] = [];
    for (const instanceId of ids) {
      if (Math.abs(dimOf(before, instanceId) - dimOf(after, instanceId)) <= 1e-9) continue;
      const inst = scene.instances.find((i) => i.instanceId === instanceId);
      if (!inst) continue;
      if (inst.roomId) roomIds.push(inst.roomId);
      if (inst.storeyId) storeyIds.push(inst.storeyId);
    }
    // Also include fixtures that exist only under default dim 1 on one side but were listed...
    // ids already covers keys from both maps. Fixtures at default 1 omitted from maps are fine.
    clearResultsForActiveSceneDimChange(roomIds, storeyIds);
  }

  function deleteLightingSceneById(sceneId: string) {
    if (readOnly) return;
    const beforeDims = officialSceneDimByInstanceId(scene);
    const preview = officialDeleteLightingScene(scene, sceneId);
    setStatus(preview.status);
    if (!preview.deleted) return;
    patchScene((s) => officialDeleteLightingScene(s, sceneId).scene);
    if (selectedLightingSceneId === sceneId) setSelectedLightingSceneId(null);
    const afterDims = officialSceneDimByInstanceId(preview.scene);
    if (!sceneDimMapEqual(beforeDims, afterDims)) {
      clearResultsForChangedSceneDims(beforeDims, afterDims);
    }
  }

  function activateLightingScene(id: string | null) {
    if (readOnly) return;
    const beforeId = officialActiveLightingSceneId(scene);
    if (beforeId === id) return;
    const beforeDims = officialSceneDimByInstanceId(scene);
    const preview = officialSetActiveLightingScene(scene, id);
    setStatus(preview.status);
    if (officialActiveLightingSceneId(preview.scene) === beforeId) return;
    patchScene((s) => officialSetActiveLightingScene(s, id).scene);
    if (id) setSelectedLightingSceneId(id);
    const afterDims = officialSceneDimByInstanceId(preview.scene);
    if (!sceneDimMapEqual(beforeDims, afterDims)) {
      clearResultsForChangedSceneDims(beforeDims, afterDims);
    }
  }

  function setSelectedFixtureSceneDim(raw: string) {
    if (readOnly || !selected || !selectedLightingScene) return;
    const parsed = Number(String(raw).replace(",", "."));
    if (!Number.isFinite(parsed)) return;
    const preview = officialSetFixtureSceneDim(
      scene,
      selectedLightingScene.id,
      selected.instanceId,
      parsed
    );
    if (!preview.ok) {
      setStatus(preview.status);
      return;
    }
    const nextDim = officialClampSceneDim(parsed);
    const beforeDim = (() => {
      const row = officialLightingScenesOf(scene).find((s) => s.id === selectedLightingScene.id);
      const v = row?.dimByInstanceId?.[selected.instanceId];
      return v == null ? 1 : officialClampSceneDim(v);
    })();
    const dimChanged = Math.abs(beforeDim - nextDim) > 1e-9;
    patchScene(
      (s) =>
        officialSetFixtureSceneDim(s, selectedLightingScene.id, selected.instanceId, parsed).scene,
      { coalesce: "lighting-scene-dim" }
    );
    if (
      dimChanged &&
      officialActiveLightingSceneId(scene) === selectedLightingScene.id
    ) {
      clearResultsForActiveSceneDimChange([selected.roomId], [selected.storeyId]);
    }
  }

  function placeLightingSensorAt(point: { x: number; y: number }) {
    if (readOnly) return;
    const room = findRoomAt(scene.rooms, scene.ui.activeStoreyId, point);
    if (!room) {
      setStatus(LIGHTING_SENSOR_DRAW_HINT_STATUS);
      return;
    }
    const id = nid("lightsensor");
    const heightM = (() => {
      const mm = Number(String(sensorHeightMm).replace(",", "."));
      return Number.isFinite(mm) ? mm / 1000 : LIGHTING_SENSOR_DEFAULT_HEIGHT_M;
    })();
    const preview = officialAddLightingSensor(scene, {
      id,
      roomId: room.id,
      position: point,
      heightM,
      kind: sensorKind,
    });
    setStatus(preview.status);
    if (!preview.ok) return;
    patchScene((s) => {
      const result = officialAddLightingSensor(s, {
        id,
        roomId: room.id,
        position: point,
        heightM,
        kind: sensorKind,
      });
      return result.ok ? result.scene : s;
    });
    setSelectedLightingSensorId(id);
    selectEditorTool("select");
  }

  function deleteLightingSensorById(sensorId: string) {
    if (readOnly) return;
    const preview = officialDeleteLightingSensor(scene, sensorId);
    setStatus(preview.status);
    if (!preview.deleted) return;
    patchScene((s) => officialDeleteLightingSensor(s, sensorId).scene);
    if (selectedLightingSensorId === sensorId) setSelectedLightingSensorId(null);
  }

  function renameSelectedLightingSensor(name: string) {
    if (readOnly || !selectedLightingSensorId) return;
    const preview = officialRenameLightingSensor(scene, selectedLightingSensorId, name);
    if (!preview.ok) {
      setStatus(preview.status);
      return;
    }
    patchScene(
      (s) => officialRenameLightingSensor(s, selectedLightingSensorId, name).scene,
      { coalesce: "lighting-sensor-name" }
    );
  }

  function setSelectedFixtureControlRole(
    role: "normal" | "daylightControlled" | "alwaysOn" | "alwaysOff"
  ) {
    if (readOnly || !selected) return;
    const preview = officialSetFixtureControlRole(scene, selected.instanceId, role);
    if (!preview.ok) {
      setStatus(preview.status);
      return;
    }
    patchScene((s) => officialSetFixtureControlRole(s, selected.instanceId, role).scene);
  }

  function drawSportsAreaPolygon(points: Vec2[]) {
    if (readOnly) return;
    const storeyId = scene.ui.activeStoreyId;
    if (!storeyId) {
      setStatus(SPORTS_AREA_DRAW_HINT_STATUS);
      return;
    }
    const id = nid("sports");
    const preview = officialAddSportsArea(scene, { id, storeyId, polygon: points });
    setStatus(preview.status);
    if (!preview.ok) return;
    patchScene((s) => {
      const result = officialAddSportsArea(s, { id, storeyId, polygon: points });
      return result.ok ? result.scene : s;
    });
    setSelectedSportsAreaId(id);
    selectEditorTool("select");
  }

  function deleteSportsAreaById(areaId: string) {
    if (readOnly) return;
    const preview = officialDeleteSportsArea(scene, areaId);
    setStatus(preview.status);
    if (!preview.deleted) return;
    patchScene((s) => officialDeleteSportsArea(s, areaId).scene);
    if (selectedSportsAreaId === areaId) setSelectedSportsAreaId(null);
    const deletedSports = officialSportsAreasOf(scene).find((a) => a.id === areaId);
    if (deletedSports) clearResultsForDeletedObject("sportsArea", areaId, deletedSports.storeyId);
  }

  function renameSelectedSportsArea(name: string) {
    if (readOnly || !selectedSportsAreaId) return;
    const preview = officialRenameSportsArea(scene, selectedSportsAreaId, name);
    if (!preview.ok) {
      setStatus(preview.status);
      return;
    }
    patchScene(
      (s) => officialRenameSportsArea(s, selectedSportsAreaId, name).scene,
      { coalesce: "sports-area-name" }
    );
  }

  function renameSelectedCalcSurface(name: string) {
    if (readOnly || !selectedCalcSurfaceId) return;
    const preview = officialRenameCalcSurface(scene, selectedCalcSurfaceId, name);
    if (!preview.ok) {
      setStatus(preview.status);
      return;
    }
    patchScene(
      (s) => {
        const result = officialRenameCalcSurface(s, selectedCalcSurfaceId, name);
        return result.ok ? result.scene : s;
      },
      { coalesce: "calc-surface-name" }
    );
  }

  function setSelectedCalcSurfaceHeightFromMm(raw: string) {
    if (readOnly || !selectedCalcSurfaceId) return;
    setCalcSurfaceHeightMm(raw);
    const heightM = parseLengthToM(raw);
    if (heightM == null) {
      setStatus(CALC_SURFACE_REFUSE_HEIGHT_STATUS);
      return;
    }
    const surfaceId = selectedCalcSurfaceId;
    const before = officialCalcSurfacesOf(scene).find((a) => a.id === surfaceId) ?? null;
    const preview = officialSetCalcSurfaceHeight(scene, surfaceId, heightM);
    if (!preview.ok) {
      setStatus(preview.status);
      return;
    }
    const heightChanged =
      !!before && Math.abs(before.heightM - preview.surface.heightM) > 1e-9;
    patchScene(
      (s) => {
        const result = officialSetCalcSurfaceHeight(s, surfaceId, heightM);
        return result.ok ? result.scene : s;
      },
      { coalesce: "calc-surface-height" }
    );
    if (heightChanged) {
      clearResultsForDeletedObject("calcSurface", surfaceId, preview.surface.roomId);
    }
  }

  function deleteCalcSurfaceById(surfaceId: string) {
    if (readOnly) return;
    const preview = officialDeleteCalcSurface(scene, surfaceId);
    setStatus(preview.status);
    if (!preview.ok) return;
    patchScene((s) => {
      const result = officialDeleteCalcSurface(s, surfaceId);
      return result.ok ? result.scene : s;
    });
    if (selectedCalcSurfaceId === surfaceId) setSelectedCalcSurfaceId(null);
    const deletedCalcSurface = officialCalcSurfacesOf(scene).find((a) => a.id === surfaceId);
    if (deletedCalcSurface) clearResultsForDeletedObject("calcSurface", surfaceId, deletedCalcSurface.roomId);
  }


  function drawVerticalCalcSurfacePolyline(points: Vec2[]) {
    if (readOnly) return;
    const roomId = scene.ui.activeRoomId;
    if (!roomId) {
      setStatus(VERTICAL_CALC_SURFACE_REFUSE_NO_ROOM_STATUS);
      return;
    }
    const bottomM = parseLengthToM(verticalCalcBottomMm);
    const topM = parseLengthToM(verticalCalcTopMm);
    if (bottomM == null || topM == null) {
      setStatus(VERTICAL_CALC_SURFACE_REFUSE_HEIGHT_STATUS);
      return;
    }
    const id = nid("vcsurf");
    const preview = officialAddVerticalCalcSurface(scene, {
      id,
      roomId,
      polyline: points,
      bottomM,
      topM,
    });
    setStatus(preview.status);
    if (!preview.ok) return;
    patchScene((s) => {
      const result = officialAddVerticalCalcSurface(s, {
        id,
        roomId,
        polyline: points,
        bottomM,
        topM,
      });
      return result.ok ? result.scene : s;
    });
    setSelectedVerticalCalcSurfaceId(id);
    setSelectedCalcSurfaceId(null);
    setSelectedTaskAreaId(null);
    setSelectedWindowId(null);
    setSelectedDoorId(null);
    setSelectedSkylightId(null);
  }

  function renameSelectedVerticalCalcSurface(name: string) {
    if (readOnly || !selectedVerticalCalcSurfaceId) return;
    const preview = officialRenameVerticalCalcSurface(scene, selectedVerticalCalcSurfaceId, name);
    if (!preview.ok) {
      setStatus(preview.status);
      return;
    }
    patchScene(
      (s) => {
        const result = officialRenameVerticalCalcSurface(s, selectedVerticalCalcSurfaceId, name);
        return result.ok ? result.scene : s;
      },
      { coalesce: "vertical-calc-surface-name" }
    );
  }

  function setSelectedVerticalCalcHeightsFromMm(bottomRaw: string, topRaw: string) {
    if (readOnly || !selectedVerticalCalcSurfaceId) return;
    setVerticalCalcBottomMm(bottomRaw);
    setVerticalCalcTopMm(topRaw);
    const bottomM = parseLengthToM(bottomRaw);
    const topM = parseLengthToM(topRaw);
    if (bottomM == null || topM == null) {
      setStatus(VERTICAL_CALC_SURFACE_REFUSE_HEIGHT_STATUS);
      return;
    }
    const surfaceId = selectedVerticalCalcSurfaceId;
    const before = officialVerticalCalcSurfacesOf(scene).find((a) => a.id === surfaceId) ?? null;
    const preview = officialSetVerticalCalcSurfaceHeights(scene, surfaceId, bottomM, topM);
    if (!preview.ok) {
      setStatus(preview.status);
      return;
    }
    const bandChanged =
      !!before &&
      (Math.abs(before.bottomM - preview.surface.bottomM) > 1e-9 ||
        Math.abs(before.topM - preview.surface.topM) > 1e-9);
    patchScene(
      (s) => {
        const result = officialSetVerticalCalcSurfaceHeights(s, surfaceId, bottomM, topM);
        return result.ok ? result.scene : s;
      },
      { coalesce: "vertical-calc-surface-height" }
    );
    if (bandChanged) {
      clearResultsForDeletedObject("verticalCalcSurface", surfaceId, preview.surface.roomId);
    }
  }

  function deleteVerticalCalcSurfaceById(surfaceId: string) {
    if (readOnly) return;
    const preview = officialDeleteVerticalCalcSurface(scene, surfaceId);
    setStatus(preview.status);
    if (!preview.ok) return;
    patchScene((s) => {
      const result = officialDeleteVerticalCalcSurface(s, surfaceId);
      return result.ok ? result.scene : s;
    });
    if (selectedVerticalCalcSurfaceId === surfaceId) setSelectedVerticalCalcSurfaceId(null);
    const deletedVertical = officialVerticalCalcSurfacesOf(scene).find((a) => a.id === surfaceId);
    if (deletedVertical) clearResultsForDeletedObject("verticalCalcSurface", surfaceId, deletedVertical.roomId);
  }

  function drawTiltedCalcSurfacePolygon(points: Vec2[]) {
    if (readOnly) return;
    const roomId = scene.ui.activeRoomId;
    if (!roomId) {
      setStatus(TILTED_CALC_SURFACE_REFUSE_NO_ROOM_STATUS);
      return;
    }
    const heightM = parseLengthToM(tiltedCalcHeightMm);
    if (heightM == null) {
      setStatus(TILTED_CALC_SURFACE_REFUSE_HEIGHT_STATUS);
      return;
    }
    const tiltDeg = Number(tiltedCalcTiltDeg);
    if (!Number.isFinite(tiltDeg)) {
      setStatus(TILTED_CALC_SURFACE_REFUSE_TILT_STATUS);
      return;
    }
    const headingDeg = Number(tiltedCalcHeadingDeg);
    if (!Number.isFinite(headingDeg)) {
      setStatus(TILTED_CALC_SURFACE_REFUSE_HEADING_STATUS);
      return;
    }
    const id = nid("tcsurf");
    const preview = officialAddTiltedCalcSurface(scene, {
      id,
      roomId,
      polygon: points,
      heightM,
      tiltDeg,
      headingDeg,
    });
    setStatus(preview.status);
    if (!preview.ok) return;
    patchScene((s) => {
      const result = officialAddTiltedCalcSurface(s, {
        id,
        roomId,
        polygon: points,
        heightM,
        tiltDeg,
        headingDeg,
      });
      return result.ok ? result.scene : s;
    });
    setSelectedTiltedCalcSurfaceId(id);
    setSelectedCalcSurfaceId(null);
    setSelectedVerticalCalcSurfaceId(null);
    setSelectedTaskAreaId(null);
    setSelectedWindowId(null);
    setSelectedDoorId(null);
    setSelectedSkylightId(null);
  }

  function renameSelectedTiltedCalcSurface(name: string) {
    if (readOnly || !selectedTiltedCalcSurfaceId) return;
    const preview = officialRenameTiltedCalcSurface(scene, selectedTiltedCalcSurfaceId, name);
    if (!preview.ok) {
      setStatus(preview.status);
      return;
    }
    patchScene(
      (s) => {
        const result = officialRenameTiltedCalcSurface(s, selectedTiltedCalcSurfaceId, name);
        return result.ok ? result.scene : s;
      },
      { coalesce: "tilted-calc-surface-name" }
    );
  }

  function setSelectedTiltedCalcPlaneFromFields(rawHeight: string, rawTilt: string, rawHeading: string) {
    if (readOnly || !selectedTiltedCalcSurfaceId) return;
    setTiltedCalcHeightMm(rawHeight);
    setTiltedCalcTiltDeg(rawTilt);
    setTiltedCalcHeadingDeg(rawHeading);
    const heightM = parseLengthToM(rawHeight);
    if (heightM == null) {
      setStatus(TILTED_CALC_SURFACE_REFUSE_HEIGHT_STATUS);
      return;
    }
    const tiltDeg = Number(rawTilt);
    if (!Number.isFinite(tiltDeg)) {
      setStatus(TILTED_CALC_SURFACE_REFUSE_TILT_STATUS);
      return;
    }
    const headingDeg = Number(rawHeading);
    if (!Number.isFinite(headingDeg)) {
      setStatus(TILTED_CALC_SURFACE_REFUSE_HEADING_STATUS);
      return;
    }
    const surfaceId = selectedTiltedCalcSurfaceId;
    const before = officialTiltedCalcSurfacesOf(scene).find((a) => a.id === surfaceId) ?? null;
    const preview = officialSetTiltedCalcSurfacePlane(scene, surfaceId, {
      heightM,
      tiltDeg,
      headingDeg,
    });
    if (!preview.ok) {
      setStatus(preview.status);
      return;
    }
    const planeChanged =
      !!before &&
      (Math.abs(before.heightM - preview.surface.heightM) > 1e-9 ||
        Math.abs(before.tiltDeg - preview.surface.tiltDeg) > 1e-9 ||
        Math.abs(before.headingDeg - preview.surface.headingDeg) > 1e-9);
    patchScene(
      (s) => {
        const result = officialSetTiltedCalcSurfacePlane(s, surfaceId, {
          heightM,
          tiltDeg,
          headingDeg,
        });
        return result.ok ? result.scene : s;
      },
      { coalesce: "tilted-calc-surface-plane" }
    );
    if (planeChanged) {
      clearResultsForDeletedObject("tiltedCalcSurface", surfaceId, preview.surface.roomId);
    }
  }


  /** Drop one user-placed UGR observer's stored UGR entry; recompute room summary UGR from remaining stored observers. */
  function clearStaleUgrUserObserverResult(roomId: string, observerId: string) {
    setResults((r) => {
      const roomRes = r.byRoomId?.[roomId];
      if (!roomRes?.ugrObservers?.length) return r;
      const kept = roomRes.ugrObservers.filter(
        (o) => !(o.kind === "user" && o.id === observerId)
      );
      if (kept.length === roomRes.ugrObservers.length) return r;
      const maxUgr = kept.reduce((m, o) => Math.max(m, o.ugr), -Infinity);
      const nextRoom = {
        ...roomRes,
        summary: {
          ...roomRes.summary,
          ugr: Number.isFinite(maxUgr) ? maxUgr : null,
        },
        ugrObservers: kept.length ? kept : undefined,
      };
      return {
        ...r,
        byRoomId: { ...r.byRoomId, [roomId]: nextRoom },
      };
    });
  }

  function placeUgrUserObserverAt(point: { x: number; y: number }) {
    if (readOnly) return;
    if (!activeRoom) {
      setStatus(tx("Select a room before placing a UGR observer. / 請先選取房間再放置 UGR 觀測點。"));
      return;
    }
    const roomId = activeRoom.id;
    const heightM = parseLengthToM(ugrUserObserverHeightMm) ?? UGR_EYE_HEIGHT_M;
    const observerId = nid("ugrObs");
    const preview = officialAddUgrUserObserver(
      scene,
      roomId,
      point,
      heightM,
      undefined,
      observerId
    );
    setStatus(preview.status);
    if (!preview.ok) return;
    patchScene((s) => {
      const result = officialAddUgrUserObserver(
        s,
        roomId,
        point,
        heightM,
        undefined,
        observerId
      );
      return result.ok ? result.scene : s;
    });
    // New observer joins the max-UGR set: stored summary UGR and observer list are incomplete until Calculate.
    clearStaleRoomUgr(roomId);
    setSelectedUgrUserObserverId(observerId);
    selectEditorTool("select");
  }

  function moveUgrUserObserverTo(observerId: string, point: { x: number; y: number }) {
    if (readOnly || !activeRoom) return;
    const before = officialUgrUserObserversOf(activeRoom).find((o) => o.id === observerId) ?? null;
    const preview = officialMoveUgrUserObserver(scene, activeRoom.id, observerId, point);
    setStatus(preview.status);
    if (!preview.ok) return;
    const moved =
      !!before &&
      (Math.abs(before.x - preview.observer.x) > 1e-9 || Math.abs(before.y - preview.observer.y) > 1e-9);
    patchScene((s) => {
      const result = officialMoveUgrUserObserver(s, activeRoom.id, observerId, point);
      return result.ok ? result.scene : s;
    });
    setSelectedUgrUserObserverId(observerId);
    if (moved) clearStaleUgrUserObserverResult(activeRoom.id, observerId);
  }

  function deleteUgrUserObserverById(observerId: string) {
    if (readOnly || !activeRoom) return;
    const preview = officialDeleteUgrUserObserver(scene, activeRoom.id, observerId);
    setStatus(preview.status);
    if (!preview.ok) return;
    const roomId = activeRoom.id;
    patchScene((s) => {
      const result = officialDeleteUgrUserObserver(s, roomId, observerId);
      return result.ok ? result.scene : s;
    });
    if (selectedUgrUserObserverId === observerId) setSelectedUgrUserObserverId(null);
    clearStaleUgrUserObserverResult(roomId, observerId);
  }

  function deleteTiltedCalcSurfaceById(surfaceId: string) {
    if (readOnly) return;
    const preview = officialDeleteTiltedCalcSurface(scene, surfaceId);
    setStatus(preview.status);
    if (!preview.ok) return;
    patchScene((s) => {
      const result = officialDeleteTiltedCalcSurface(s, surfaceId);
      return result.ok ? result.scene : s;
    });
    if (selectedTiltedCalcSurfaceId === surfaceId) setSelectedTiltedCalcSurfaceId(null);
    const deletedTilted = officialTiltedCalcSurfacesOf(scene).find((a) => a.id === surfaceId);
    if (deletedTilted) clearResultsForDeletedObject("tiltedCalcSurface", surfaceId, deletedTilted.roomId);
  }


  function drawStoreyContour(points: Vec2[]) {
    if (refuseUncalibratedDrawRoom()) return;
    const preview = officialSetStoreyOutline(scene, scene.ui.activeStoreyId, points);
    setStatus(preview.status);
    if (!preview.ok) return;
    patchScene((s) => {
      const storeyId = s.ui.activeStoreyId;
      const prev = s.storeys.find((storey) => storey.id === storeyId)?.outline;
      const result = officialSetStoreyOutline(s, storeyId, points);
      if (!result.ok) return s;
      return officialRebindOpeningsOnHost(
        result.scene,
        { hostKind: "storey", hostId: storeyId },
        prev ?? null,
        points
      );
    });
  }

  function createRectRoom() {
    if (readOnly) return;
    if (refuseUncalibratedDrawRoom()) return;
    const lengthM = parseLengthToM(rectLenMm);
    const widthM = parseLengthToM(rectWidMm);
    if (!(lengthM && lengthM >= 0.05) || !(widthM && widthM >= 0.05)) {
      setStatus("Enter length and width in mm (or with m / cm suffix)");
      return;
    }
    drawRoomPolygon(rectPolygon(0, 0, lengthM, widthM));
  }

  async function runOfficialBuildFromPlan() {
    const heightM = resolveNewRoomHeightM();
    await officialWait.run(OFFICIAL_WAIT_COPY.creatingRoomsFromDxf, async () => {
      const prepared = officialEnsureActiveStoreyForPlanBuild(scene, () => nid("storey"));
      const storeyId = prepared.ui.activeStoreyId;
      const underlay = prepared.underlays.find((u) => u.storeyId === storeyId) ?? null;
      const storey = prepared.storeys.find((s) => s.id === storeyId);
      const existingOutline =
        storey && Array.isArray(storey.outline) && storey.outline.length >= 3
          ? storey.outline
          : null;

      // Product rule: Create rooms from DXF must not rewrite a saved official
      // storey contour (pick the plan copy near it; drop rooms outside it).
      const hasSavedOutline = Boolean(existingOutline && existingOutline.length >= 3);
      let res: Response;
      try {
        res = await fetch(`/api/projects/${projectId}/build-from-plan`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            assetId: underlay?.assetId ?? null,
            hiddenLayers: underlay?.hiddenLayers ?? [],
            underlay: underlay
              ? {
                  kind: underlay.kind,
                  dxfEntities: underlay.dxfEntities ?? [],
                  metersPerUnit: underlay.metersPerUnit,
                  offsetX: underlay.offsetX,
                  offsetY: underlay.offsetY,
                }
              : null,
            existingOutline,
            replaceExistingOutline: !hasSavedOutline,
          }),
        });
      } catch {
        setStatus(OFFICIAL_BUILD_FROM_PLAN_NETWORK_FAILED_STATUS);
        return;
      }
      const local = (await res.json().catch(() => ({}))) as {
        error?: string;
        outline?: { x: number; y: number }[] | null;
        outlineCreated?: boolean;
        outlineExisting?: boolean;
        outlineFailed?: boolean;
        outlineKeptOversized?: boolean;
        layoutFound?: boolean;
        rooms?: { x: number; y: number }[][];
        analysis?: unknown;
        sourceUsed?: "full" | "visible-fallback";
        shouldAnalyseLeftover?: boolean;
        architecturalLayersHidden?: boolean;
      };
      if (!res.ok) {
        setStatus(
          local.error && local.error !== "Build from plan failed"
            ? local.error
            : OFFICIAL_BUILD_FROM_PLAN_PROCESSING_FAILED_STATUS
        );
        return;
      }

      let next = prepared;
      let created = 0;
      let outlineCreated = false;
      let outlineReplaced = false;
      let outlineKeptOversized = Boolean(local.outlineKeptOversized);
      // Keep a saved contour even when the response outline differs (not only
      // the oversized-frame safety path).
      const keepOutline = hasSavedOutline || outlineKeptOversized;
      const apply = (outline: { x: number; y: number }[] | null | undefined, rooms: { x: number; y: number }[][]) => {
        const storeyId = next.ui.activeStoreyId;
        const prevOutline = next.storeys.find((storey) => storey.id === storeyId)?.outline;
        const applied = officialApplyFromPlanGeometry(next, {
          outline: outline ?? null,
          rooms,
          heightM,
          nextRoomId: () => nid("room"),
          keepExistingOutline: keepOutline,
        });
        next =
          outline && outline.length >= 3 && !applied.outlineKeptOversized && !keepOutline
            ? officialRebindOpeningsOnHost(
                applied.scene,
                { hostKind: "storey", hostId: storeyId },
                prevOutline ?? null,
                outline
              )
            : applied.scene;
        created += applied.created;
        outlineCreated = outlineCreated || applied.outlineCreated;
        outlineReplaced = outlineReplaced || applied.outlineReplaced;
        outlineKeptOversized = outlineKeptOversized || applied.outlineKeptOversized;
      };

      const usedFullSource = local.sourceUsed === "full";
      const architecturalLayersHidden = Boolean(local.architecturalLayersHidden);
      const contourStatus = () => ({
        outlineCreated,
        outlineExisting: Boolean(existingOutline) && !outlineReplaced && !outlineCreated,
        outlineReplaced,
        outlineKeptOversized,
        outlineFailed: Boolean(local.outlineFailed),
        usedFullSource,
        architecturalLayersHidden,
      });
      const aiFailReasonOf = (reason: OfficialFromPlanAiFailReason | undefined) =>
        reason === "timeout" ||
        reason === "model-unavailable" ||
        reason === "provider-error" ||
        reason === "invalid-response"
          ? reason
          : undefined;

      const localRooms = local.layoutFound ? (local.rooms ?? []) : [];
      if (local.outline && !local.outlineFailed) {
        apply(local.outline, localRooms);
      }

      const layoutCreated = created;
      const shouldAnalyse =
        Boolean(local.outline && !local.outlineFailed) &&
        (local.shouldAnalyseLeftover === true || (!local.layoutFound && Boolean(local.outline && !local.outlineFailed)));

      if (shouldAnalyse) {
        officialWait.updateCopy(OFFICIAL_WAIT_COPY.analysingRooms);
        await officialWaitBeforeWork();
        const aiRes = await fetch(`/api/projects/${projectId}/analyse-rooms`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            analysis: local.analysis,
            outline: local.outline,
          }),
        });
        const ai = (await aiRes.json().catch(() => ({}))) as {
          configured?: boolean;
          failed?: boolean;
          failReason?: OfficialFromPlanAiFailReason;
          rooms?: { x: number; y: number }[][];
          error?: string;
        };
        if (!aiRes.ok) {
          setStatus(
            formatOfficialFromPlanStatus({
              ...contourStatus(),
              created: layoutCreated,
              layoutCreated,
              aiCreated: 0,
              aiLeftoverAttempted: layoutCreated > 0,
              roomSource: layoutCreated > 0 ? "layout" : "none",
              aiFailed: true,
              aiFailReason: aiRes.status === 408 ? "timeout" : undefined,
            })
          );
        } else if (!ai.configured) {
          setStatus(
            formatOfficialFromPlanStatus({
              ...contourStatus(),
              created: layoutCreated,
              layoutCreated,
              aiCreated: 0,
              aiLeftoverAttempted: layoutCreated > 0,
              roomSource: layoutCreated > 0 ? "layout" : "none",
              aiConfigured: false,
            })
          );
        } else {
          const beforeAi = created;
          apply(null, ai.rooms ?? []);
          const aiCreated = created - beforeAi;
          setStatus(
            formatOfficialFromPlanStatus({
              ...contourStatus(),
              created,
              layoutCreated,
              aiCreated,
              aiLeftoverAttempted: layoutCreated > 0,
              roomSource:
                layoutCreated > 0 ? "layout" : ai.failed && aiCreated === 0 ? "none" : "ai",
              aiConfigured: true,
              aiFailed: Boolean(ai.failed) && aiCreated === 0,
              aiFailReason: aiFailReasonOf(ai.failReason),
            })
          );
        }
      } else if (layoutCreated > 0) {
        setStatus(
          formatOfficialFromPlanStatus({
            ...contourStatus(),
            created: layoutCreated,
            layoutCreated,
            roomSource: "layout",
          })
        );
      } else {
        setStatus(
          formatOfficialFromPlanStatus({
            ...contourStatus(),
            created: 0,
            roomSource: "none",
          })
        );
      }

      const changed =
        created > 0 ||
        outlineCreated ||
        outlineReplaced ||
        next.storeys.length !== scene.storeys.length ||
        next.ui.activeStoreyId !== scene.ui.activeStoreyId;
      if (changed) {
        patchScene(() => next);
      }
    });
  }

  async function createRoomsFromDxf() {
    await runOfficialBuildFromPlan();
  }

  async function createStoreyAndRoomsFromPlan() {
    setAskBuildAfterPlanOpen(false);
    await runOfficialBuildFromPlan();
  }

  async function createStoreyContourFromPlan() {
    const blocked = officialRasterStoreyContourBlockedReason(underlay);
    if (blocked) {
      setStatus(blocked.status);
      return;
    }
    const heightM = resolveNewRoomHeightM();
    await officialWait.run(OFFICIAL_WAIT_COPY.creatingStoreyContourFromPlan, async () => {
      const prepared = officialEnsureActiveStoreyForPlanBuild(scene, () => nid("storey"));
      const storeyId = prepared.ui.activeStoreyId;
      const planUnderlay = prepared.underlays.find((item) => item.storeyId === storeyId) ?? null;
      const storey = prepared.storeys.find((item) => item.id === storeyId);
      const existingOutline =
        storey && Array.isArray(storey.outline) && storey.outline.length >= 3
          ? storey.outline
          : null;

      const res = await fetch(`/api/projects/${projectId}/build-storey-contour-from-plan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ underlayId: planUnderlay?.id ?? null }),
      });
      const local = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        outline?: { x: number; y: number }[] | null;
        rooms?: { x: number; y: number }[][];
        layoutFound?: boolean;
        analysis?: unknown;
        shouldAnalyseLeftover?: boolean;
      };
      if (!res.ok || !local.ok || !local.outline) {
        setStatus(local.error || STOREY_CONTOUR_FROM_PLAN_NO_OUTLINE_STATUS);
        return;
      }

      let next = prepared;
      let created = 0;
      let outlineCreated = false;
      let outlineReplaced = false;
      let outlineKeptOversized = false;
      const apply = (
        outline: { x: number; y: number }[] | null | undefined,
        rooms: { x: number; y: number }[][]
      ) => {
        const storeyId = next.ui.activeStoreyId;
        const prevOutline = next.storeys.find((storey) => storey.id === storeyId)?.outline;
        const applied = officialApplyFromPlanGeometry(next, {
          outline: outline ?? null,
          rooms,
          heightM,
          nextRoomId: () => nid("room"),
          keepExistingOutline: false,
        });
        next =
          outline && outline.length >= 3 && !applied.outlineKeptOversized
            ? officialRebindOpeningsOnHost(
                applied.scene,
                { hostKind: "storey", hostId: storeyId },
                prevOutline ?? null,
                outline
              )
            : applied.scene;
        created += applied.created;
        outlineCreated = outlineCreated || applied.outlineCreated;
        outlineReplaced = outlineReplaced || applied.outlineReplaced;
        outlineKeptOversized = outlineKeptOversized || applied.outlineKeptOversized;
      };

      const localRooms = local.layoutFound ? (local.rooms ?? []) : [];
      apply(local.outline, localRooms);

      const layoutCreated = created;
      const contourStatus = () => ({
        outlineCreated,
        outlineExisting: Boolean(existingOutline) && !outlineReplaced && !outlineCreated,
        outlineReplaced,
        outlineKeptOversized,
        outlineFailed: false,
        usedFullSource: true,
      });
      const aiFailReasonOf = (reason: OfficialFromPlanAiFailReason | undefined) =>
        reason === "timeout" ||
        reason === "model-unavailable" ||
        reason === "provider-error" ||
        reason === "invalid-response"
          ? reason
          : undefined;

      const shouldAnalyse =
        local.shouldAnalyseLeftover === true || !local.layoutFound;

      if (shouldAnalyse) {
        officialWait.updateCopy(OFFICIAL_WAIT_COPY.analysingRooms);
        await officialWaitBeforeWork();
        const aiRes = await fetch(`/api/projects/${projectId}/analyse-rooms`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            analysis: local.analysis,
            outline: local.outline,
          }),
        });
        const ai = (await aiRes.json().catch(() => ({}))) as {
          configured?: boolean;
          failed?: boolean;
          failReason?: OfficialFromPlanAiFailReason;
          rooms?: { x: number; y: number }[][];
          error?: string;
        };
        if (!aiRes.ok) {
          setStatus(
            formatOfficialFromPlanStatus({
              ...contourStatus(),
              created: layoutCreated,
              layoutCreated,
              aiCreated: 0,
              aiLeftoverAttempted: layoutCreated > 0,
              roomSource: layoutCreated > 0 ? "layout" : "none",
              aiFailed: true,
              aiFailReason: aiRes.status === 408 ? "timeout" : undefined,
            })
          );
        } else if (!ai.configured) {
          setStatus(
            formatOfficialFromPlanStatus({
              ...contourStatus(),
              created: layoutCreated,
              layoutCreated,
              aiCreated: 0,
              aiLeftoverAttempted: layoutCreated > 0,
              roomSource: layoutCreated > 0 ? "layout" : "none",
              aiConfigured: false,
            })
          );
        } else {
          const beforeAi = created;
          apply(null, ai.rooms ?? []);
          const aiCreated = created - beforeAi;
          setStatus(
            formatOfficialFromPlanStatus({
              ...contourStatus(),
              created,
              layoutCreated,
              aiCreated,
              aiLeftoverAttempted: layoutCreated > 0,
              roomSource:
                layoutCreated > 0 ? "layout" : ai.failed && aiCreated === 0 ? "none" : "ai",
              aiConfigured: true,
              aiFailed: Boolean(ai.failed) && aiCreated === 0,
              aiFailReason: aiFailReasonOf(ai.failReason),
            })
          );
        }
      } else if (layoutCreated > 0) {
        setStatus(
          formatOfficialFromPlanStatus({
            ...contourStatus(),
            created: layoutCreated,
            layoutCreated,
            roomSource: "layout",
          })
        );
      } else {
        setStatus(
          formatOfficialFromPlanStatus({
            ...contourStatus(),
            created: 0,
            roomSource: "none",
          })
        );
      }

      const changed =
        created > 0 ||
        outlineCreated ||
        outlineReplaced ||
        next.storeys.length !== scene.storeys.length ||
        next.ui.activeStoreyId !== scene.ui.activeStoreyId;
      if (changed) {
        patchScene(() => next);
      }
    });
  }

  function currentStoreyRoomIds(): string[] {
    const storeyId = scene.ui.activeStoreyId;
    return scene.rooms.filter((room) => room.storeyId === storeyId).map((room) => room.id);
  }

  function startUnionRooms() {
    if (distributePick.active) {
      setDistributePick(EMPTY_ROOM_DISTRIBUTE_PICK);
    }
    if (filletPick.active) {
      setFilletPick(EMPTY_ROOM_FILLET_PICK);
    }
    if (filletAllPick.active) {
      setFilletAllPick(EMPTY_ROOM_FILLET_ALL_PICK);
    }
    if (booleanPick.active && booleanPick.kind === "union") {
      setBooleanPick(EMPTY_OFFICIAL_TWO_ROOM_PICK);
      setStatus(UNION_ROOMS_CANCELLED_STATUS);
      return;
    }
    selectEditorTool("select");
    const next = startOfficialRoomUnionPick(scene.ui.activeRoomId, currentStoreyRoomIds());
    setBooleanPick({ ...next, kind: "union" });
    setStatus(
      next.firstRoomId ? UNION_ROOMS_PICK_SECOND_STATUS : UNION_ROOMS_PICK_FIRST_STATUS
    );
  }

  function startSubtractRooms() {
    if (distributePick.active) {
      setDistributePick(EMPTY_ROOM_DISTRIBUTE_PICK);
    }
    if (filletPick.active) {
      setFilletPick(EMPTY_ROOM_FILLET_PICK);
    }
    if (filletAllPick.active) {
      setFilletAllPick(EMPTY_ROOM_FILLET_ALL_PICK);
    }
    if (booleanPick.active && booleanPick.kind === "subtract") {
      setBooleanPick(EMPTY_OFFICIAL_TWO_ROOM_PICK);
      setStatus(SUBTRACT_ROOMS_CANCELLED_STATUS);
      return;
    }
    selectEditorTool("select");
    const next = startOfficialRoomSubtractPick(scene.ui.activeRoomId, currentStoreyRoomIds());
    setBooleanPick({ ...next, kind: "subtract" });
    setStatus(
      next.firstRoomId ? SUBTRACT_ROOMS_PICK_SECOND_STATUS : SUBTRACT_ROOMS_PICK_FIRST_STATUS
    );
  }

  function startIntersectRooms() {
    if (distributePick.active) {
      setDistributePick(EMPTY_ROOM_DISTRIBUTE_PICK);
    }
    if (filletPick.active) {
      setFilletPick(EMPTY_ROOM_FILLET_PICK);
    }
    if (filletAllPick.active) {
      setFilletAllPick(EMPTY_ROOM_FILLET_ALL_PICK);
    }
    if (booleanPick.active && booleanPick.kind === "intersect") {
      setBooleanPick(EMPTY_OFFICIAL_TWO_ROOM_PICK);
      setStatus(INTERSECT_ROOMS_CANCELLED_STATUS);
      return;
    }
    selectEditorTool("select");
    const next = startOfficialRoomIntersectPick(scene.ui.activeRoomId, currentStoreyRoomIds());
    setBooleanPick({ ...next, kind: "intersect" });
    setStatus(
      next.firstRoomId ? INTERSECT_ROOMS_PICK_SECOND_STATUS : INTERSECT_ROOMS_PICK_FIRST_STATUS
    );
  }

  function startXorRooms() {
    if (distributePick.active) {
      setDistributePick(EMPTY_ROOM_DISTRIBUTE_PICK);
    }
    if (filletPick.active) {
      setFilletPick(EMPTY_ROOM_FILLET_PICK);
    }
    if (filletAllPick.active) {
      setFilletAllPick(EMPTY_ROOM_FILLET_ALL_PICK);
    }
    if (booleanPick.active && booleanPick.kind === "xor") {
      setBooleanPick(EMPTY_OFFICIAL_TWO_ROOM_PICK);
      setStatus(XOR_ROOMS_CANCELLED_STATUS);
      return;
    }
    selectEditorTool("select");
    const next = startOfficialRoomXorPick(scene.ui.activeRoomId, currentStoreyRoomIds());
    setBooleanPick({ ...next, kind: "xor" });
    setStatus(
      next.firstRoomId ? XOR_ROOMS_PICK_SECOND_STATUS : XOR_ROOMS_PICK_FIRST_STATUS
    );
  }

  function startAlignRooms() {
    if (distributePick.active) {
      setDistributePick(EMPTY_ROOM_DISTRIBUTE_PICK);
    }
    if (filletPick.active) {
      setFilletPick(EMPTY_ROOM_FILLET_PICK);
    }
    if (filletAllPick.active) {
      setFilletAllPick(EMPTY_ROOM_FILLET_ALL_PICK);
    }
    if (booleanPick.active && booleanPick.kind === "align") {
      setBooleanPick(EMPTY_OFFICIAL_TWO_ROOM_PICK);
      setStatus(ALIGN_ROOMS_CANCELLED_STATUS);
      return;
    }
    selectEditorTool("select");
    const next = startOfficialRoomAlignPick(scene.ui.activeRoomId, currentStoreyRoomIds());
    setBooleanPick({ ...next, kind: "align" });
    setStatus(
      next.firstRoomId ? ALIGN_ROOMS_PICK_SECOND_STATUS : ALIGN_ROOMS_PICK_FIRST_STATUS
    );
  }

  function startDistributeRooms() {
    if (distributePick.active) {
      setDistributePick(EMPTY_ROOM_DISTRIBUTE_PICK);
      setStatus(DISTRIBUTE_ROOMS_CANCELLED_STATUS);
      return;
    }
    selectEditorTool("select");
    setBooleanPick(EMPTY_OFFICIAL_TWO_ROOM_PICK);
    setFilletPick(EMPTY_ROOM_FILLET_PICK);
    setFilletAllPick(EMPTY_ROOM_FILLET_ALL_PICK);
    const next = startOfficialRoomDistributePick(scene.ui.activeRoomId, currentStoreyRoomIds());
    setDistributePick(next);
    setStatus(distributeRoomsPickHint(next));
  }

  function startFilletCorner() {
    if (filletPick.active) {
      setFilletPick(EMPTY_ROOM_FILLET_PICK);
      setStatus(FILLET_CORNER_CANCELLED_STATUS);
      return;
    }
    selectEditorTool("select");
    setBooleanPick(EMPTY_OFFICIAL_TWO_ROOM_PICK);
    setDistributePick(EMPTY_ROOM_DISTRIBUTE_PICK);
    setFilletAllPick(EMPTY_ROOM_FILLET_ALL_PICK);
    const next = startOfficialRoomFilletPick(scene.ui.activeRoomId, currentStoreyRoomIds());
    setFilletPick(next);
    setStatus(filletCornerPickHint(next));
  }

  function startFilletAllCorners() {
    if (filletAllPick.active) {
      setFilletAllPick(EMPTY_ROOM_FILLET_ALL_PICK);
      setStatus(FILLET_ALL_CORNERS_CANCELLED_STATUS);
      return;
    }
    selectEditorTool("select");
    setBooleanPick(EMPTY_OFFICIAL_TWO_ROOM_PICK);
    setDistributePick(EMPTY_ROOM_DISTRIBUTE_PICK);
    setFilletPick(EMPTY_ROOM_FILLET_PICK);
    const started = startOfficialRoomFilletAllPick(scene.ui.activeRoomId, currentStoreyRoomIds());
    if (started.kind === "apply") {
      applyFilletAllCorners(started.roomId);
      return;
    }
    setFilletAllPick(started.state);
    setStatus(started.status);
  }

  function booleanPickCancelledStatus(kind: OfficialTwoRoomPickKind): string {
    if (kind === "subtract") return SUBTRACT_ROOMS_CANCELLED_STATUS;
    if (kind === "intersect") return INTERSECT_ROOMS_CANCELLED_STATUS;
    if (kind === "xor") return XOR_ROOMS_CANCELLED_STATUS;
    if (kind === "align") return ALIGN_ROOMS_CANCELLED_STATUS;
    return UNION_ROOMS_CANCELLED_STATUS;
  }

  function booleanPickFirstStatus(kind: OfficialTwoRoomPickKind): string {
    if (kind === "subtract") return SUBTRACT_ROOMS_PICK_FIRST_STATUS;
    if (kind === "intersect") return INTERSECT_ROOMS_PICK_FIRST_STATUS;
    if (kind === "xor") return XOR_ROOMS_PICK_FIRST_STATUS;
    if (kind === "align") return ALIGN_ROOMS_PICK_FIRST_STATUS;
    return UNION_ROOMS_PICK_FIRST_STATUS;
  }

  function cancelUnionRoomsPick() {
    if (distributePick.active) {
      setDistributePick(EMPTY_ROOM_DISTRIBUTE_PICK);
      setStatus(DISTRIBUTE_ROOMS_CANCELLED_STATUS);
      return;
    }
    if (!booleanPick.active) return;
    const cancelled = booleanPickCancelledStatus(booleanPick.kind);
    setBooleanPick(EMPTY_OFFICIAL_TWO_ROOM_PICK);
    setStatus(cancelled);
  }

  function onDistributeApply() {
    const picked = applyOfficialRoomDistributeCommit(distributePick);
    if (picked.kind !== "distribute") {
      setStatus(picked.status);
      return;
    }
    endCoalesce();
    const result = officialDistributeRooms(scene, picked.roomIds, distributeAxis);
    setStatus(result.status);
    if (result.ok) {
      setDistributePick(EMPTY_ROOM_DISTRIBUTE_PICK);
      patchScene(() => result.scene);
    }
  }

  function cancelFilletCornerPick() {
    if (!filletPick.active) return;
    setFilletPick(EMPTY_ROOM_FILLET_PICK);
    setStatus(FILLET_CORNER_CANCELLED_STATUS);
  }

  function cancelFilletAllCornersPick() {
    if (!filletAllPick.active) return;
    setFilletAllPick(EMPTY_ROOM_FILLET_ALL_PICK);
    setStatus(FILLET_ALL_CORNERS_CANCELLED_STATUS);
  }

  function onFilletAllPickRoom(roomId: string) {
    const room = scene.rooms.find((r) => r.id === roomId);
    if (!room) {
      setStatus(filletAllCornersPickHint(filletAllPick) || FILLET_ALL_CORNERS_PICK_ROOM_STATUS);
      return;
    }
    const picked = applyOfficialRoomFilletAllPick(
      filletAllPick,
      room.id,
      room.storeyId,
      scene.ui.activeStoreyId
    );
    if (picked.kind !== "apply") {
      setStatus(picked.status);
      return;
    }
    applyFilletAllCorners(picked.roomId);
  }

  function onFilletPickRoom(roomId: string) {
    const room = scene.rooms.find((r) => r.id === roomId);
    if (!room) {
      setStatus(filletCornerPickHint(filletPick));
      return;
    }
    const picked = applyOfficialRoomFilletPick(
      filletPick,
      room.id,
      room.storeyId,
      scene.ui.activeStoreyId
    );
    if (picked.kind === "status" && picked.selectRoomId) {
      patchSceneUi((s) => ({
        ...s,
        ui: { ...s.ui, activeRoomId: picked.selectRoomId ?? null },
      }));
    }
    setFilletPick(picked.state);
    setStatus(picked.status);
  }

  function onFilletCornerPick(roomId: string, vertexIndex: number) {
    if (filletPick.roomId && filletPick.roomId !== roomId) {
      onFilletPickRoom(roomId);
      return;
    }
    if (!filletPick.roomId) {
      const room = scene.rooms.find((r) => r.id === roomId);
      if (!room) {
        setStatus(filletCornerPickHint(filletPick));
        return;
      }
      const pickedRoom = applyOfficialRoomFilletPick(
        filletPick,
        room.id,
        room.storeyId,
        scene.ui.activeStoreyId
      );
      if (pickedRoom.kind !== "status" || !pickedRoom.state.roomId) {
        setFilletPick(pickedRoom.state);
        setStatus(pickedRoom.status);
        return;
      }
      if (pickedRoom.selectRoomId) {
        patchSceneUi((s) => ({
          ...s,
          ui: { ...s.ui, activeRoomId: pickedRoom.selectRoomId ?? null },
        }));
      }
      setFilletPick(pickedRoom.state);
      const picked = applyOfficialRoomFilletCornerPick(pickedRoom.state, vertexIndex);
      if (picked.kind !== "fillet") {
        setStatus(picked.status);
        return;
      }
      applyFilletCorner(picked.roomId, picked.vertexIndex);
      return;
    }
    const picked = applyOfficialRoomFilletCornerPick(filletPick, vertexIndex);
    if (picked.kind !== "fillet") {
      setStatus(picked.status);
      return;
    }
    applyFilletCorner(picked.roomId, picked.vertexIndex);
  }

  function applyFilletCorner(roomId: string, vertexIndex: number) {
    const radiusM = parseLengthToM(filletRadiusMm);
    if (!(radiusM && radiusM > 0)) {
      setStatus(FILLET_CORNER_REFUSE_RADIUS_STATUS);
      return;
    }
    endCoalesce();
    const result = officialFilletRoomCorner(scene, roomId, vertexIndex, radiusM);
    setStatus(result.status);
    if (result.ok) {
      setFilletPick(EMPTY_ROOM_FILLET_PICK);
      patchScene(() => result.scene);
    }
  }

  function applyFilletAllCorners(roomId: string) {
    const radiusM = parseLengthToM(filletRadiusMm);
    if (!(radiusM && radiusM > 0)) {
      setStatus(FILLET_ALL_CORNERS_REFUSE_RADIUS_STATUS);
      return;
    }
    endCoalesce();
    const result = officialFilletRoomAllCorners(scene, roomId, radiusM);
    setStatus(result.status);
    if (result.ok) {
      setFilletAllPick(EMPTY_ROOM_FILLET_ALL_PICK);
      patchScene(() => result.scene);
    }
  }

  function onUnionRoomPick(roomId: string) {
    const room = scene.rooms.find((r) => r.id === roomId);
    if (!room) {
      if (distributePick.active) {
        setStatus(distributeRoomsPickHint(distributePick));
        return;
      }
      setStatus(booleanPickFirstStatus(booleanPick.kind));
      return;
    }
    if (distributePick.active) {
      const picked = applyOfficialRoomDistributePick(
        distributePick,
        room.id,
        room.storeyId,
        scene.ui.activeStoreyId
      );
      if (picked.selectRoomId) {
        patchSceneUi((s) => ({
          ...s,
          ui: { ...s.ui, activeRoomId: picked.selectRoomId ?? null },
        }));
      }
      setDistributePick(picked.state);
      setStatus(picked.status);
      return;
    }
    if (booleanPick.kind === "align") {
      const picked = applyOfficialRoomAlignPick(
        booleanPick,
        room.id,
        room.storeyId,
        scene.ui.activeStoreyId
      );
      if (picked.selectRoomId) {
        patchSceneUi((s) => ({
          ...s,
          ui: { ...s.ui, activeRoomId: picked.selectRoomId ?? null },
        }));
      }
      if (picked.kind !== "align") {
        setBooleanPick({ ...picked.state, kind: "align" });
        setStatus(picked.status);
        return;
      }
      endCoalesce();
      const result = officialAlignRooms(scene, picked.referenceId, picked.movingId, alignAxis);
      setStatus(result.status);
      if (result.ok) {
        setBooleanPick(EMPTY_OFFICIAL_TWO_ROOM_PICK);
        patchScene(() => result.scene);
        return;
      }
      setBooleanPick({ ...picked.state, kind: "align" });
      return;
    }
    if (booleanPick.kind === "xor") {
      const picked = applyOfficialRoomXorPick(
        booleanPick,
        room.id,
        room.storeyId,
        scene.ui.activeStoreyId
      );
      if (picked.selectRoomId) {
        patchSceneUi((s) => ({
          ...s,
          ui: { ...s.ui, activeRoomId: picked.selectRoomId ?? null },
        }));
      }
      if (picked.kind !== "xor") {
        setBooleanPick({ ...picked.state, kind: "xor" });
        setStatus(picked.status);
        return;
      }
      endCoalesce();
      const result = officialXorRooms(scene, picked.keepId, picked.removeId);
      setStatus(result.status);
      if (result.ok) {
        setBooleanPick(EMPTY_OFFICIAL_TWO_ROOM_PICK);
        patchScene(() => result.scene);
        return;
      }
      setBooleanPick({ ...picked.state, kind: "xor" });
      return;
    }
    if (booleanPick.kind === "intersect") {
      const picked = applyOfficialRoomIntersectPick(
        booleanPick,
        room.id,
        room.storeyId,
        scene.ui.activeStoreyId
      );
      if (picked.selectRoomId) {
        patchSceneUi((s) => ({
          ...s,
          ui: { ...s.ui, activeRoomId: picked.selectRoomId ?? null },
        }));
      }
      if (picked.kind !== "intersect") {
        setBooleanPick({ ...picked.state, kind: "intersect" });
        setStatus(picked.status);
        return;
      }
      endCoalesce();
      const result = officialIntersectRooms(scene, picked.keepId, picked.removeId);
      setStatus(result.status);
      if (result.ok) {
        setBooleanPick(EMPTY_OFFICIAL_TWO_ROOM_PICK);
        patchScene(() => result.scene);
        return;
      }
      setBooleanPick({ ...picked.state, kind: "intersect" });
      return;
    }
    if (booleanPick.kind === "subtract") {
      const picked = applyOfficialRoomSubtractPick(
        booleanPick,
        room.id,
        room.storeyId,
        scene.ui.activeStoreyId
      );
      if (picked.selectRoomId) {
        patchSceneUi((s) => ({
          ...s,
          ui: { ...s.ui, activeRoomId: picked.selectRoomId ?? null },
        }));
      }
      if (picked.kind !== "subtract") {
        setBooleanPick({ ...picked.state, kind: "subtract" });
        setStatus(picked.status);
        return;
      }
      endCoalesce();
      const result = officialSubtractRooms(scene, picked.keepId, picked.cutterId);
      setStatus(result.status);
      if (result.ok) {
        setBooleanPick(EMPTY_OFFICIAL_TWO_ROOM_PICK);
        patchScene(() => result.scene);
        return;
      }
      setBooleanPick({ ...picked.state, kind: "subtract" });
      return;
    }
    const picked = applyOfficialRoomUnionPick(
      booleanPick,
      room.id,
      room.storeyId,
      scene.ui.activeStoreyId
    );
    if (picked.selectRoomId) {
      patchSceneUi((s) => ({
        ...s,
        ui: { ...s.ui, activeRoomId: picked.selectRoomId ?? null },
      }));
    }
    if (picked.kind !== "union") {
      setBooleanPick({ ...picked.state, kind: "union" });
      setStatus(picked.status);
      return;
    }
    endCoalesce();
    const result = officialUnionRooms(scene, picked.keepId, picked.removeId);
    setStatus(result.status);
    if (result.ok) {
      setBooleanPick(EMPTY_OFFICIAL_TWO_ROOM_PICK);
      patchScene(() => result.scene);
      return;
    }
    setBooleanPick({ ...picked.state, kind: "union" });
  }

  async function onUploadPhotometry(file: File | null) {
    if (!file) return;
    setUploading(true);
    setStatus(null);
    try {
      await officialWait.run(OFFICIAL_WAIT_COPY.importingPhotometry, async () => {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/luminaires", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) {
        setStatus(data.error || "Upload failed");
        return;
      }
      const imported = (Array.isArray(data.luminaires) && data.luminaires.length
        ? data.luminaires
        : data.luminaire
          ? [data.luminaire]
          : []) as LumRow[];
      if (imported.length === 0) {
        setStatus(data.error || "Upload failed");
        return;
      }
      await loadLibrary();
      for (const lum of imported) {
        await ensurePhotometry(lum.id);
      }
      const ids = imported.map((lum) => lum.id);
      patchScene((s) => ({
        ...s,
        fixtureLibraryIds: [
          ...s.fixtureLibraryIds,
          ...ids.filter((id) => !s.fixtureLibraryIds.includes(id)),
        ],
      }));
      const first = imported[0]!;
      setStatus(
        imported.length === 1
          ? `Imported “${first.name}” to project fixture list (not placed)`
          : `Imported ${imported.length} luminaires to project fixture list (not placed)`,
      );
      });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function addFromLibrary(luminaireId: string) {
    if (readOnly) return;
    if (!luminaireId) return;
    patchScene((s) => ({
      ...s,
      fixtureLibraryIds: s.fixtureLibraryIds.includes(luminaireId)
        ? s.fixtureLibraryIds
        : [...s.fixtureLibraryIds, luminaireId],
    }));
    void ensurePhotometry(luminaireId);
    setStatus("Added to project fixture list");
  }

  function placeAt(luminaireId: string, x: number, y: number, z?: number) {
    if (readOnly) return;
    const room = findRoomAt(scene.rooms, scene.ui.activeStoreyId, { x, y });
    if (!room) {
      setStatus("Drop inside a room outline");
      return;
    }
    const lib = library.find((l) => l.id === luminaireId);
    const photo = photoCache[luminaireId];
    const mountZ = z ?? room.heightM - 0.1;
    requestFixtureWrite([room.id], () => {
    void (async () => {
      try {
        const latest = latestRef.current;
        const out = await writeFixtureInstances(
          {
            scene: latest.scene,
            results: latest.results,
            drafts: [
              {
                luminaireId,
                storeyId: latest.scene.ui.activeStoreyId,
                roomId: room.id,
                name: lib?.name ?? photo?.description ?? "Fixture",
                position: { x, y, z: mountZ },
                rotationDeg: 0,
              },
            ],
            options: {
              runCalc: calcAfterPlace,
              calcScope: "room",
            },
          },
          writeCalcDeps()
        );
        const nextScene = focusActiveRoomAfterPlacement(out.scene, out.affectedRoomIds);
        recordUndoFromLatest();
        setScene(nextScene);
        setResults(out.results);
        setSelectedId(out.instanceIds[0] ?? null);
        const calcNote = postPlaceCalcStatusSuffix(
          {
            results: out.results,
            calcFailed: out.calcFailed ?? false,
            missingLuminaireIds: out.missingLuminaireIds ?? [],
            errorMessage: out.calcErrorMessage,
          },
          calcAfterPlace
        );
        setStatus(`Placed in ${room.name}${calcNote}`);
      } catch (e) {
        setStatus(e instanceof Error ? e.message : "Placement failed");
      }
    })();
    });
  }

  function requestFixtureWrite(roomIds: string[], apply: () => void) {
    if (readOnly) return;
    const decision = decideFixtureChange(latestRef.current.results, roomIds);
    if (decision.action === "apply") {
      apply();
      return;
    }
    pendingFixtureApplyRef.current = apply;
    setPendingDiscard({ kind: "fixture", roomIds: decision.roomIdsToClear });
  }

  function requestDiscardResultsCommand() {
    if (readOnly || calculating) return;
    const resultsNow = latestRef.current.results;
    const plan = planDiscardResults(resultsNow, "all", latestRef.current.scene.ui.activeRoomId);
    if (!plan.ok) {
      setStatus(formatDiscardResultsRefuseStatus(plan));
      return;
    }
    setPendingDiscard({
      kind: "command",
      scope: defaultDiscardResultsScope(resultsNow, latestRef.current.scene.ui.activeRoomId),
    });
  }

  function confirmDiscardResultsCommand(scope: DiscardResultsScope) {
    const resultsNow = latestRef.current.results;
    const plan = planDiscardResults(resultsNow, scope, latestRef.current.scene.ui.activeRoomId);
    if (!plan.ok) {
      setStatus(formatDiscardResultsRefuseStatus(plan));
      return;
    }
    recordUndoFromLatest();
    let next = clearResultsForRooms(resultsNow, plan.roomIds);
    if (scope === "all") {
      next = clearAllOutdoorResults(next);
      next = clearAllRoadResults(next);
      next = clearAllEscapeRouteResults(next);
      next = clearAllAntiPanicAreaResults(next);
      next = clearAllObtrusiveObserverResults(next);
      next = clearAllSportsResults(next);
    }
    setResults(next);
    setStatus(formatDiscardResultsDoneStatus(scope));
  }

  function confirmDiscardResults() {
    if (readOnly) return;
    const pending = pendingDiscard;
    setPendingDiscard(null);
    if (!pending) return;
    if (pending.kind === "command") {
      pendingFixtureApplyRef.current = null;
      confirmDiscardResultsCommand(pending.scope);
      return;
    }
    const apply = pendingFixtureApplyRef.current;
    pendingFixtureApplyRef.current = null;
    setResults((r) => clearResultsForRooms(r, pending.roomIds));
    apply?.();
  }

  function cancelDiscardResults() {
    pendingFixtureApplyRef.current = null;
    setPendingDiscard(null);
  }

  function beginMoveInstance(instanceId: string): boolean {
    if (readOnly) return false;
    const inst = latestRef.current.scene.instances.find((i) => i.instanceId === instanceId);
    const roomIds = inst?.roomId ? [inst.roomId] : [];
    const decision = decideFixtureChange(latestRef.current.results, roomIds);
    if (decision.action === "apply") return true;
    pendingFixtureApplyRef.current = null;
    setPendingDiscard({ kind: "fixture", roomIds: decision.roomIdsToClear });
    return false;
  }

  function updateInstanceRotation(instanceId: string, rotationDeg: number) {
    if (readOnly) return;
    const nextDeg = normalizeRotationDeg(rotationDeg);
    const inst = latestRef.current.scene.instances.find((i) => i.instanceId === instanceId);
    requestFixtureWrite(inst?.roomId ? [inst.roomId] : [], () => {
      patchScene((s) => ({
        ...s,
        instances: s.instances.map((i) =>
          i.instanceId === instanceId ? { ...i, rotationDeg: nextDeg } : i
        ),
      }));
    });
  }

  function beginRotateInstance(instanceId: string): boolean {
    return beginMoveInstance(instanceId);
  }

  /** Continuous Top-view arrow drag after beginRotateInstance has cleared the results gate. */
  function rotateInstance(instanceId: string, rotationDeg: number) {
    if (readOnly) return;
    const nextDeg = normalizeRotationDeg(rotationDeg);
    if (coalesceRef.current !== "drag") {
      beginCoalesce("drag");
      const end = () => {
        if (coalesceRef.current === "drag") coalesceRef.current = null;
        window.removeEventListener("mouseup", end);
      };
      window.addEventListener("mouseup", end);
    }
    const current = latestRef.current.scene.instances.find((i) => i.instanceId === instanceId);
    const clearIds = [current?.roomId].filter((id): id is string => Boolean(id));
    if (clearIds.length) {
      setResults((r) => clearResultsForRooms(r, clearIds));
    }
    patchScene((s) => ({
      ...s,
      instances: s.instances.map((i) =>
        i.instanceId === instanceId ? { ...i, rotationDeg: nextDeg } : i
      ),
    }));
  }

  function updateInstancePosition(instanceId: string, axis: "x" | "y" | "z", value: number) {
    if (readOnly) return;
    const inst = latestRef.current.scene.instances.find((i) => i.instanceId === instanceId);
    requestFixtureWrite(inst?.roomId ? [inst.roomId] : [], () => {
      patchScene((s) => ({
        ...s,
        instances: s.instances.map((i) =>
          i.instanceId === instanceId
            ? { ...i, position: { ...i.position, [axis]: value } }
            : i
        ),
      }));
    });
  }

  function removeInstance(instanceId: string) {
    if (readOnly) return;
    const inst = latestRef.current.scene.instances.find((i) => i.instanceId === instanceId);
    requestFixtureWrite(inst?.roomId ? [inst.roomId] : [], () => {
      patchScene((s) => ({
        ...s,
        instances: s.instances.filter((i) => i.instanceId !== instanceId),
      }));
      setSelectedId((id) => (id === instanceId ? null : id));
    });
  }

  function sameStoredPolygon(a: { x: number; y: number }[] | undefined, b: { x: number; y: number }[] | undefined) {
    return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  }

  function previewRoomPolygonEdit(roomId: string, polygon: { x: number; y: number }[]) {
    const prev = scene.rooms.find((room) => room.id === roomId)?.polygon;
    const next = officialSetRoomPolygon(scene, roomId, polygon);
    return officialRebindOpeningsOnHost(next, { hostKind: "room", hostId: roomId }, prev, polygon);
  }

  /**
   * Room reshape or room / storey move: clear the edited rooms and their door-connected rooms,
   * plus the storey emergency results (routes and areas stay in world coordinates).
   * fixturesMoved: the room's fixtures moved too, which also changes outdoor, road, sports, and obtrusive results.
   */
  function clearResultsForRoomGeometryChange(
    roomIds: string[],
    storeyIds: string[],
    after: ProjectSceneV2,
    fixturesMoved: boolean
  ) {
    if (readOnly) return;
    const ids = doorConnectedRoomIds(roomIds, [scene, after]);
    const storeys = [...new Set(storeyIds)];
    if (!ids.length && !storeys.length) return;
    setResults((r) => {
      let next = ids.length ? clearResultsForRooms(r, ids) : r;
      if (storeys.length) {
        next = clearEscapeRouteResultsForStoreys(next, storeys);
        next = clearAntiPanicAreaResultsForStoreys(next, storeys);
        if (fixturesMoved) {
          next = clearOutdoorResultsForStoreys(next, storeys);
          next = clearRoadResultsForStoreys(next, storeys);
          next = clearSportsResultsForStoreys(next, storeys);
          next = clearObtrusiveObserverResultsForStoreys(next, storeys);
        }
      }
      return next;
    });
  }

  function moveRoom(roomId: string, dx: number, dy: number) {
    if (readOnly) return;
    if (dx === 0 && dy === 0) return;
    if (coalesceRef.current !== "drag") {
      beginCoalesce("drag");
      const end = () => {
        if (coalesceRef.current === "drag") coalesceRef.current = null;
        window.removeEventListener("mouseup", end);
      };
      window.addEventListener("mouseup", end);
    }
    const movedRoom = scene.rooms.find((room) => room.id === roomId) ?? null;
    const afterMove = officialTranslateRoom(scene, roomId, dx, dy);
    patchScene((s) => officialTranslateRoom(s, roomId, dx, dy));
    if (movedRoom && afterMove !== scene) {
      const hasFixtures = scene.instances.some((i) => i.roomId === roomId);
      clearResultsForRoomGeometryChange([roomId], [movedRoom.storeyId], afterMove, hasFixtures);
    }
  }

  function setRoomPolygon(
    roomId: string,
    polygon: { x: number; y: number }[],
    opts?: { discrete?: boolean }
  ) {
    const polygonRoom = scene.rooms.find((room) => room.id === roomId) ?? null;
    const afterPolygon = previewRoomPolygonEdit(roomId, polygon);
    const polygonChanged =
      !!polygonRoom &&
      (!sameStoredPolygon(
        polygonRoom.polygon,
        afterPolygon.rooms.find((room) => room.id === roomId)?.polygon
      ) ||
        JSON.stringify([scene.windows ?? [], scene.doors ?? [], scene.skylights ?? []]) !==
          JSON.stringify([afterPolygon.windows ?? [], afterPolygon.doors ?? [], afterPolygon.skylights ?? []]));
    const clearPolygon = () => {
      if (polygonRoom && polygonChanged) {
        clearResultsForRoomGeometryChange([roomId], [polygonRoom.storeyId], afterPolygon, false);
      }
    };
    if (opts?.discrete) {
      endCoalesce();
      patchScene((s) => {
        const prev = s.rooms.find((room) => room.id === roomId)?.polygon;
        const next = officialSetRoomPolygon(s, roomId, polygon);
        return officialRebindOpeningsOnHost(next, { hostKind: "room", hostId: roomId }, prev, polygon);
      });
      clearPolygon();
      return;
    }
    if (coalesceRef.current !== "drag") {
      beginCoalesce("drag");
      const end = () => {
        if (coalesceRef.current === "drag") coalesceRef.current = null;
        window.removeEventListener("mouseup", end);
      };
      window.addEventListener("mouseup", end);
    }
    patchScene((s) => {
      const prev = s.rooms.find((room) => room.id === roomId)?.polygon;
      const next = officialSetRoomPolygon(s, roomId, polygon);
      return officialRebindOpeningsOnHost(next, { hostKind: "room", hostId: roomId }, prev, polygon);
    });
    clearPolygon();
  }

  function moveStorey(storeyId: string, dx: number, dy: number) {
    if (readOnly) return;
    if (dx === 0 && dy === 0) return;
    if (coalesceRef.current !== "drag") {
      beginCoalesce("drag");
      const end = () => {
        if (coalesceRef.current === "drag") coalesceRef.current = null;
        window.removeEventListener("mouseup", end);
      };
      window.addEventListener("mouseup", end);
    }
    const storeyRoomIds = scene.rooms.filter((room) => room.storeyId === storeyId).map((room) => room.id);
    const afterStorey = officialTranslateStorey(scene, storeyId, dx, dy);
    patchScene((s) => officialTranslateStorey(s, storeyId, dx, dy));
    if (storeyRoomIds.length && afterStorey !== scene) {
      const hasFixtures = scene.instances.some((i) => i.roomId != null && storeyRoomIds.includes(i.roomId));
      clearResultsForRoomGeometryChange(storeyRoomIds, [storeyId], afterStorey, hasFixtures);
    }
  }

  function moveInstance(instanceId: string, x: number, y: number, z?: number) {
    if (readOnly) return;
    if (coalesceRef.current !== "drag") {
      beginCoalesce("drag");
      const end = () => {
        if (coalesceRef.current === "drag") coalesceRef.current = null;
        window.removeEventListener("mouseup", end);
      };
      window.addEventListener("mouseup", end);
    }
    const currentScene = latestRef.current.scene;
    const current = currentScene.instances.find((i) => i.instanceId === instanceId);
    const room =
      findRoomAt(currentScene.rooms, currentScene.ui.activeStoreyId, { x, y }) ??
      currentScene.rooms.find((r) => r.id === current?.roomId) ??
      null;
    const clearIds = [current?.roomId, room?.id].filter((id): id is string => Boolean(id));
    if (clearIds.length) {
      setResults((r) => clearResultsForRooms(r, clearIds));
    }
    patchScene((s) => ({
      ...s,
      instances: s.instances.map((i) => {
        if (i.instanceId !== instanceId) return i;
        const nextRoom =
          findRoomAt(s.rooms, s.ui.activeStoreyId, { x, y }) ??
          s.rooms.find((r) => r.id === i.roomId) ??
          null;
        return {
          ...i,
          position: {
            x,
            y,
            z: z ?? i.position.z,
          },
          roomId: nextRoom?.id ?? i.roomId,
        };
      }),
    }));
  }

  async function importPlan(file: File | null) {
    if (!file) return;
    setUploading(true);
    try {
      await officialWait.run(OFFICIAL_WAIT_COPY.importingPlan, async () => {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`/api/projects/${projectId}/assets`, {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus(data.error || "Import failed / 匯入失敗");
        return;
      }
      if (data.ifcScene) {
        // Merge IFC storeys/rooms, keep fixture library
        recordUndoFromLatest();
        setScene((s) => ({
          ...data.ifcScene,
          fixtureLibraryIds: s.fixtureLibraryIds,
          instances: s.instances,
          version: 2 as const,
        }));
        setAssets((a) => [data.asset, ...a]);
        const warn = Array.isArray(data.warnings) ? data.warnings.filter(Boolean) : [];
        const base =
          "IFC imported — storeys/spaces loaded / 已匯入 IFC — 已載入樓層／空間";
        setStatus(warn.length ? base + " · " + warn.join(" ") : base);
        return;
      }
      if (data.warnings?.length) setStatus(data.warnings.join(" "));

      const asset = data.asset as AssetRow;
      const rasterAsset = data.rasterAsset as AssetRow | null | undefined;
      const raster = data.raster as
        | {
            widthPx: number;
            heightPx: number;
            rasterDpi: number;
            pageCount: number;
            pageIndex: number;
          }
        | null
        | undefined;
      const meta = JSON.parse(asset.metaJson || "{}") as {
        entities?: DxfEntity[];
        layers?: OfficialDxfLayer[];
        widthPx?: number;
        heightPx?: number;
        pageCount?: number;
        metersPerUnit?: number;
        insunits?: number | null;
      };
      if (
        Array.isArray(meta.entities) &&
        meta.entities.length &&
        (meta as { displayOnlyEntities?: boolean }).displayOnlyEntities !== true
      ) {
        cadSourceEntitiesByAssetRef.current.set(asset.id, meta.entities);
      }
      setAssets((a) => [
        ...(rasterAsset ? [assetRowWithoutCadSourceEntities(rasterAsset)] : []),
        assetRowWithoutCadSourceEntities(asset),
        ...a,
      ]);
      const pixelSize =
        asset.kind === "image" ? await readImagePixelSize(file) : null;
      let sourceWidthPx = pixelSize?.width ?? raster?.widthPx ?? meta.widthPx;
      let sourceHeightPx = pixelSize?.height ?? raster?.heightPx ?? meta.heightPx;
      const underlayId = nid("underlay");
      patchScene((s) => ({
        ...s,
        underlays: [
          ...s.underlays.filter((u) => u.storeyId !== s.ui.activeStoreyId),
          officialImportedUnderlay({
            id: underlayId,
            storeyId: s.ui.activeStoreyId,
            assetId: asset.id,
            assetKind: asset.kind,
            sourceWidthPx,
            sourceHeightPx,
            dxfEntities: meta.entities
              ? officialCompressCadEntities(
                  officialExtractVisibleCadEntities(
                    meta.entities,
                    Array.isArray((meta as { defaultHiddenLayers?: string[] }).defaultHiddenLayers)
                      ? (meta as { defaultHiddenLayers: string[] }).defaultHiddenLayers
                      : []
                  )
                )
              : meta.entities,
            metersPerUnit: officialMetersPerUnitFromAssetMeta(meta) ?? meta.metersPerUnit,
            hiddenLayers: Array.isArray((meta as { defaultHiddenLayers?: string[] }).defaultHiddenLayers)
              ? (meta as { defaultHiddenLayers: string[] }).defaultHiddenLayers
              : [],
            dxfLayers: meta.layers,
            pageIndex: raster?.pageIndex ?? 0,
            pageRasterAssetId: rasterAsset?.id,
            rasterDpi: raster?.rasterDpi,
            pdfPageCount: raster?.pageCount ?? meta.pageCount,
          }),
        ],
      }));
      setLayerDraftHidden(null);
      if (asset.kind === "dwg") {
        setStatus(`${OFFICIAL_DWG_IMPORTED_STATUS} / 已從 DWG 匯入圖則。`);
      } else if (asset.kind === "pdf") {
        const extraWarnings = (data.warnings as string[] | undefined)?.filter(
          (w: string) => w !== "PDF rasterized for display"
        );
        const tipEn = data.warnings?.includes("PDF rasterized for display")
          ? "PDF rasterized for display — use calibrate tool for scale"
          : "PDF imported — use calibrate tool for scale";
        const tipZh = data.warnings?.includes("PDF rasterized for display")
          ? "PDF 已光柵化以供顯示 — 請用校正比例工具設定比例"
          : "已匯入 PDF — 請用校正比例工具設定比例";
        const extra = extraWarnings?.length ? ` (${extraWarnings.join("; ")})` : "";
        setStatus(`${tipEn}${extra} / ${tipZh}${extra}`);
      } else if (asset.kind === "image" && !(sourceWidthPx && sourceHeightPx)) {
        setStatus("Plan imported, but image size could not be read — re-import if distorted. / 已匯入圖則，但無法讀取影像尺寸 — 若變形請重新匯入。");
      } else {
        setStatus(`Plan imported (${asset.kind}). Use calibrate tool to set scale. / 已匯入圖則（${asset.kind}）。請用校正比例工具設定比例。`);
      }
      if (officialShouldAskBuildAfterPlanImport(scene, asset.kind, readOnly)) {
        setAskBuildAfterPlanOpen(true);
      }
      });
    } finally {
      setUploading(false);
      if (planRef.current) planRef.current.value = "";
      setPlanPickName(null);
    }
  }

  // Clipboard image import: Ctrl+V / Cmd+V with an image on the clipboard imports
  // it as the active storey's plan underlay, through the same path as Import plan.
  const clipboardPlanImportRef = useRef<(file: File) => void>(() => {});
  clipboardPlanImportRef.current = (file) => {
    if (readOnly) {
      setStatus("View only · plans cannot be imported / 唯讀 · 不能匯入圖則");
      return;
    }
    if (uploading) {
      setStatus("A plan import is already running. / 圖則匯入正在進行中。");
      return;
    }
    void importPlan(file);
  };
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (isTypingField(e.target)) return;
      const dt = e.clipboardData;
      if (!dt) return;
      let file: File | null = null;
      for (const item of Array.from(dt.items ?? [])) {
        if (item.kind === "file" && item.type.startsWith("image/")) {
          file = item.getAsFile();
          if (file) break;
        }
      }
      if (!file) {
        for (const f of Array.from(dt.files ?? [])) {
          if (f.type.startsWith("image/")) {
            file = f;
            break;
          }
        }
      }
      if (!file) return;
      e.preventDefault();
      const ext =
        file.type === "image/jpeg"
          ? "jpg"
          : file.type === "image/webp"
            ? "webp"
            : file.type === "image/bmp" || file.type === "image/x-ms-bmp"
              ? "bmp"
              : file.type === "image/gif"
                ? "gif"
                : file.type === "image/tiff"
                  ? "tif"
                  : "png";
      const named =
        file.name && /\.(png|jpe?g|webp|bmp|gif|tiff?)$/i.test(file.name)
          ? file
          : new File([file], `clipboard-plan.${ext}`, { type: file.type || "image/png" });
      clipboardPlanImportRef.current(named);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  function cadSourceEntitiesFromAsset(assetId?: string | null): DxfEntity[] {
    if (!assetId) return [];
    const cached = cadSourceEntitiesByAssetRef.current.get(assetId);
    if (cached && cached.length) return cached;
    const planAsset = assets.find((a) => a.id === assetId);
    if (!planAsset) return [];
    try {
      const meta = JSON.parse(planAsset.metaJson || "{}") as { entities?: DxfEntity[] };
      if (Array.isArray(meta.entities) && meta.entities.length) {
        cadSourceEntitiesByAssetRef.current.set(assetId, meta.entities);
        return meta.entities;
      }
    } catch {
      /* fall through */
    }
    return [];
  }

  function cadSourceEntities(target = underlay): DxfEntity[] {
    if (!target) return [];
    const fromAsset = cadSourceEntitiesFromAsset(target.assetId);
    if (fromAsset.length) return fromAsset;
    return target.dxfEntities ?? [];
  }

  function planLayerTable(target = underlay): OfficialDxfLayer[] | undefined {
    if (!target) return undefined;
    if (officialHasCadLayerTable(target.dxfLayers)) return target.dxfLayers;
    const planAsset = assets.find((a) => a.id === target.assetId);
    if (!planAsset) return target.dxfLayers;
    try {
      const meta = JSON.parse(planAsset.metaJson || "{}") as { layers?: OfficialDxfLayer[] };
      if (officialHasCadLayerTable(meta.layers)) return meta.layers;
    } catch {
      /* use the underlay table */
    }
    return target.dxfLayers;
  }

  async function ensureCadSourceEntities(target = underlay): Promise<DxfEntity[]> {
    if (!target) return [];
    const local = cadSourceEntitiesFromAsset(target.assetId);
    if (local.length) return local;
    const scope = officialAssetCacheScope({ cacheUserId, shareBasePath });
    if (scope && target.assetId) {
      const cached = await officialReadCachedCadSourceEntities(scope, projectId, target.assetId);
      if (Array.isArray(cached) && cached.length) {
        const entities = cached as DxfEntity[];
        cadSourceEntitiesByAssetRef.current.set(target.assetId, entities);
        return entities;
      }
    }
    if (readOnly || shareBasePath || !target.assetId) {
      return target.dxfEntities ?? [];
    }
    const res = await fetch(
      `/api/projects/${projectId}/assets/${target.assetId}/cad-source-entities`
    );
    let data: { entities?: DxfEntity[]; error?: string } = {};
    try {
      data = (await res.json()) as { entities?: DxfEntity[]; error?: string };
    } catch {
      /* use the status below */
    }
    if (!res.ok || !Array.isArray(data.entities) || !data.entities.length) {
      throw new Error(data.error || "Could not update plan layers / 無法更新圖則圖層");
    }
    cadSourceEntitiesByAssetRef.current.set(target.assetId, data.entities);
    if (scope) {
      void officialWriteCachedCadSourceEntities({
        userId: scope,
        projectId,
        assetId: target.assetId,
        entities: data.entities,
      });
    }
    return data.entities;
  }

  function setActiveUnderlayVisible(visible: boolean) {
    if (!underlay) return;
    patchScene((s) => ({
      ...s,
      underlays: s.underlays.map((u) => (u.id === underlay.id ? { ...u, visible } : u)),
    }));
  }

  function renderShowPlanToggle() {
    if (!underlay) return null;
    return (
      <label className="flex items-center gap-2 text-xs text-[#d5e2e8]" data-show-plan="">
        <input
          type="checkbox"
          className="shrink-0"
          checked={officialUnderlayDisplayVisible(underlay)}
          onChange={(event) => setActiveUnderlayVisible(event.target.checked)}
        />
        <span>{tx("Show plan / 顯示圖則")}</span>
      </label>
    );
  }

  function renderCurrentPlanFile() {

    if (!underlay) return null;
    const planAsset = assets.find((a) => a.id === underlay.assetId);
    if (!planAsset) return null;
    const uploaded = officialFormatPlanUploadAt(
      planAsset.createdAt,
      lang === "zh" ? "zh-Hant-HK" : "en-HK"
    );
    return (
      <div className="text-[10px] text-[var(--muted)] leading-snug space-y-1">
        <p className="truncate" title={planAsset.fileName}>
          {planAsset.fileName}
        </p>
        {uploaded ? <p>{tx(`Uploaded ${uploaded} / 上載於 ${uploaded}`)}</p> : null}
        <a
          className="btn btn-secondary !text-xs"
          href={officialPlanAssetFileUrl(assetApiBase, planAsset.id, { download: true })}
          download={planAsset.fileName}
        >
          {tx("Download / 下載")}
        </a>
      </div>
    );
  }

  async function backfillPlanCadLayers(assetId: string, underlayId: string) {
    if (readOnly || shareBasePath) return;
    setUploading(true);
    try {
      await officialWait.run(OFFICIAL_WAIT_COPY.backfillingPlanLayers, async () => {
        const res = await fetch(`/api/projects/${projectId}/assets/${assetId}/cad-layers`, {
          method: "POST",
        });
        let data: { asset?: AssetRow; error?: string } = {};
        try {
          data = (await res.json()) as { asset?: AssetRow; error?: string };
        } catch {
          /* use the fallback status below */
        }
        if (!res.ok || !data.asset) {
          setStatus(data.error || "Could not update plan layers / 無法更新圖則圖層");
          return;
        }
        const asset = data.asset;
        let nextMeta: {
          entities?: DxfEntity[];
          layers?: OfficialDxfLayer[];
          displayOnlyEntities?: boolean;
          defaultHiddenLayers?: string[];
        } = {};
        try {
          nextMeta = JSON.parse(asset.metaJson || "{}") as typeof nextMeta;
        } catch {
          nextMeta = {};
        }
        const displayEntities =
          Array.isArray((data as { displayEntities?: DxfEntity[] }).displayEntities) &&
          (data as { displayEntities?: DxfEntity[] }).displayEntities!.length
            ? (data as { displayEntities: DxfEntity[] }).displayEntities
            : Array.isArray(nextMeta.entities)
              ? nextMeta.entities
              : [];
        const defaultHidden =
          Array.isArray((data as { defaultHiddenLayers?: string[] }).defaultHiddenLayers)
            ? (data as { defaultHiddenLayers: string[] }).defaultHiddenLayers
            : Array.isArray(nextMeta.defaultHiddenLayers)
              ? nextMeta.defaultHiddenLayers
              : null;
        // Display-only linework must not be cached as the full CAD source.
        if (
          Array.isArray(nextMeta.entities) &&
          nextMeta.entities.length &&
          nextMeta.displayOnlyEntities !== true &&
          !(data as { displayEntities?: DxfEntity[] }).displayEntities
        ) {
          cadSourceEntitiesByAssetRef.current.set(asset.id, nextMeta.entities);
        }
        setAssets((rows) =>
          rows.map((row) => (row.id === asset.id ? assetRowWithoutCadSourceEntities(asset) : row))
        );
        patchScene(
          (s) => ({
            ...s,
            underlays: s.underlays.map((u) => {
              if (u.id !== underlayId) return u;
              const hiddenLayers = defaultHidden ?? u.hiddenLayers ?? [];
              const patched = {
                ...u,
                dxfLayers: Array.isArray(nextMeta.layers) ? nextMeta.layers : u.dxfLayers,
                hiddenLayers,
              };
              if (
                displayEntities.length > 0 &&
                (officialCadEntitiesLackLayerNames(u.dxfEntities) ||
                  nextMeta.displayOnlyEntities === true ||
                  Array.isArray((data as { displayEntities?: DxfEntity[] }).displayEntities))
              ) {
                patched.dxfEntities = officialCompressCadEntities(
                  officialExtractVisibleCadEntities(displayEntities, hiddenLayers)
                );
              }
              return patched;
            }),
          }),
          { recordUndo: false }
        );
      });
    } finally {
      setUploading(false);
    }
  }

  async function applyPlanLayers() {
    if (readOnly || !underlay || !officialHasParsedCadLinework(underlay)) return;
    const hidden = layerDraftHidden ?? underlay.hiddenLayers ?? [];
    setUploading(true);
    try {
      await officialWait.run(OFFICIAL_WAIT_COPY.applyingPlanLayers, async () => {
        let compressed: DxfEntity[] = [];
        try {
          if (!underlay.assetId) {
            setStatus("Could not update plan layers / 無法更新圖則圖層");
            return;
          }
          const res = await fetch(
            `/api/projects/${projectId}/assets/${underlay.assetId}/cad-visible-entities`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ hiddenLayers: hidden }),
            }
          );
          let payload: { entities?: DxfEntity[]; error?: string } = {};
          try {
            payload = (await res.json()) as { entities?: DxfEntity[]; error?: string };
          } catch {
            /* fallback below */
          }
          if (!res.ok || !Array.isArray(payload.entities)) {
            setStatus(payload.error || "Could not update plan layers / 無法更新圖則圖層");
            return;
          }
          compressed = officialCompressCadEntities(payload.entities);
        } catch (error) {
          setStatus(error instanceof Error ? error.message : "Could not update plan layers / 無法更新圖則圖層");
          return;
        }
        patchScene((s) => ({
          ...s,
          underlays: s.underlays.map((u) =>
            u.id === underlay.id
              ? { ...u, dxfEntities: compressed, hiddenLayers: hidden }
              : u
          ),
        }));
        setLayerDraftHidden(null);
        setStatus("Plan layers updated / 已更新圖則圖層");
      });
    } finally {
      setUploading(false);
    }
  }

  function onCalibrate(
    a: { x: number; y: number },
    b: { x: number; y: number }
  ) {
    const distM = Math.hypot(b.x - a.x, b.y - a.y);
    const real = Number(calibDist);
    if (!(real > 0) || !(distM > 1e-6) || !underlay) return;
    // Uniform meters-per-pixel scale — preserves import aspect ratio on both axes.
    const next = applyUnderlayCalibration(underlay, a, b, real);
    if (!next) return;
    patchScene((s) => ({
      ...s,
      underlays: s.underlays.map((u) => (u.id === underlay.id ? next : u)),
      ui: { ...s.ui, tool: "select" },
    }));
    setStatus(`Calibrated: ${real} m across selection / 已校正：選取範圍為 ${real} 米`);
  }

  async function setPdfUnderlayPage(pageIndex: number) {
    if (!underlay || underlay.kind !== "pdf") return;
    setUploading(true);
    setStatus(null);
    try {
      await officialWait.run(OFFICIAL_WAIT_COPY.rasterizingPdf, async () => {
      const res = await fetch(
        `/api/projects/${projectId}/assets/${underlay.assetId}/pdf-raster`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pageIndex }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setStatus(data.error || "PDF page raster failed / 無法產生 PDF 頁光柵");
        return;
      }
      const rasterAsset = data.rasterAsset as AssetRow;
      const raster = data.raster as {
        widthPx: number;
        heightPx: number;
        rasterDpi: number;
        pageCount: number;
        pageIndex: number;
      };
      setAssets((a) => [rasterAsset, ...a.filter((x) => x.id !== rasterAsset.id)]);
      patchScene((s) => ({
        ...s,
        underlays: s.underlays.map((u) =>
          u.id === underlay.id
            ? {
                ...u,
                pageIndex: raster.pageIndex,
                pageRasterAssetId: rasterAsset.id,
                rasterDpi: raster.rasterDpi,
                pdfPageCount: raster.pageCount,
                sourceWidthPx: raster.widthPx,
                sourceHeightPx: raster.heightPx,
              }
            : u
        ),
      }));
      const extra = (data.warnings as string[] | undefined)?.join("; ");
      setStatus(
        extra
          ? `PDF page ${raster.pageIndex + 1} rasterized — ${extra} / PDF 第 ${raster.pageIndex + 1} 頁已光柵化 — ${extra}`
          : `PDF page ${raster.pageIndex + 1} rasterized for display / PDF 第 ${raster.pageIndex + 1} 頁已光柵化以供顯示`
      );
      });
    } finally {
      setUploading(false);
    }
  }

  const persistUnderlaySourceSize = useCallback(
    (widthPx: number, heightPx: number) => {
      if (!(widthPx > 0 && heightPx > 0)) return;
      setScene((s) => {
        const active = s.underlays.find((u) => u.storeyId === s.ui.activeStoreyId);
        if (!active) return s;
        if (
          active.sourceWidthPx === widthPx &&
          active.sourceHeightPx === heightPx
        ) {
          return s;
        }
        const needsLegacyScale =
          !(
            typeof active.sourceWidthPx === "number" &&
            active.sourceWidthPx > 0 &&
            typeof active.sourceHeightPx === "number" &&
            active.sourceHeightPx > 0
          );
        return {
          ...s,
          underlays: s.underlays.map((u) =>
            u.id === active.id
              ? {
                  ...u,
                  sourceWidthPx: widthPx,
                  sourceHeightPx: heightPx,
                  metersPerUnit: needsLegacyScale
                    ? legacyScaleToMetersPerPixel(u.metersPerUnit, widthPx)
                    : u.metersPerUnit,
                }
              : u
          ),
        };
      });
    },
    []
  );

  function currentCalcViewQuery(): CalcViewQuery | null {
    const storeyId = scene.ui.activeStoreyId;
    const storey = scene.storeys.find((s) => s.id === storeyId);
    const elevationM = storey?.elevationM ?? 0;
    const mode = scene.ui.viewMode === "bottom" ? "top" : scene.ui.viewMode;
    if (mode === "top") {
      const aabb = topViewQueryApiRef.current?.getVisibleWorldAabb() ?? null;
      if (!aabb) return null;
      return { kind: "plan", aabb, storeyId };
    }
    if (mode === "front" || mode === "side") {
      const range = elevViewQueryApiRef.current?.getVisibleRange() ?? null;
      if (!range) return null;
      return { kind: "elevation", range, storeyId, elevationM };
    }
    if (mode === "persp3d") {
      const frustum = scene3dViewQueryApiRef.current?.getFrustumQuery() ?? null;
      if (!frustum) {
        // Fallback when the WebGL bridge has not published yet: use the last orbit pose.
        const cam = camera3dRef.current;
        if (!cam) return null;
        return {
          kind: "persp3d",
          frustum: {
            position: cam.position,
            target: cam.target,
            fovDeg: 45,
            aspect: 1.5,
            near: 0.05,
            far: 800,
            mirrorPivotX: cam.target[0],
          },
          storeyId,
          elevationM,
          isolateRoomId: scene.ui.activeRoomId ?? null,
        };
      }
      return {
        kind: "persp3d",
        frustum,
        storeyId,
        elevationM,
        isolateRoomId: scene.ui.activeRoomId ?? null,
      };
    }
    return null;
  }

  async function runCalc(scope: CalcScope) {
    if (readOnly) return;
    const viewQuery = scope === "view" ? currentCalcViewQuery() : null;
    const plan = planCalcRooms(scene, scope, viewQuery);
    if (!plan.ok) {
      setStatus(formatCalcEmptyError(plan));
      return;
    }
    setCalcTarget(scope);
    setCalculating(true);
    setStatus(formatCalcBusyStatus(scope));
    try {
      await officialWait.run(OFFICIAL_WAIT_COPY.calculating, async () => {
      const calc = await runOfficialClientCalc(
        scene,
        results,
        scope,
        writeCalcDeps(),
        { luminaireNames: luminaireNameMap(), bilingual: true, viewQuery }
      );
      if (!calc.ok) {
        setStatus(calc.status);
        return;
      }
      recordUndoFromLatest();
      setResults(calc.results);
      setStatus(calc.status);
      });
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Calculation failed");
    } finally {
      setCalculating(false);
      setCalcTarget(null);
    }
  }

  async function runRcpDetect() {
    if (!underlay?.pageRasterAssetId && underlay?.kind !== "image") {
      setStatus("Import a rasterized PDF or image plan first");
      return;
    }
    if (!underlay?.sourceWidthPx || !underlay.sourceHeightPx) {
      setStatus("Plan raster size unknown — re-import the underlay");
      return;
    }
    setRcpDetecting(true);
    setRcpWarnings([]);
    setStatus("Detecting fixture codes (local OCR)…");
    try {
      await officialWait.run(OFFICIAL_WAIT_COPY.detectingCodes, async () => {
      const res = await fetch(`/api/projects/${projectId}/rcp-detect`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ underlayId: underlay.id, allowCloud: false }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus(data.error || "Detect failed");
        return;
      }
      patchScene((s) => ({ ...s, rcpProposals: data.proposals ?? [] }));
      setRcpWarnings(data.warnings ?? []);
      setShowRcpOverlay(true);
      const n = (data.proposals as unknown[])?.length ?? 0;
      setStatus(n ? `Detected ${n} code proposal(s) (local OCR)` : "No codes detected — see warnings");
      });
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Detect failed");
    } finally {
      setRcpDetecting(false);
    }
  }

  async function runRcpCommit(options: {
    replaceExistingFromDetect: boolean;
    calcAfterCommit: boolean;
  }) {
    const latest = latestRef.current;
    const plan = planRcpCommit({
      proposals: latest.scene.rcpProposals ?? [],
      rules: latest.scene.fixtureCodeMap ?? [],
      rooms: latest.scene.rooms,
      storeyId: latest.scene.ui.activeStoreyId,
      luminaireNames: codeMapLuminaireNames,
      scene: latest.scene,
    });
    const roomIds = plan.drafts.map((d) => d.roomId);
    if (options.replaceExistingFromDetect) {
      for (const inst of latest.scene.instances) {
        if (inst.rcpProposalId && inst.storeyId === latest.scene.ui.activeStoreyId && inst.roomId) {
          roomIds.push(inst.roomId);
        }
      }
    }
    requestFixtureWrite(roomIds, () => {
      void runRcpCommitNow(options);
    });
  }

  async function runRcpCommitNow(options: {
    replaceExistingFromDetect: boolean;
    calcAfterCommit: boolean;
  }) {
    setRcpCommitting(true);
    try {
      await officialWait.run(OFFICIAL_WAIT_COPY.committingRcp, async () => {
      const latest = latestRef.current;
      const out = await commitAcceptedRcpProposals(
        {
          scene: latest.scene,
          results: latest.results,
          proposals: latest.scene.rcpProposals ?? [],
          rules: latest.scene.fixtureCodeMap ?? [],
          luminaireNames: codeMapLuminaireNames,
          options: {
            replaceExistingFromDetect: options.replaceExistingFromDetect,
            runCalc: options.calcAfterCommit,
            calcScope: "room",
          },
        },
        writeCalcDeps()
      );
      recordUndoFromLatest();
      setScene(out.scene);
      setResults(out.results);
      if (out.instanceIds.length === 0) {
        setStatus(
          out.skippedOutside.length
            ? `No fixtures placed — ${out.skippedOutside.length} outside room`
            : "Nothing to commit"
        );
        return;
      }
      let msg = `Committed ${out.instanceIds.length} fixture(s) from RCP / 已提交 ${out.instanceIds.length} 個燈具`;
      if (out.skippedOutside.length) {
        msg += ` · skipped ${out.skippedOutside.length} outside room`;
      }
      if (options.calcAfterCommit && out.calcFailed) {
        msg += out.calcErrorMessage
          ? ` · ${out.calcErrorMessage}`
          : " · calc failed (fixtures kept) / 計算失敗（燈具已保留）";
      } else if (options.calcAfterCommit) {
        msg += " · calculated / 已計算";
      }
      setStatus(msg);
      setSelectedId(out.instanceIds[out.instanceIds.length - 1] ?? null);
      });
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Commit failed");
    } finally {
      setRcpCommitting(false);
    }
  }

  async function runScheduleCommit(options: { calcAfterCommit: boolean }) {
    const latest = latestRef.current;
    const blockedReason = scheduleCommitBlockedReason(scheduleRows);
    if (blockedReason) {
      setStatus(blockedReason);
      return;
    }
    const plan = planScheduleCommit(scheduleRows, latest.scene, luminaireNameMap());
    requestFixtureWrite(
      plan.drafts.map((d) => d.roomId),
      () => {
        void runScheduleCommitNow(options);
      }
    );
  }

  async function runScheduleCommitNow(options: { calcAfterCommit: boolean }) {
    setScheduleCommitting(true);
    try {
      await officialWait.run(OFFICIAL_WAIT_COPY.importingSchedule, async () => {
      const latest = latestRef.current;
      const out = await commitScheduleImport(
        {
          scene: latest.scene,
          results: latest.results,
          rows: scheduleRows,
          luminaireNames: luminaireNameMap(),
          runCalc: options.calcAfterCommit,
        },
        writeCalcDeps()
      );
      if (out.blockedReason) {
        setStatus(out.blockedReason);
        return;
      }
      recordUndoFromLatest();
      setScene(out.scene);
      setResults(out.results);
      if (out.instanceIds.length === 0) {
        setStatus(
          out.skippedOutside.length
            ? `No fixtures placed — ${out.skippedOutside.length} outside room`
            : "Nothing to commit"
        );
        return;
      }
      let msg = `Schedule import: ${out.instanceIds.length} fixture(s) / 已匯入 ${out.instanceIds.length} 個燈具`;
      if (out.skippedOutside.length) {
        msg += ` · skipped ${out.skippedOutside.length} outside`;
      }
      if (options.calcAfterCommit && out.calcFailed) {
        msg += out.calcErrorMessage
          ? ` · ${out.calcErrorMessage}`
          : " · calc failed (fixtures kept) / 計算失敗（燈具已保留）";
      } else if (options.calcAfterCommit) {
        msg += " · calculated / 已計算";
      }
      setStatus(msg);
      setSelectedId(out.instanceIds[out.instanceIds.length - 1] ?? null);
      });
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Schedule commit failed");
    } finally {
      setScheduleCommitting(false);
    }
  }

  async function runPlanCodeScan() {
    if (readOnly) return;
    if (!underlay || !officialHasParsedCadLinework(underlay)) {
      setPlanCodeRows([]);
      setStatus(PLAN_CODE_REFUSE_NO_PLAN);
      return;
    }
    setPlanCodeScanning(true);
    try {
      await officialWait.run(OFFICIAL_WAIT_COPY.scanningPlanCodes, async () => {
        const res = await fetch(
          `/api/projects/${projectId}/assets/${underlay.assetId}/plan-text-labels`
        );
        const data = (await res.json()) as { error?: string; labels?: OfficialDxfTextLabel[] };
        if (!res.ok) {
          setPlanCodeRows([]);
          setStatus(data.error || PLAN_CODE_REFUSE_NO_PLAN);
          return;
        }
        const scanned = scanPlanCodeLabels({
          labels: Array.isArray(data.labels) ? data.labels : [],
          underlay,
          hiddenLayers: underlay.hiddenLayers ?? [],
          rules: latestRef.current.scene.fixtureCodeMap ?? [],
          rooms: latestRef.current.scene.rooms,
          storeyId: latestRef.current.scene.ui.activeStoreyId,
        });
        if (!scanned.ok) {
          setPlanCodeRows([]);
          setStatus(scanned.reason);
          return;
        }
        setPlanCodeRows(scanned.rows);
        setStatus(
          scanned.outsideSkipped
            ? `Found ${scanned.rows.length} plan code(s) · ${scanned.outsideSkipped} outside room / 找到 ${scanned.rows.length} 個燈碼 · ${scanned.outsideSkipped} 個在房外`
            : `Found ${scanned.rows.length} plan code(s) / 找到 ${scanned.rows.length} 個燈碼`
        );
      });
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Scan failed");
    } finally {
      setPlanCodeScanning(false);
    }
  }

  async function runPlanCodeCommit(options: {
    calcAfterCommit: boolean;
    replaceExistingFromPlanCodes: boolean;
  }) {
    if (readOnly) return;
    const latest = latestRef.current;
    const blockedReason = planCodeCommitBlockedReason(planCodeRows);
    if (blockedReason) {
      setStatus(blockedReason);
      return;
    }
    const plan = planPlanCodeCommit(planCodeRows, latest.scene, luminaireNameMap());
    const roomIds = plan.drafts.map((d) => d.roomId);
    if (options.replaceExistingFromPlanCodes) {
      for (const inst of latest.scene.instances) {
        if (inst.planCodeId && inst.storeyId === latest.scene.ui.activeStoreyId && inst.roomId) {
          roomIds.push(inst.roomId);
        }
      }
    }
    requestFixtureWrite(roomIds, () => {
      void runPlanCodeCommitNow(options);
    });
  }

  async function runPlanCodeCommitNow(options: {
    calcAfterCommit: boolean;
    replaceExistingFromPlanCodes: boolean;
  }) {
    setPlanCodeCommitting(true);
    try {
      await officialWait.run(OFFICIAL_WAIT_COPY.committingPlanCodes, async () => {
        const latest = latestRef.current;
        const out = await commitPlanCodePlacements(
          {
            scene: latest.scene,
            results: latest.results,
            rows: planCodeRows,
            luminaireNames: luminaireNameMap(),
            options: {
              replaceExistingFromPlanCodes: options.replaceExistingFromPlanCodes,
              runCalc: options.calcAfterCommit,
            },
          },
          writeCalcDeps()
        );
        if (out.blockedReason) {
          setStatus(out.blockedReason);
          return;
        }
        recordUndoFromLatest();
        setScene(out.scene);
        setResults(out.results);
        if (out.instanceIds.length === 0) {
          setStatus(
            out.skippedOutside.length
              ? `No fixtures placed — ${out.skippedOutside.length} outside room`
              : "Nothing to commit"
          );
          return;
        }
        let msg = `Placed ${out.instanceIds.length} fixture(s) from plan codes / 已按圖則燈碼放置 ${out.instanceIds.length} 個燈具`;
        if (out.skippedOutside.length) {
          msg += ` · skipped ${out.skippedOutside.length} outside room`;
        }
        if (options.calcAfterCommit && out.calcFailed) {
          msg += out.calcErrorMessage
            ? ` · ${out.calcErrorMessage}`
            : " · calc failed (fixtures kept) / 計算失敗（燈具已保留）";
        } else if (options.calcAfterCommit) {
          msg += " · calculated / 已計算";
        }
        setStatus(msg);
        setSelectedId(out.instanceIds[out.instanceIds.length - 1] ?? null);
      });
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Commit failed");
    } finally {
      setPlanCodeCommitting(false);
    }
  }

  async function applyFixtureArray(params: ArrayParams, luminaireId: string) {
    if (readOnly) return;
    if (!activeRoom) {
      setStatus("Select a room for the array / 請先選擇房間");
      return;
    }
    if (params.automaticPlacement) {
      await applyAutomaticPlacement(params, luminaireId, activeRoom);
      return;
    }
    const plan = planFixtureArray(activeRoom, params);
    if (!plan.inside.length) {
      setStatus("No array points inside room — adjust spacing or wall offset");
      return;
    }
    const decision = prepareFixtureArrayApply(
      plan,
      latestRef.current.scene.instances,
      activeRoom.id
    );
    if (decision.confirmMessage) {
      const ok = window.confirm(decision.confirmMessage);
      if (!ok) return;
    }
    if (!decision.placeable.length) {
      setArrayPreview(null);
      setLinePick(EMPTY_LINE_PICK);
      setCirclePick(EMPTY_CIRCLE_PICK);
      setPolygonPick(EMPTY_POLYGON_PATH_PICK);
      setStatus(
        formatArrayApplyStatus({
          placed: 0,
          skippedOccupied: decision.skippedOccupied.length,
          roomName: activeRoom.name,
        })
      );
      return;
    }

    requestFixtureWrite([activeRoom.id], () => {
      void applyFixtureArrayNow(params, luminaireId, decision, activeRoom);
    });
  }

  async function applyAutomaticPlacement(
    params: ArrayParams,
    luminaireId: string,
    room: NonNullable<typeof activeRoom>
  ) {
    const input = automaticPlacementInputFromParams(params);
    if (!input) {
      const reason =
        !params.luminousFluxLm || params.luminousFluxLm <= 0
          ? "no-flux"
          : !params.targetEmMaintainedLx || params.targetEmMaintainedLx <= 0
            ? "invalid-target"
            : !params.maxSpacingToHm || params.maxSpacingToHm <= 0
              ? "invalid-max-s-over-hm"
              : "cannot-place";
      setStatus(formatAutomaticPlacementRefusal(reason));
      return;
    }
    try {
      const out = await officialWait.run(OFFICIAL_WAIT_COPY.planningAutomaticPlacement, () =>
        planAutomaticPlacement(room, input)
      );
      if (!out.ok) {
        setArrayPreview(null);
        setStatus(formatAutomaticPlacementRefusal(out.reason));
        return;
      }
      const decision = prepareFixtureArrayApply(
        out.plan,
        latestRef.current.scene.instances,
        room.id
      );
      if (!decision.placeable.length) {
        setArrayPreview(null);
        setStatus(formatAutomaticPlacementRefusal("all-occupied"));
        return;
      }
      requestFixtureWrite([room.id], () => {
        void applyFixtureArrayNow(params, luminaireId, decision, room);
      });
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Automatic placement failed");
    }
  }

  async function applyFixtureArrayNow(
    params: ArrayParams,
    luminaireId: string,
    decision: {
      placeable: { x: number; y: number; rotationDeg: number }[];
      skippedOccupied: unknown[];
    },
    room: NonNullable<typeof activeRoom>
  ) {
    const lib = library.find((l) => l.id === luminaireId);
    const photo = photoCache[luminaireId];
    const mountZ = room.heightM - 0.1;
    const drafts = decision.placeable.map((p) => ({
      luminaireId,
      storeyId: scene.ui.activeStoreyId,
      roomId: room.id,
      name: lib?.name ?? photo?.description ?? "Fixture",
      position: { x: p.x, y: p.y, z: mountZ },
      rotationDeg: p.rotationDeg,
    }));

    setArrayApplying(true);
    try {
      await officialWait.run(
        params.automaticPlacement
          ? OFFICIAL_WAIT_COPY.planningAutomaticPlacement
          : OFFICIAL_WAIT_COPY.placingFixtures,
        async () => {
      const latest = latestRef.current;
      const out = await writeFixtureInstances(
        {
          scene: latest.scene,
          results: latest.results,
          drafts,
          options: {
            runCalc: calcAfterPlace,
            calcScope: "room",
          },
        },
        writeCalcDeps()
      );
      const nextScene = focusActiveRoomAfterPlacement(out.scene, out.affectedRoomIds);
      setScene(nextScene);
      setResults(out.results);
      setArrayPreview(null);
      setLinePick(EMPTY_LINE_PICK);
      setCirclePick(EMPTY_CIRCLE_PICK);
      setPolygonPick(EMPTY_POLYGON_PATH_PICK);
      setSelectedId(out.instanceIds[out.instanceIds.length - 1] ?? null);
      const calcNote = postPlaceCalcStatusSuffix(
        {
          results: out.results,
          calcFailed: out.calcFailed ?? false,
          missingLuminaireIds: out.missingLuminaireIds ?? [],
          errorMessage: out.calcErrorMessage,
        },
        calcAfterPlace
      );
      const estimateNote = params.estimateByTargetEm
        ? " · Estimate only — run Calc for final Ēm / 估算 — 請用 Calc 確認"
        : "";
      setStatus(
        formatArrayApplyStatus({
          placed: out.instanceIds.length,
          skippedOccupied: decision.skippedOccupied.length,
          roomName: room.name,
          suffix: `${calcNote}${estimateNote}`,
        })
      );
      });
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Array apply failed");
    } finally {
      setArrayApplying(false);
    }
  }

  function exportFullPdf() {
    setFullPdfPickerOpen(true);
  }

  async function confirmOfficialFullPdfExport(selection: OfficialFullPdfSelection) {
    setFullPdfPickerOpen(false);
    const reportName = `${name.replace(/[^\w\-]+/g, "_")}-report.pdf`;
    // Open Save As on Export click (user gesture) before the long async PDF build.
    const picked = await officialPickSaveDestination({
      suggestedName: reportName,
      types: [OFFICIAL_SAVE_TYPES.pdf],
    });
    if (picked.kind === "cancelled") return;
    await officialWait.run(OFFICIAL_WAIT_COPY.exportingPdf, (progress) =>
      runOfficialFullPdfExport({
        projectName: name,
        projectId,
        scene,
        results,
        library,
        selection,
        scale,
        lang,
        readOnly,
        webglCaptureAvailable,
        ensurePhotometry,
        reportProgress: progress,
        yieldTo: officialWaitYield,
        setStatus,
        saveDestination: picked.destination,
      })
    );
  }

  const projectFixtures = useMemo(
    () => library.filter((l) => scene.fixtureLibraryIds.includes(l.id)),
    [library, scene.fixtureLibraryIds]
  );

  const arrayLuminaireOptions = useMemo(
    () =>
      projectFixtures.map((l) => ({
        id: l.id,
        name: l.name,
        fluxLm: l.lumens ?? photoCache[l.id]?.luminousFlux ?? null,
      })),
    [projectFixtures, photoCache]
  );

  const codeMapLuminaires = useMemo(() => {
    return library
      .filter((l) => scene.fixtureLibraryIds.includes(l.id))
      .map((l) => ({
        id: l.id,
        name: l.name,
        originalName: l.originalName ?? null,
        catalogNumber: photoCache[l.id]?.catalogNumber ?? null,
      }));
  }, [library, scene.fixtureLibraryIds, photoCache]);

  const codeMapLuminaireNames = useMemo(() => {
    const names: Record<string, string> = {};
    for (const l of codeMapLuminaires) names[l.id] = l.name;
    return names;
  }, [codeMapLuminaires]);

  async function onExportDialuxVerification() {
    const toExport = sceneWithView(scene);
    const warnings = getDialuxPackWarnings(toExport, results);
    const blocking = warnings.filter((w) => w.code === "no_rooms" || w.code === "open_contour");
    if (blocking.length) {
      setStatus(blocking.map((w) => w.message).join(" "));
      return;
    }
    const names: Record<string, string> = {};
    for (const l of library) names[l.id] = l.name;
    const zipName = `${name.replace(/[^\w\-]+/g, "_")}-verification-pack.zip`;
    const picked = await officialPickSaveDestination({
      suggestedName: zipName,
      types: [OFFICIAL_SAVE_TYPES.zip],
    });
    if (picked.kind === "cancelled") return;
    await officialWait.run(OFFICIAL_WAIT_COPY.exportingVerification, async (progress) => {
      progress({
        percent: 0,
        stageEn: "Collecting luminaire sources…",
        stageZh: "正在收集燈具光源檔…",
      });
      const collected = await collectSourcesForOfficialExport(officialExportLuminaireIds(toExport));
      progress({
        percent: 50,
        stageEn: "Building the verification pack…",
        stageZh: "正在建立核對包…",
      });
      await exportDialuxPack({
        projectName: name,
        scene: toExport,
        results,
        sourceFiles: collected.sourceFiles,
        luminaireNames: names,
        destination: picked.destination,
      });
      progress({
        percent: 100,
        stageEn: "Saving the verification pack…",
        stageZh: "正在儲存核對包…",
      });
      if (collected.missingSourceIds.length) {
        setStatus(missingExportSourceStatus("dialux", collected.missingSourceIds, names));
        return;
      }
      const soft = warnings.filter((w) => w.code !== "dialux_general").map((w) => w.message);
      setStatus(
        soft.length
          ? `Verification zip downloaded. Note: ${soft[0]}`
          : "Verification pack downloaded — see README.txt in the zip."
      );
    });
  }

  const workflow: EditorWorkflowMode = scene.ui.workflowMode ?? "construction";
  const workflowMeta = WORKFLOW_MODES.find((m) => m.id === workflow)!;

  useEffect(() => {
    if (readOnly || shareBasePath) return;
    if (workflow !== "construction") return;
    if (!underlay || (underlay.kind !== "dxf" && underlay.kind !== "dwg")) return;
    const underlayId = underlay.id;
    const assetId = underlay.assetId;
    const planAsset = assets.find((row) => row.id === assetId);
    if (!planAsset) return;
    let meta: unknown = {};
    try {
      meta = JSON.parse(planAsset.metaJson || "{}");
    } catch {
      meta = {};
    }
    if (!officialCadLayerMetaIncomplete(meta)) return;
    if (cadLayerBackfillAttemptedRef.current.has(assetId)) return;
    cadLayerBackfillAttemptedRef.current.add(assetId);
    void backfillPlanCadLayers(assetId, underlayId);
  }, [readOnly, shareBasePath, workflow, underlay?.id, underlay?.kind, underlay?.assetId, assets, projectId]);

  useEffect(() => {
    setLinePick(EMPTY_LINE_PICK);
    setCirclePick(EMPTY_CIRCLE_PICK);
    setPolygonPick(EMPTY_POLYGON_PATH_PICK);
  }, [activeRoom?.id]);

  useEffect(() => {
    if (workflow !== "light") {
      setLinePick(EMPTY_LINE_PICK);
      setCirclePick(EMPTY_CIRCLE_PICK);
      setPolygonPick(EMPTY_POLYGON_PATH_PICK);
      setLinePickActive(false);
      setCirclePickActive(false);
      setPolygonPickActive(false);
      setGenerateLdtOpen(false);
    }
    if (workflow !== "construction") {
      setBooleanPick(EMPTY_OFFICIAL_TWO_ROOM_PICK);
    }
  }, [workflow]);

  function setWorkflowMode(mode: EditorWorkflowMode) {
    patchSceneUi((s) => {
      let ui = { ...s.ui, workflowMode: mode };
      if (mode === "light" && !s.ui.activeRoomId) {
        const first = s.rooms.find((r) => r.storeyId === s.ui.activeStoreyId);
        if (first) ui = { ...ui, activeRoomId: first.id };
      }
      if (mode === "light" || mode === "calculation" || mode === "export") {
        ui = { ...ui, tool: "select" };
      }
      return { ...s, ui };
    });
    const lightHint =
      "Light mode: select a room in the building tree (space view) to place fixtures.";
    if (mode === "light" && !activeRoom) {
      setStatus(lightHint);
    } else if (mode !== "light") {
      setStatus((current) => (current === lightHint ? null : current));
    }
  }

  const modeIcons: Record<EditorWorkflowMode, ReactElement> = {
    construction: <IconModeConstruction className="w-4 h-4" />,
    light: <IconModeLight className="w-4 h-4" />,
    calculation: <IconModeCalculation className="w-4 h-4" />,
    export: <IconModeExport className="w-4 h-4" />,
  };

  const viewMode = scene.ui.viewMode === "bottom" ? "top" : scene.ui.viewMode;
  useEffect(() => {
    if (viewMode !== "persp3d") setSectionBoxPopoverOpen(false);
  }, [viewMode]);

  const viewTabs: { mode: ViewMode; label: string; icon: ReactElement }[] = [
    { mode: "top", label: tx("Top / 俯視"), icon: <IconViewTop /> },
    { mode: "front", label: tx("Front / 立面"), icon: <IconViewElevation /> },
    { mode: "side", label: tx("Side / 側面"), icon: <IconViewElevation /> },
    { mode: "persp3d", label: "3D", icon: <IconView3d /> },
  ];

  useEffect(() => {
    if (scene.ui.viewMode !== "bottom") return;
    patchSceneUi((s) => ({
      ...s,
      ui: { ...s.ui, viewMode: "top" },
    }));
  }, [scene.ui.viewMode]);

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreen(false);
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Lift .cad-body above the site header so Exit fullscreen is clickable.
    document.body.classList.add("official-editor-fullscreen");
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
      document.body.classList.remove("official-editor-fullscreen");
    };
  }, [fullscreen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const action = editorUndoKeyAction(e, isTypingField(e.target));
      if (!action) return;
      e.preventDefault();
      if (action === "undo") undoEdit();
      else redoEdit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);


  const zoomSelectionTarget = officialZoomSelectionTarget(
    scene,
    zoomSelectionOrderRef.current,
    scene.ui.activeStoreyId
  );
  const zoomToSelectionRef = useRef<() => void>(() => {});
  function zoomToSelection() {
    const target = officialZoomSelectionTarget(
      scene,
      zoomSelectionOrderRef.current,
      scene.ui.activeStoreyId
    );
    if (!target) {
      setStatus(
        "Zoom to selection: select a room, fixture, furniture, or calculation object first. / 縮放到所選物件：請先選取房間、燈具、家具或計算物件。"
      );
      return;
    }
    const mode = scene.ui.viewMode === "bottom" ? "top" : scene.ui.viewMode;
    let ok = false;
    if (mode === "top") ok = topViewQueryApiRef.current?.fitWorldBox?.(target) ?? false;
    else if (mode === "front" || mode === "side")
      ok = elevViewQueryApiRef.current?.fitWorldBox?.(target) ?? false;
    else if (mode === "persp3d") {
      const elev =
        scene.storeys.find((st) => st.id === scene.ui.activeStoreyId)?.elevationM ?? 0;
      ok = scene3dViewQueryApiRef.current?.fitWorldBox?.(target, elev) ?? false;
    }
    setStatus(
      ok
        ? "Zoomed to selection. / 已縮放到所選物件。"
        : "Zoom to selection: this view is not ready yet. / 縮放到所選物件：此視圖尚未準備好。"
    );
  }
  zoomToSelectionRef.current = zoomToSelection;
  const copySelectionForOtherProjectsRef = useRef(() => {});
  const pasteFromOtherProjectsRef = useRef(() => {});
  copySelectionForOtherProjectsRef.current = copySelectionForOtherProjects;
  pasteFromOtherProjectsRef.current = pasteFromOtherProjects;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.shiftKey || !(e.ctrlKey || e.metaKey) || e.altKey) return;
      if (isTypingField(e.target)) return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (key === "c") {
        e.preventDefault();
        copySelectionForOtherProjectsRef.current();
        return;
      }
      if (key === "v") {
        e.preventDefault();
        pasteFromOtherProjectsRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingField(e.target)) return;
      if (!shortcutBindingMatches(e, editorShortcutsRef.current.zoomToSelection)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      zoomToSelectionRef.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  const display3d: Display3dMode = defaultDisplay3d(results, scene.ui.display3d);
  const showWorkplane = showWorkplaneFromUi(scene.ui);
  const showFixtures = showFixturesFromUi(scene.ui);
  // Show / hide objects: stored choice (checkboxes) and effective display (a placement tool shows its category).
  const storedObjectVisibility = officialObjectVisibilityFromUi(scene.ui);
  const objectVisibility = officialEffectiveObjectVisibility(scene.ui);
  function setObjectCategoryShown(category: OfficialObjectVisibilityCategory, show: boolean) {
    const key = officialObjectVisibilityUiKey(category);
    patchSceneUi((s) => ({ ...s, ui: { ...s.ui, [key]: show } }));
  }
  function showAllObjectCategories() {
    patchSceneUi((s) => ({
      ...s,
      ui: {
        ...s.ui,
        showFurniture: true,
        showOpenings: true,
        showCalcObjects: true,
        showSensorsObservers: true,
      },
    }));
  }
  const planShowFalseColor = planShowFalseColorFromUi(scene.ui);
  const planShowIsolines = planShowIsolinesFromUi(scene.ui);
  const planValueLabels = scene.ui.planValueLabels === true;
  const isolineSettings = isolineSettingsFromUi(scene.ui);
  const planIsoluxControls = planIsoluxControlState(results, currentStoreyRoomIds());
  const autoScale = OFFICIAL_FALSE_COLOR_SCALE;
  const openedScale = parseStoredFalseColorScale(initialScene.ui.falseColorScale);
  const openedTemplateId = parseStoredFalseColorScaleTemplateId(initialScene.ui.falseColorScaleTemplateId) ?? "";
  const initialRememberedScale = openedScale ?? autoScale;
  const [scale, setScale] = useState<FalseColorScale>(initialRememberedScale);
  const [pendingScale, setPendingScale] = useState<FalseColorScale>(initialRememberedScale);
  const [scalePinned, setScalePinned] = useState(
    openedScale ? !falseColorScalesEqual(openedScale, autoScale) : false
  );
  const [inUseTemplateId, setInUseTemplateId] = useState(openedTemplateId);
  const scaleTemplatesEnabled = !readOnly && !shareBasePath;
  const scaleTemplates = useFalseColorScaleTemplates(projectId, scaleTemplatesEnabled);
  const reconciledOpenTemplateRef = useRef(false);
  useEditorPerformanceMonitor();
  const viewScaleRef = useRef(scale);
  viewScaleRef.current = scale;
  useEffect(() => {
    if (!scalePinned) setScale(autoScale);
  }, [autoScale, scalePinned]);

  useEffect(() => {
    if (reconciledOpenTemplateRef.current) return;
    if (!scaleTemplatesEnabled) {
      reconciledOpenTemplateRef.current = true;
      return;
    }
    if (!scaleTemplates.ready) return;
    reconciledOpenTemplateRef.current = true;
    if (!openedTemplateId) return;
    const template = scaleTemplates.templates.find((item) => item.id === openedTemplateId);
    if (!template) {
      setInUseTemplateId("");
      return;
    }
    const next = templateScaleFromRecord(template);
    setInUseTemplateId(openedTemplateId);
    setPendingScale((prev) => (falseColorScalesEqual(prev, next) ? prev : next));
    setScale((prev) => (falseColorScalesEqual(prev, next) ? prev : next));
    setScalePinned(!falseColorScalesEqual(next, autoScale));
  }, [autoScale, openedTemplateId, scaleTemplates.ready, scaleTemplates.templates, scaleTemplatesEnabled]);

  const scaleDirty = shouldApplyViewFalseColorScale(scale, pendingScale);
  const scaleApplyPalette =
    viewMode === "persp3d" && display3d === "greyscale" ? "greyscale" : "falsecolor";
  const showScaleApplyPrompt =
    scaleDirty &&
    ((viewMode === "top" && planShowFalseColor && Boolean(results)) ||
      (viewMode === "persp3d" && (display3d === "falsecolor" || display3d === "greyscale")));

  function setPendingViewFalseColorScale(next: FalseColorScale) {
    setPendingScale((prev) => (falseColorScalesEqual(prev, next) ? prev : next));
  }

  const scaleFieldReadyResolverRef = useRef<(() => void) | null>(null);

  function markScaleFieldReady() {
    const resolve = scaleFieldReadyResolverRef.current;
    scaleFieldReadyResolverRef.current = null;
    resolve?.();
  }

  function commitViewFalseColorScale(next: FalseColorScale, pinned: boolean) {
    const applied = normalizeFalseColorMapping(next);
    setPendingScale(applied);
    setScalePinned(pinned);
    if (!shouldApplyViewFalseColorScale(viewScaleRef.current, applied)) return;
    const ready = new Promise<void>((resolve) => {
      scaleFieldReadyResolverRef.current = resolve;
    });
    void officialWait.run(OFFICIAL_WAIT_COPY.updatingScale, async () => {
      flushSync(() => {
        setScale(applied);
      });
      await officialWaitYield();
      await officialWaitAfterPaint();
      await officialViewSwitchReady(ready);
    });
  }

  function matchingRememberedTemplateId(next: FalseColorScale, templateId: string): string | null {
    if (!templateId) return null;
    const template = scaleTemplates.templates.find((item) => item.id === templateId);
    if (!template) return null;
    return falseColorScalesEqual(templateScaleFromRecord(template), next) ? templateId : null;
  }

  function writeScaleMemoryToScene(next: FalseColorScale, templateId: string | null) {
    const stored = storedFalseColorScale(next);
    patchSceneUi((s) => ({
      ...s,
      ui: {
        ...s.ui,
        falseColorScale: stored,
        falseColorScaleTemplateId: templateId,
      },
    }));
  }

  function applyViewFalseColorScale() {
    const next = pendingScale;
    const rememberedId = matchingRememberedTemplateId(next, inUseTemplateId);
    commitViewFalseColorScale(next, !falseColorScalesEqual(next, autoScale));
    writeScaleMemoryToScene(next, rememberedId);
    if (scaleTemplatesEnabled) {
      void scaleTemplates.rememberScale(next, rememberedId, scaleApplyPalette);
    }
  }

  function commitIsolineSettings(next: IsolineLevelSettings) {
    if (readOnly) return;
    if (isolineSettingsEqual(isolineSettings, next)) return;
    patchScene((s) => ({
      ...s,
      ui: { ...s.ui, ...isolineSettingsToUi(next) },
    }));
    if (planShowIsolines) {
      void officialWait.run(OFFICIAL_WAIT_COPY.updatingIsolines, async () => {});
    }
  }

  const viewReadyResolverRef = useRef<(() => void) | null>(null);
  const [keepScene3dForProjectId, setKeepScene3dForProjectId] = useState<string | null>(null);
  const [scene3dReadyGeneration, setScene3dReadyGeneration] = useState(0);
  const scene3dActive = viewMode === "persp3d";
  const mountScene3d = scene3dActive || keepScene3dForProjectId === projectId;
  const [keepTopViewForProjectId, setKeepTopViewForProjectId] = useState<string | null>(null);
  const topViewActive = viewMode === "top";
  const mountTopView = topViewActive || keepTopViewForProjectId === projectId;

  useEffect(() => {
    preloadOfficialScene3d();
  }, []);

  useEffect(() => {
    if (viewMode === "persp3d") setKeepScene3dForProjectId(projectId);
  }, [viewMode, projectId]);

  useEffect(() => {
    if (viewMode === "top") setKeepTopViewForProjectId(projectId);
  }, [viewMode, projectId]);

  useEffect(() => {
    setViewPopover(null);
  }, [viewMode]);

  useEffect(() => {
    const tool = scene.ui.tool;
    if (tool === "drawTaskArea") setCalcPropsOpen("taskAreas");
    if (tool === "drawOutdoorArea") setCalcPropsOpen("outdoorAreas");
    if (tool === "placeObtrusiveObserver") setCalcPropsOpen("outdoorAreas");
    if (tool === "drawRoad") setCalcPropsOpen("roads");
    if (tool === "drawEscapeRoute") setCalcPropsOpen("emergency");
    if (tool === "drawAntiPanicArea") setCalcPropsOpen("emergency");
    else if (tool === "drawCalcSurface") setCalcPropsOpen("calcSurfaces");
    else if (tool === "drawVerticalCalcSurface") setCalcPropsOpen("vertical");
    else if (tool === "drawTiltedCalcSurface") setCalcPropsOpen("tilted");
    else if (tool === "placeUgrObserver") setCalcPropsOpen("ugr");
  }, [scene.ui.tool]);

  function markOfficialViewReady() {
    const resolve = viewReadyResolverRef.current;
    viewReadyResolverRef.current = null;
    resolve?.();
  }

  function switchOfficialView(mode: ViewMode) {
    if (!shouldWaitForOfficialViewSwitch(viewMode, mode)) return;
    if (officialShouldPromptBuildBefore3d(viewMode, mode, scene)) {
      setBuildModelFirstOpen(true);
      return;
    }
    const ready = new Promise<void>((resolve) => {
      viewReadyResolverRef.current = resolve;
    });
    void officialWait.run(OFFICIAL_WAIT_COPY.loadingView, async () => {
      flushSync(() => {
        if (mode === "persp3d" || viewMode === "persp3d") {
          setKeepScene3dForProjectId(projectId);
        }
        if (mode === "persp3d") {
          setScene3dReadyGeneration((n) => n + 1);
        }
        if (mode === "top" || viewMode === "top") {
          setKeepTopViewForProjectId(projectId);
        }
        patchSceneUi((s) => ({
          ...s,
          ui: {
            ...s.ui,
            viewMode: mode,
            camera3d: camera3dRef.current ?? s.ui.camera3d ?? null,
          },
        }));
      });
      await officialWaitYield();
      await officialWaitAfterPaint();
      if (mode === "persp3d") {
        await officialViewSwitchReady(ready);
      } else {
        markOfficialViewReady();
      }
    });
  }

  const showConstructionPlan = workflow === "construction";
  const showConstructionEditors = workflow === "construction";
  const showConstructionTools = workflow === "construction" && !readOnly;
  const showCalculationTools = workflow === "calculation" && !readOnly;
  const showRightConstructionRoom = workflow === "construction" && !selected && !!activeRoom;
  const showRightWindow = workflow === "construction" && !!selectedWindow;
  const showRightDoor = workflow === "construction" && !!selectedDoor;
  const showRightSkylight = workflow === "construction" && !!selectedSkylight;
  const showRightFurniture = workflow === "construction" && !!selectedFurniture;
  const selectedDisplayModel = officialDisplayModelsOf(scene).find((m) => m.id === selectedDisplayModelId) ?? null;
  const showRightDisplayModel = workflow === "construction" && !!selectedDisplayModel;
  const showRightCalculationRoom = workflow === "calculation" && !!activeRoom;
  const showRightFixtureProps = workflow === "light" && !!selected;
  const showRightFixtureLibrary = workflow === "light";
  const showRightIsolines = workflow === "calculation";
  const showRightOutdoor = workflow === "calculation";
  const showRightRoad = workflow === "calculation";
  const showRightEmergency = workflow === "calculation";
  const showRightLightingScenes = workflow === "calculation";
  const showRightSensors = workflow === "calculation";
  const showRightSports = workflow === "calculation";
  const { showLeftRail, showLeftBuilding, showLeftDocumentation, showRightRail } =
    editorWorkflowRailPlacement({
      workflow,
      hasRightContent:
        showRightConstructionRoom ||
        showRightWindow ||
        showRightDoor ||
        showRightSkylight ||
        showRightFurniture ||
        showRightDisplayModel ||
        showRightCalculationRoom ||
        showRightFixtureProps ||
        showRightFixtureLibrary ||
        showRightIsolines ||
        showRightOutdoor ||
        showRightRoad ||
        showRightEmergency ||
        showRightLightingScenes ||
        showRightSensors ||
        showRightSports,
    });
  const showFixturesTable = workflow === "light" && !mobileReview;
  const showResultsStrip = workflow === "calculation" || mobileReview;
  const showReviewRails = !mobileReview;
  const reviewSelection = mobileReview
    ? resolveMobileReviewSelection({
        activeRoomId: scene.ui.activeRoomId,
        activeStoreyId: scene.ui.activeStoreyId,
        rooms: scene.rooms,
        storeys: scene.storeys,
        results,
      })
    : null;
  const reviewResultsGroups = mobileReview
    ? buildMobileReviewResultsList(scene.storeys, scene.rooms, results)
    : [];
  const reviewSelectedRow = mobileReview
    ? findMobileReviewRow(reviewResultsGroups, reviewSelection)
    : null;
  const reviewStripRoom = mobileReview && reviewSelection?.scope === "room"
    ? (scene.rooms.find((r) => r.id === reviewSelection.id) ?? null)
    : null;
  const reviewStripStorey = mobileReview && reviewSelection?.scope === "storey"
    ? (scene.storeys.find((st) => st.id === reviewSelection.id) ?? null)
    : null;
  const reviewStoreyAggregate = mobileReview && reviewSelection?.scope === "storey"
    ? aggregateStoreyResults(scene.rooms, results, reviewSelection.id, {
        settings: energySettings,
        lightingStandardId: scene.ui.lightingStandard,
      })
    : null;
  const reviewStripResults = mobileReview
    ? (reviewStripRoom
        ? results.byRoomId[reviewStripRoom.id] ?? null
        : reviewStoreyAggregate?.results ?? null)
    : null;
  const stripRoomForDisplay = mobileReview ? reviewStripRoom : activeRoom;
  // Effective Fc shown / used by the results strip: per room when a room is shown,
  // power-weighted across the shown storey's calculated rooms otherwise.
  const stripFcResolution = (() => {
    if (stripRoomForDisplay) {
      const r = officialResolveConstantIlluminanceForRoom(energySettings, stripRoomForDisplay);
      return {
        effectiveConstantIlluminanceFactor: r.effectiveConstantIlluminanceFactor,
        userConstantIlluminanceFactor: r.userConstantIlluminanceFactor,
        on:
          officialConstantIlluminanceControlForRoom(energySettings, stripRoomForDisplay)
            .constantIlluminanceControl === "constant-illuminance",
        fallback: r.source === "user-fallback-no-mf",
        maintenanceFactor: r.maintenanceFactor,
        scope: "room" as const,
      };
    }
    const storeyId = mobileReview
      ? reviewStripStorey?.id ?? scene.ui.activeStoreyId
      : scene.ui.activeStoreyId;
    const r = officialEffectiveConstantIlluminanceFactorForRooms(scene.rooms, results, energySettings, {
      storeyId,
    });
    return {
      effectiveConstantIlluminanceFactor: r.effectiveConstantIlluminanceFactor,
      userConstantIlluminanceFactor: r.userConstantIlluminanceFactor,
      on: r.on,
      fallback: r.on && r.derivedRooms === 0 && r.fallbackRooms > 0,
      maintenanceFactor: null,
      scope: "storey" as const,
    };
  })();
  const stripResultsForDisplay = mobileReview ? reviewStripResults : stripResults;
  // Room absence factor FA: the room shown by the strip, and the rooms of the shown storey.
  const stripStoreyIdForOccupancy = mobileReview
    ? reviewStripStorey?.id ?? scene.ui.activeStoreyId
    : scene.ui.activeStoreyId;
  const stripScopeRoomsForOccupancy = stripRoomForDisplay
    ? null
    : scene.rooms.filter((r) => r.storeyId === stripStoreyIdForOccupancy);
  const stripStoreyAggregateForDisplay = mobileReview ? reviewStoreyAggregate : storeyAggregate;
  const stripEnergySettingsForDisplay =
    stripRoomForDisplay != null
      ? officialEnergySettingsForRoom(energySettings, stripRoomForDisplay)
      : energySettings;
  // The strip overwrites the settings annual hours with this prop, so a room with its
  // own annual operating hours must pass those hours here.
  const stripAnnualOperatingHoursForDisplay =
    (stripRoomForDisplay != null
      ? officialRoomAnnualOperatingHours(stripRoomForDisplay)
      : null) ?? energySettings.annualOperatingHours;
  // Storey scope with room FA / room annual hours overrides: the storey total sums the room energies
  // (aggregateStoreyResults), so show that sum instead of recomputing from total power.
  const stripStoreyEnergyOverride =
    !stripRoomForDisplay &&
    stripScopeRoomsForOccupancy &&
    officialRoomsHaveEnergyOverride(stripScopeRoomsForOccupancy) &&
    stripStoreyAggregateForDisplay
      ? officialEnergyMetricsForBreakdownPresentation(
          stripStoreyAggregateForDisplay.results.summary,
          stripStoreyAggregateForDisplay.results.meta,
          stripStoreyAggregateForDisplay.energyMetrics ??
            stripStoreyAggregateForDisplay.parasiticMetrics,
          hoursSplit.inUse
            ? {
                daytimeOperatingHours: hoursSplit.daytimeOperatingHours,
                nighttimeOperatingHours: hoursSplit.nighttimeOperatingHours,
                inUse: true,
              }
            : null
        )
      : null;
  const stripDaylightForDisplay = mobileReview
    ? (reviewStripRoom ? results.daylightByRoomId?.[reviewStripRoom.id] ?? null : null)
    : activeDaylightResults;
  // Results strip Fd and daylight supply class follow the room (or storey) the strip
  // shows: in mobile review that is the room / storey chosen in the review list, not
  // the editor's active room. Outside mobile review this is the same as
  // stripFdResolution / stripSupplyClassDisplay (used by the Energy panel).
  const stripFdResolutionForDisplay = (() => {
    if (!mobileReview) return stripFdResolution;
    const energy = officialEnergyOf(scene);
    if (stripRoomForDisplay) {
      return officialResolveDaylightDependencyForRoom(
        energy,
        stripRoomForDisplay,
        stripDaylightForDisplay,
        scene.ui.lightingStandard
      );
    }
    return officialEffectiveDaylightDependencyFactorForRooms(scene.rooms, results, energy, {
      storeyId: stripStoreyIdForOccupancy,
      lightingStandardId: scene.ui.lightingStandard,
    });
  })();
  const stripDaylightDependencyFactorForDisplay =
    stripFdResolutionForDisplay.daylightDependencyFactor;
  const stripSupplyClassDisplayForDisplay = (() => {
    if (!mobileReview) return stripSupplyClassDisplay;
    const energy = officialEnergyOf(scene);
    if (stripRoomForDisplay) {
      return officialDaylightSupplyClassDisplayForRoom(
        energy,
        stripRoomForDisplay,
        stripDaylightForDisplay,
        scene.ui.lightingStandard
      );
    }
    return officialDaylightSupplyClassDisplayForRooms(scene.rooms, results, energy, {
      storeyId: stripStoreyIdForOccupancy,
      lightingStandardId: scene.ui.lightingStandard,
    });
  })();
  // Storey scope: effective-Fd summary of the shown storey's rooms ("Fd differs by room").
  const stripFdScopeForDisplay =
    !stripRoomForDisplay && stripScopeRoomsForOccupancy
      ? officialDaylightDependencyFactorScopeSummary(scene.rooms, results, energySettings, {
          storeyId: stripStoreyIdForOccupancy,
          lightingStandardId: scene.ui.lightingStandard,
        })
      : null;
  const stripCombinedForDisplay = mobileReview
    ? (reviewStripRoom ? results.combinedByRoomId?.[reviewStripRoom.id] ?? null : null)
    : activeCombinedResults;
  const reviewEn12464Check =
    mobileReview && reviewStripRoom && reviewStripResults
      ? evaluateEn12464({
          templateId: reviewStripRoom.calc.en12464TemplateId,
          contextModifierSteps: reviewStripRoom.calc.contextModifierSteps,
          standardId: lightingStandardFromUi(scene.ui),
          maintenanceFactor: reviewStripRoom.calc.maintenanceFactor,
          mfBreakdown: reviewStripRoom.calc.mfBreakdown,
          taskResults: reviewStripResults,
        })
      : null;
  const selectMobileReviewTarget = (scope: "room" | "storey", id: string) => {
    patchSceneUi((s) => ({
      ...s,
      ui: uiAfterMobileReviewSelection(s.ui, s.rooms, scope, id),
    }));
  };

  function buildCrossProjectClipboardFromSelection(): CrossProjectClipboard | null {
    const clip = emptyCrossProjectClipboard();
    if (selectedId) {
      const inst = scene.instances.find((i) => i.instanceId === selectedId);
      if (inst) clip.fixtures.push(fixtureToCrossProjectClip(inst));
    }
    if (selectedFurnitureId) {
      const furn = (scene.furniture ?? []).find((f) => f.id === selectedFurnitureId);
      if (furn) clip.furniture.push(furnitureToCrossProjectClip(furn));
    }
    if (selectedDisplayModelId) {
      const model = officialDisplayModelsOf(scene).find((m) => m.id === selectedDisplayModelId);
      if (model) clip.displayModels = [displayModelToCrossProjectClip(model)];
    }
    const displayModelCount = clip.displayModels?.length ?? 0;
    // Room copy only when no fixture/furniture/3D model is selected: the active room and its nested objects.
    if (!clip.fixtures.length && !clip.furniture.length && !displayModelCount && scene.ui.activeRoomId) {
      const room = scene.rooms.find((r) => r.id === scene.ui.activeRoomId);
      if (room) clip.rooms.push(roomToCrossProjectClip(scene, room));
    }
    if (!clip.fixtures.length && !clip.furniture.length && !clip.rooms.length && !displayModelCount) return null;
    return clip;
  }

  function copySelectionForOtherProjects() {
    if (readOnly) return;
    const clip = buildCrossProjectClipboardFromSelection();
    if (!clip) {
      setStatus(
        tx(
          "Select a lighting fixture, furniture object, imported 3D model, or active room first. / 請先選取燈具、家具、匯入的 3D 模型，或目前房間。"
        )
      );
      return;
    }
    saveCrossProjectClipboard(clip);
    setCrossProjectClipCount(crossProjectClipboardCount(clip));
    const n = crossProjectClipboardCount(clip);
    setStatus(
      tx(
        "Copied " +
          n +
          " item(s) for other projects (fixture, furniture, imported 3D model, and/or room). / 已複製 " +
          n +
          " 項到其他專案用剪貼簿（燈具、家具、匯入的 3D 模型及／或房間）。"
      )
    );
  }

  function pasteFromOtherProjects() {
    if (readOnly) return;
    const clip = loadCrossProjectClipboard();
    if (!clip || crossProjectClipboardCount(clip) === 0) {
      setStatus(
        tx(
          "Nothing to paste. Copy a fixture, furniture, imported 3D model, or room in another project first. / 沒有可貼上的內容。請先在另一個專案複製燈具、家具、匯入的 3D 模型或房間。"
        )
      );
      return;
    }
    const known = new Set(library.map((l) => l.id));
    const out = pasteCrossProjectClipboard(scene, results, clip, known);
    const pasted =
      out.pastedFixtures + out.pastedFurniture + out.pastedRooms + out.pastedDisplayModels;
    if (pasted === 0) {
      const parts: string[] = [];
      if (out.skippedMissingLuminaire)
        parts.push(
          tx(
            out.skippedMissingLuminaire +
              " fixture(s) need a library luminaire missing here / " +
              out.skippedMissingLuminaire +
              " 個燈具在此專案燈具庫找不到"
          )
        );
      if (out.skippedNoRoom)
        parts.push(
          tx(
            out.skippedNoRoom +
              " fixture(s) have no room under their plan point on this storey / " +
              out.skippedNoRoom +
              " 個燈具在此樓層平面位置下沒有房間"
          )
        );
      if (out.skippedFurniture)
        parts.push(
          tx(
            out.skippedFurniture +
              " furniture object(s) could not be placed / " +
              out.skippedFurniture +
              " 件家具無法放置"
          )
        );
      if (out.skippedRooms)
        parts.push(
          tx(
            out.skippedRooms +
              " room(s) had an invalid polygon / " +
              out.skippedRooms +
              " 個房間輪廓無效"
          )
        );
      if (out.skippedDisplayModels)
        parts.push(
          tx(
            out.skippedDisplayModels +
              " imported 3D model(s) have no room under their centre on this storey / " +
              out.skippedDisplayModels +
              " 個匯入的 3D 模型在此樓層中心位置下沒有房間"
          )
        );
      setStatus(parts.join("; ") || tx("Paste failed. / 貼上失敗。"));
      return;
    }
    recordUndoFromLatest();
    setScene(out.scene);
    setResults(out.results);
    for (const f of clip.fixtures) {
      if (known.has(f.luminaireId)) void ensurePhotometry(f.luminaireId);
    }
    for (const room of clip.rooms ?? []) {
      for (const f of room.fixtures) {
        if (known.has(f.luminaireId)) void ensurePhotometry(f.luminaireId);
      }
    }
    const skip =
      out.skippedMissingLuminaire +
      out.skippedNoRoom +
      out.skippedFurniture +
      out.skippedRooms +
      out.skippedDisplayModels;
    setStatus(
      tx(
        "Pasted " +
          pasted +
          " item(s) from other projects" +
          (out.pastedRooms ? " (" + out.pastedRooms + " room(s))" : "") +
          (out.pastedDisplayModels
            ? " (" + out.pastedDisplayModels + " imported 3D model(s), display only)"
            : "") +
          (skip ? "; " + skip + " skipped" : "") +
          ". / 已從其他專案貼上 " +
          pasted +
          " 項" +
          (out.pastedRooms ? "（其中 " + out.pastedRooms + " 個房間）" : "") +
          (out.pastedDisplayModels
            ? "（其中 " + out.pastedDisplayModels + " 個匯入的 3D 模型，僅供顯示）"
            : "") +
          (skip ? "；略過 " + skip + " 項" : "") +
          "。"
      )
    );
  }


  function fitSectionBoxToActiveStorey(): OfficialSectionBox3d | null {
    const bounds = storeyWorldBounds(scene, scene.ui.activeStoreyId);
    if (!bounds) return null;
    const pad = 0.05;
    return {
      minX: bounds.minX - pad,
      maxX: bounds.maxX + pad,
      minY: bounds.minY - pad,
      maxY: bounds.maxY + pad,
      minZ: bounds.minZ - pad,
      maxZ: bounds.maxZ + pad,
    };
  }

  function toggleSectionBox3d() {
    if (readOnly) return;
    patchSceneUi((sc) => {
      const on = sc.ui.sectionBox3dEnabled === true;
      if (on) {
        setSectionBoxPopoverOpen(false);
        return {
          ...sc,
          ui: { ...sc.ui, sectionBox3dEnabled: undefined },
        };
      }
      const box = sc.ui.sectionBox3d ?? fitSectionBoxToActiveStorey();
      if (!box) {
        setStatus(
          tx("Add a room or storey outline before using the section box. / 請先加入房間或樓層輪廓，再使用剖切盒。")
        );
        return sc;
      }
      setSectionBoxPopoverOpen(true);
      return {
        ...sc,
        ui: {
          ...sc.ui,
          sectionBox3dEnabled: true,
          sectionBox3d: box,
        },
      };
    });
  }

  const viewport = (
    <div
      className={
        fullscreen
          ? "editor-fullscreen-viewport"
          : "panel relative overflow-hidden flex-1 min-h-0 bg-[#0a1218] border-[#2a3842] flex flex-col"
      }
    >
      {viewMode === "persp3d" &&
        sectionBoxPopoverOpen &&
        scene.ui.sectionBox3dEnabled === true &&
        scene.ui.sectionBox3d && (
          <div
            className="absolute z-20 top-12 left-2 panel p-2 border border-[#2a3842] bg-[#0f1a22]/95 shadow-lg"
            data-section-box-popover=""
          >
            <SectionBox3dSizePanel
              box={scene.ui.sectionBox3d}
              readOnly={readOnly}
              onFit={() => {
                const box = fitSectionBoxToActiveStorey();
                if (!box) {
                  setStatus(
                    tx("Add a room or storey outline before using the section box. / 請先加入房間或樓層輪廓，再使用剖切盒。")
                  );
                  return;
                }
                patchSceneUi((sc) => ({
                  ...sc,
                  ui: { ...sc.ui, sectionBox3d: box, sectionBox3dEnabled: true },
                }));
              }}
              onChange={(box) =>
                patchSceneUi((sc) => ({
                  ...sc,
                  ui: { ...sc.ui, sectionBox3d: box, sectionBox3dEnabled: true },
                }))
              }
            />
          </div>
        )}
      <div className="editor-view-cluster">
        <div className="editor-viewbar" role="toolbar" aria-label={tx("View and fullscreen / 視圖與全螢幕")}>
          {viewTabs.map(({ mode, label, icon }) => (
            <button
              key={mode}
              type="button"
              className={`view-tab ${viewMode === mode ? "is-active" : ""}`}
              onClick={() => switchOfficialView(mode)}
            >
              {icon}
              {label}
            </button>
          ))}
          {!mobileReview && (
          <button
            type="button"
            className="btn btn-secondary !py-1.5 !px-3 !text-xs editor-viewbar__fullscreen"
            onClick={() => setFullscreen((v) => !v)}
          >
            {fullscreen
              ? tx("Exit fullscreen / 退出全螢幕")
              : tx("Fullscreen / 全螢幕")}
          </button>
          )}
          {viewMode === "persp3d" && (
            <>
              <label className="flex items-center gap-1 text-xs" data-view3d-background="">
                <span>{tx("Background / 背景")}</span>
                <select
                  className="input !py-1 !text-xs"
                  value={official3dBackgroundOf(scene)}
                  title={tx("3D view background (display only, not used in calculation or the Full PDF) / 3D 視圖背景（僅供顯示，不用於計算或完整 PDF）")}
                  onChange={(e) => {
                    const v = e.target.value as (typeof OFFICIAL_3D_BACKGROUNDS)[number];
                    if (v === "image" && !normalizeOfficial3dBackgroundImage(scene.ui.view3dBackgroundImage)) {
                      view3dBackgroundFileRef.current?.click();
                      return;
                    }
                    endCoalesce();
                    patchScene((sc) => ({
                      ...sc,
                      ui: { ...sc.ui, view3dBackground: v === "default" ? undefined : v },
                    }));
                  }}
                >
                  {OFFICIAL_3D_BACKGROUNDS.filter(
                    (b) => b !== "image" || !!normalizeOfficial3dBackgroundImage(scene.ui.view3dBackgroundImage)
                  ).map((b) => (
                    <option key={b} value={b}>
                      {tx(OFFICIAL_3D_BACKGROUND_LABELS[b])}
                    </option>
                  ))}
                  {!normalizeOfficial3dBackgroundImage(scene.ui.view3dBackgroundImage) && (
                    <option value="image">{tx("Custom image… / 自訂圖片…")}</option>
                  )}
                </select>
              </label>
              <input
                ref={view3dBackgroundFileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                data-view3d-background-file=""
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  e.target.value = "";
                  void onView3dBackgroundImageChosen(file);
                }}
              />
              <button
                type="button"
                className="btn btn-secondary !py-1.5 !px-3 !text-xs"
                title={tx("Choose a custom 3D background image (display only) / 選擇自訂 3D 背景圖片（僅供顯示）")}
                onClick={() => view3dBackgroundFileRef.current?.click()}
              >
                {tx(
                  normalizeOfficial3dBackgroundImage(scene.ui.view3dBackgroundImage)
                    ? "Replace background image… / 更換背景圖片…"
                    : "Background image… / 背景圖片…"
                )}
              </button>
            </>
          )}
          {viewMode === "persp3d" && (
            <button
              type="button"
              className="btn btn-secondary !py-1.5 !px-3 !text-xs"
              aria-pressed={scene.ui.orthographic3d === true}
              title={tx("Switch the 3D view between perspective and orthographic projection / 在透視與正交投影之間切換 3D 視圖")}
              onClick={() =>
                patchSceneUi((sc) => ({
                  ...sc,
                  ui: { ...sc.ui, orthographic3d: sc.ui.orthographic3d === true ? undefined : true },
                }))
              }
            >
              {scene.ui.orthographic3d === true
                ? tx("Orthographic / 正交")
                : tx("Perspective / 透視")}
            </button>
          )}
          {viewMode === "persp3d" && (
            <>
              <button
                type="button"
                className="btn btn-secondary !py-1.5 !px-3 !text-xs"
                aria-pressed={scene.ui.sectionBox3dEnabled === true}
                title={tx("Clip the 3D view to a section box / 用剖切盒裁切 3D 視圖")}
                onClick={() => toggleSectionBox3d()}
              >
                {tx("Section box / 剖切盒")}
              </button>
              {scene.ui.sectionBox3dEnabled === true && scene.ui.sectionBox3d && (
                <button
                  type="button"
                  className="btn btn-secondary !py-1.5 !px-3 !text-xs"
                  aria-expanded={sectionBoxPopoverOpen}
                  title={tx("Edit section box size / 編輯剖切盒尺寸")}
                  onClick={() => setSectionBoxPopoverOpen((v) => !v)}
                >
                  {tx("Box size / 盒尺寸")}
                </button>
              )}
            </>
          )}
          <button
            type="button"
            className="btn btn-secondary !py-1.5 !px-3 !text-xs editor-viewbar__fullscreen editor-viewbar__zoom-selection"
            data-zoom-selection=""
            disabled={!zoomSelectionTarget}
            title={
              zoomSelectionTarget
                ? tx("Fit this view to the selected object / 將此視圖對準所選物件") + " (" + formatShortcutBinding(editorShortcuts.zoomToSelection) + ")"
                : tx("Select a room, fixture, furniture, or calculation object first / 請先選取房間、燈具、家具或計算物件")
            }
            onClick={() => zoomToSelection()}
          >
            {tx("Zoom to selection / 縮放到所選物件")}
          </button>
          {!mobileReview && (
            <EditorDisplaySnapButtons
              showDisplay={viewMode === "top" || viewMode === "persp3d"}
              showSnap={viewMode === "top"}
              snapDraftActive={
                viewMode === "top" &&
                (scene.ui.tool === "drawRoom" ||
                  scene.ui.tool === "drawStoreyContour" ||
                  scene.ui.tool === "drawTaskArea" ||
                  scene.ui.tool === "drawCalcSurface" ||
                  scene.ui.tool === "drawVerticalCalcSurface" ||
                  scene.ui.tool === "drawTiltedCalcSurface")
              }
              open={viewPopover}
              onOpenChange={setViewPopover}
              displayContent={<>
                {viewMode === "persp3d" ? (
                  <Display3dToggle
                    value={display3d}
                    onChange={(mode) =>
                      patchSceneUi((s) => ({
                        ...s,
                        ui: { ...s.ui, display3d: mode === "greyscale" ? "greyscale" : "falsecolor" },
                      }))
                    }
                    showIsolines
                    isolinesOn={planShowIsolines}
                    isolinesEnabled={planIsoluxControls.enabled}
                    isolinesReason={planIsoluxControls.reason}
                    onShowIsolinesChange={(show) =>
                      patchSceneUi((s) => ({
                        ...s,
                        ui: {
                          ...s.ui,
                          planShowIsolines: show,
                          planIsoluxMode: show && !planShowFalseColorFromUi(s.ui) ? "isolines" : "falsecolor",
                        },
                      }))
                    }
                    showValueLabels={planValueLabels}
                    onShowValueLabelsChange={(show) =>
                      patchSceneUi((s) => ({
                        ...s,
                        ui: { ...s.ui, planValueLabels: show },
                      }))
                    }
                    showWorkplane={showWorkplane}
                    onShowWorkplaneChange={(show) =>
                      patchSceneUi((s) => ({
                        ...s,
                        ui: { ...s.ui, showWorkplane: show },
                      }))
                    }
                    showFixtures={showFixtures}
                    onShowFixturesChange={(show) =>
                      patchSceneUi((s) => ({
                        ...s,
                        ui: { ...s.ui, showFixtures: show },
                      }))
                    }
                  />
                ) : (
                  <PlanIsoluxToggle
                    showFalseColor={planShowFalseColor}
                    onShowFalseColorChange={(show) =>
                      patchSceneUi((s) => ({
                        ...s,
                        ui: {
                          ...s.ui,
                          planShowFalseColor: show,
                          planIsoluxMode: !show && planShowIsolinesFromUi({ ...s.ui, planShowFalseColor: show })
                            ? "isolines"
                            : "falsecolor",
                        },
                      }))
                    }
                    showIsolines={planShowIsolines}
                    onShowIsolinesChange={(show) =>
                      patchSceneUi((s) => ({
                        ...s,
                        ui: {
                          ...s.ui,
                          planShowIsolines: show,
                          planIsoluxMode: show && !planShowFalseColorFromUi({ ...s.ui, planShowIsolines: show })
                            ? "isolines"
                            : "falsecolor",
                        },
                      }))
                    }
                    showValueLabels={planValueLabels}
                    onShowValueLabelsChange={(show) =>
                      patchSceneUi((s) => ({
                        ...s,
                        ui: { ...s.ui, planValueLabels: show },
                      }))
                    }
                    showFixtures={showFixtures}
                    onShowFixturesChange={(show) =>
                      patchSceneUi((s) => ({
                        ...s,
                        ui: { ...s.ui, showFixtures: show },
                      }))
                    }
                    enabled={planIsoluxControls.enabled}
                    reason={planIsoluxControls.reason}
                  />
                )}
                <ObjectVisibilityToggles
                  visibility={storedObjectVisibility}
                  onChange={setObjectCategoryShown}
                  onShowAll={showAllObjectCategories}
                />
              </>}
              snapContent={
                <div className="flex flex-col gap-2">
                  <GridSnapControl
                    enabled={officialGridSnapEnabled(scene.ui)}
                    spacingM={officialGridSnapSpacingM(scene.ui)}
                    readOnly={readOnly}
                    onEnabledChange={(enabled) =>
                      patchSceneUi((s) => ({
                        ...s,
                        ui: { ...s.ui, gridSnapEnabled: enabled },
                      }))
                    }
                    onSpacingChange={(spacingM) =>
                      patchSceneUi((s) => ({
                        ...s,
                        ui: { ...s.ui, gridSnapSpacingM: spacingM },
                      }))
                    }
                  />
                  <PolarTrackingControl
                    enabled={officialPolarTrackingEnabled(scene.ui)}
                    incrementDeg={officialPolarTrackingIncrementDeg(scene.ui)}
                    readOnly={readOnly}
                    onEnabledChange={(enabled) =>
                      patchSceneUi((s) => ({
                        ...s,
                        ui: { ...s.ui, polarTrackingEnabled: enabled },
                      }))
                    }
                    onIncrementChange={(incrementDeg) =>
                      patchSceneUi((s) => ({
                        ...s,
                        ui: { ...s.ui, polarTrackingIncrementDeg: incrementDeg },
                      }))
                    }
                  />
                  <PerpendicularSnapControl
                    enabled={officialPerpendicularSnapEnabled(scene.ui)}
                    readOnly={readOnly}
                    onEnabledChange={(enabled) =>
                      patchSceneUi((s) => ({
                        ...s,
                        ui: { ...s.ui, perpendicularSnapEnabled: enabled },
                      }))
                    }
                  />
                </div>
              }
            />
          )}
        </div>
      </div>
      <div className="relative flex-1 min-h-0 bg-[#0a1218]">
      {/* Keep the static plan after the first Top visit so later switches do not rebuild it. */}
      {mountTopView && (
        <div
          className="absolute inset-0"
          style={{
            visibility: topViewActive ? "visible" : "hidden",
            pointerEvents: topViewActive ? "auto" : "none",
            zIndex: topViewActive ? 1 : 0,
          }}
          aria-hidden={!topViewActive}
        >
        <TopView2D
          readOnly={readOnly}
          scene={scene}
          variant="top"
          results={results}
          showFalseColor={planShowFalseColor}
          paintFalseColorField={planShowFalseColor && !scaleDirty}
          showIsolines={planShowIsolines}
          showValueLabels={planValueLabels}
          showFixtures={showFixtures}
          objectVisibility={objectVisibility}
          falseColorScale={scale}
          onFalseColorFieldReady={markScaleFieldReady}
          underlayUrl={underlayUrl}
          dxfEntities={dxfEntities}
          selectedId={selectedId}
          onSelect={(id) => {
            setSelectedId(id);
            if (id) {
              setSelectedWindowId(null);
              setSelectedDoorId(null);
              setSelectedSkylightId(null);
              setSelectedFurnitureId(null);
              setSelectedDisplayModelId(null);
            }
          }}
          selectedWindowId={selectedWindowId}
          onSelectWindow={(id) => {
            setSelectedWindowId(id);
            if (id) {
              setSelectedDisplayModelId(null);
              setSelectedId(null);
              setSelectedDoorId(null);
              setSelectedSkylightId(null);
              setSelectedFurnitureId(null);
            }
          }}
          onAddWindowAt={addWindowAtPoint}
          onMoveWindowOffset={moveWindowOffset}
          onDeleteWindow={deleteWindowById}
          onCancelAddWindow={() => selectEditorTool("select")}
          selectedDoorId={selectedDoorId}
          onSelectDoor={(id) => {
            setSelectedDoorId(id);
            if (id) {
              setSelectedDisplayModelId(null);
              setSelectedId(null);
              setSelectedWindowId(null);
              setSelectedSkylightId(null);
              setSelectedFurnitureId(null);
            }
          }}
          onAddDoorAt={addDoorAtPoint}
          onMoveDoorOffset={moveDoorOffset}
          onDeleteDoor={deleteDoorById}
          onCancelAddDoor={() => selectEditorTool("select")}
          selectedSkylightId={selectedSkylightId}
          selectedFurnitureId={selectedFurnitureId}
          onSelectFurniture={(id) => {
            setSelectedFurnitureId(id);
            if (id) {
              setSelectedId(null);
              setSelectedWindowId(null);
              setSelectedDoorId(null);
              setSelectedSkylightId(null);
              setSelectedDisplayModelId(null);
            }
          }}
          onAddFurnitureAt={addFurnitureAtPoint}
          onMoveFurnitureCenter={moveFurnitureCenter}
          onDeleteFurniture={deleteFurnitureById}
          onCancelAddFurniture={() => selectEditorTool("select")}
          selectedDisplayModelId={selectedDisplayModelId}
          onSelectDisplayModel={(id) => {
            setSelectedDisplayModelId(id);
            if (id) {
              setSelectedFurnitureId(null);
              setSelectedId(null);
              setSelectedWindowId(null);
              setSelectedDoorId(null);
              setSelectedSkylightId(null);
            }
          }}
          onPlaceDisplayModelAt={placeDisplayModelAtPoint}
          onMoveDisplayModelCenter={moveDisplayModelCenter}
          onDeleteDisplayModel={deleteDisplayModelById}
          onCancelPlaceDisplayModel={() => selectEditorTool("select")}
          selectedTaskAreaId={selectedTaskAreaId}
          selectedCalcSurfaceId={selectedCalcSurfaceId}
          onSelectSkylight={(id) => {
            setSelectedSkylightId(id);
            if (id) {
              setSelectedDisplayModelId(null);
              setSelectedId(null);
              setSelectedWindowId(null);
              setSelectedDoorId(null);
              setSelectedTaskAreaId(null);
              setSelectedCalcSurfaceId(null);
              setSelectedVerticalCalcSurfaceId(null);
              setSelectedTiltedCalcSurfaceId(null);
              setSelectedFurnitureId(null);
            }
          }}
          onAddSkylightAt={addSkylightAtPoint}
          onMoveSkylightCenter={moveSkylightCenter}
          onDeleteSkylight={deleteSkylightById}
          onCancelAddSkylight={() => selectEditorTool("select")}
          onSelectTaskArea={(id) => {
            setSelectedTaskAreaId(id);
            if (id) {
              setSelectedOutdoorAreaId(null);
              setSelectedRoadId(null);
              setSelectedWindowId(null);
              setSelectedDoorId(null);
              setSelectedSkylightId(null);
              setSelectedCalcSurfaceId(null);
              setSelectedVerticalCalcSurfaceId(null);
              setSelectedTiltedCalcSurfaceId(null);
            }
          }}
          onDeleteTaskArea={deleteTaskAreaById}
          onCancelDrawTaskArea={() => selectEditorTool("select")}
          selectedOutdoorAreaId={selectedOutdoorAreaId}
          onSelectOutdoorArea={(id) => {
            setSelectedOutdoorAreaId(id);
            if (id) {
              setSelectedRoadId(null);
              setSelectedTaskAreaId(null);
              setSelectedCalcSurfaceId(null);
              setSelectedVerticalCalcSurfaceId(null);
              setSelectedTiltedCalcSurfaceId(null);
              setSelectedWindowId(null);
              setSelectedDoorId(null);
              setSelectedSkylightId(null);
            }
          }}
          onDeleteOutdoorArea={deleteOutdoorAreaById}
          onCancelDrawOutdoorArea={() => selectEditorTool("select")}
          onDrawOutdoorAreaPolygon={drawOutdoorAreaPolygon}
          selectedRoadId={selectedRoadId}
          onSelectRoad={(id) => {
            setSelectedRoadId(id);
            if (id) {
              const road = officialRoadsOf(scene).find((r) => r.id === id);
              if (road) setRoadWidthMm(String(Math.round(mToMm(road.widthM))));
              setSelectedOutdoorAreaId(null);
              setSelectedTaskAreaId(null);
              setSelectedCalcSurfaceId(null);
              setSelectedVerticalCalcSurfaceId(null);
              setSelectedTiltedCalcSurfaceId(null);
              setSelectedWindowId(null);
              setSelectedDoorId(null);
              setSelectedSkylightId(null);
            }
          }}
          onDeleteRoad={deleteRoadById}
          onCancelDrawRoad={() => selectEditorTool("select")}
          onDrawRoadCentreLine={drawRoadCentreLine}
          selectedEscapeRouteId={selectedEscapeRouteId}
          onSelectEscapeRoute={(id) => {
            setSelectedEscapeRouteId(id);
            if (id) {
              const route = officialEscapeRoutesOf(scene).find((r) => r.id === id);
              if (route) setEscapeRouteWidthMm(String(Math.round(mToMm(route.widthM))));
              setSelectedRoadId(null);
              setSelectedOutdoorAreaId(null);
              setSelectedTaskAreaId(null);
              setSelectedCalcSurfaceId(null);
              setSelectedVerticalCalcSurfaceId(null);
              setSelectedTiltedCalcSurfaceId(null);
            }
          }}
          onDeleteEscapeRoute={deleteEscapeRouteById}
          onCancelDrawEscapeRoute={() => selectEditorTool("select")}
          onDrawEscapeRoutePolyline={drawEscapeRoutePolyline}
          selectedAntiPanicAreaId={selectedAntiPanicAreaId}
          onSelectAntiPanicArea={(id) => {
            setSelectedAntiPanicAreaId(id);
            if (id) {
              setSelectedEscapeRouteId(null);
              setSelectedRoadId(null);
              setSelectedOutdoorAreaId(null);
              setSelectedTaskAreaId(null);
              setSelectedCalcSurfaceId(null);
              setSelectedVerticalCalcSurfaceId(null);
              setSelectedTiltedCalcSurfaceId(null);
            }
          }}
          onDeleteAntiPanicArea={deleteAntiPanicAreaById}
          onCancelDrawAntiPanicArea={() => selectEditorTool("select")}
          onDrawAntiPanicAreaPolygon={drawAntiPanicAreaPolygon}
          onSelectCalcSurface={(id) => {
            setSelectedCalcSurfaceId(id);
            setSelectedVerticalCalcSurfaceId(null);
            setSelectedTiltedCalcSurfaceId(null);
            if (id) {
              setSelectedOutdoorAreaId(null);
              setSelectedRoadId(null);
              setSelectedWindowId(null);
              setSelectedDoorId(null);
              setSelectedSkylightId(null);
              setSelectedTaskAreaId(null);
              const surf = officialCalcSurfacesOf(scene).find((s) => s.id === id);
              if (surf) setCalcSurfaceHeightMm(String(Math.round(mToMm(surf.heightM))));
            }
          }}
          onDeleteCalcSurface={deleteCalcSurfaceById}
          onCancelDrawCalcSurface={() => selectEditorTool("select")}

          selectedVerticalCalcSurfaceId={selectedVerticalCalcSurfaceId}
          onSelectVerticalCalcSurface={(id) => {
            setSelectedVerticalCalcSurfaceId(id);
            setSelectedCalcSurfaceId(null);
            setSelectedTiltedCalcSurfaceId(null);
            setSelectedTaskAreaId(null);
            setSelectedOutdoorAreaId(null);
            setSelectedRoadId(null);
            setSelectedWindowId(null);
            setSelectedDoorId(null);
            setSelectedSkylightId(null);
            if (id) {
              const surf = officialVerticalCalcSurfacesOf(scene).find((s) => s.id === id);
              if (surf) {
                setVerticalCalcBottomMm(String(Math.round(mToMm(surf.bottomM))));
                setVerticalCalcTopMm(String(Math.round(mToMm(surf.topM))));
              }
            }
          }}
          onDeleteVerticalCalcSurface={deleteVerticalCalcSurfaceById}
          onCancelDrawVerticalCalcSurface={() => selectEditorTool("select")}
          onDrawVerticalCalcSurfacePolyline={drawVerticalCalcSurfacePolyline}
          selectedTiltedCalcSurfaceId={selectedTiltedCalcSurfaceId}
          onSelectTiltedCalcSurface={(id) => {
            setSelectedTiltedCalcSurfaceId(id);
            setSelectedCalcSurfaceId(null);
            setSelectedVerticalCalcSurfaceId(null);
            setSelectedTaskAreaId(null);
            setSelectedOutdoorAreaId(null);
            setSelectedRoadId(null);
            setSelectedWindowId(null);
            setSelectedDoorId(null);
            setSelectedSkylightId(null);
            setSelectedUgrUserObserverId(null);
            if (id) {
              const surf = officialTiltedCalcSurfacesOf(scene).find((s) => s.id === id);
              if (surf) {
                setTiltedCalcHeightMm(String(Math.round(mToMm(surf.heightM))));
                setTiltedCalcTiltDeg(String(surf.tiltDeg));
                setTiltedCalcHeadingDeg(String(surf.headingDeg));
              }
            }
          }}
          onDeleteTiltedCalcSurface={deleteTiltedCalcSurfaceById}
          onCancelDrawTiltedCalcSurface={() => selectEditorTool("select")}
          onDrawTiltedCalcSurfacePolygon={drawTiltedCalcSurfacePolygon}
          selectedUgrUserObserverId={selectedUgrUserObserverId}
          onSelectUgrUserObserver={(id) => {
            setSelectedUgrUserObserverId(id);
            if (id && activeRoom) {
              const obs = officialUgrUserObserversOf(activeRoom).find((o) => o.id === id);
              if (obs) setUgrUserObserverHeightMm(String(Math.round(mToMm(obs.heightM))));
            }
          }}
          onPlaceUgrUserObserverAt={placeUgrUserObserverAt}
          onPlaceObtrusiveObserverAt={placeObtrusiveObserverAt}
          selectedObtrusiveObserverId={selectedObtrusiveObserverId}
          onSelectObtrusiveObserver={(id) => setSelectedObtrusiveObserverId(id)}
          obtrusiveObserverResults={
            activeStorey
              ? results.obtrusiveObserversByStoreyId?.[activeStorey.id] ?? null
              : null
          }
          onDeleteObtrusiveObserver={deleteObtrusiveObserverById}
          onCancelPlaceObtrusiveObserver={() => selectEditorTool("select")}
          onPlaceLightingSensorAt={placeLightingSensorAt}
          selectedLightingSensorId={selectedLightingSensorId}
          onSelectLightingSensor={(id) => setSelectedLightingSensorId(id)}
          lightingSensors={lightingSensors}
          onDrawSportsAreaPolygon={drawSportsAreaPolygon}
          selectedSportsAreaId={selectedSportsAreaId}
          onSelectSportsArea={(id) => setSelectedSportsAreaId(id)}
          sportsAreas={sportsAreas}
          onMoveUgrUserObserverTo={moveUgrUserObserverTo}
          onMoveLightingSensorTo={moveLightingSensorTo}
          onMoveObtrusiveObserverTo={moveObtrusiveObserverTo}
          onDeleteUgrUserObserver={deleteUgrUserObserverById}
          onCancelPlaceUgrUserObserver={() => selectEditorTool("select")}
          photometry={photoCache}
          onDropLuminaire={(id, x, y) => placeAt(id, x, y)}
          onMoveInstance={(id, x, y) => moveInstance(id, x, y)}
          onBeginMoveInstance={beginMoveInstance}
          onRotateInstance={(id, deg) => rotateInstance(id, deg)}
          onBeginRotateInstance={beginRotateInstance}
          onDrawRoomPolygon={drawRoomPolygon}
          wallCurveRadiusMm={wallCurveRadiusMm}
          wallCurveBulgeSide={wallCurveBulgeSide}
          onDrawingDraftCornerCountChange={setDrawingDraftCornerCount}
          onDrawTaskAreaPolygon={drawTaskAreaPolygon}
          onDrawCalcSurfacePolygon={drawCalcSurfacePolygon}
          onDrawStoreyContour={drawStoreyContour}
          onMoveRoom={(roomId, dx, dy) => moveRoom(roomId, dx, dy)}
          onSetRoomPolygon={(roomId, polygon, opts) => setRoomPolygon(roomId, polygon, opts)}
          onVertexStretchStatus={setStatus}
          onMoveStorey={(storeyId, dx, dy) => moveStorey(storeyId, dx, dy)}
          onSelectRoom={(roomId) =>
            patchSceneUi((s) => ({
              ...s,
              ui: mobileReview
                ? uiAfterMobileReviewSelection(s.ui, s.rooms, "room", roomId)
                : { ...s.ui, activeRoomId: roomId },
            }))
          }
          onCalibratePoints={onCalibrate}
          onUnderlaySourceSize={persistUnderlaySourceSize}
          arrayPreview={arrayPreview ?? undefined}
          linePick={linePick}
          linePickActive={linePickActive}
          onLinePickChange={setLinePick}
          circlePick={circlePick}
          circlePickActive={circlePickActive}
          onCirclePickChange={setCirclePick}
          polygonPick={polygonPick}
          polygonPickActive={polygonPickActive}
          onPolygonPickChange={setPolygonPick}
          unionPickActive={unionPickActive}
          unionPickMode={unionPickMode}
          onUnionRoomPick={onUnionRoomPick}
          onUnionPickCancel={cancelUnionRoomsPick}
          onDistributeApply={onDistributeApply}
          filletPickActive={filletPick.active}
          onFilletPickRoom={onFilletPickRoom}
          onFilletCornerPick={onFilletCornerPick}
          onFilletPickCancel={cancelFilletCornerPick}
          filletAllPickActive={filletAllPick.active}
          onFilletAllPickRoom={onFilletAllPickRoom}
          onFilletAllPickCancel={cancelFilletAllCornersPick}
          rcpProposals={scene.rcpProposals ?? []}
          showRcpOverlay={showRcpOverlay && workflow === "light"}
          selectedRcpId={selectedRcpId}
          active={topViewActive}
          viewQueryApiRef={topViewQueryApiRef}
        />
        </div>
      )}
      {viewMode === "front" && (
        <ElevationView2D
          readOnly={readOnly}
          scene={scene}
          showFixtures={showFixtures}
          objectVisibility={objectVisibility}
          mode="front"
          selectedId={selectedId}
          onSelect={setSelectedId}
          photometry={photoCache}
          viewQueryApiRef={elevViewQueryApiRef}
          onDropLuminaire={(id, a, z) => {
            const room = activeRoom ?? scene.rooms.find((r) => r.storeyId === scene.ui.activeStoreyId);
            if (!room) {
              setStatus("Create/select a room first");
              return;
            }
            const b = room.polygon[0]!;
            placeAt(id, a, (roomBoundsSafe(room).minY + roomBoundsSafe(room).maxY) / 2, z);
            void b;
          }}
          onMoveInstance={(id, a, z) => {
            const inst = scene.instances.find((i) => i.instanceId === id);
            if (!inst) return;
            moveInstance(id, a, inst.position.y, z);
          }}
          onBeginMoveInstance={beginMoveInstance}
        />
      )}
      {viewMode === "side" && (
        <ElevationView2D
          readOnly={readOnly}
          scene={scene}
          showFixtures={showFixtures}
          objectVisibility={objectVisibility}
          mode="side"
          selectedId={selectedId}
          onSelect={setSelectedId}
          photometry={photoCache}
          viewQueryApiRef={elevViewQueryApiRef}
          onDropLuminaire={(id, a, z) => {
            const room = activeRoom ?? scene.rooms.find((r) => r.storeyId === scene.ui.activeStoreyId);
            if (!room) {
              setStatus("Create/select a room first");
              return;
            }
            placeAt(id, (roomBoundsSafe(room).minX + roomBoundsSafe(room).maxX) / 2, a, z);
          }}
          onMoveInstance={(id, a, z) => {
            const inst = scene.instances.find((i) => i.instanceId === id);
            if (!inst) return;
            moveInstance(id, inst.position.x, a, z);
          }}
          onBeginMoveInstance={beginMoveInstance}
        />
      )}
      {/* Keep the WebGL scene after the first 3D visit so later switches do not remount it. */}
      {mountScene3d && (
        <div
          data-luxsim-3d-view=""
          className="absolute inset-0"
          style={{
            visibility: scene3dActive ? "visible" : "hidden",
            pointerEvents: scene3dActive ? "auto" : "none",
            zIndex: scene3dActive ? 1 : 0,
          }}
          aria-hidden={!scene3dActive}
        >
        <BuildingScene3D
          readOnly={readOnly}
          scene={scene}
          results={results}
          display3d={display3d}
          selectedId={selectedId}
          onSelect={setSelectedId}
          photometry={photoCache}
          onDropLuminaire={(id, x, y, z) => placeAt(id, x, y, z)}
          className="h-full"
          underlayUrl={underlayUrl}
          dxfEntities={dxfEntities}
          onUnderlaySourceSize={persistUnderlaySourceSize}
          viewRef={camera3dRef}
          initialView={scene.ui.camera3d ?? camera3dRef.current}
          falseColorScale={scale}
          showIlluminanceField={!scaleDirty}
          showValueLabels={planValueLabels}
          showIsolines={planShowIsolines}
          showWorkplane={showWorkplane}
          showFixtures={showFixtures}
          objectVisibility={objectVisibility}
          active={scene3dActive}
          viewReadyGeneration={scene3dReadyGeneration}
          onViewReady={markOfficialViewReady}
          onFalseColorFieldReady={markScaleFieldReady}
          viewQueryApiRef={scene3dViewQueryApiRef}
          orthographic={scene.ui.orthographic3d === true}
          sectionBoxEnabled={scene.ui.sectionBox3dEnabled === true}
          sectionBox={scene.ui.sectionBox3d ?? null}
          selectedTiltedCalcSurfaceId={selectedTiltedCalcSurfaceId}
          onSelectTiltedCalcSurface={setSelectedTiltedCalcSurfaceId}
          selectedFurnitureId={selectedFurnitureId}
          onSelectFurniture={(id) => {
            setSelectedFurnitureId(id);
            if (id) {
              setSelectedId(null);
              setSelectedWindowId(null);
              setSelectedDoorId(null);
              setSelectedSkylightId(null);
              setSelectedDisplayModelId(null);
            }
          }}
          selectedDisplayModelId={selectedDisplayModelId}
          onSelectDisplayModel={(id) => {
            setSelectedDisplayModelId(id);
            if (id) {
              setSelectedFurnitureId(null);
              setSelectedId(null);
              setSelectedWindowId(null);
              setSelectedDoorId(null);
              setSelectedSkylightId(null);
            }
          }}
        />
        </div>
      )}
      {showScaleApplyPrompt && (
        <FalseColorScaleApplyPrompt
          palette={scaleApplyPalette}
          onApply={applyViewFalseColorScale}
        />
      )}
      </div>
      {workflow === "calculation" &&
        ((viewMode === "persp3d" && (display3d === "falsecolor" || display3d === "greyscale")) ||
          (viewMode === "top" && planShowFalseColor && results)) && (
        <FalseColorLegend
          emin={autoScale.minLux}
          emax={autoScale.maxLux}
          results={activeResults}
          scale={pendingScale}
          onChange={setPendingViewFalseColorScale}
          onReset={() => setPendingViewFalseColorScale(autoScale)}
          onApply={applyViewFalseColorScale}
          canApply={scaleDirty}
          layout="bar"
          tone="dark"
          palette={scaleApplyPalette}
          templates={scaleTemplates.templates}
          templatesEnabled={scaleTemplatesEnabled}
          templatesError={scaleTemplates.error}
          selectedTemplateId={inUseTemplateId}
          onSelectedTemplateIdChange={setInUseTemplateId}
          onLoadTemplate={(template) => {
            setInUseTemplateId(template.id);
            setPendingViewFalseColorScale(templateScaleFromRecord(template));
          }}
          onSaveTemplate={async (name, scale, palette) => {
            const result = await scaleTemplates.saveTemplate(name, scale, palette);
            if (!result.ok) {
              setStatus(result.error);
              return { ok: false as const };
            }
            setStatus(null);
            setInUseTemplateId(result.template.id);
            writeScaleMemoryToScene(scale, result.template.id);
            commitViewFalseColorScale(scale, !falseColorScalesEqual(scale, autoScale));
            return { ok: true as const, id: result.template.id };
          }}
          onDeleteTemplate={async (templateId) => {
            const result = await scaleTemplates.deleteTemplate(templateId);
            if (!result.ok) {
              setStatus(result.error);
              return false;
            }
            setStatus(null);
            if (inUseTemplateId === templateId) setInUseTemplateId("");
            return true;
          }}
        />
      )}
    </div>
  );

  return (
    <div className={`cad-editor${readOnly ? " cad-editor--view-only" : ""}${embed ? " cad-editor--embed" : ""}${mobileReview ? " cad-editor--review" : ""}`}>
      {officialWait.dialog}
      <OfficialReportImagesDialog
        open={reportImagesOpen}
        scene={scene}
        readOnly={readOnly}
        onClose={() => setReportImagesOpen(false)}
        onAdd={(image) => {
          if (readOnly) return;
          endCoalesce();
          const id = nid("reportimg");
          patchScene((s) => {
            const result = officialAddReportImage(s, {
              id,
              name: image.name || "Image",
              caption: "",
              dataUrl: image.dataUrl,
              widthPx: image.widthPx,
              heightPx: image.heightPx,
              anchor: "cover",
              side: "after",
              roomId: null,
            });
            setStatus(result.status);
            return result.ok ? result.scene : s;
          });
        }}
        onUpdate={(id, patch) => {
          if (readOnly) return;
          endCoalesce();
          patchScene((s) => officialUpdateReportImage(s, id, patch));
        }}
        onDelete={(id) => {
          if (readOnly) return;
          endCoalesce();
          patchScene((s) => officialDeleteReportImage(s, id));
          setStatus("Report image removed. / 已移除報告圖片。");
        }}
        onMove={(id, dir) => {
          if (readOnly) return;
          endCoalesce();
          patchScene((s) => officialMoveReportImage(s, id, dir));
        }}
      />
      <OfficialFullPdfExportDialog
        open={fullPdfPickerOpen}
        scene={scene}
        onCancel={() => setFullPdfPickerOpen(false)}
        onExport={(selection) => void confirmOfficialFullPdfExport(selection)}
      />
      <div className="cad-chrome">
      <header className="cad-file-bar">
        <span className="text-[10px] uppercase tracking-widest text-[#8fa3ad] shrink-0">{tx("Project / 專案")}</span>
        <OfficialMaybeInput
          id="projectName"
          className={readOnly ? "cad-project-name official-view-value" : "cad-project-input"}
          value={name}
          readOnly={readOnly}
          onChange={(e) => {
            beginCoalesce("name");
            setName(e.target.value);
          }}
          onBlur={endCoalesce}
          aria-label={tx("Project name / 專案名稱")}
        />
        {readOnly && (
          <span className="cad-file-bar__view-only">{tx("View only / 唯讀")}</span>
        )}
        {!readOnly && <ProjectPresenceBar projectId={projectId} />}
        {!mobileReview && (
        <p className="cad-disclaimer hidden lg:block">
          {tx("Design assist · not tender-certified / 設計輔助 · 非標書認證")}
        </p>
        )}
      </header>

      {!mobileReview && (
      <nav className="cad-ribbon" role="tablist" aria-label={tx("Workflow mode / 工作模式")}>
        {WORKFLOW_MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="tab"
            aria-selected={workflow === m.id}
            className={`cad-ribbon__mode ${workflow === m.id ? "is-active" : ""}`}
            onClick={() => setWorkflowMode(m.id)}
          >
            {modeIcons[m.id]}
            {tx(
              m.id === "construction"
                ? "Construction / 建模"
                : m.id === "light"
                  ? "Light / 燈光"
                  : m.id === "calculation"
                    ? "Calculation / 計算"
                    : "Documentation / 文件"
            )}
          </button>
        ))}
        <span className="cad-ribbon__hint">
          {tx(
            workflow === "construction"
              ? "Draw closed rooms, import plans, set height and reflectance. / 繪製封閉房間、匯入圖則，並設定高度與反射率。"
              : workflow === "light"
                ? "Select a room, drag fixtures from the library, set rotation. / 選取房間，從燈具庫拖放燈具，並設定旋轉。"
                : workflow === "calculation"
                  ? "Run client calc, review lux · UGR, maintenance factor and EN assist. / 執行客戶端計算，檢視照度・UGR、維護係數與 EN 輔助。"
                  : "Reports, .lxm, verification pack. / 報告、.lxm 與核對包。"
          )}
        </span>
        <div className="cad-ribbon__actions">
          {readOnly ? (
            <span className="text-xs text-[#8fa3ad]">{tx("View only / 唯讀")}</span>
          ) : (
            <>
          <button
            type="button"
            className="btn btn-secondary !text-xs"
            disabled={!canUndo}
            onClick={undoEdit}
          >
            {tx("Undo / 復原")}
          </button>
          <button
            type="button"
            className="btn btn-secondary !text-xs"
            disabled={!canRedo}
            onClick={redoEdit}
          >
            {tx("Redo / 重做")}
          </button>
            </>
          )}
          <button
            type="button"
            className="btn btn-secondary !text-xs"
            title={tx("Change or review editor keyboard shortcuts / 更改或查看編輯器鍵盤快捷鍵")}
            onClick={() => setShortcutSettingsOpen(true)}
          >
            {tx("Shortcuts / 快捷鍵")}
          </button>
          {!readOnly && (
            <>
              <button
                type="button"
                className="btn btn-secondary !text-xs"
                disabled={!selectedId && !selectedFurnitureId && !selectedDisplayModelId && !scene.ui.activeRoomId}
                title={tx("Copy the selected fixture, furniture, or imported 3D model, or the active room with its nested objects, for paste in another project (Ctrl+Shift+C) / 複製所選燈具、家具或匯入的 3D 模型，或目前房間及其內嵌物件，以便在另一專案貼上（Ctrl+Shift+C）")}
                onClick={() => copySelectionForOtherProjects()}
              >
                {tx("Copy for other projects / 複製到其他專案")}
              </button>
              <button
                type="button"
                className="btn btn-secondary !text-xs"
                disabled={crossProjectClipCount < 1}
                title={tx("Paste fixtures, furniture, imported 3D models, or rooms copied from another project (Ctrl+Shift+V) / 貼上從另一專案複製的燈具、家具、匯入的 3D 模型或房間（Ctrl+Shift+V）")}
                onClick={() => pasteFromOtherProjects()}
              >
                {tx("Paste from other projects / 從其他專案貼上")}
              </button>
            </>
          )}
          {!readOnly && (
            <>
          <button
            type="button"
            className="btn btn-secondary !text-xs"
            disabled={!lastEditorTool}
            title={tx("Start the last drawing or placement tool again when the Select tool is active / 選取工具啟用時再次啟動上一次的繪圖或放置工具") + " (" + formatShortcutBinding(editorShortcuts.repeatLastTool) + ")"}
            onClick={() => repeatLastToolRef.current()}
          >
            {tx("Repeat last tool / 重複上一個工具")}
          </button>
          <button type="button" className="btn btn-secondary !text-xs" disabled={saving} onClick={() => void save()}>
            {saving ? tx("Saving… / 正在儲存…") : tx("Save / 儲存")}
          </button>
          {workflow === "calculation" && (
          <>
          <button
            type="button"
            className="btn btn-secondary !text-xs"
            disabled={calculating}
            onClick={() => void runCalc("room")}
          >
            {calculating && calcTarget === "room" ? tx("Calculating… / 正在計算…") : tx("Calc room / 計算房間")}
          </button>
          <button
            type="button"
            className="btn btn-secondary !text-xs"
            disabled={calculating}
            onClick={() => void runCalc("storey")}
            title={tx("Calc storey / 計算樓層")}
          >
            {calculating && calcTarget === "storey" ? tx("Calculating… / 正在計算…") : tx("Calc storey / 計算樓層")}
          </button>
          <HelpTip helpKey="calc.storey" />
          <button
            type="button"
            className="btn btn-secondary !text-xs"
            disabled={calculating}
            onClick={() => void runCalc("view")}
            title={tx("Calc current view / 計算目前視圖")}
          >
            {calculating && calcTarget === "view" ? tx("Calculating… / 正在計算…") : tx("Calc current view / 計算目前視圖")}
          </button>
          <HelpTip helpKey="calc.currentView" />
          <button
            type="button"
            className="btn btn-accent !text-xs"
            disabled={calculating}
            onClick={() => void runCalc("all")}
          >
            {calculating && calcTarget === "all" ? tx("Calculating… / 正在計算…") : tx("Calc all / 計算全部")}
          </button>
          <button
            type="button"
            className="btn btn-secondary !text-xs"
            disabled={calculating}
            onClick={requestDiscardResultsCommand}
            title={tx("Discard results / 捨棄結果")}
          >
            {tx("Discard results / 捨棄結果")}
          </button>
          <HelpTip helpKey="calc.discardResults" />
          </>
          )}
            </>
          )}
          {status && (
            <span
              className={`cad-file-bar__status${calcStatusTone(status, calculating) ? ` is-${calcStatusTone(status, calculating)}` : ""}`}
              role="status"
              aria-live="polite"
            >
              {tx(pairOfficialEditorStatus(status))}
            </span>
          )}
        </div>
      </nav>
      )}
      </div>
      {!readOnly && (
        <OfficialSyncOverlapNotice overlaps={sceneSync.overlaps} onReview={() => setSyncConflictOpen(true)} />
      )}

      {mobileReview && (
        <div className="review-export">
          <button
            type="button"
            className="review-export__pdf"
            disabled={officialWait.waiting}
            onClick={() => void exportFullPdf()}
          >
            {tx("Full PDF report / 完整 PDF 報告")}
          </button>
        </div>
      )}

      {readOnly && !mobileReview && (
        <p className="view-only-banner" role="status">
          {tx("View only — you can browse this project, but you cannot edit it. / 唯讀 — 可以瀏覽此專案，但不能編輯。")}
        </p>
      )}

      {workflow === "light" && !activeRoom && !mobileReview && (
        <p className="workflow-banner">Select a room in the building tree — luminaires need a closed space.</p>
      )}

      <div
        className={editorChromeBodyClassName({
          showLeftRail: showLeftRail && showReviewRails,
          showRightRail: showRightRail && showReviewRails,
          minimized: chromeMin,
        })}
      >
        {showLeftRail && showReviewRails && (
        <aside
          className="cad-left space-y-1"
          data-cad-left-rail=""
          data-minimized={chromeMin.left ? "true" : undefined}
        >
          <div className="cad-chrome-panel-bar">
            <EditorChromeToggle
              panel="left"
              minimized={chromeMin.left}
              onToggle={() => setChromePanelMinimized("left", !chromeMin.left)}
            />
          </div>
          {!chromeMin.left && (
          <>
          {showLeftDocumentation && (
          <div className="border-t border-[#3d5563] pt-2 space-y-2" data-documentation-export="">
            <p className="cad-section-title">{tx("Documentation & export / 文件與匯出")}</p>
            {!readOnly && (
              <>
                <ProjectSharePanel projectId={projectId} projectName={name} />
                <ProjectInvitePanel projectId={projectId} />
                <ProjectVersionHistoryPanel
                  key={versionRefreshKey}
                  projectId={projectId}
                  onRestore={restoreOfficialVersion}
                />
              </>
            )}
            <button
              type="button"
              className="btn btn-secondary w-full"
              disabled={officialWait.waiting}
              onClick={() => void exportFullPdf()}
            >
              {tx("Full PDF report / 完整 PDF 報告")}
            </button>
            <div className="space-y-1" data-report-company-identity="">
              <label className="label" htmlFor="reportCompanyName">
                {tx("Company name on Full PDF / 完整 PDF 公司名稱")}
              </label>
              <OfficialMaybeInput
                readOnly={readOnly}
                id="reportCompanyName"
                className="input"
                maxLength={OFFICIAL_REPORT_COMPANY_NAME_MAX}
                defaultValue={officialReportCompanyName(scene) ?? ""}
                key={`reportCompanyName-${officialReportCompanyName(scene) ?? ""}`}
                onBlur={(e) => {
                  if (readOnly) return;
                  const next = e.target.value.replace(/\s+/g, " ").trim().slice(0, OFFICIAL_REPORT_COMPANY_NAME_MAX);
                  if (next === (officialReportCompanyName(scene) ?? "")) return;
                  endCoalesce();
                  patchScene((sc) => {
                    const ui = { ...sc.ui };
                    if (next) ui.reportCompanyName = next;
                    else delete ui.reportCompanyName;
                    return { ...sc, ui };
                  });
                }}
              />
              <input
                ref={reportLogoFileRef}
                type="file"
                accept="image/png,image/jpeg"
                className="hidden"
                data-report-logo-file=""
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  e.target.value = "";
                  void onReportLogoChosen(file);
                }}
              />
              <div className="flex items-center gap-2">
                {officialReportLogo(scene) && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={officialReportLogo(scene)}
                    alt={tx("Company logo / 公司標誌")}
                    className="h-8 max-w-[80px] object-contain bg-white"
                    data-report-logo-preview=""
                  />
                )}
                {!readOnly && (
                  <button
                    type="button"
                    className="btn btn-secondary !text-xs"
                    onClick={() => reportLogoFileRef.current?.click()}
                  >
                    {tx(officialReportLogo(scene) ? "Replace company logo… / 更換公司標誌…" : "Choose company logo… / 選擇公司標誌…")}
                  </button>
                )}
                {!readOnly && officialReportLogo(scene) && (
                  <button
                    type="button"
                    className="btn btn-secondary !text-xs"
                    onClick={() => {
                      endCoalesce();
                      patchScene((sc) => {
                        const ui = { ...sc.ui };
                        delete ui.reportCompanyLogo;
                        return { ...sc, ui };
                      });
                      setStatus("Company logo removed. / 已移除公司標誌。");
                    }}
                  >
                    {tx("Remove logo / 移除標誌")}
                  </button>
                )}
              </div>
              <p className="text-[10px] text-[var(--muted)]">
                {tx("Optional company identity for the Full PDF: the company name and PNG / JPEG logo appear on the cover, and both appear centred in the footer of every page. Saved with the project. / 完整 PDF 的可選公司識別：公司名稱及 PNG／JPEG 標誌會顯示在封面，兩者亦會置中顯示在每頁頁尾。隨專案儲存。")}
              </p>
              <div className="space-y-1 pt-1" data-report-layout-fields="">
                {(
                  [
                    ["reportClientName", "Client / customer on Full PDF / 完整 PDF 客戶名稱"],
                    ["reportProjectReference", "Project no. / reference on Full PDF / 完整 PDF 項目編號"],
                    ["reportPreparedBy", "Prepared by on Full PDF / 完整 PDF 擬備"],
                    ["reportCheckedBy", "Checked by on Full PDF / 完整 PDF 覆核"],
                    ["reportFooterNote", "Footer note on Full PDF / 完整 PDF 頁尾備註"],
                  ] as [OfficialReportLayoutField, string][]
                )
                  .map(([field, label]) => {
                    const current = officialReportLayoutText(scene, field) ?? "";
                    return (
                      <div key={field} className="space-y-1">
                        <label className="label" htmlFor={field}>
                          {tx(label)}
                        </label>
                        <OfficialMaybeInput
                          readOnly={readOnly}
                          id={field}
                          className="input"
                          maxLength={officialReportLayoutFieldMax(field)}
                          defaultValue={current}
                          key={`${field}-${current}`}
                          onBlur={(e) => {
                            if (readOnly) return;
                            const max = officialReportLayoutFieldMax(field);
                            const next = e.target.value.replace(/\s+/g, " ").trim().slice(0, max).trim();
                            if (next === current) return;
                            endCoalesce();
                            patchScene((sc) => {
                              const ui = { ...sc.ui };
                              if (next) ui[field] = next;
                              else delete ui[field];
                              return { ...sc, ui };
                            });
                          }}
                        />
                      </div>
                    );
                  })}
                <p className="text-[10px] text-[var(--muted)]">
                  {tx("Optional report layout for the Full PDF: client, project no. / reference, prepared by, and checked by appear on the cover; the footer note appears centred above the footer line of every page. Empty fields are not shown. Saved with the project. / 完整 PDF 的可選報告版面：客戶、項目編號、擬備及覆核會顯示在封面；頁尾備註會置中顯示在每頁頁尾橫線上方。空白欄位不會顯示。隨專案儲存。")}
                </p>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-secondary w-full"
              data-report-images-open=""
              onClick={() => setReportImagesOpen(true)}
            >
              {tx("Report images / 報告圖片")}
              {officialReportImagesOf(scene).length ? ` (${officialReportImagesOf(scene).length})` : ""}
            </button>
            <div className="space-y-1" data-report-measuring-grid="">
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={officialMeasuringGridEnabled(scene)}
                  disabled={readOnly}
                  onChange={(e) => {
                    if (readOnly) return;
                    const on = e.target.checked;
                    endCoalesce();
                    patchScene((s) => ({ ...s, ui: { ...s.ui, reportMeasuringGrid: on } }));
                  }}
                />
                {tx("Measuring grid on Lighting Plan / 燈光平面圖測量格柵")}
              </label>
              {officialMeasuringGridEnabled(scene) && (
                <div className="pl-5 space-y-1">
                  <label className="label" htmlFor="reportMeasuringGridSpacing">
                    {tx("Grid spacing / 格柵間距")}
                  </label>
                  <select
                    id="reportMeasuringGridSpacing"
                    className="input"
                    disabled={readOnly}
                    value={String(officialMeasuringGridSpacingM(scene))}
                    onChange={(e) => {
                      if (readOnly) return;
                      const spacing = Number(e.target.value);
                      endCoalesce();
                      patchScene((s) => ({ ...s, ui: { ...s.ui, reportMeasuringGridSpacingM: spacing } }));
                    }}
                  >
                    {OFFICIAL_MEASURING_GRID_SPACINGS_M.map((v) => (
                      <option key={v} value={String(v)}>
                        {Math.round(v * 1000)} mm
                      </option>
                    ))}
                  </select>
                  <p className="text-[10px] text-[var(--muted)]">
                    {tx(
                      "Draws a grid on the Full PDF Lighting Plan for each storey. Lines follow the project coordinates and are labelled in metres, so positions can be measured on site from the project origin (X = 0, Y = 0). Every 5th line is stronger. / 在完整 PDF 每個樓層的燈光平面圖上畫格柵。格柵線依專案座標，並以米標示，方便在現場由專案原點（X = 0、Y = 0）量度位置。每第 5 條線較粗。"
                    )}
                  </p>
                </div>
              )}
            </div>
            <button
              type="button"
              className="btn btn-secondary w-full"
              data-export-3d-view-image=""
              disabled={officialWait.waiting}
              onClick={() => void exportOfficial3dViewImage()}
            >
              {tx("Save 3D view image / 儲存 3D 視圖影像")}
            </button>
            <p className="text-[10px] text-[var(--muted)]">
              {tx("Saves the current 3D view as a PNG. This is a snapshot of the on-screen 3D view, not ray tracing. / 將目前 3D 視圖存成 PNG。這是畫面上 3D 視圖的快照，不是光線追蹤。")}
            </p>
            <button
              type="button"
              className="btn btn-secondary w-full"
              disabled={officialWait.waiting}
              onClick={() => void exportOfficialIfc()}
            >
              {tx("Export IFC / 匯出 IFC")}
            </button>
            <p className="text-[10px] text-[var(--muted)]">
              {tx("Storeys, rooms, furniture, and fixture markers as IFC2X3 for another BIM tool. Not Revit-certified. / 樓層、房間、傢俬與燈具標記匯出為 IFC2X3，供其他 BIM 工具開啟。非 Revit 認證。")}
            </p>
            <button
              type="button"
              className="btn btn-secondary w-full"
              disabled={officialWait.waiting}
              onClick={() => void exportOfficialCadDxf()}
            >
              {tx("Export CAD (DXF) / 匯出 CAD（DXF）")}
            </button>
            <p className="text-[10px] text-[var(--muted)]">
              {tx("Building plan as DXF in metres: rooms, fixtures, furniture, outdoor areas, roads, and escape routes. / 以公尺匯出建築平面 DXF：房間、燈具、傢俬、室外區域、道路與逃生路線。")}
            </p>
            <button
              type="button"
              className="btn btn-secondary w-full"
              disabled={officialWait.waiting}
              onClick={() => void exportOfficialCadDwg()}
              data-export-cad-dwg=""
            >
              {tx("Export CAD (DWG) / 匯出 CAD（DWG）")}
            </button>
            <p className="text-[10px] text-[var(--muted)]">
              {tx("Same building plan as the DXF export, written as a real AutoCAD 2000 DWG (AC1015) on the server with LibreDWG. If the server has no DWG converter, the export stops with a message and no file is downloaded. / 與 DXF 匯出相同的建築平面，由伺服器以 LibreDWG 寫成真正的 AutoCAD 2000 DWG（AC1015）。如伺服器沒有 DWG 轉換程式，匯出會停止並顯示訊息，不會下載任何檔案。")}
            </p>
            <button
              type="button"
              className="btn btn-secondary w-full"
              disabled={officialWait.waiting}
              onClick={() => void exportOfficialCsv("schedule")}
              data-export-csv-schedule=""
            >
              {tx("Export luminaire schedule (CSV) / 匯出燈具表（CSV）")}
            </button>
            <button
              type="button"
              className="btn btn-secondary w-full"
              disabled={officialWait.waiting}
              onClick={() => void exportOfficialCsv("rooms")}
              data-export-csv-rooms=""
            >
              {tx("Export room results (CSV) / 匯出房間結果（CSV）")}
            </button>
            <button
              type="button"
              className="btn btn-secondary w-full"
              disabled={officialWait.waiting}
              onClick={() => void exportOfficialXlsx("schedule")}
              data-export-xlsx-schedule=""
            >
              {tx("Export luminaire schedule (XLSX) / 匯出燈具表（XLSX）")}
            </button>
            <button
              type="button"
              className="btn btn-secondary w-full"
              disabled={officialWait.waiting}
              onClick={() => void exportOfficialXlsx("rooms")}
              data-export-xlsx-rooms=""
            >
              {tx("Export room results (XLSX) / 匯出房間結果（XLSX）")}
            </button>
            <button
              type="button"
              className="btn btn-secondary w-full"
              disabled={officialWait.waiting}
              onClick={() => void exportOfficialXlsx("all")}
              data-export-xlsx-workbook=""
            >
              {tx("Export workbook (XLSX, both sheets) / 匯出活頁簿（XLSX，兩個工作表）")}
            </button>
            <button
              type="button"
              className="btn btn-secondary w-full"
              disabled={officialWait.waiting}
              onClick={() => void exportOfficialOffice("docx", "schedule")}
              data-export-docx-schedule=""
            >
              {tx("Export luminaire schedule (DOCX) / 匯出燈具表（DOCX）")}
            </button>
            <button
              type="button"
              className="btn btn-secondary w-full"
              disabled={officialWait.waiting}
              onClick={() => void exportOfficialOffice("docx", "rooms")}
              data-export-docx-rooms=""
            >
              {tx("Export room results (DOCX) / 匯出房間結果（DOCX）")}
            </button>
            <button
              type="button"
              className="btn btn-secondary w-full"
              disabled={officialWait.waiting}
              onClick={() => void exportOfficialOffice("docx", "all")}
              data-export-docx-both=""
            >
              {tx("Export document (DOCX, both tables) / 匯出文件（DOCX，兩個表格）")}
            </button>
            <button
              type="button"
              className="btn btn-secondary w-full"
              disabled={officialWait.waiting}
              onClick={() => void exportOfficialOffice("pptx", "schedule")}
              data-export-pptx-schedule=""
            >
              {tx("Export luminaire schedule (PPTX) / 匯出燈具表（PPTX）")}
            </button>
            <button
              type="button"
              className="btn btn-secondary w-full"
              disabled={officialWait.waiting}
              onClick={() => void exportOfficialOffice("pptx", "rooms")}
              data-export-pptx-rooms=""
            >
              {tx("Export room results (PPTX) / 匯出房間結果（PPTX）")}
            </button>
            <button
              type="button"
              className="btn btn-secondary w-full"
              disabled={officialWait.waiting}
              onClick={() => void exportOfficialOffice("pptx", "all")}
              data-export-pptx-both=""
            >
              {tx("Export presentation (PPTX, both tables) / 匯出簡報（PPTX，兩個表格）")}
            </button>
            <p className="text-[10px] text-[var(--muted)]">
              {tx("Spreadsheet files (UTF-8 CSV, opens in Excel): one row per placed fixture with storey, room, luminaire, position, mounting height, and rotation; or one row per room with area, fixture count, maintenance factor, and stored workplane results. Rooms without results leave the result columns empty. / 試算表檔案（UTF-8 CSV，可用 Excel 開啟）：每個已放置燈具一列，列出樓層、房間、燈具型號、位置、安裝高度及旋轉；或每個房間一列，列出面積、燈具數量、維護係數及已儲存的工作面結果。未計算的房間，結果欄留空。")}
              {" "}
              {tx("The XLSX buttons save the same columns and values as Excel workbooks (.xlsx), with numbers stored as numbers: one file per table, or one workbook with a luminaire schedule sheet and a room results sheet. / XLSX 按鈕以 Excel 活頁簿（.xlsx）儲存相同的欄位及數值，數字以數值儲存：可每個表格各一個檔案，或一個活頁簿包含燈具表及房間結果兩個工作表。")}
            </p>
            {isSiteAdmin && !readOnly && !embed && (
              <>
                <button
                  type="button"
                  className="btn btn-secondary w-full"
                  data-export-evo-admin-trial=""
                  disabled={officialWait.waiting}
                  onClick={() => void exportOfficialEvoAdminTrial()}
                >
                  {tx("Export .evo (admin trial) / 匯出 .evo（管理員試用）")}
                </button>
                <p className="text-[10px] text-[var(--muted)]">
                  {tx("Site-admin only. One storey and one axis-aligned rectangular room; luminaires as a grid. Uses a local evo-builder helper and a bundled template. Not yet opened for verification. / 只限網站管理員。單層、單一軸對齊矩形房間；燈具以網格排列。使用本機 evo-builder 輔助程式與內建範本。尚未開啟核實。")}
                </p>
              </>
            )}

            {!readOnly && (
              <>
                <button
                  type="button"
                  className="btn btn-secondary w-full"
                  disabled={purgingUnused || saving}
                  onClick={() => void purgeUnusedPlanFiles()}
                >
                  {purgingUnused
                    ? tx("Purging… / 正在清除…")
                    : tx("Purge unused plan files / 清除未使用的圖則檔案")}
                </button>
                <p className="text-[10px] text-[var(--muted)]">
                  {tx("Saves the project, then deletes uploaded plan files that no storey, saved version, or undo/redo step still uses. / 先儲存專案，再刪除沒有任何樓層、已儲存版本或復原／重做步驟仍在使用的已上載圖則檔案。")}
                </p>
              </>
            )}
            {!readOnly && (
            <>
            <button
              className="btn btn-secondary w-full"
              onClick={() => void saveOfficialLuxFile()}
            >
              {tx("Save .lxm / 儲存 .lxm")}
            </button>
            <button
              className="btn btn-accent w-full"
              data-help-key="export.dialuxVerification"
              onClick={() => void onExportDialuxVerification()}
            >
              {tx("Verification pack (zip) / 核對包（zip）")}
            </button>
            <p className="text-[10px] text-[var(--muted)]">
              {tx("Multi-room geometry, IES/LDT, DXF, and results CSV for an independent cross-check. / 多房間幾何、IES/LDT、DXF 與結果 CSV，供獨立核對。")}
            </p>
            </>
            )}
          </div>
          )}
          {showLeftBuilding && (
          <>
          {showConstructionPlan && !readOnly && (
          <div className="border-t border-[#3d5563] pt-2 space-y-2">
            <p className="cad-section-title">{tx("Import plan / 匯入圖則")}</p>
            <input
              ref={planRef}
              className="sr-only"
              type="file"
              accept=".png,.jpg,.jpeg,.webp,.bmp,.gif,.tif,.tiff,.pdf,.dxf,.dwg,.ifc"
              disabled={uploading}
              tabIndex={-1}
              aria-hidden="true"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                setPlanPickName(file?.name ?? null);
                void importPlan(file);
              }}
            />
            <button
              type="button"
              className="btn btn-secondary w-full !text-xs"
              disabled={uploading}
              onClick={() => planRef.current?.click()}
            >
              {tx("Choose file / 選擇檔案")}
            </button>
            <p className="text-[10px] text-[var(--muted)] truncate" title={planPickName ?? undefined}>
              {planPickName ?? tx("No file chosen / 未選擇檔案")}
            </p>
            <p className="text-[10px] text-[var(--muted)]">
              {tx("Image (PNG / JPG / WebP / BMP / GIF / TIFF) / PDF / DXF / DWG / IFC / 影像（PNG／JPG／WebP／BMP／GIF／TIFF）／PDF／DXF／DWG／IFC")}
            </p>
            {renderCurrentPlanFile()}
            {renderShowPlanToggle()}
            {underlay && (
              <div>
                <label className="label">{tx("Underlay opacity / 底圖透明度")}</label>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={underlay.opacity}
                  onChange={(e) =>
                    patchScene((s) => ({
                      ...s,
                      underlays: s.underlays.map((u) =>
                        u.id === underlay.id
                          ? { ...u, opacity: Number(e.target.value) }
                          : u
                      ),
                    }))
                  }
                />
              </div>
            )}
            {underlay?.kind === "pdf" && (underlay.pdfPageCount ?? 0) > 1 && (
              <div>
                <label className="label">{tx("PDF page / PDF 頁")}</label>
                <OfficialMaybeSelect
                  readOnly={readOnly}
                  className="select !text-xs"
                  value={underlay.pageIndex ?? 0}
                  disabled={uploading}
                  onChange={(e) => void setPdfUnderlayPage(Number(e.target.value))}>
                  {Array.from({ length: underlay.pdfPageCount ?? 1 }, (_, i) => (
                    <option key={i} value={i}>
                      {tx(`Page ${i + 1} / 第 ${i + 1} 頁`)}
                    </option>
                  ))}
                </OfficialMaybeSelect>
              </div>
            )}
            {underlay?.kind === "pdf" && underlay.rasterDpi && (
              <p className="text-[10px] text-[#8fa3ad]">
                {tx(
                  `Raster ${underlay.sourceWidthPx}×${underlay.sourceHeightPx}px @ ${underlay.rasterDpi} DPI / 光柵 ${underlay.sourceWidthPx}×${underlay.sourceHeightPx}px @ ${underlay.rasterDpi} DPI`
                )}
              </p>
            )}
            {underlay && officialHasParsedCadLinework(underlay) && (
              <PlanLayerPanel
                layerNames={officialCadLayerNames(cadSourceEntities(underlay), planLayerTable(underlay))}
                hiddenLayers={layerDraftHidden ?? underlay.hiddenLayers ?? []}
                disabled={uploading}
                onHiddenLayersChange={setLayerDraftHidden}
                onApply={() => void applyPlanLayers()}
              />
            )}
          </div>
          )}

          {showConstructionPlan && readOnly && underlay ? (
            <div className="border-t border-[#3d5563] pt-2 space-y-2">
              {renderCurrentPlanFile()}
              {renderShowPlanToggle()}
              {officialHasParsedCadLinework(underlay) ? (
                <PlanLayerPanel
                  layerNames={officialCadLayerNames(cadSourceEntities(underlay), planLayerTable(underlay))}
                  hiddenLayers={underlay?.hiddenLayers ?? []}
                  disabled
                  readOnlyList
                />
              ) : null}
            </div>
          ) : null}

          <p className="cad-section-title">{tx("Building / 建築")}</p>
          {showConstructionEditors && !readOnly && (
            <>
              <button type="button" className="btn btn-secondary w-full !text-xs" onClick={addStorey}>
                {tx("Add storey / 新增樓層")}
              </button>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  data-help-key="tool.copyStorey"
                  className="btn btn-secondary w-full !text-xs"
                  onClick={copyStorey}
                >
                  {tx("Copy storey / 複製樓層")}
                </button>
                <HelpTip helpKey="tool.copyStorey" />
              </div>
            </>
          )}
          <ul className="space-y-0.5">
            {scene.storeys.map((st) => (
              <li key={st.id}>
                <button
                  type="button"
                  className={`cad-tree-btn ${
                    st.id === scene.ui.activeStoreyId ? "is-storey-active" : ""
                  }`}
                  onClick={() =>
                    patchSceneUi((s) => ({
                      ...s,
                      ui: { ...s.ui, activeStoreyId: st.id, activeRoomId: null },
                    }))
                  }
                >
                  {st.name}{" "}
                  <span className="text-[#8fa3ad] text-xs">({st.elevationM.toFixed(1)} m)</span>
                </button>
                <ul className="ml-2 border-l border-[#3d5563] pl-1">
                  {scene.rooms
                    .filter((r) => r.storeyId === st.id)
                    .map((r) => (
                      <li key={r.id}>
                        <button
                          type="button"
                          className={`cad-tree-btn text-xs ${
                            r.id === scene.ui.activeRoomId ? "is-room-active" : ""
                          }`}
                          onClick={() =>
                            patchSceneUi((s) => ({
                              ...s,
                              ui: {
                                ...s.ui,
                                activeStoreyId: st.id,
                                activeRoomId: r.id,
                              },
                            }))
                          }
                        >
                          {r.name}
                        </button>
                      </li>
                    ))}
                </ul>
              </li>
            ))}
          </ul>

          {showConstructionEditors && activeStorey && (
            <div className="border-t border-[#3d5563] pt-2 space-y-2">
              <p className="text-xs font-semibold text-white/95">{activeStorey.name}</p>
              <label className="label" htmlFor="storeyElevationM">
                {tx("Elevation (m) / 標高（米）")}
              </label>
              <OfficialMaybeInput
                  readOnly={readOnly}
                id="storeyElevationM"
                className="input"
                type="number"
                step={0.1}
                value={activeStorey.elevationM}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  if (!Number.isFinite(next)) return;
                  applyStoreyMetrics({ elevationM: next });
                }}
               />
              <div className="flex items-center justify-between">
                <label className="label mb-0" htmlFor="storeyHeightM">
                  {tx("Storey height (m) / 樓層高度（米）")}
                </label>
                <HelpTip helpKey="tool.storeyHeight" />
              </div>
              <OfficialMaybeInput
                  readOnly={readOnly}
                id="storeyHeightM"
                className="input"
                type="number"
                min={0.5}
                step={0.1}
                value={activeStorey.heightM}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  if (!(next >= 0.5)) return;
                  applyStoreyMetrics({ heightM: next });
                }}
               />
            </div>
          )}

          {showConstructionEditors && (
          <div className="border-t border-[#3d5563] pt-2 space-y-2">
            <div className="flex items-center justify-between">
              <label className="label mb-0" htmlFor="buildingRoomHeightMm">
                {tx("Room height (mm) / 房間高度（毫米）")}
              </label>
              <HelpTip helpKey="tool.roomHeight" />
            </div>
            <OfficialMaybeInput
                  readOnly={readOnly}
              id="buildingRoomHeightMm"
              className="input"
              type="number"
              min={500}
              step={100}
              data-help-key="tool.roomHeight"
              value={roomHeightMm}
              onChange={(e) => applyRoomHeightMm(e.target.value)}
             />
          </div>
          )}

          {showConstructionTools && (
          <div className="border-t border-[#3d5563] pt-2 space-y-2">
            <h3 className="font-semibold text-sm text-white/95">{tx("Tools / 工具")}</h3>
            {(
              [
                ["select", "Select / move / 選取／移動", null, IconSelect] as const,
                ["drawRoom", "Draw room / 畫房", "tool.drawRoom", IconDrawRoom] as const,
                ["drawStoreyContour", "Draw storey contour / 樓層輪廓", "tool.drawStoreyContour", IconDrawRoom] as const,
                ["addWindow", "Add window / 加窗", "tool.addWindow", IconAddWindow] as const,
                ["addDoor", "Add door / 加門", "tool.addDoor", IconAddDoor] as const,
                ["addSkylight", "Add skylight / 加天窗", "tool.addSkylight", IconAddSkylight] as const,
                ["addFurniture", "Add furniture / 加家具", "tool.addFurniture", IconAddFurniture] as const,
                ["placeDisplayModel", "Import 3D model (OBJ / STL / glTF / DAE / FBX / ASE / PLY / 3MF) / 匯入 3D 模型（OBJ／STL／glTF／DAE／FBX／ASE／PLY／3MF）", null, IconAddFurniture] as const,
                ["calibrate", "Calibrate scale / 校正比例", null, IconCalibrate] as const,
              ] as const
            ).map(([tool, label, helpKey, Icon]) => (
              <div key={tool} className="flex items-center gap-1">
                <button
                  type="button"
                  data-help-key={helpKey ?? undefined}
                  className={`btn w-full !text-xs justify-start ${
                    scene.ui.tool === tool ? "btn-accent" : "btn-secondary"
                  }`}
                  onClick={() => {
                    if (tool === "placeDisplayModel") {
                      displayModelFileRef.current?.click();
                      return;
                    }
                    selectEditorTool(tool);
                  }}
                >
                  <Icon className="w-4 h-4 shrink-0 opacity-90" />
                  {tx(label)}
                </button>
                {helpKey && <HelpTip helpKey={helpKey} />}
              </div>
            ))}
            {!officialDrawRoomAllowed(underlay) && (
              <p className="text-[10px] text-[var(--muted)]">
                {tx(UNCALIBRATED_DRAW_ROOM_STATUS)}
              </p>
            )}
            {(scene.ui.tool === "drawRoom" || scene.ui.tool === "drawStoreyContour") &&
              drawingDraftCornerCount >= 1 && (
              <div className="space-y-1">
                <label className="label">
                  {tx("Curve radius (mm) / 曲線半徑（毫米）")}
                </label>
                <OfficialMaybeInput
                  readOnly={readOnly}
                  className="input"
                  value={wallCurveRadiusMm}
                  onChange={(e) => setWallCurveRadiusMm(e.target.value)}
                  placeholder={tx("empty = straight / 空白＝直線")}
                />
                {(parseLengthToM(wallCurveRadiusMm) ?? 0) > 0 && (
                  <div
                    className="grid grid-cols-2 gap-1"
                    role="group"
                    aria-label={tx("Bulge side / 凸向")}
                  >
                    {([1, -1] as const).map((side) => (
                      <button
                        key={side}
                        type="button"
                        className={`btn !text-[10px] !px-1 !py-1 ${
                          wallCurveBulgeSide === side ? "btn-accent" : "btn-secondary"
                        }`}
                        aria-pressed={wallCurveBulgeSide === side}
                        disabled={readOnly}
                        onClick={() => setWallCurveBulgeSide(side)}
                      >
                        {side === 1
                          ? tx("Bulge left / 向左凸")
                          : tx("Bulge right / 向右凸")}
                      </button>
                    ))}
                  </div>
                )}
                <p className="text-[10px] text-[var(--muted)]">
                  {tx(
                    "While drawing: enter a radius to make the next wall an arc, then choose Bulge left or Bulge right (relative to the direction from the previous point to the next point; default left). Leave empty for a straight wall. This is not Fillet corner. / 畫圖時：輸入半徑可將下一邊畫成圓弧，再選「向左凸」或「向右凸」（以由上一點指向下一點的方向為準；預設向左凸）。空白則為直線。這不是圓角工具。",
                  )}
                </p>
              </div>
            )}
            {scene.ui.tool === "calibrate" && (
              <div>
                <label className="label">{tx("Real distance (m) / 實際距離（米）")}</label>
                <OfficialMaybeInput
                  readOnly={readOnly}
                  className="input"
                  value={calibDist}
                  onChange={(e) => setCalibDist(e.target.value)}
                 />
                <p className="text-[10px] text-[var(--muted)] mt-1">
                  {tx("Click two points on the plan after setting distance. / 設定距離後，在圖則上點兩點。")}
                </p>
              </div>
            )}
            {scene.ui.tool === "addWindow" && (
              <div className="space-y-2">
                <label className="label">{tx("Width (mm) / 寬度（毫米）")}</label>
                <OfficialMaybeInput
                  readOnly={readOnly}
                  className="input"
                  value={windowWidthMm}
                  onChange={(e) => setWindowWidthMm(e.target.value)}
                />
                <label className="label">{tx("Height (mm) / 高度（毫米）")}</label>
                <OfficialMaybeInput
                  readOnly={readOnly}
                  className="input"
                  value={windowHeightMm}
                  onChange={(e) => setWindowHeightMm(e.target.value)}
                />
                <label className="label">{tx("Sill height (mm) / 窗台高度（毫米）")}</label>
                <OfficialMaybeInput
                  readOnly={readOnly}
                  className="input"
                  value={windowSillMm}
                  onChange={(e) => setWindowSillMm(e.target.value)}
                />
                <p className="text-[10px] text-[var(--muted)]">
                  {tx(ADD_WINDOW_HINT_STATUS)}
                </p>
              </div>
            )}
            {scene.ui.tool === "addDoor" && (
              <div className="space-y-2">
                <label className="label">{tx("Width (mm) / 寬度（毫米）")}</label>
                <OfficialMaybeInput
                  readOnly={readOnly}
                  className="input"
                  value={doorWidthMm}
                  onChange={(e) => setDoorWidthMm(e.target.value)}
                />
                <label className="label">{tx("Height (mm) / 高度（毫米）")}</label>
                <OfficialMaybeInput
                  readOnly={readOnly}
                  className="input"
                  value={doorHeightMm}
                  onChange={(e) => setDoorHeightMm(e.target.value)}
                />
                <label className="label">{tx("Threshold (mm) / 門檻高度（毫米）")}</label>
                <OfficialMaybeInput
                  readOnly={readOnly}
                  className="input"
                  value={doorThresholdMm}
                  onChange={(e) => setDoorThresholdMm(e.target.value)}
                />
                <p className="text-[10px] text-[var(--muted)]">
                  {tx(ADD_DOOR_HINT_STATUS)}
                </p>
              </div>
            )}
            <input
              ref={displayModelFileRef}
              type="file"
              accept={OFFICIAL_DISPLAY_MODEL_ACCEPT}
              className="hidden"
              data-display-model-file=""
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                e.target.value = "";
                void onDisplayModelFileChosen(file);
              }}
            />
            {scene.ui.tool === "placeDisplayModel" && pendingDisplayModelRef.current && (
              <div className="space-y-1" data-place-display-model="">
                <p className="text-[10px] text-[var(--muted)]">
                  {pendingDisplayModelRef.current.fileName}
                </p>
                <p className="text-[10px] text-[#9fd8f0]">{tx(DISPLAY_MODEL_ONLY_NOTE)}</p>
                <p className="text-[10px] text-[var(--muted)]">{tx(PLACE_DISPLAY_MODEL_HINT_STATUS)}</p>
              </div>
            )}
            {scene.ui.tool === "addFurniture" && (
              <div className="space-y-2" data-add-furniture-place="">
                <label className="label" htmlFor="furnitureKindPlace">{tx("Kind / 種類")}</label>
                <select
                  id="furnitureKindPlace"
                  className="input"
                  value={furnitureKind}
                  onChange={(e) => {
                    const kind = officialFurnitureKindOf(e.target.value);
                    setFurnitureKind(kind);
                    const d = OFFICIAL_FURNITURE_KIND_DEFAULTS[kind];
                    setFurnitureWidthMm(String(Math.round(mToMm(d.widthM))));
                    setFurnitureDepthMm(String(Math.round(mToMm(d.depthM))));
                    setFurnitureHeightMm(String(Math.round(mToMm(d.heightM))));
                  }}
                >
                  {OFFICIAL_FURNITURE_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {k === "table"
                        ? tx("Table / 桌子")
                        : k === "chair"
                          ? tx("Chair / 椅子")
                          : k === "cabinet"
                            ? tx("Cabinet / 櫃")
                            : tx("Box / 方塊")}
                    </option>
                  ))}
                </select>
                <label className="label">{tx("Width (mm) / 寬度（毫米）")}</label>
                <OfficialMaybeInput
                  readOnly={readOnly}
                  className="input"
                  value={furnitureWidthMm}
                  onChange={(e) => setFurnitureWidthMm(e.target.value)}
                />
                <label className="label">{tx("Depth (mm) / 進深（毫米）")}</label>
                <OfficialMaybeInput
                  readOnly={readOnly}
                  className="input"
                  value={furnitureDepthMm}
                  onChange={(e) => setFurnitureDepthMm(e.target.value)}
                />
                <label className="label">{tx("Height (mm) / 高度（毫米）")}</label>
                <OfficialMaybeInput
                  readOnly={readOnly}
                  className="input"
                  value={furnitureHeightMm}
                  onChange={(e) => setFurnitureHeightMm(e.target.value)}
                />
                <p className="text-[10px] text-[var(--muted)]">
                  {tx(ADD_FURNITURE_HINT_STATUS)}
                </p>
              </div>
            )}
            <div className="pt-2 space-y-2" data-construction-automation="">
              <h3 className="font-semibold text-sm text-white/95">{tx("Automation / 自動化")}</h3>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  data-help-key="tool.createRoomsFromDxf"
                  className="btn btn-secondary w-full !text-xs justify-start"
                  disabled={!officialCanCreateRoomsFromDxf(underlay)}
                  onClick={() => void createRoomsFromDxf()}
                >
                  <IconDrawRoom className="w-4 h-4 shrink-0 opacity-90" />
                  {tx("Create rooms from DXF / 從 DXF 建立房間")}
                </button>
                <HelpTip helpKey="tool.createRoomsFromDxf" />
              </div>
              {officialCanShowCreateStoreyContourFromPlan(underlay) && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  data-help-key="tool.createStoreyContourFromPlan"
                  className="btn btn-secondary w-full !text-xs justify-start"
                  onClick={() => void createStoreyContourFromPlan()}
                >
                  <IconDrawRoom className="w-4 h-4 shrink-0 opacity-90" />
                  {tx("Create from plan / 從圖則建立")}
                </button>
                <HelpTip helpKey="tool.createStoreyContourFromPlan" />
              </div>
              )}
            </div>
            <details
              className="pt-2 space-y-2"
              data-more-room-tools=""
              open={moreRoomToolsOpen || booleanPick.active || distributePick.active || filletPick.active || filletAllPick.active}
              onToggle={(e) => setMoreRoomToolsOpen((e.target as HTMLDetailsElement).open)}
            >
              <summary className="cursor-pointer text-xs font-semibold text-white/95">
                {tx("More room tools / 更多房間工具")}
              </summary>
              <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-sm">{tx("Rectangle L×W / 矩形長×寬")}</h3>
                <HelpTip helpKey="tool.drawRect" />
              </div>
              <label className="label">{tx("Length (mm) / 長度（毫米）")}</label>
              <OfficialMaybeInput
                  readOnly={readOnly}
                className="input"
                value={rectLenMm}
                onChange={(e) => setRectLenMm(e.target.value)}
               />
              <label className="label">{tx("Width (mm) / 寬度（毫米）")}</label>
              <OfficialMaybeInput
                  readOnly={readOnly}
                className="input"
                value={rectWidMm}
                onChange={(e) => setRectWidMm(e.target.value)}
               />
              <button
                type="button"
                data-help-key="tool.drawRect"
                className="btn btn-secondary w-full !text-xs justify-start"
                onClick={createRectRoom}
              >
                <IconRect className="w-4 h-4 shrink-0 opacity-90" />
                {tx("Create rectangle / 建立矩形")}
              </button>
              <div className="flex items-center gap-1 pt-1">
                <button
                  type="button"
                  data-help-key="tool.unionRooms"
                  className={`btn w-full !text-xs justify-start ${
                    booleanPick.active && booleanPick.kind === "union" ? "btn-accent" : "btn-secondary"
                  }`}
                  onClick={startUnionRooms}
                >
                  <IconDrawRoom className="w-4 h-4 shrink-0 opacity-90" />
                  {tx("Union rooms / 聯集房間")}
                </button>
                <HelpTip helpKey="tool.unionRooms" />
              </div>
              <div className="flex items-center gap-1 pt-1">
                <button
                  type="button"
                  data-help-key="tool.subtractRooms"
                  className={`btn w-full !text-xs justify-start ${
                    booleanPick.active && booleanPick.kind === "subtract" ? "btn-accent" : "btn-secondary"
                  }`}
                  onClick={startSubtractRooms}
                >
                  <IconDrawRoom className="w-4 h-4 shrink-0 opacity-90" />
                  {tx("Subtract rooms / 減去房間")}
                </button>
                <HelpTip helpKey="tool.subtractRooms" />
              </div>
              <div className="flex items-center gap-1 pt-1">
                <button
                  type="button"
                  data-help-key="tool.intersectRooms"
                  className={`btn w-full !text-xs justify-start ${
                    booleanPick.active && booleanPick.kind === "intersect" ? "btn-accent" : "btn-secondary"
                  }`}
                  onClick={startIntersectRooms}
                >
                  <IconDrawRoom className="w-4 h-4 shrink-0 opacity-90" />
                  {tx("Intersect rooms / 相交房間")}
                </button>
                <HelpTip helpKey="tool.intersectRooms" />
              </div>
              <div className="flex items-center gap-1 pt-1">
                <button
                  type="button"
                  data-help-key="tool.xorRooms"
                  className={`btn w-full !text-xs justify-start ${
                    booleanPick.active && booleanPick.kind === "xor" ? "btn-accent" : "btn-secondary"
                  }`}
                  onClick={startXorRooms}
                >
                  <IconDrawRoom className="w-4 h-4 shrink-0 opacity-90" />
                  {tx("XOR rooms / 互斥房間")}
                </button>
                <HelpTip helpKey="tool.xorRooms" />
              </div>
              <div className="flex items-center gap-1 pt-1">
                <button
                  type="button"
                  data-help-key="tool.alignRooms"
                  className={`btn w-full !text-xs justify-start ${
                    booleanPick.active && booleanPick.kind === "align" ? "btn-accent" : "btn-secondary"
                  }`}
                  onClick={startAlignRooms}
                >
                  <IconDrawRoom className="w-4 h-4 shrink-0 opacity-90" />
                  {tx("Align rooms / 對齊房間")}
                </button>
                <HelpTip helpKey="tool.alignRooms" />
              </div>
              {booleanPick.active && booleanPick.kind === "align" && (
              <div className="grid grid-cols-3 gap-1">
                {OFFICIAL_ROOM_ALIGN_AXES.map((axis) => (
                  <button
                    key={axis}
                    type="button"
                    className={`btn !text-[10px] !px-1 !py-1 ${
                      alignAxis === axis ? "btn-accent" : "btn-secondary"
                    }`}
                    aria-pressed={alignAxis === axis}
                    onClick={() => setAlignAxis(axis)}
                  >
                    {tx(
                      `${officialRoomAlignAxisLabel(axis)} / ${OFFICIAL_ROOM_ALIGN_AXIS_LABEL_ZH[axis]}`
                    )}
                  </button>
                ))}
              </div>
              )}
              <div className="flex items-center gap-1 pt-1">
                <button
                  type="button"
                  data-help-key="tool.distributeRooms"
                  className={`btn w-full !text-xs justify-start ${
                    distributePick.active ? "btn-accent" : "btn-secondary"
                  }`}
                  onClick={startDistributeRooms}
                >
                  <IconDrawRoom className="w-4 h-4 shrink-0 opacity-90" />
                  {tx("Distribute rooms / 均勻分布房間")}
                </button>
                <HelpTip helpKey="tool.distributeRooms" />
              </div>
              {distributePick.active && (
              <div className="grid grid-cols-2 gap-1">
                {OFFICIAL_ROOM_DISTRIBUTE_AXES.map((axis) => (
                  <button
                    key={axis}
                    type="button"
                    className={`btn !text-[10px] !px-1 !py-1 ${
                      distributeAxis === axis ? "btn-accent" : "btn-secondary"
                    }`}
                    aria-pressed={distributeAxis === axis}
                    onClick={() => setDistributeAxis(axis)}
                  >
                    {tx(
                      `${officialRoomDistributeAxisLabel(axis)} / ${OFFICIAL_ROOM_DISTRIBUTE_AXIS_LABEL_ZH[axis]}`
                    )}
                  </button>
                ))}
              </div>
              )}
              <div className="flex items-center gap-1 pt-1">
                <button
                  type="button"
                  data-help-key="tool.filletCorner"
                  className={`btn w-full !text-xs justify-start ${
                    filletPick.active ? "btn-accent" : "btn-secondary"
                  }`}
                  onClick={startFilletCorner}
                >
                  <IconDrawRoom className="w-4 h-4 shrink-0 opacity-90" />
                  {tx("Fillet corner / 圓角")}
                </button>
                <HelpTip helpKey="tool.filletCorner" />
              </div>
              <div className="flex items-center gap-1 pt-1">
                <button
                  type="button"
                  data-help-key="tool.filletAllCorners"
                  className={`btn w-full !text-xs justify-start ${
                    filletAllPick.active ? "btn-accent" : "btn-secondary"
                  }`}
                  onClick={startFilletAllCorners}
                >
                  <IconDrawRoom className="w-4 h-4 shrink-0 opacity-90" />
                  {tx("Fillet all corners / 全部圓角")}
                </button>
                <HelpTip helpKey="tool.filletAllCorners" />
              </div>
              {(filletPick.active || filletAllPick.active) && (
                <>
              <label className="label">{tx("Radius (mm) / 半徑（毫米）")}</label>
              <OfficialMaybeInput
                  readOnly={readOnly}
                className="input"
                value={filletRadiusMm}
                onChange={(e) => setFilletRadiusMm(e.target.value)}
               />
                </>
              )}
              </div>
            </details>
          </div>
          )}

          </>
          )}
          </>
          )}
        </aside>
        )}

        <section className="cad-center">
          <div className="cad-viewport-wrap">
            {viewport}
          </div>

          {showFixturesTable && (
          <div
            className={
              chromeMin.fixtures
                ? "cad-fixtures-panel cad-fixtures-panel--minimized"
                : "cad-fixtures-panel"
            }
            data-fixtures-in-project=""
          >
            <div className="cad-chrome-panel-bar">
              <p className="cad-section-title">{tx("Fixtures in project / 專案燈具")} ({scene.instances.length})</p>
              <EditorChromeToggle
                panel="fixtures"
                minimized={chromeMin.fixtures}
                onToggle={() => setChromePanelMinimized("fixtures", !chromeMin.fixtures)}
              />
            </div>
            {!chromeMin.fixtures && (
            <div className="shrink-0 px-2 pb-2 max-h-40 overflow-auto">
            <table className="cad-fixtures-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>{tx("Name / 名稱")}</th>
                  <th>{tx("Room / 房間")}</th>
                  <th>{tx("Pos / 位置")}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {scene.instances.map((inst, idx) => {
                  const room = scene.rooms.find((r) => r.id === inst.roomId);
                  return (
                    <tr
                      key={inst.instanceId}
                      className={`cursor-pointer ${
                        inst.instanceId === selectedId ? "is-selected" : ""
                      }`}
                      onClick={() => setSelectedId(inst.instanceId)}
                    >
                      <td>{idx + 1}</td>
                      <td>{inst.name}</td>
                      <td>{room?.name ?? "—"}</td>
                      <td className="tabular-nums text-[#8fa3ad]">
                        {inst.position.x.toFixed(1)}, {inst.position.y.toFixed(1)},{" "}
                        {inst.position.z.toFixed(1)}
                      </td>
                      <td className="text-right">
                        {!readOnly && (
                          <button
                            type="button"
                            className="text-xs text-[#f5a5a5]"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeInstance(inst.instanceId);
                            }}
                          >
                            {tx("Remove / 移除")}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {!scene.instances.length && (
                  <tr>
                    <td colSpan={5} className="text-[#8fa3ad] py-2">
                      {readOnly
                        ? tx("No fixtures in this project. / 此專案沒有燈具。")
                        : tx("Drag fixtures from the library onto a room. / 請從圖庫把燈具拖入房間。")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            </div>
            )}
          </div>
          )}
        </section>

        {showRightRail && showReviewRails && (
        <aside
          className="cad-right space-y-2"
          data-cad-right-rail=""
          data-minimized={chromeMin.right ? "true" : undefined}
        >
          <div className="cad-chrome-panel-bar">
            <EditorChromeToggle
              panel="right"
              minimized={chromeMin.right}
              onToggle={() => setChromePanelMinimized("right", !chromeMin.right)}
            />
          </div>
          {!chromeMin.right && (
          <>
          {showRightIsolines && (
            <details className="cad-props-card isoline-levels-panel" data-isoline-levels-panel="">
              <summary className="cursor-pointer text-xs font-semibold">{tx("Isoline levels / 等照度線數值")}</summary>
              <IsolineLevelsControls
                className="mt-2"
                settings={isolineSettings}
                enabled
                readOnly={readOnly}
                hideHeading
                onCommit={commitIsolineSettings}
                onInvalid={setStatus}
              />
            </details>
          )}

          {showRightOutdoor && (
            <details
              className="cad-props-card space-y-2"
              data-outdoor-areas-panel=""
              open={
                calcPropsOpen === "outdoorAreas" ||
                !!selectedOutdoorAreaId ||
                !!selectedObtrusiveObserverId ||
                scene.ui.tool === "placeObtrusiveObserver"
              }
              onToggle={(e) => {
                if (e.target !== e.currentTarget) return;
                const nextOpen = (e.target as HTMLDetailsElement).open;
                setCalcPropsOpen((prev) => {
                  if (nextOpen) return "outdoorAreas";
                  return prev === "outdoorAreas" ? null : prev;
                });
              }}
            >
              <summary className="cursor-pointer text-xs font-semibold">{tx("Outdoor areas / 室外區域")}</summary>
              <div className="space-y-2 pt-1">
                {!readOnly && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      data-help-key="tool.drawOutdoorArea"
                      className={`btn w-full !text-xs justify-start ${scene.ui.tool === "drawOutdoorArea" ? "btn-accent" : "btn-secondary"}`}
                      onClick={() => selectEditorTool("drawOutdoorArea")}
                    >
                      <IconDrawOutdoorArea className="w-4 h-4 shrink-0 opacity-90" />
                      {tx("Draw outdoor area / 畫室外區域")}
                    </button>
                    <HelpTip helpKey="tool.drawOutdoorArea" />
                  </div>
                )}
                <p className="text-[10px] text-[var(--muted)]">
                  {tx(
                    "Outdoor areas are not rooms. Direct horizontal illuminance only (no walls or ceiling). / 室外區域不是房間。只計直接水平照度（無牆無天花）。"
                  )}
                </p>
                {!readOnly && (
                  <>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        data-help-key="tool.placeObtrusiveObserver"
                        className={`btn w-full !text-xs justify-start ${scene.ui.tool === "placeObtrusiveObserver" ? "btn-accent" : "btn-secondary"}`}
                        onClick={() => selectEditorTool("placeObtrusiveObserver")}
                      >
                        {tx("Place obtrusive observer / 放置溢光觀測點")}
                      </button>
                      <HelpTip helpKey="tool.placeObtrusiveObserver" />
                    </div>
                    <label className="label">{tx("Observer height (mm) / 觀測高度（毫米）")}</label>
                    <OfficialMaybeInput
                      readOnly={readOnly}
                      className="input"
                      inputMode="decimal"
                      value={obtrusiveHeightMm}
                      onChange={(e) => setObtrusiveHeightMm(e.target.value)}
                      onBlur={endCoalesce}
                    />
                    <p className="text-[10px] text-[var(--muted)]">
                      {tx(
                        "Vertical Ev at the point; assist 25 lx — design assist, not CIE 150 / EN certification. Aim tilt on Light tab affects floodlights. / 點上垂直照度 Ev；輔助 25 lx — 僅設計輔助，非 CIE 150／EN 認證。Light 分頁瞄準傾角影響投光燈。"
                      )}
                    </p>
                  </>
                )}
                {activeStoreyObtrusiveObservers.length > 0 && (
                  <div className="space-y-1">
                    <p className="label mb-0">{tx("Obtrusive observers / 溢光觀測點")}</p>
                    {activeStoreyObtrusiveObservers.map((obs) => {
                      const selected = obs.id === selectedObtrusiveObserverId;
                      return (
                        <button
                          key={obs.id}
                          type="button"
                          className={`btn w-full !text-xs justify-start ${selected ? "btn-accent" : "btn-secondary"}`}
                          onClick={() => setSelectedObtrusiveObserverId(obs.id)}
                        >
                          {obs.name}
                        </button>
                      );
                    })}
                  </div>
                )}
                {selectedObtrusiveObserver && selectedObtrusiveObserver.storeyId === activeStorey?.id && (
                  <div className="space-y-1">
                    <label className="label">{tx("Observer name / 觀測點名稱")}</label>
                    <OfficialMaybeInput
                      readOnly={readOnly}
                      className="input"
                      value={selectedObtrusiveObserver.name}
                      onChange={(e) =>
                        updateSelectedObtrusiveObserver({ name: e.target.value }, "obtrusive-name")
                      }
                      onBlur={endCoalesce}
                    />
                    <label className="label">{tx("Observer height (mm) / 觀測高度（毫米）")}</label>
                    <OfficialMaybeInput
                      readOnly={readOnly}
                      className="input"
                      inputMode="decimal"
                      defaultValue={String(Math.round(selectedObtrusiveObserver.heightM * 1000))}
                      key={`obtrusive-h-${selectedObtrusiveObserver.id}-${selectedObtrusiveObserver.heightM}`}
                      onBlur={(e) => {
                        endCoalesce();
                        if (readOnly) return;
                        const mm = Number(e.currentTarget.value);
                        if (!Number.isFinite(mm)) return;
                        updateSelectedObtrusiveObserver({ heightM: Math.max(0, mm / 1000) });
                      }}
                    />
                    <label className="label">{tx("Facing (°) / 朝向（°）")}</label>
                    <OfficialMaybeInput
                      readOnly={readOnly}
                      className="input"
                      inputMode="decimal"
                      defaultValue={selectedObtrusiveObserver.facingDeg.toFixed(0)}
                      key={`obtrusive-f-${selectedObtrusiveObserver.id}-${selectedObtrusiveObserver.facingDeg}`}
                      onBlur={(e) => {
                        endCoalesce();
                        if (readOnly) return;
                        const deg = Number(e.currentTarget.value);
                        if (!Number.isFinite(deg)) return;
                        updateSelectedObtrusiveObserver({ facingDeg: deg });
                      }}
                    />
                    <p className="text-[10px] text-[var(--muted)]">
                      {tx(
                        "Facing 0° = plan +Y. Top shows a facing arrow. Changing height or facing clears this storey’s Ev results until you Calc again. / 朝向 0° = 平面 +Y。俯視圖顯示朝向箭頭。改高度或朝向會清除本層 Ev 結果，需再計算。"
                      )}
                    </p>
                    {!readOnly && (
                      <button
                        type="button"
                        className="btn btn-secondary w-full !text-xs"
                        onClick={() => deleteObtrusiveObserverById(selectedObtrusiveObserver.id)}
                      >
                        {tx("Delete obtrusive observer / 刪除溢光觀測點")}
                      </button>
                    )}
                  </div>
                )}
                {activeStoreyOutdoorAreas.length > 0 && (
                  <div className="space-y-1">
                    <p className="label mb-0">{tx("Outdoor areas / 室外區域")}</p>
                    {activeStoreyOutdoorAreas.map((area) => {
                      const selected = area.id === selectedOutdoorAreaId;
                      return (
                        <button
                          key={area.id}
                          type="button"
                          className={`btn w-full !text-xs justify-start ${selected ? "btn-accent" : "btn-secondary"}`}
                          onClick={() => {
                            setSelectedOutdoorAreaId(area.id);
                            setSelectedRoadId(null);
                            setSelectedTaskAreaId(null);
                            setSelectedCalcSurfaceId(null);
                            setSelectedVerticalCalcSurfaceId(null);
                            setSelectedTiltedCalcSurfaceId(null);
                          }}
                        >
                          {area.name}
                        </button>
                      );
                    })}
                  </div>
                )}
                {selectedOutdoorArea && selectedOutdoorArea.storeyId === activeStorey?.id && (
                  <div className="space-y-1">
                    <label className="label">{tx("Outdoor area name / 室外區域名稱")}</label>
                    <OfficialMaybeInput
                      readOnly={readOnly}
                      className="input"
                      value={selectedOutdoorArea.name}
                      onChange={(e) => renameSelectedOutdoorArea(e.target.value)}
                      onBlur={endCoalesce}
                    />
                    <label className="label">{tx("Calc height (mm) / 計算高度（毫米）")}</label>
                    <OfficialMaybeInput
                      readOnly={readOnly}
                      className="input"
                      inputMode="decimal"
                      defaultValue={String(
                        Math.round(
                          mToMm(
                            selectedOutdoorArea.heightM ?? OUTDOOR_AREA_DEFAULT_HEIGHT_M
                          )
                        )
                      )}
                      key={"outdoor-h-" + selectedOutdoorArea.id + "-" + (selectedOutdoorArea.heightM ?? OUTDOOR_AREA_DEFAULT_HEIGHT_M)}
                      onBlur={(e) => {
                        endCoalesce();
                        if (readOnly) return;
                        const mm = Number(e.currentTarget.value);
                        if (!Number.isFinite(mm)) return;
                        updateSelectedOutdoorArea({ heightM: Math.max(0, mmToM(mm)) });
                      }}
                    />
                    <label className="label">{tx("Grid spacing (mm) / 網格間距（毫米）")}</label>
                    <OfficialMaybeInput
                      readOnly={readOnly}
                      className="input"
                      inputMode="decimal"
                      defaultValue={String(
                        Math.round(
                          mToMm(
                            selectedOutdoorArea.gridSpacingM ??
                              OUTDOOR_AREA_DEFAULT_GRID_SPACING_M
                          )
                        )
                      )}
                      key={"outdoor-g-" + selectedOutdoorArea.id + "-" + (selectedOutdoorArea.gridSpacingM ?? OUTDOOR_AREA_DEFAULT_GRID_SPACING_M)}
                      onBlur={(e) => {
                        endCoalesce();
                        if (readOnly) return;
                        const mm = Number(e.currentTarget.value);
                        if (!Number.isFinite(mm) || mm <= 0) return;
                        updateSelectedOutdoorArea({ gridSpacingM: mmToM(mm) });
                      }}
                    />
                    <label className="label">{tx("Maintenance factor / 維護係數")}</label>
                    <OfficialMaybeInput
                      readOnly={readOnly}
                      className="input"
                      inputMode="decimal"
                      defaultValue={String(
                        selectedOutdoorArea.maintenanceFactor ??
                          OUTDOOR_AREA_DEFAULT_MAINTENANCE_FACTOR
                      )}
                      key={"outdoor-mf-" + selectedOutdoorArea.id + "-" + (selectedOutdoorArea.maintenanceFactor ?? OUTDOOR_AREA_DEFAULT_MAINTENANCE_FACTOR)}
                      onBlur={(e) => {
                        endCoalesce();
                        if (readOnly) return;
                        const mf = Number(e.currentTarget.value);
                        if (!Number.isFinite(mf)) return;
                        updateSelectedOutdoorArea({ maintenanceFactor: mf });
                      }}
                    />
                    <p className="text-[10px] text-[var(--muted)]">
                      {tx(
                        "Height is the horizontal calc plane (0 = ground). Changing height, grid, or MF clears this storey’s outdoor results until you Calc again. / 高度為水平計算平面（0 = 地面）。改高度、網格或維護係數會清除本層室外結果，需再計算。"
                      )}
                    </p>
                    {!readOnly && (
                      <button
                        type="button"
                        className="btn btn-secondary w-full !text-xs"
                        onClick={() => deleteOutdoorAreaById(selectedOutdoorArea.id)}
                      >
                        {tx("Delete outdoor area / 刪除室外區域")}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </details>
          )}

          {showRightRoad && (
            <details
              className="cad-props-card space-y-2"
              data-roads-panel=""
              open={calcPropsOpen === "roads" || !!selectedRoadId || scene.ui.tool === "drawRoad"}
              onToggle={(e) => {
                if (e.target !== e.currentTarget) return;
                const nextOpen = (e.target as HTMLDetailsElement).open;
                setCalcPropsOpen((prev) => {
                  if (nextOpen) return "roads";
                  return prev === "roads" ? null : prev;
                });
              }}
            >
              <summary className="cursor-pointer text-xs font-semibold">{tx("Road / 道路")}</summary>
              <div className="space-y-2 pt-1">
                {!readOnly && (
                  <>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        data-help-key="tool.drawRoad"
                        className={`btn w-full !text-xs justify-start ${scene.ui.tool === "drawRoad" ? "btn-accent" : "btn-secondary"}`}
                        onClick={() => selectEditorTool("drawRoad")}
                      >
                        <IconDrawRoad className="w-4 h-4 shrink-0 opacity-90" />
                        {tx("Draw road / 畫道路")}
                      </button>
                      <HelpTip helpKey="tool.drawRoad" />
                    </div>
                    <label className="label">{tx("Carriageway width (mm) / 車道寬度（毫米）")}</label>
                    <OfficialMaybeInput
                      readOnly={readOnly}
                      className="input"
                      inputMode="decimal"
                      value={roadWidthMm}
                      onChange={(e) => {
                        setRoadWidthMm(e.target.value);
                        if (selectedRoadId) setSelectedRoadWidthFromMm(e.target.value);
                      }}
                      onBlur={endCoalesce}
                    />
                  </>
                )}
                <p className="text-[10px] text-[var(--muted)]">
                  {tx(
                    "Roads are not rooms. Click centre-line start and end on Top. Direct horizontal illuminance plus simplified Lavg≈q0·Ēm (default q0 0.07) — labelled not EN 13201 certified. / 道路不是房間。於俯視圖點選中心線起點與終點。直接水平照度加上簡化 Lavg≈q0·Ēm（預設 q0 0.07）— 標明非 EN 13201 認證。"
                  )}
                </p>
                {activeStoreyRoads.length > 0 && (
                  <div className="space-y-1">
                    <p className="label mb-0">{tx("Roads / 道路")}</p>
                    {activeStoreyRoads.map((road) => {
                      const selected = road.id === selectedRoadId;
                      return (
                        <button
                          key={road.id}
                          type="button"
                          className={`btn w-full !text-xs justify-start ${selected ? "btn-accent" : "btn-secondary"}`}
                          onClick={() => {
                            setSelectedRoadId(road.id);
                            setRoadWidthMm(String(Math.round(mToMm(road.widthM))));
                            setSelectedOutdoorAreaId(null);
                            setSelectedTaskAreaId(null);
                            setSelectedCalcSurfaceId(null);
                            setSelectedVerticalCalcSurfaceId(null);
                            setSelectedTiltedCalcSurfaceId(null);
                          }}
                        >
                          {road.name}
                        </button>
                      );
                    })}
                  </div>
                )}
                {selectedRoad && selectedRoad.storeyId === activeStorey?.id && (
                  <div className="space-y-1">
                    <label className="label">{tx("Road name / 道路名稱")}</label>
                    <OfficialMaybeInput
                      readOnly={readOnly}
                      className="input"
                      value={selectedRoad.name}
                      onChange={(e) => renameSelectedRoad(e.target.value)}
                      onBlur={endCoalesce}
                    />
                    <label className="label">{tx("Calc height (mm) / 計算高度（毫米）")}</label>
                    <OfficialMaybeInput
                      readOnly={readOnly}
                      className="input"
                      inputMode="decimal"
                      defaultValue={String(
                        Math.round(mToMm(selectedRoad.heightM ?? ROAD_DEFAULT_HEIGHT_M))
                      )}
                      key={"road-h-" + selectedRoad.id + "-" + (selectedRoad.heightM ?? ROAD_DEFAULT_HEIGHT_M)}
                      onBlur={(e) => {
                        endCoalesce();
                        if (readOnly) return;
                        const mm = Number(e.currentTarget.value);
                        if (!Number.isFinite(mm)) return;
                        updateSelectedRoad({ heightM: Math.max(0, mmToM(mm)) });
                      }}
                    />
                    <label className="label">{tx("Grid spacing (mm) / 網格間距（毫米）")}</label>
                    <OfficialMaybeInput
                      readOnly={readOnly}
                      className="input"
                      inputMode="decimal"
                      defaultValue={String(
                        Math.round(
                          mToMm(selectedRoad.gridSpacingM ?? ROAD_DEFAULT_GRID_SPACING_M)
                        )
                      )}
                      key={"road-g-" + selectedRoad.id + "-" + (selectedRoad.gridSpacingM ?? ROAD_DEFAULT_GRID_SPACING_M)}
                      onBlur={(e) => {
                        endCoalesce();
                        if (readOnly) return;
                        const mm = Number(e.currentTarget.value);
                        if (!Number.isFinite(mm) || mm <= 0) return;
                        updateSelectedRoad({ gridSpacingM: mmToM(mm) });
                      }}
                    />
                    <label className="label">{tx("Maintenance factor / 維護係數")}</label>
                    <OfficialMaybeInput
                      readOnly={readOnly}
                      className="input"
                      inputMode="decimal"
                      defaultValue={String(
                        selectedRoad.maintenanceFactor ?? ROAD_DEFAULT_MAINTENANCE_FACTOR
                      )}
                      key={"road-mf-" + selectedRoad.id + "-" + (selectedRoad.maintenanceFactor ?? ROAD_DEFAULT_MAINTENANCE_FACTOR)}
                      onBlur={(e) => {
                        endCoalesce();
                        if (readOnly) return;
                        const mf = Number(e.currentTarget.value);
                        if (!Number.isFinite(mf)) return;
                        updateSelectedRoad({ maintenanceFactor: mf });
                      }}
                    />
                    <label className="label">{tx("Lane count / 車道數")}</label>
                    <OfficialMaybeInput
                      readOnly={readOnly}
                      className="input"
                      inputMode="numeric"
                      defaultValue={String(
                        selectedRoad.laneCount ?? ROAD_DEFAULT_LANE_COUNT
                      )}
                      key={
                        "road-lanes-" +
                        selectedRoad.id +
                        "-" +
                        (selectedRoad.laneCount ?? ROAD_DEFAULT_LANE_COUNT)
                      }
                      onBlur={(e) => {
                        endCoalesce();
                        if (readOnly) return;
                        const n = Number(e.currentTarget.value);
                        if (!Number.isFinite(n)) return;
                        updateSelectedRoad({ laneCount: n });
                      }}
                    />
                    <label className="label">{tx("q0 (L≈q0·E) / q0（L≈q0·E）")}</label>
                    <OfficialMaybeInput
                      readOnly={readOnly}
                      className="input"
                      inputMode="decimal"
                      defaultValue={String(
                        selectedRoad.q0ReducedLuminance ?? ROAD_DEFAULT_Q0
                      )}
                      key={
                        "road-q0-" +
                        selectedRoad.id +
                        "-" +
                        (selectedRoad.q0ReducedLuminance ?? ROAD_DEFAULT_Q0)
                      }
                      onBlur={(e) => {
                        endCoalesce();
                        if (readOnly) return;
                        const q0 = Number(e.currentTarget.value);
                        if (!Number.isFinite(q0)) return;
                        updateSelectedRoad({ q0ReducedLuminance: q0 });
                      }}
                    />
                    <p className="text-[10px] text-[var(--muted)]">
                      {tx(
                        "Height is the horizontal calc plane on the carriageway (0 = ground). Lane count (1–8) draws equal-width lane lines on Top and splits the calculated grid into per-lane Ēm assist figures — still direct horizontal illuminance only, not EN 13201. q0 (0.01–0.2, default 0.07) scales the simplified Lavg≈q0·Ēm assist estimate only — not observer luminance. Changing width, height, lanes, grid, MF, or q0 clears this storey’s road results until you Calc again. / 高度為車道水平計算平面（0 = 地面）。車道數（1–8）於俯視畫等寬車道線，並把計算網格分成每車道 Ēm 輔助數字 — 仍只係直接水平照度，非 EN 13201。q0（0.01–0.2，預設 0.07）只用於簡化 Lavg≈q0·Ēm 輔助估算 — 非觀測點亮度。改寬度、高度、車道數、網格、維護係數或 q0 會清除本層道路結果，需再計算。"
                      )}
                    </p>
                    {!readOnly && (
                      <button
                        type="button"
                        className="btn btn-secondary w-full !text-xs"
                        onClick={() => deleteRoadById(selectedRoad.id)}
                      >
                        {tx("Delete road / 刪除道路")}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </details>
          )}

          {showRightEmergency && (
            <details
              className="cad-props-card space-y-2"
              data-emergency-panel=""
              open={
                calcPropsOpen === "emergency" ||
                !!selectedEscapeRouteId ||
                !!selectedAntiPanicAreaId ||
                scene.ui.tool === "drawEscapeRoute" ||
                scene.ui.tool === "drawAntiPanicArea"
              }
              onToggle={(e) => {
                if (e.target !== e.currentTarget) return;
                const nextOpen = (e.target as HTMLDetailsElement).open;
                setCalcPropsOpen((prev) => {
                  if (nextOpen) return "emergency";
                  return prev === "emergency" ? null : prev;
                });
              }}
            >
              <summary className="cursor-pointer text-xs font-semibold">{tx("Emergency / 緊急照明")}</summary>
              <div className="space-y-2 pt-1">
                <p className="text-[10px] text-[var(--muted)]">
                  {tx(
                    "Mark fixtures (Light tab) as Emergency only or Both. Escape routes and anti-panic areas use direct illuminance only. Assist checks (1 lx routes ≤ 2 m; 0.5 lx anti-panic) are design assist — not certification. / 在 Light 分頁將燈具標為「只作緊急」或「正常與緊急」。逃生路線與防恐慌區域只計直接照度。輔助檢查（路線 ≤ 2 m 時 1 lx；防恐慌 0.5 lx）僅設計輔助，非認證。"
                  )}
                </p>
                {!readOnly && (
                  <>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        data-help-key="tool.drawEscapeRoute"
                        className={`btn w-full !text-xs justify-start ${scene.ui.tool === "drawEscapeRoute" ? "btn-accent" : "btn-secondary"}`}
                        onClick={() => selectEditorTool("drawEscapeRoute")}
                      >
                        <IconDrawEscapeRoute className="w-4 h-4 shrink-0 opacity-90" />
                        {tx("Draw escape route / 畫逃生路線")}
                      </button>
                      <HelpTip helpKey="tool.drawEscapeRoute" />
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        data-help-key="tool.drawAntiPanicArea"
                        className={`btn w-full !text-xs justify-start ${scene.ui.tool === "drawAntiPanicArea" ? "btn-accent" : "btn-secondary"}`}
                        onClick={() => selectEditorTool("drawAntiPanicArea")}
                      >
                        <IconDrawAntiPanicArea className="w-4 h-4 shrink-0 opacity-90" />
                        {tx("Draw anti-panic area / 畫防恐慌區域")}
                      </button>
                      <HelpTip helpKey="tool.drawAntiPanicArea" />
                    </div>
                    <label className="label">{tx("Route width (mm) / 路線寬度（毫米）")}</label>
                    <OfficialMaybeInput
                      readOnly={readOnly}
                      className="input"
                      inputMode="decimal"
                      value={escapeRouteWidthMm}
                      onChange={(e) => {
                        setEscapeRouteWidthMm(e.target.value);
                        if (selectedEscapeRouteId) setSelectedEscapeRouteWidthFromMm(e.target.value);
                      }}
                      onBlur={endCoalesce}
                    />
                  </>
                )}
                {activeStoreyEscapeRoutes.length > 0 && (
                  <div className="space-y-1">
                    <p className="label mb-0">{tx("Escape routes / 逃生路線")}</p>
                    {activeStoreyEscapeRoutes.map((route) => {
                      const selected = route.id === selectedEscapeRouteId;
                      return (
                        <button
                          key={route.id}
                          type="button"
                          className={`btn w-full !text-xs justify-start ${selected ? "btn-accent" : "btn-secondary"}`}
                          onClick={() => {
                            setSelectedEscapeRouteId(route.id);
                            setEscapeRouteWidthMm(String(Math.round(mToMm(route.widthM))));
                            setSelectedRoadId(null);
                            setSelectedOutdoorAreaId(null);
                            setSelectedTaskAreaId(null);
                          }}
                        >
                          {route.name}
                        </button>
                      );
                    })}
                  </div>
                )}
                {selectedEscapeRoute && selectedEscapeRoute.storeyId === activeStorey?.id && (
                  <div className="space-y-1">
                    <label className="label">{tx("Escape route name / 逃生路線名稱")}</label>
                    <OfficialMaybeInput
                      readOnly={readOnly}
                      className="input"
                      value={selectedEscapeRoute.name}
                      onChange={(e) => renameSelectedEscapeRoute(e.target.value)}
                      onBlur={endCoalesce}
                    />
                    <p className="text-[10px] text-[var(--muted)]">
                      {tx(
                        "Changing width clears this storey’s escape-route results (including the ≤ 2 m / 1 lx assist) until you Calc again. / 改寬度會清除本層逃生路線結果（含 ≤ 2 m／1 lx 輔助），需再計算。"
                      )}
                    </p>
                    {!readOnly && (
                      <button
                        type="button"
                        className="btn btn-secondary w-full !text-xs"
                        onClick={() => deleteEscapeRouteById(selectedEscapeRoute.id)}
                      >
                        {tx("Delete escape route / 刪除逃生路線")}
                      </button>
                    )}
                  </div>
                )}
                {activeStoreyAntiPanicAreas.length > 0 && (
                  <div className="space-y-1">
                    <p className="label mb-0">{tx("Anti-panic areas / 防恐慌區域")}</p>
                    {activeStoreyAntiPanicAreas.map((area) => {
                      const selected = area.id === selectedAntiPanicAreaId;
                      return (
                        <button
                          key={area.id}
                          type="button"
                          className={`btn w-full !text-xs justify-start ${selected ? "btn-accent" : "btn-secondary"}`}
                          onClick={() => {
                            setSelectedAntiPanicAreaId(area.id);
                            setSelectedEscapeRouteId(null);
                            setSelectedRoadId(null);
                            setSelectedOutdoorAreaId(null);
                            setSelectedTaskAreaId(null);
                          }}
                        >
                          {area.name}
                        </button>
                      );
                    })}
                  </div>
                )}
                {selectedAntiPanicArea && selectedAntiPanicArea.storeyId === activeStorey?.id && (
                  <div className="space-y-1">
                    <label className="label">{tx("Anti-panic area name / 防恐慌區域名稱")}</label>
                    <OfficialMaybeInput
                      readOnly={readOnly}
                      className="input"
                      value={selectedAntiPanicArea.name}
                      onChange={(e) => renameSelectedAntiPanicArea(e.target.value)}
                      onBlur={endCoalesce}
                    />
                    <label className="label">{tx("Grid spacing (mm) / 網格間距（毫米）")}</label>
                    <OfficialMaybeInput
                      readOnly={readOnly}
                      className="input"
                      inputMode="decimal"
                      defaultValue={String(
                        Math.round(
                          mToMm(
                            selectedAntiPanicArea.gridSpacingM ??
                              ANTI_PANIC_DEFAULT_GRID_SPACING_M
                          )
                        )
                      )}
                      key={
                        "anti-g-" +
                        selectedAntiPanicArea.id +
                        "-" +
                        (selectedAntiPanicArea.gridSpacingM ?? ANTI_PANIC_DEFAULT_GRID_SPACING_M)
                      }
                      onBlur={(e) => {
                        endCoalesce();
                        if (readOnly) return;
                        const mm = Number(e.currentTarget.value);
                        if (!Number.isFinite(mm) || mm <= 0) return;
                        updateSelectedAntiPanicArea({ gridSpacingM: mmToM(mm) });
                      }}
                    />
                    <p className="text-[10px] text-[var(--muted)]">
                      {tx(
                        "Floor-level emergency direct illuminance grid. Changing grid spacing clears this storey’s anti-panic results until you Calc again. / 地面緊急直接照度網格。改網格間距會清除本層防恐慌結果，需再計算。"
                      )}
                    </p>
                    {!readOnly && (
                      <button
                        type="button"
                        className="btn btn-secondary w-full !text-xs"
                        onClick={() => deleteAntiPanicAreaById(selectedAntiPanicArea.id)}
                      >
                        {tx("Delete anti-panic area / 刪除防恐慌區域")}
                      </button>
                    )}
                  </div>
                )}
                    {!readOnly && (() => {
                      const routeSel =
                        selectedEscapeRoute && selectedEscapeRoute.storeyId === activeStorey?.id
                          ? selectedEscapeRoute
                          : null;
                      const areaSel =
                        selectedAntiPanicArea && selectedAntiPanicArea.storeyId === activeStorey?.id
                          ? selectedAntiPanicArea
                          : null;
                      const lum = emergencyPlacementLuminaire();
                      return (
                        <div className="space-y-1 border-t border-[var(--border)] pt-2" data-emergency-auto-placement="">
                          <p className="label mb-0">{tx("Emergency auto placement / 緊急自動佈燈")}</p>
                          <p className="text-[10px] text-[var(--muted)]">
                            {tx(
                              "Places new fixtures marked Emergency only, along the selected escape route centre line or on a grid inside the selected anti-panic area, at the spacing below. Planning aid — not optimised and not certification; run Calc to check. / 以所選燈具在選取的逃生路線中心線或選取的防恐慌區域內按下方間距放置新的「只作緊急」燈具。規劃輔助 — 不作優化，非認證；請執行計算檢查。"
                            )}
                          </p>
                          <label className="label">{tx("Emergency fixture / 緊急燈具")}</label>
                          <select
                            className="input"
                            value={lum?.id ?? ""}
                            onChange={(e) => setEmergencyPlacementLuminaireId(e.target.value)}
                          >
                            {projectFixtures.length === 0 && (
                              <option value="">{tx("No project luminaires / 專案沒有燈具")}</option>
                            )}
                            {projectFixtures.map((l) => (
                              <option key={l.id} value={l.id}>
                                {l.name}
                              </option>
                            ))}
                          </select>
                          <label className="label">{tx("Spacing (m) / 間距（米）")}</label>
                          <OfficialDraftNumberInput
                            readOnly={readOnly}
                            className="input"
                            min={0.5}
                            max={30}
                            value={emergencyPlacementSpacingM}
                            onCommit={(v) =>
                              setEmergencyPlacementSpacingM(officialClampEmergencyPlacementSpacingM(v))
                            }
                          />
                          <button
                            type="button"
                            className="btn btn-secondary w-full !text-xs"
                            disabled={!routeSel}
                            onClick={() => placeEmergencyFixtures("route")}
                          >
                            {tx("Place along selected escape route / 沿選取的逃生路線放置")}
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary w-full !text-xs"
                            disabled={!areaSel}
                            onClick={() => placeEmergencyFixtures("antiPanic")}
                          >
                            {tx("Place in selected anti-panic area / 在選取的防恐慌區域內放置")}
                          </button>
                          {!routeSel && !areaSel && (
                            <p className="text-[10px] text-[var(--muted)]">
                              {tx(
                                "Select an escape route or anti-panic area in the lists above. / 請在上方清單選取逃生路線或防恐慌區域。"
                              )}
                            </p>
                          )}
                        </div>
                      );
                    })()}
              </div>
            </details>
          )}

          {showRightLightingScenes && (
            <details
              className="cad-props-card space-y-2"
              data-lighting-scenes-panel=""
              open={
                calcPropsOpen === "lightingScenes" ||
                !!selectedLightingSceneId ||
                lightingScenes.length > 0
              }
              onToggle={(e) => {
                if (e.target !== e.currentTarget) return;
                const nextOpen = (e.target as HTMLDetailsElement).open;
                setCalcPropsOpen((prev) => {
                  if (nextOpen) return "lightingScenes";
                  return prev === "lightingScenes" ? null : prev;
                });
              }}
            >
              <summary className="cursor-pointer text-xs font-semibold">
                {tx("Lighting scenes / 照明情境")}
              </summary>
              <div className="space-y-2 pt-1">
                <p className="text-[10px] text-[var(--muted)]">
                  {tx(
                    "Named scenes store per-fixture dim (0–1). The active scene scales luminous intensity in Calc. No scene active = full output. / 具名情境儲存每盞燈調光（0–1）。啟用情境時計算會縮放光強。未啟用＝全輸出。"
                  )}
                </p>
                {!readOnly && (
                  <button
                    type="button"
                    className="btn btn-secondary w-full !text-xs justify-start"
                    onClick={() => addLightingScene()}
                  >
                    {tx("Add lighting scene / 加入照明情境")}
                  </button>
                )}
                <div className="flex flex-col gap-1">
                  <button
                    type="button"
                    className={`btn w-full !text-xs justify-start ${!officialActiveLightingSceneId(scene) ? "btn-accent" : "btn-secondary"}`}
                    onClick={() => activateLightingScene(null)}
                    disabled={readOnly}
                  >
                    {tx("No scene (full output) / 無情境（全輸出）")}
                  </button>
                  {lightingScenes.map((row) => {
                    const active = officialActiveLightingSceneId(scene) === row.id;
                    const selected = selectedLightingScene?.id === row.id;
                    return (
                      <button
                        key={row.id}
                        type="button"
                        className={`btn w-full !text-xs justify-start ${active || selected ? "btn-accent" : "btn-secondary"}`}
                        onClick={() => {
                          setSelectedLightingSceneId(row.id);
                          activateLightingScene(row.id);
                        }}
                      >
                        {row.name}
                        {active ? tx(" (active) / （啟用）") : ""}
                      </button>
                    );
                  })}
                </div>
                {selectedLightingScene && (
                  <div className="space-y-2 border-t border-[var(--border)] pt-2">
                    <label className="label">{tx("Scene name / 情境名稱")}</label>
                    <OfficialMaybeInput
                      readOnly={readOnly}
                      className="input"
                      value={selectedLightingScene.name}
                      onChange={(e) => renameSelectedLightingScene(e.target.value)}
                      onBlur={endCoalesce}
                    />
                    {!readOnly && (
                      <button
                        type="button"
                        className="btn btn-secondary w-full !text-xs"
                        onClick={() => deleteLightingSceneById(selectedLightingScene.id)}
                      >
                        {tx("Delete lighting scene / 刪除照明情境")}
                      </button>
                    )}
                    <p className="text-[10px] text-[var(--muted)]">
                      {tx(
                        "Select a fixture on the Light tab to set its dim for this scene. / 於 Light 分頁選取燈具，設定此情境的調光。"
                      )}
                    </p>
                  </div>
                )}
              </div>
            </details>
          )}

          {showRightSensors && (
            <details
              className="cad-props-card space-y-2"
              data-lighting-sensors-panel=""
              open={
                calcPropsOpen === "sensors" ||
                !!selectedLightingSensorId ||
                scene.ui.tool === "placeLightingSensor"
              }
              onToggle={(e) => {
                if (e.target !== e.currentTarget) return;
                const nextOpen = (e.target as HTMLDetailsElement).open;
                setCalcPropsOpen((prev) => {
                  if (nextOpen) return "sensors";
                  return prev === "sensors" ? null : prev;
                });
              }}
            >
              <summary className="cursor-pointer text-xs font-semibold">
                {tx("Sensor planning / 感測規劃")}
              </summary>
              <div className="space-y-2 pt-1">
                <p className="text-[10px] text-[var(--muted)]">
                  {tx(
                    "Place occupancy or daylight sensors in a room. Mark fixtures as daylight-controlled, always on, or always off. Design assist only — not EN 15193 daylight-autonomy certification. / 於房間放置佔用或日光感測點；標示燈具為日光控制／常開／常關。僅設計輔助，非 EN 15193 晝光自主認證。"
                  )}
                </p>
                {!readOnly && (
                  <>
                    <label className="label">{tx("Sensor kind / 感測類型")}</label>
                    <OfficialMaybeSelect
                      readOnly={readOnly}
                      className="select"
                      value={sensorKind}
                      onChange={(e) =>
                        setSensorKind(e.target.value === "daylight" ? "daylight" : "occupancy")
                      }
                    >
                      <option value="occupancy">{tx("Occupancy / 佔用")}</option>
                      <option value="daylight">{tx("Daylight / 日光")}</option>
                    </OfficialMaybeSelect>
                    <label className="label">{tx("Sensor height (mm) / 感測高度（毫米）")}</label>
                    <OfficialMaybeInput
                      readOnly={readOnly}
                      className="input"
                      inputMode="decimal"
                      value={sensorHeightMm}
                      onChange={(e) => setSensorHeightMm(e.target.value)}
                    />
                    <button
                      type="button"
                      className={`btn w-full !text-xs justify-start ${scene.ui.tool === "placeLightingSensor" ? "btn-accent" : "btn-secondary"}`}
                      onClick={() => selectEditorTool("placeLightingSensor")}
                    >
                      {tx("Place lighting sensor / 放置照明感測點")}
                    </button>
                  </>
                )}
                {activeRoomSensors.length > 0 && (
                  <div className="space-y-1">
                    <p className="label mb-0">{tx("Sensors in room / 房間內感測點")}</p>
                    {activeRoomSensors.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        className={`btn w-full !text-xs justify-start ${s.id === selectedLightingSensorId ? "btn-accent" : "btn-secondary"}`}
                        onClick={() => setSelectedLightingSensorId(s.id)}
                      >
                        {s.name} ({s.kind === "daylight" ? tx("Daylight / 日光") : tx("Occupancy / 佔用")})
                      </button>
                    ))}
                  </div>
                )}
                {selectedLightingSensor && !readOnly && (
                  <div className="space-y-2 border-t border-[var(--border)] pt-2">
                    <label className="label">{tx("Sensor name / 感測點名稱")}</label>
                    <OfficialMaybeInput
                      readOnly={readOnly}
                      className="input"
                      value={selectedLightingSensor.name}
                      onChange={(e) => renameSelectedLightingSensor(e.target.value)}
                      onBlur={endCoalesce}
                    />
                    <label className="label">{tx("Sensor height (mm) / 感測高度（毫米）")}</label>
                    <OfficialDraftNumberInput
                      key={`sensor-height-${selectedLightingSensor.id}`}
                      readOnly={readOnly}
                      className="input"
                      min={500}
                      max={10000}
                      value={Math.round(selectedLightingSensor.heightM * 1000)}
                      onCommit={(v) => {
                        const res = officialSetLightingSensorHeight(
                          scene,
                          selectedLightingSensor.id,
                          v / 1000
                        );
                        if (!res.ok) {
                          setStatus(res.status);
                          return;
                        }
                        patchScene(
                          (sc) =>
                            officialSetLightingSensorHeight(sc, selectedLightingSensor.id, v / 1000)
                              .scene,
                          { coalesce: "lighting-sensor-height" }
                        );
                        setStatus(res.status);
                      }}
                      onBlur={endCoalesce}
                    />
                    <p className="text-[10px] text-[var(--muted)]">
                      {tx(
                        "Stored planning height, 500–10000 mm (clamped like placement). It is listed in the Full PDF sensor table. Changing it does not change calculated results or the daylight-control assist, which reads the workplane under the sensor. / 已儲存的規劃高度，500–10000 毫米（與放置時同樣限制）。會列於完整 PDF 感測點表。改動不影響計算結果或日光控制輔助，該輔助讀取感測點下方工作面。"
                      )}
                    </p>
                    <label className="label">{tx("Coverage radius (mm) / 覆蓋半徑（毫米）")}</label>
                    <OfficialDraftNumberInput
                      key={`sensor-coverage-${selectedLightingSensor.id}`}
                      readOnly={readOnly}
                      className="input"
                      min={500}
                      max={30000}
                      value={Math.round(
                        (selectedLightingSensor.coverageRadiusM ?? LIGHTING_SENSOR_DEFAULT_COVERAGE_M) * 1000
                      )}
                      onCommit={(v) => {
                        const res = officialSetLightingSensorCoverageRadius(
                          scene,
                          selectedLightingSensor.id,
                          v / 1000
                        );
                        if (!res.ok) {
                          setStatus(res.status);
                          return;
                        }
                        patchScene(
                          (sc) =>
                            officialSetLightingSensorCoverageRadius(sc, selectedLightingSensor.id, v / 1000)
                              .scene,
                          { coalesce: "lighting-sensor-coverage" }
                        );
                        setStatus(res.status);
                      }}
                      onBlur={endCoalesce}
                    />
                    {(() => {
                      const c = officialSensorCoverageAssist(scene, selectedLightingSensor.id);
                      if (!c) return null;
                      const pct = Math.round(c.roomAreaShare * 100);
                      return (
                        <p className="text-[10px] text-[var(--muted)]" data-sensor-coverage-assist="">
                          {tx(
                            `Coverage assist (plan geometry, radius ${c.radiusM.toFixed(2)} m): ${c.fixturesInCoverage} of ${c.roomFixtures} room fixtures inside the circle; about ${pct}% of the room floor covered; daylight-controlled fixtures inside ${c.daylightControlledInCoverage}. Not a sensor detection or control calculation. / 覆蓋輔助（平面幾何，半徑 ${c.radiusM.toFixed(2)} 米）：房間 ${c.roomFixtures} 盞燈具中有 ${c.fixturesInCoverage} 盞在圓內；約覆蓋房間地面 ${pct}%；圓內日光控制燈具 ${c.daylightControlledInCoverage} 盞。非感測偵測或控制計算。`
                          )}
                        </p>
                      );
                    })()}
                    {selectedLightingSensor.kind === "daylight" &&
                      (() => {
                        const sensorRoom = scene.rooms.find((r) => r.id === selectedLightingSensor.roomId);
                        if (!sensorRoom) return null;
                        const electric = results.byRoomId[sensorRoom.id] ?? null;
                        const daylight = results.daylightByRoomId?.[sensorRoom.id] ?? null;
                        const target = electric
                          ? evaluateEn12464({
                              templateId: sensorRoom.calc.en12464TemplateId,
                              contextModifierSteps: sensorRoom.calc.contextModifierSteps,
                              standardId: lightingStandardFromUi(scene.ui),
                              maintenanceFactor: sensorRoom.calc.maintenanceFactor,
                              mfBreakdown: sensorRoom.calc.mfBreakdown,
                              taskResults: electric,
                            })?.checks.taskEm.target ?? null
                          : null;
                        const a = officialDaylightSensorControlAssist(
                          scene,
                          selectedLightingSensor.id,
                          daylight,
                          electric,
                          target
                        );
                        if (!a) return null;
                        let text: string;
                        if (a.status === "ok") {
                          text =
                            "Daylight-control assist (workplane under the sensor): daylight " +
                            a.daylightLux.toFixed(0) +
                            " lx, maintained electric " +
                            a.electricMaintainedLux.toFixed(0) +
                            " lx (MF " +
                            a.maintenanceFactor.toFixed(2) +
                            "), target " +
                            a.targetLux.toFixed(0) +
                            " lx; estimated dim level of daylight-controlled fixtures " +
                            Math.round(a.dimLevel * 100) +
                            "%. Calculated for this sky and time only; does not change calculated illuminance or energy. Design assist, not EN 15193. / 日光控制輔助（感測點下方工作面）：日光 " +
                            a.daylightLux.toFixed(0) +
                            " lx，維持電照度 " +
                            a.electricMaintainedLux.toFixed(0) +
                            " lx（MF " +
                            a.maintenanceFactor.toFixed(2) +
                            "），目標 " +
                            a.targetLux.toFixed(0) +
                            " lx；日光控制燈具估計調光程度 " +
                            Math.round(a.dimLevel * 100) +
                            "%。只按此天空與時間計算；不改動計算照度或能耗。設計輔助，非 EN 15193。";
                        } else if (a.status === "no-daylight") {
                          text =
                            "Daylight-control assist: calculate daylight for this room first. / 日光控制輔助：請先計算此房間的日光。";
                        } else if (a.status === "no-electric") {
                          text =
                            "Daylight-control assist: calculate this room first. / 日光控制輔助：請先計算此房間。";
                        } else if (a.status === "no-target") {
                          text =
                            "Daylight-control assist: this room has no EN assist illuminance target. / 日光控制輔助：此房間沒有 EN 輔助照度目標。";
                        } else {
                          text =
                            "Daylight-control assist: the sensor is outside the calculated grid. / 日光控制輔助：感測點在計算網格之外。";
                        }
                        return (
                          <p className="text-[10px] text-[var(--muted)]" data-sensor-daylight-control-assist="">
                            {tx(text)}
                          </p>
                        );
                      })()}
                    <button
                      type="button"
                      className="btn btn-secondary w-full !text-xs"
                      onClick={() => deleteLightingSensorById(selectedLightingSensor.id)}
                    >
                      {tx("Delete lighting sensor / 刪除照明感測點")}
                    </button>
                  </div>
                )}
                {scene.ui.activeRoomId && (
                  <p className="text-[10px] text-[var(--muted)]">
                    {(() => {
                      const a = officialRoomSensorAssistSummary(scene, scene.ui.activeRoomId!);
                      return tx(
                        `Assist: occupancy ${a.occupancy}, daylight ${a.daylight}; fixtures daylight ${a.fixturesDaylight}, always on ${a.fixturesAlwaysOn}, always off ${a.fixturesAlwaysOff}. / 輔助：佔用 ${a.occupancy}、日光 ${a.daylight}；燈具日光控制 ${a.fixturesDaylight}、常開 ${a.fixturesAlwaysOn}、常關 ${a.fixturesAlwaysOff}。`
                      );
                    })()}
                  </p>
                )}
              </div>
            </details>
          )}

          {showRightSports && (
            <details
              className="cad-props-card space-y-2"
              data-sports-areas-panel=""
              open={
                calcPropsOpen === "sports" ||
                !!selectedSportsAreaId ||
                scene.ui.tool === "drawSportsArea"
              }
              onToggle={(e) => {
                if (e.target !== e.currentTarget) return;
                const nextOpen = (e.target as HTMLDetailsElement).open;
                setCalcPropsOpen((prev) => {
                  if (nextOpen) return "sports";
                  return prev === "sports" ? null : prev;
                });
              }}
            >
              <summary className="cursor-pointer text-xs font-semibold">
                {tx("Sports lighting / 運動照明")}
              </summary>
              <div className="space-y-2 pt-1">
                <p className="text-[10px] text-[var(--muted)]">
                  {tx(
                    "Draw a playing-area polygon. Calc reports direct horizontal Ēm with an assist vs target Ēm. Not a certified sports-standard result. Use Light-tab aim tilt for floodlights. / 畫比賽場區多邊形。計算報告直接水平平均照度並相對目標做輔助檢查。非認證運動場標準。投光用 Light 分頁瞄準傾角。"
                  )}
                </p>
                {!readOnly && (
                  <button
                    type="button"
                    className={`btn w-full !text-xs justify-start ${scene.ui.tool === "drawSportsArea" ? "btn-accent" : "btn-secondary"}`}
                    onClick={() => selectEditorTool("drawSportsArea")}
                  >
                    {tx("Draw sports area / 畫運動場區")}
                  </button>
                )}
                {activeStoreySportsAreas.length > 0 && (
                  <div className="space-y-1">
                    <p className="label mb-0">{tx("Sports areas / 運動場區")}</p>
                    {activeStoreySportsAreas.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        className={`btn w-full !text-xs justify-start ${a.id === selectedSportsAreaId ? "btn-accent" : "btn-secondary"}`}
                        onClick={() => setSelectedSportsAreaId(a.id)}
                      >
                        {a.name}
                      </button>
                    ))}
                  </div>
                )}
                {selectedSportsArea && selectedSportsArea.storeyId === activeStorey?.id && (
                  <div className="space-y-2 border-t border-[var(--border)] pt-2">
                    <label className="label">{tx("Sports area name / 運動場區名稱")}</label>
                    <OfficialMaybeInput
                      readOnly={readOnly}
                      className="input"
                      value={selectedSportsArea.name}
                      onChange={(e) => renameSelectedSportsArea(e.target.value)}
                      onBlur={endCoalesce}
                    />
                    <label className="label">{tx("Target Ēm (lx) / 目標平均照度（lx）")}</label>
                    <OfficialDraftNumberInput
                      key={`sports-target-${selectedSportsArea.id}`}
                      readOnly={readOnly}
                      className="input"
                      min={1}
                      max={5000}
                      value={selectedSportsArea.targetEmLx ?? SPORTS_AREA_DEFAULT_TARGET_EM}
                      onCommit={(v) => {
                        const storeyId = selectedSportsArea.storeyId;
                        patchScene((sc) => officialSetSportsAreaTargetEm(sc, selectedSportsArea.id, v).scene, {
                          coalesce: "sports-target-em",
                        });
                        setResults((r) => clearSportsResultsForStoreys(r, [storeyId]));
                      }}
                      onBlur={endCoalesce}
                    />
                    <p className="text-[10px] text-[var(--muted)]">
                      {tx(
                        "Changing the target clears this storey’s sports-area results (including assist pass/fail) until you Calc again. / 改目標會清除本層運動場區結果（含輔助通過／未達），需再計算。"
                      )}
                    </p>
                    {!readOnly && (
                      <button
                        type="button"
                        className="btn btn-secondary w-full !text-xs"
                        onClick={() => deleteSportsAreaById(selectedSportsArea.id)}
                      >
                        {tx("Delete sports area / 刪除運動場區")}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </details>
          )}


          {(showRightConstructionRoom || showRightWindow || showRightDoor || showRightSkylight || showRightCalculationRoom || showRightFixtureProps) && (
            <p className="cad-section-title">{tx("Properties / 屬性")}</p>
          )}
          {showRightWindow && selectedWindow && (
            <OfficialWindowPanel
              window={selectedWindow}
              scene={scene}
              readOnly={readOnly}
              onChange={updateSelectedWindow}
              onDelete={() => deleteWindowById(selectedWindow.id)}
            />
          )}
          {showRightDoor && selectedDoor && (
            <OfficialDoorPanel
              door={selectedDoor}
              scene={scene}
              readOnly={readOnly}
              onChange={updateSelectedDoor}
              onDelete={() => deleteDoorById(selectedDoor.id)}
            />
          )}
          {showRightSkylight && selectedSkylight && (
            <OfficialSkylightPanel
              skylight={selectedSkylight}
              scene={scene}
              readOnly={readOnly}
              onChange={updateSelectedSkylight}
              onDelete={() => deleteSkylightById(selectedSkylight.id)}
            />
          )}
          {showRightFurniture && selectedFurniture && (
            <OfficialFurniturePanel
              furniture={selectedFurniture}
              scene={scene}
              readOnly={readOnly}
              onChange={updateSelectedFurniture}
              onDelete={() => deleteFurnitureById(selectedFurniture.id)}
            />
          )}
          {showRightDisplayModel && selectedDisplayModel && !showRightFurniture && !showRightWindow && !showRightDoor && !showRightSkylight && (
            <OfficialDisplayModelPanel
              model={selectedDisplayModel}
              scene={scene}
              readOnly={readOnly}
              onChange={updateSelectedDisplayModel}
              onDelete={() => deleteDisplayModelById(selectedDisplayModel.id)}
            />
          )}
          {showRightConstructionRoom && !showRightWindow && !showRightDoor && !showRightSkylight && !showRightFurniture && !showRightDisplayModel && (
            <div className="cad-props-card space-y-2" data-construction-room-props="">
              <p className="text-xs font-semibold">{activeRoom.name}</p>
              <div className="flex items-center justify-between">
                <label className="label mb-0" htmlFor="roomHeightMm">
                  {tx("Height (mm) / 高度（毫米）")}
                </label>
                <HelpTip helpKey="tool.roomHeight" />
              </div>
              <OfficialMaybeInput
                  readOnly={readOnly}
                id="roomHeightMm"
                className="input"
                type="number"
                min={500}
                step={100}
                data-help-key="tool.roomHeight"
                value={roomHeightMm}
                onChange={(e) => applyRoomHeightMm(e.target.value)}
               />
              <p className="label mb-0">{tx("Area / 面積")}</p>
              <p className="text-sm tabular-nums">{formatAreaM2(roomAreaM2(activeRoom))}</p>
              <p className="label mb-0">{tx("Origin (first corner) / 原點（第一角點）")}</p>
              <p className="text-sm tabular-nums">{formatOriginMetres(activeRoom.polygon[0])}</p>
              {shouldShowBoundingMin(activeRoom.polygon[0], roomBounds(activeRoom)) && (
                <>
                  <p className="label mb-0">{tx("Bounding min / 外接矩形最小點")}</p>
                  <p className="text-sm tabular-nums">
                    {formatMetresXy(roomBounds(activeRoom).minX, roomBounds(activeRoom).minY)}
                  </p>
                </>
              )}
              {(["floor", "ceiling", "walls"] as const).map((face) => (
                <div key={face}>
                  <label className="label">
                    {tx(
                      face === "floor"
                        ? "ρ floor / ρ 地面"
                        : face === "ceiling"
                          ? "ρ ceiling / ρ 天花"
                          : "ρ walls / ρ 牆面"
                    )}
                  </label>
                  <OfficialMaybeInput
                  readOnly={readOnly}
                    className="input"
                    type="number"
                    step={0.05}
                    min={0}
                    max={1}
                    value={activeRoom.reflectance[face]}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (!Number.isFinite(v)) return;
                      const rho = clampReflectance(v);
                      const rhoChanged = activeRoom.reflectance[face] !== rho;
                      patchScene((s) => ({
                        ...s,
                        rooms: s.rooms.map((r) =>
                          r.id === activeRoom.id
                            ? {
                                ...r,
                                reflectance: { ...r.reflectance, [face]: rho },
                              }
                            : r
                        ),
                      }));
                      if (rhoChanged) clearResultsForRoomSettingChange(activeRoom.id, true);
                    }}
                   />
                </div>
              ))}
            </div>
          )}
          {showRightCalculationRoom && (
            <div className="cad-props-card space-y-2" data-calculation-room-props="">
              <p className="text-xs font-semibold">{activeRoom.name}</p>
              {!readOnly && (
                <>
                <details
                  className="calc-props-group space-y-2"
                  data-calc-props-group="taskAreas"
                  open={calcPropsOpen === "taskAreas"}
                  onToggle={(e) => {
                    if (e.target !== e.currentTarget) return;
                    const nextOpen = (e.target as HTMLDetailsElement).open;
                    setCalcPropsOpen((prev) => {
                      if (nextOpen) return "taskAreas";
                      return prev === "taskAreas" ? null : prev;
                    });
                  }}
                >
                  <summary className="cursor-pointer text-xs font-semibold">{tx("Task areas / 作業區")}</summary>
                  <div className="space-y-2 pt-1">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      data-help-key="tool.drawTaskArea"
                      className={`btn w-full !text-xs justify-start ${
                        scene.ui.tool === "drawTaskArea" ? "btn-accent" : "btn-secondary"
                      }`}
                      onClick={() => selectEditorTool("drawTaskArea")}
                    >
                      <IconDrawTaskArea className="w-4 h-4 shrink-0 opacity-90" />
                      {tx("Draw task area / 畫作業區")}
                    </button>
                    <HelpTip helpKey="tool.drawTaskArea" />
                  </div>
                  <p className="text-[10px] text-[var(--muted)]">
                    {tx(
                      "Task areas use this room’s workplane height. / 作業區使用此房工作面高度。"
                    )}
                  </p>
                  {activeRoomTaskAreas.length > 0 && (
                    <div className="space-y-1">
                      <p className="label mb-0">{tx("Task areas / 作業區")}</p>
                      {activeRoomTaskAreas.map((task) => {
                        const selected = task.id === selectedTaskAreaId;
                        return (
                          <button
                            key={task.id}
                            type="button"
                            className={`btn w-full !text-xs justify-start ${
                              selected ? "btn-accent" : "btn-secondary"
                            }`}
                            onClick={() => setSelectedTaskAreaId(task.id)}
                          >
                            {task.name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {selectedTaskArea && selectedTaskArea.roomId === activeRoom.id && (
                    <div className="space-y-1">
                      <label className="label">{tx("Task area name / 作業區名稱")}</label>
                      <OfficialMaybeInput
                        readOnly={readOnly}
                        className="input"
                        value={selectedTaskArea.name}
                        onChange={(e) => renameSelectedTaskArea(e.target.value)}
                        onBlur={endCoalesce}
                      />
                      <button
                        type="button"
                        className="btn btn-secondary w-full !text-xs"
                        onClick={() => deleteTaskAreaById(selectedTaskArea.id)}
                      >
                        {tx("Delete task area / 刪除作業區")}
                      </button>
                    </div>
                  )}
                  </div>
                </details>
                <details
                  className="calc-props-group space-y-2"
                  data-calc-props-group="calcSurfaces"
                  open={calcPropsOpen === "calcSurfaces"}
                  onToggle={(e) => {
                    if (e.target !== e.currentTarget) return;
                    const nextOpen = (e.target as HTMLDetailsElement).open;
                    setCalcPropsOpen((prev) => {
                      if (nextOpen) return "calcSurfaces";
                      return prev === "calcSurfaces" ? null : prev;
                    });
                  }}
                >
                  <summary className="cursor-pointer text-xs font-semibold">{tx("Calculation surfaces / 計算面")}</summary>
                  <div className="space-y-2 pt-1">
                  <div className="flex items-center gap-1 pt-1">
                    <button
                      type="button"
                      data-help-key="tool.drawCalcSurface"
                      className={`btn w-full !text-xs justify-start ${
                        scene.ui.tool === "drawCalcSurface" ? "btn-accent" : "btn-secondary"
                      }`}
                      onClick={() => selectEditorTool("drawCalcSurface")}
                    >
                      <IconDrawCalcSurface className="w-4 h-4 shrink-0 opacity-90" />
                      {tx("Draw calculation surface / 畫計算面")}
                    </button>
                    <HelpTip helpKey="tool.drawCalcSurface" />
                  </div>
                  <label className="label mb-0">{tx("Surface height (mm) / 計算面高度（毫米）")}</label>
                  <OfficialMaybeInput
                    readOnly={readOnly}
                    className="input"
                    value={
                      selectedCalcSurface && selectedCalcSurface.roomId === activeRoom.id
                        ? String(Math.round(mToMm(selectedCalcSurface.heightM)))
                        : calcSurfaceHeightMm
                    }
                    onChange={(e) => {
                      if (selectedCalcSurface && selectedCalcSurface.roomId === activeRoom.id) {
                        setSelectedCalcSurfaceHeightFromMm(e.target.value);
                      } else {
                        setCalcSurfaceHeightMm(e.target.value);
                      }
                    }}
                    onBlur={endCoalesce}
                  />
                  <p className="text-[10px] text-[var(--muted)]">
                    {tx(
                      "Horizontal surface; height 0–room height. Normal faces up. / 水平面；高度 0–房間高度。法線向上。"
                    )}
                  </p>
                  {activeRoomCalcSurfaces.length > 0 && (
                    <div className="space-y-1">
                      <p className="label mb-0">{tx("Calculation surfaces / 計算面")}</p>
                      {activeRoomCalcSurfaces.map((surface) => {
                        const selected = surface.id === selectedCalcSurfaceId;
                        return (
                          <button
                            key={surface.id}
                            type="button"
                            className={`btn w-full !text-xs justify-start ${
                              selected ? "btn-accent" : "btn-secondary"
                            }`}
                            onClick={() => {
                              setSelectedCalcSurfaceId(surface.id);
                              setSelectedTaskAreaId(null);
                              setCalcSurfaceHeightMm(String(Math.round(mToMm(surface.heightM))));
                            }}
                          >
                            {surface.name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {selectedCalcSurface && selectedCalcSurface.roomId === activeRoom.id && (
                    <div className="space-y-1">
                      <label className="label">{tx("Calculation surface name / 計算面名稱")}</label>
                      <OfficialMaybeInput
                        readOnly={readOnly}
                        className="input"
                        value={selectedCalcSurface.name}
                        onChange={(e) => renameSelectedCalcSurface(e.target.value)}
                        onBlur={endCoalesce}
                      />
                      <button
                        type="button"
                        className="btn btn-secondary w-full !text-xs"
                        onClick={() => deleteCalcSurfaceById(selectedCalcSurface.id)}
                      >
                        {tx("Delete calculation surface / 刪除計算面")}
                      </button>
                    </div>
                  )}

                  </div>
                </details>
                <details
                  className="calc-props-group space-y-2"
                  data-calc-props-group="vertical"
                  open={calcPropsOpen === "vertical"}
                  onToggle={(e) => {
                    if (e.target !== e.currentTarget) return;
                    const nextOpen = (e.target as HTMLDetailsElement).open;
                    setCalcPropsOpen((prev) => {
                      if (nextOpen) return "vertical";
                      return prev === "vertical" ? null : prev;
                    });
                  }}
                >
                  <summary className="cursor-pointer text-xs font-semibold">{tx("Vertical calculation surfaces / 垂直計算面")}</summary>
                  <div className="space-y-2 pt-1">
                  <div className="flex items-center gap-1 pt-1">
                    <button
                      type="button"
                      data-help-key="tool.drawVerticalCalcSurface"
                      className={`btn w-full !text-xs justify-start ${
                        scene.ui.tool === "drawVerticalCalcSurface" ? "btn-accent" : "btn-secondary"
                      }`}
                      onClick={() => selectEditorTool("drawVerticalCalcSurface")}
                    >
                      <IconDrawVerticalCalcSurface className="w-4 h-4 shrink-0 opacity-90" />
                      {tx("Draw vertical calculation surface / 繪製垂直計算面")}
                    </button>
                    <HelpTip helpKey="tool.drawVerticalCalcSurface" />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="label mb-0">{tx("Bottom (mm) / 底（毫米）")}</label>
                      <OfficialMaybeInput
                        readOnly={readOnly}
                        className="input"
                        value={
                          selectedVerticalCalcSurface &&
                          selectedVerticalCalcSurface.roomId === activeRoom.id
                            ? String(Math.round(mToMm(selectedVerticalCalcSurface.bottomM)))
                            : verticalCalcBottomMm
                        }
                        onChange={(e) => {
                          const top =
                            selectedVerticalCalcSurface &&
                            selectedVerticalCalcSurface.roomId === activeRoom.id
                              ? String(Math.round(mToMm(selectedVerticalCalcSurface.topM)))
                              : verticalCalcTopMm;
                          if (
                            selectedVerticalCalcSurface &&
                            selectedVerticalCalcSurface.roomId === activeRoom.id
                          ) {
                            setSelectedVerticalCalcHeightsFromMm(e.target.value, top);
                          } else {
                            setVerticalCalcBottomMm(e.target.value);
                          }
                        }}
                        onBlur={endCoalesce}
                      />
                    </div>
                    <div>
                      <label className="label mb-0">{tx("Top (mm) / 頂（毫米）")}</label>
                      <OfficialMaybeInput
                        readOnly={readOnly}
                        className="input"
                        value={
                          selectedVerticalCalcSurface &&
                          selectedVerticalCalcSurface.roomId === activeRoom.id
                            ? String(Math.round(mToMm(selectedVerticalCalcSurface.topM)))
                            : verticalCalcTopMm
                        }
                        onChange={(e) => {
                          const bottom =
                            selectedVerticalCalcSurface &&
                            selectedVerticalCalcSurface.roomId === activeRoom.id
                              ? String(Math.round(mToMm(selectedVerticalCalcSurface.bottomM)))
                              : verticalCalcBottomMm;
                          if (
                            selectedVerticalCalcSurface &&
                            selectedVerticalCalcSurface.roomId === activeRoom.id
                          ) {
                            setSelectedVerticalCalcHeightsFromMm(bottom, e.target.value);
                          } else {
                            setVerticalCalcTopMm(e.target.value);
                          }
                        }}
                        onBlur={endCoalesce}
                      />
                    </div>
                  </div>
                  <p className="text-[10px] text-[var(--muted)]">
                    {tx(
                      "Open plan line; bottom–top 0–room height. Normal into room. / 開放平面線；底–頂 0–房間高度。法線朝室內。"
                    )}
                  </p>
                  {activeRoomVerticalCalcSurfaces.length > 0 && (
                    <div className="space-y-1">
                      <p className="label mb-0">{tx("Vertical calculation surfaces / 垂直計算面")}</p>
                      {activeRoomVerticalCalcSurfaces.map((surface) => {
                        const selected = surface.id === selectedVerticalCalcSurfaceId;
                        return (
                          <button
                            key={surface.id}
                            type="button"
                            className={`btn w-full !text-xs justify-start ${
                              selected ? "btn-accent" : "btn-secondary"
                            }`}
                            onClick={() => {
                              setSelectedVerticalCalcSurfaceId(surface.id);
                              setSelectedCalcSurfaceId(null);
                              setSelectedTaskAreaId(null);
                              setVerticalCalcBottomMm(String(Math.round(mToMm(surface.bottomM))));
                              setVerticalCalcTopMm(String(Math.round(mToMm(surface.topM))));
                            }}
                          >
                            {surface.name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {selectedVerticalCalcSurface &&
                    selectedVerticalCalcSurface.roomId === activeRoom.id && (
                    <div className="space-y-1">
                      <label className="label">{tx("Vertical calculation surface name / 垂直計算面名稱")}</label>
                      <OfficialMaybeInput
                        readOnly={readOnly}
                        className="input"
                        value={selectedVerticalCalcSurface.name}
                        onChange={(e) => renameSelectedVerticalCalcSurface(e.target.value)}
                        onBlur={endCoalesce}
                      />
                      <button
                        type="button"
                        className="btn btn-secondary w-full !text-xs"
                        onClick={() => deleteVerticalCalcSurfaceById(selectedVerticalCalcSurface.id)}
                      >
                        {tx("Delete vertical calculation surface / 刪除垂直計算面")}
                      </button>
                    </div>
                  )}

                  </div>
                </details>
                <details
                  className="calc-props-group space-y-2"
                  data-calc-props-group="tilted"
                  open={calcPropsOpen === "tilted"}
                  onToggle={(e) => {
                    if (e.target !== e.currentTarget) return;
                    const nextOpen = (e.target as HTMLDetailsElement).open;
                    setCalcPropsOpen((prev) => {
                      if (nextOpen) return "tilted";
                      return prev === "tilted" ? null : prev;
                    });
                  }}
                >
                  <summary className="cursor-pointer text-xs font-semibold">{tx("Tilted calculation surfaces / 傾斜計算面")}</summary>
                  <div className="space-y-2 pt-1">
                  <div className="flex items-center gap-1 pt-1">
                    <button
                      type="button"
                      data-help-key="tool.drawTiltedCalcSurface"
                      className={`btn w-full !text-xs justify-start ${
                        scene.ui.tool === "drawTiltedCalcSurface" ? "btn-accent" : "btn-secondary"
                      }`}
                      onClick={() => selectEditorTool("drawTiltedCalcSurface")}
                    >
                      <IconDrawTiltedCalcSurface className="w-4 h-4 shrink-0 opacity-90" />
                      {tx("Draw tilted calculation surface / 繪製傾斜計算面")}
                    </button>
                    <HelpTip helpKey="tool.drawTiltedCalcSurface" />
                  </div>
                  <label className="label mb-0">{tx("Reference height (mm) / 參考高度（毫米）")}</label>
                  <OfficialMaybeInput
                    readOnly={readOnly}
                    className="input"
                    value={
                      selectedTiltedCalcSurface && selectedTiltedCalcSurface.roomId === activeRoom.id
                        ? String(Math.round(mToMm(selectedTiltedCalcSurface.heightM)))
                        : tiltedCalcHeightMm
                    }
                    onChange={(e) => {
                      const tilt =
                        selectedTiltedCalcSurface && selectedTiltedCalcSurface.roomId === activeRoom.id
                          ? String(selectedTiltedCalcSurface.tiltDeg)
                          : tiltedCalcTiltDeg;
                      const heading =
                        selectedTiltedCalcSurface && selectedTiltedCalcSurface.roomId === activeRoom.id
                          ? String(selectedTiltedCalcSurface.headingDeg)
                          : tiltedCalcHeadingDeg;
                      if (selectedTiltedCalcSurface && selectedTiltedCalcSurface.roomId === activeRoom.id) {
                        setSelectedTiltedCalcPlaneFromFields(e.target.value, tilt, heading);
                      } else {
                        setTiltedCalcHeightMm(e.target.value);
                      }
                    }}
                    onBlur={endCoalesce}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="label mb-0">{tx("Tilt (°) / 傾角（度）")}</label>
                      <OfficialMaybeInput
                        readOnly={readOnly}
                        className="input"
                        value={
                          selectedTiltedCalcSurface && selectedTiltedCalcSurface.roomId === activeRoom.id
                            ? String(selectedTiltedCalcSurface.tiltDeg)
                            : tiltedCalcTiltDeg
                        }
                        onChange={(e) => {
                          const height =
                            selectedTiltedCalcSurface && selectedTiltedCalcSurface.roomId === activeRoom.id
                              ? String(Math.round(mToMm(selectedTiltedCalcSurface.heightM)))
                              : tiltedCalcHeightMm;
                          const heading =
                            selectedTiltedCalcSurface && selectedTiltedCalcSurface.roomId === activeRoom.id
                              ? String(selectedTiltedCalcSurface.headingDeg)
                              : tiltedCalcHeadingDeg;
                          if (selectedTiltedCalcSurface && selectedTiltedCalcSurface.roomId === activeRoom.id) {
                            setSelectedTiltedCalcPlaneFromFields(height, e.target.value, heading);
                          } else {
                            setTiltedCalcTiltDeg(e.target.value);
                          }
                        }}
                        onBlur={endCoalesce}
                      />
                    </div>
                    <div>
                      <label className="label mb-0">{tx("Heading (°) / 坡向（度）")}</label>
                      <OfficialMaybeInput
                        readOnly={readOnly}
                        className="input"
                        value={
                          selectedTiltedCalcSurface && selectedTiltedCalcSurface.roomId === activeRoom.id
                            ? String(selectedTiltedCalcSurface.headingDeg)
                            : tiltedCalcHeadingDeg
                        }
                        onChange={(e) => {
                          const height =
                            selectedTiltedCalcSurface && selectedTiltedCalcSurface.roomId === activeRoom.id
                              ? String(Math.round(mToMm(selectedTiltedCalcSurface.heightM)))
                              : tiltedCalcHeightMm;
                          const tilt =
                            selectedTiltedCalcSurface && selectedTiltedCalcSurface.roomId === activeRoom.id
                              ? String(selectedTiltedCalcSurface.tiltDeg)
                              : tiltedCalcTiltDeg;
                          if (selectedTiltedCalcSurface && selectedTiltedCalcSurface.roomId === activeRoom.id) {
                            setSelectedTiltedCalcPlaneFromFields(height, tilt, e.target.value);
                          } else {
                            setTiltedCalcHeadingDeg(e.target.value);
                          }
                        }}
                        onBlur={endCoalesce}
                      />
                    </div>
                  </div>
                  <p className="text-[10px] text-[var(--muted)]">
                    {tx(
                      "Tilted plane; height 0–room height; tilt 0–89°; heading 0°=+Y CW. / 傾斜面；高度 0–房間高度；傾角 0–89°；坡向 0°=+Y 順時針。"
                    )}
                  </p>
                  {activeRoomTiltedCalcSurfaces.length > 0 && (
                    <div className="space-y-1">
                      <p className="label mb-0">{tx("Tilted calculation surfaces / 傾斜計算面")}</p>
                      {activeRoomTiltedCalcSurfaces.map((surface) => {
                        const selected = surface.id === selectedTiltedCalcSurfaceId;
                        return (
                          <button
                            key={surface.id}
                            type="button"
                            className={`btn w-full !text-xs justify-start ${
                              selected ? "btn-accent" : "btn-secondary"
                            }`}
                            onClick={() => {
                              setSelectedTiltedCalcSurfaceId(surface.id);
                              setSelectedCalcSurfaceId(null);
                              setSelectedVerticalCalcSurfaceId(null);
                              setSelectedTaskAreaId(null);
                              setTiltedCalcHeightMm(String(Math.round(mToMm(surface.heightM))));
                              setTiltedCalcTiltDeg(String(surface.tiltDeg));
                              setTiltedCalcHeadingDeg(String(surface.headingDeg));
                            }}
                          >
                            {surface.name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {selectedTiltedCalcSurface && selectedTiltedCalcSurface.roomId === activeRoom.id && (
                    <div className="space-y-1">
                      <label className="label">{tx("Tilted calculation surface name / 傾斜計算面名稱")}</label>
                      <OfficialMaybeInput
                        readOnly={readOnly}
                        className="input"
                        value={selectedTiltedCalcSurface.name}
                        onChange={(e) => renameSelectedTiltedCalcSurface(e.target.value)}
                        onBlur={endCoalesce}
                      />
                      <button
                        type="button"
                        className="btn btn-secondary w-full !text-xs"
                        onClick={() => deleteTiltedCalcSurfaceById(selectedTiltedCalcSurface.id)}
                      >
                        {tx("Delete tilted calculation surface / 刪除傾斜計算面")}
                      </button>
                    </div>
                  )}
                  </div>
                </details>
                </>
              )}
              <details
                className="calc-props-group space-y-2"
                data-calc-props-group="workplane"
                open={calcPropsOpen === "workplane"}
                onToggle={(e) => {
                  if (e.target !== e.currentTarget) return;
                  const nextOpen = (e.target as HTMLDetailsElement).open;
                  setCalcPropsOpen((prev) => {
                    if (nextOpen) return "workplane";
                    return prev === "workplane" ? null : prev;
                  });
                }}
              >
                <summary className="cursor-pointer text-xs font-semibold">{tx("Workplane / 工作面")}</summary>
                <div className="space-y-2 pt-1">
              <p className="label mb-0">{tx("Area / 面積")}</p>
              <p className="text-sm tabular-nums">{formatAreaM2(roomAreaM2(activeRoom))}</p>
              <div className="flex items-center justify-between gap-2">
                <label className="label mb-0">{tx("Workplane (m) / 工作面（米）")}</label>
                <label className="flex items-center gap-1 text-[11px] text-[var(--muted)]">
                  <input
                    type="checkbox"
                    checked={showWorkplane}
                    onChange={(e) =>
                      patchSceneUi((s) => ({
                        ...s,
                        ui: { ...s.ui, showWorkplane: e.target.checked },
                      }))
                    }
                    data-show-workplane=""
                  />
                  {tx("Show / 顯示")}
                </label>
              </div>
              <OfficialMaybeInput
                  readOnly={readOnly}
                className="input"
                type="number"
                step={0.05}
                min={0}
                max={Math.max(0, activeRoom.heightM - WORKPLANE_CLEARANCE_M)}
                value={activeRoom.workplaneHeightM}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  if (!Number.isFinite(next)) return;
                  const heightM = clampWorkplaneHeightM(next, activeRoom.heightM);
                  const workplaneChanged = activeRoom.workplaneHeightM !== heightM;
                  patchScene((s) => ({
                    ...s,
                    rooms: s.rooms.map((r) =>
                      r.id === activeRoom.id ? { ...r, workplaneHeightM: heightM } : r
                    ),
                  }));
                  if (workplaneChanged) clearResultsForRoomSettingChange(activeRoom.id, false);
                }}
               />
              <label className="label">{tx("Grid spacing (m) / 網格間距（米）")}</label>
              <OfficialMaybeInput
                  readOnly={readOnly}
                className="input"
                type="number"
                step={0.1}
                min={GRID_SPACING_MIN_M}
                max={GRID_SPACING_MAX_M}
                value={activeRoom.calc.gridSpacing}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (!Number.isFinite(v)) return;
                  const spacing = clampGridSpacingM(v);
                  const spacingChanged = activeRoom.calc.gridSpacing !== spacing;
                  patchScene((s) => ({
                    ...s,
                    rooms: s.rooms.map((r) =>
                      r.id === activeRoom.id
                        ? { ...r, calc: { ...r.calc, gridSpacing: spacing } }
                        : r
                    ),
                  }));
                  if (spacingChanged) clearResultsForRoomSettingChange(activeRoom.id, false);
                }}
               />
              <div className="space-y-1" data-workplane-grid-offset="">
                <label className="label">{tx("Move workplane grid (mm) / 移動工作面網格（毫米）")}</label>
                <div className="grid grid-cols-2 gap-1">
                  {(["gridOffsetXM", "gridOffsetYM"] as const).map((key) => (
                    <div key={key}>
                      <label className="label" htmlFor={"room-" + key}>
                        {key === "gridOffsetXM" ? tx("Shift X / X 方向") : tx("Shift Y / Y 方向")}
                      </label>
                      <OfficialMaybeInput
                        readOnly={readOnly}
                        id={"room-" + key}
                        className="input"
                        defaultValue={String(Math.round(mToMm(activeRoom.calc[key] ?? 0)))}
                        key={`${key}-${activeRoom.id}-${activeRoom.calc[key] ?? 0}`}
                        onBlur={(e) => {
                          if (readOnly) return;
                          const raw = e.currentTarget.value.trim();
                          const mm = raw === "" ? 0 : Number(raw);
                          if (!Number.isFinite(mm)) return;
                          const metres = Math.round(mm) / 1000;
                          const prev = activeRoom.calc[key] ?? 0;
                          if (Math.abs(prev - metres) < 1e-9) return;
                          endCoalesce();
                          patchScene((s) => ({
                            ...s,
                            rooms: s.rooms.map((r) => {
                              if (r.id !== activeRoom.id) return r;
                              const calc = { ...r.calc };
                              if (metres === 0) delete calc[key];
                              else calc[key] = metres;
                              return { ...r, calc };
                            }),
                          }));
                          clearResultsForRoomSettingChange(activeRoom.id, false);
                        }}
                      />
                    </div>
                  ))}
                </div>
                {((activeRoom.calc.gridOffsetXM ?? 0) !== 0 || (activeRoom.calc.gridOffsetYM ?? 0) !== 0) && !readOnly && (
                  <button
                    type="button"
                    className="btn btn-secondary w-full !text-xs"
                    onClick={() => {
                      endCoalesce();
                      patchScene((s) => ({
                        ...s,
                        rooms: s.rooms.map((r) => {
                          if (r.id !== activeRoom.id) return r;
                          const calc = { ...r.calc };
                          delete calc.gridOffsetXM;
                          delete calc.gridOffsetYM;
                          return { ...r, calc };
                        }),
                      }));
                      clearResultsForRoomSettingChange(activeRoom.id, false);
                    }}
                  >
                    {tx("Reset grid position / 重設網格位置")}
                  </button>
                )}
                <p className="text-[10px] text-[var(--muted)]">
                  {tx(
                    "Moves this room's workplane calculation grid along project X and Y so grid points can line up with on-site measurement points. Positive X moves towards project +X, positive Y towards project +Y. A shift of one full grid spacing gives the same grid. 0 / 0 is the default grid. Changing the shift clears this room's calculated results; calculate again. Task areas and calculation surfaces keep their own grids. / 沿專案 X、Y 方向移動此房間的工作面計算網格，使網格點可對齊現場量度點。X 為正數時向專案 +X 移動，Y 為正數時向專案 +Y 移動。移動一個完整網格間距會得到相同的網格。0／0 為預設網格。更改移動量會清除此房間的已計算結果，需重新計算。作業區及計算面仍使用各自的網格。"
                  )}
                </p>
              </div>
                </div>
              </details>
              <details
                className="calc-props-group space-y-2"
                data-calc-props-group="maintenance"
                open={calcPropsOpen === "maintenance"}
                onToggle={(e) => {
                  if (e.target !== e.currentTarget) return;
                  const nextOpen = (e.target as HTMLDetailsElement).open;
                  setCalcPropsOpen((prev) => {
                    if (nextOpen) return "maintenance";
                    return prev === "maintenance" ? null : prev;
                  });
                }}
              >
                <summary className="cursor-pointer text-xs font-semibold">{tx("Maintenance factor / 維護係數")}</summary>
                <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between gap-1">
                <label className="label mb-0">{tx("Maintenance factor (CIE 97) / 維護係數（CIE 97）")}</label>
                <HelpTip helpKey="room.maintenanceFactor" />
              </div>
              {mfResolved?.source === "overall" ? (
                <p className="text-[10px] text-[var(--muted)]">
                  {tx(
                    `CIE 97 breakdown not active — using overall MF ${mfResolved.mf.toFixed(3)}. Edit a component to rebuild the product. / CIE 97 分項未啟用 — 現使用總維護係數 ${mfResolved.mf.toFixed(3)}。編輯任一項即可重新計算乘積。`
                  )}
                </p>
              ) : null}
              {(
                [
                  ["llmf", "LLMF (lamp lumen) / LLMF（光源光通量）"],
                  ["lsf", "LSF (luminaire surface) / LSF（燈具表面）"],
                  ["lmf", "LMF (lamp survival) / LMF（光源存活）"],
                  ["rsmf", "RSMF (room surfaces) / RSMF（室內表面）"],
                ] as const
              ).map(([key, lbl]) => (
                <div key={key}>
                  <label className="label">{tx(lbl)}</label>
                  <OfficialMaybeInput
                  readOnly={readOnly}
                    className="input"
                    type="number"
                    step={0.01}
                    min={0.5}
                    max={1}
                    value={activeMfBreakdown ? activeMfBreakdown[key] : ""}
                    placeholder="—"
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (!Number.isFinite(v)) return;
                      patchScene((s) => ({
                        ...s,
                        rooms: s.rooms.map((r) =>
                          r.id !== activeRoom.id
                            ? r
                            : { ...r, calc: applyMfComponentEdit(r.calc, key, v) }
                        ),
                      }));
                    }}
                   />
                </div>
              ))}
              <p className="text-[10px] text-[var(--muted)]">
                {tx("Product MF / 維護係數乘積")}{" "}
                <strong>{mfResolved ? mfResolved.mf.toFixed(3) : "—"}</strong>{" "}
                {mfResolved?.source === "overall"
                  ? tx("(overall value; CIE 97 breakdown not active). / （總值；CIE 97 分項未啟用）。")
                  : tx("(LLMF×LSF×LMF×RSMF, clamped 0.5–1). / （LLMF×LSF×LMF×RSMF，限制在 0.5–1）。")}{" "}
                {tx("Used for maintained EN checks only — solver uses initial output. / 僅用於維持照度 EN 檢查 — 計算求解使用初始輸出。")}
              </p>
              <details className="text-xs">
                <summary className="cursor-pointer text-[var(--muted)]">{tx("Override overall MF / 覆寫總維護係數")}</summary>
                <OfficialMaybeInput
                  readOnly={readOnly}
                  className="input mt-1"
                  type="number"
                  step={0.05}
                  min={0.5}
                  max={1}
                  data-help-key="room.maintenanceFactor"
                  value={clampMf(activeRoom.calc.maintenanceFactor)}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (!Number.isFinite(v)) return;
                    patchScene((s) => ({
                      ...s,
                      rooms: s.rooms.map((r) =>
                        r.id === activeRoom.id
                          ? { ...r, calc: applyOverallMaintenanceFactor(r.calc, v) }
                          : r
                      ),
                    }));
                  }}
                 />
              </details>
                </div>
              </details>
              <details
                className="calc-props-group space-y-2"
                data-calc-props-group="ugr"
                open={calcPropsOpen === "ugr"}
                onToggle={(e) => {
                  if (e.target !== e.currentTarget) return;
                  const nextOpen = (e.target as HTMLDetailsElement).open;
                  setCalcPropsOpen((prev) => {
                    if (nextOpen) return "ugr";
                    return prev === "ugr" ? null : prev;
                  });
                }}
              >
                <summary className="cursor-pointer text-xs font-semibold">{"UGR"}</summary>
                <div className="space-y-2 pt-1">
              <div className="border-t border-[var(--border)] pt-2 mt-2 space-y-2" data-official-ugr-view-settings="">
                <div className="flex items-center justify-between gap-1">
                  <p className="text-xs font-semibold mb-0">{tx("UGR viewing / UGR 視向")}</p>
                  <HelpTip helpKey="room.ugrViewing" />
                </div>
                <p className="text-[10px] text-[var(--muted)]">
                  {tx(
                    "Simplified CIE 117 assist only — not certified UGR. Default six observers at seated eye height 1.2 m; you may place more. Summary UGR is the maximum of the default six and every placed observer. / 僅為簡化 CIE 117 輔助估計 — 非認證 UGR。預設六個觀測點，坐姿眼高 1.2 m；可再放置更多。結果 UGR 取預設六點與所有放置點的最大值。"
                  )}
                </p>
                <label className="label" htmlFor="officialUgrViewMode">
                  {tx("Viewing mode / 視向模式")}
                </label>
                <OfficialMaybeSelect
                  readOnly={readOnly}
                  id="officialUgrViewMode"
                  className="input"
                  value={officialUgrViewMode(activeRoom)}
                  onChange={(e) => {
                    const mode = e.target.value === "heading" ? "heading" : "towardRoomCentre";
                    const ugrViewRoomId = activeRoom.id;
                    const ugrViewBefore = officialRoomUgrViewKey(activeRoom);
                    const ugrViewChanged =
                      ugrViewBefore !==
                      (mode === "heading"
                        ? "heading:" + normalizeUgrViewHeadingDeg(activeRoom.calc.ugrViewHeadingDeg, 0)
                        : "towardRoomCentre");
                    patchScene((s) => ({
                      ...s,
                      rooms: s.rooms.map((r) => {
                        if (r.id !== ugrViewRoomId) return r;
                        if (mode === "heading") {
                          return {
                            ...r,
                            calc: {
                              ...r.calc,
                              ugrViewMode: "heading",
                              ugrViewHeadingDeg: normalizeUgrViewHeadingDeg(
                                r.calc.ugrViewHeadingDeg,
                                0
                              ),
                            },
                          };
                        }
                        const nextCalc = { ...r.calc };
                        delete nextCalc.ugrViewMode;
                        delete nextCalc.ugrViewHeadingDeg;
                        return { ...r, calc: nextCalc };
                      }),
                    }));
                    if (ugrViewChanged) clearStaleRoomUgr(ugrViewRoomId);
                  }}
                >
                  <option value="towardRoomCentre">
                    {tx("Toward room centre / 望向房間中心")}
                  </option>
                  <option value="heading">{tx("Plan heading / 平面方位")}</option>
                </OfficialMaybeSelect>
                {officialUgrViewMode(activeRoom) === "heading" ? (
                  <>
                    <label className="label" htmlFor="officialUgrViewHeadingDeg">
                      {tx("Heading (°) / 方位角（°）")}
                    </label>
                    <OfficialMaybeInput
                      readOnly={readOnly}
                      id="officialUgrViewHeadingDeg"
                      className="input"
                      type="number"
                      step={1}
                      value={normalizeUgrViewHeadingDeg(activeRoom.calc.ugrViewHeadingDeg, 0)}
                      onChange={(e) => {
                        const next = normalizeUgrViewHeadingDeg(e.target.value, 0);
                        const ugrViewRoomId = activeRoom.id;
                        const ugrViewChanged = officialRoomUgrViewKey(activeRoom) !== "heading:" + next;
                        patchScene((s) => ({
                          ...s,
                          rooms: s.rooms.map((r) =>
                            r.id === ugrViewRoomId
                              ? {
                                  ...r,
                                  calc: {
                                    ...r.calc,
                                    ugrViewMode: "heading",
                                    ugrViewHeadingDeg: next,
                                  },
                                }
                              : r
                          ),
                        }));
                        if (ugrViewChanged) clearStaleRoomUgr(ugrViewRoomId);
                      }}
                    />
                    <p className="text-[10px] text-[var(--muted)]">
                      {tx(
                        "0° = look toward plan +Y (Top north); clockwise in plan, same sense as site north. Every default observer uses this heading; placed observers follow unless overridden. / 0°＝望向平面 +Y（俯視北方）；平面順時針，與場地北向相同。所有預設觀測點使用此方位；放置點除非覆寫否則跟隨。"
                      )}
                    </p>
                  </>
                ) : null}
                <div className="space-y-2" data-official-ugr-user-observers="">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      className={`btn btn-sm flex-1 justify-start gap-1.5 ${
                        scene.ui.tool === "placeUgrObserver" ? "btn-accent" : "btn-secondary"
                      }`}
                      data-help-key="tool.placeUgrObserver"
                      disabled={readOnly}
                      onClick={() => selectEditorTool("placeUgrObserver")}
                    >
                      <IconPlaceUgrObserver className="w-4 h-4 shrink-0 opacity-90" />
                      {tx("Place UGR observer / 放置 UGR 觀測點")}
                    </button>
                    <HelpTip helpKey="tool.placeUgrObserver" />
                  </div>
                  <div>
                    <label className="label mb-0">{tx("Eye height (mm) / 眼高（毫米）")}</label>
                    <OfficialMaybeInput
                      readOnly={readOnly}
                      className="input"
                      value={
                        selectedUgrUserObserver
                          ? String(Math.round(mToMm(selectedUgrUserObserver.heightM)))
                          : ugrUserObserverHeightMm
                      }
                      onChange={(e) => {
                        setUgrUserObserverHeightMm(e.target.value);
                        if (!selectedUgrUserObserver || !activeRoom || readOnly) return;
                        const heightM = parseLengthToM(e.target.value);
                        if (heightM == null) return;
                        const observerId = selectedUgrUserObserver.id;
                        const preview = officialUpdateUgrUserObserver(
                          scene,
                          activeRoom.id,
                          observerId,
                          { heightM }
                        );
                        if (!preview.ok) {
                          setStatus(preview.status);
                          return;
                        }
                        const heightChanged =
                          Math.abs(selectedUgrUserObserver.heightM - preview.observer.heightM) > 1e-9;
                        patchScene(
                          (s) => {
                            const result = officialUpdateUgrUserObserver(
                              s,
                              activeRoom.id,
                              observerId,
                              { heightM }
                            );
                            return result.ok ? result.scene : s;
                          },
                          { coalesce: "ugr-user-observer-height" }
                        );
                        setStatus(preview.status);
                        if (heightChanged) clearStaleUgrUserObserverResult(activeRoom.id, observerId);
                      }}
                      onBlur={endCoalesce}
                    />
                  </div>
                  {selectedUgrUserObserver ? (
                    <>
                      <div>
                        <label className="label mb-0">{tx("Name / 名稱")}</label>
                        <OfficialMaybeInput
                          readOnly={readOnly}
                          className="input"
                          value={selectedUgrUserObserver.name}
                          onChange={(e) => {
                            if (!activeRoom || readOnly) return;
                            const observerId = selectedUgrUserObserver.id;
                            const name = e.target.value;
                            const preview = officialUpdateUgrUserObserver(
                              scene,
                              activeRoom.id,
                              observerId,
                              { name }
                            );
                            if (!preview.ok) {
                              setStatus(preview.status);
                              return;
                            }
                            patchScene(
                              (s) => {
                                const result = officialUpdateUgrUserObserver(
                                  s,
                                  activeRoom.id,
                                  observerId,
                                  { name }
                                );
                                return result.ok ? result.scene : s;
                              },
                              { coalesce: "ugr-user-observer-name" }
                            );
                            setStatus(preview.status);
                          }}
                          onBlur={endCoalesce}
                        />
                      </div>
                      <div>
                        <label className="label mb-0">
                          {tx("Observer heading (°) optional / 觀測點方位角（°，可選）")}
                        </label>
                        <OfficialMaybeInput
                          readOnly={readOnly}
                          className="input"
                          placeholder={tx("Follow room mode / 跟隨房間模式")}
                          value={
                            selectedUgrUserObserver.headingDeg != null
                              ? String(selectedUgrUserObserver.headingDeg)
                              : ""
                          }
                          onChange={(e) => {
                            if (!activeRoom || readOnly) return;
                            const observerId = selectedUgrUserObserver.id;
                            const raw = e.target.value.trim();
                            const patch =
                              raw === ""
                                ? { headingDeg: null as null }
                                : { headingDeg: normalizeUgrViewHeadingDeg(raw, 0) };
                            const beforeHeading = selectedUgrUserObserver.headingDeg ?? null;
                            const afterHeading =
                              "headingDeg" in patch
                                ? patch.headingDeg == null
                                  ? null
                                  : normalizeUgrViewHeadingDeg(patch.headingDeg, 0)
                                : beforeHeading;
                            const headingChanged = beforeHeading !== afterHeading;
                            const preview = officialUpdateUgrUserObserver(
                              scene,
                              activeRoom.id,
                              observerId,
                              patch
                            );
                            if (!preview.ok) {
                              setStatus(preview.status);
                              return;
                            }
                            patchScene(
                              (s) => {
                                const result = officialUpdateUgrUserObserver(
                                  s,
                                  activeRoom.id,
                                  observerId,
                                  patch
                                );
                                return result.ok ? result.scene : s;
                              },
                              { coalesce: "ugr-user-observer-heading" }
                            );
                            setStatus(preview.status);
                            if (headingChanged) clearStaleUgrUserObserverResult(activeRoom.id, observerId);
                          }}
                          onBlur={endCoalesce}
                        />
                      </div>
                      {!readOnly && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => deleteUgrUserObserverById(selectedUgrUserObserver.id)}
                        >
                          {tx("Delete observer / 刪除觀測點")}
                        </button>
                      )}
                    </>
                  ) : null}
                  {officialUgrUserObserversOf(activeRoom).length > 0 && (
                    <div className="space-y-1">
                      <p className="label mb-0">{tx("Placed UGR observers / 已放置 UGR 觀測點")}</p>
                      {officialUgrUserObserversOf(activeRoom).map((observer) => {
                        const selected = observer.id === selectedUgrUserObserverId;
                        return (
                          <button
                            key={observer.id}
                            type="button"
                            className={`btn btn-sm w-full justify-start ${
                              selected ? "btn-accent" : "btn-secondary"
                            }`}
                            onClick={() => {
                              setSelectedUgrUserObserverId(observer.id);
                              setUgrUserObserverHeightMm(
                                String(Math.round(mToMm(observer.heightM)))
                              );
                            }}
                          >
                            {observer.name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
                </div>
              </details>
              <details
                className="calc-props-group space-y-2"
                data-calc-props-group="energy"
                open={calcPropsOpen === "energy"}
                onToggle={(e) => {
                  if (e.target !== e.currentTarget) return;
                  const nextOpen = (e.target as HTMLDetailsElement).open;
                  setCalcPropsOpen((prev) => {
                    if (nextOpen) return "energy";
                    return prev === "energy" ? null : prev;
                  });
                }}
              >
                <summary className="cursor-pointer text-xs font-semibold">{tx("Energy / 能源評估")}</summary>
                <div className="space-y-2 pt-1">
              <div className="border-t border-[var(--border)] pt-2 mt-2 space-y-2" data-official-energy-settings="">
                <p className="text-xs font-semibold">{tx("Energy / 能源評估")}</p>
                <label className="label" htmlFor="officialAnnualOperatingHours">
                  {tx("Annual operating hours (h/a) / 年運行時數（小時／年）")}
                </label>
                <OfficialEnergyClampInput
                  readOnly={readOnly}
                  id="officialAnnualOperatingHours"
                  className="input"
                  step={1}
                  min={0}
                  max={8760}
                  inputMode="numeric"
                  value={energySettings.annualOperatingHours ?? DEFAULT_ANNUAL_OPERATING_HOURS}
                  parse={parseOfficialAnnualOperatingHoursInput}
                  onCommit={(annualOperatingHours) => {
                    patchScene((s) => ({
                      ...s,
                      energy: officialEnergyWithAnnualOperatingHours(
                        officialEnergyOf(s),
                        annualOperatingHours
                      ),
                    }));
                  }}
                  data-energy-annual-hours=""
                />
                <label className="label" htmlFor="officialDaytimeOperatingHours">
                  {tx("Daytime operating hours tD (h/a) / 日間運行時數 tD（小時／年）")}
                </label>
                <OfficialEnergyClampInput
                  readOnly={readOnly}
                  id="officialDaytimeOperatingHours"
                  className="input"
                  step={1}
                  min={0}
                  max={8760}
                  inputMode="numeric"
                  value={hoursSplit.daytimeOperatingHours}
                  parse={parseOfficialAnnualOperatingHoursInput}
                  onCommit={(daytimeOperatingHours) => {
                    patchScene((s) => {
                      const energy = officialEnergyOf(s);
                      const split = officialOperatingHoursSplit(energy);
                      if (
                        !split.userSet &&
                        Math.abs(daytimeOperatingHours - split.daytimeOperatingHours) < 1e-6
                      ) {
                        return s;
                      }
                      return {
                        ...s,
                        energy: officialEnergyWithDaytimeOperatingHours(energy, daytimeOperatingHours),
                      };
                    });
                  }}
                  data-energy-daytime-hours=""
                />
                <label className="label" htmlFor="officialNighttimeOperatingHours">
                  {tx("Nighttime operating hours tN (h/a) / 夜間運行時數 tN（小時／年）")}
                </label>
                <OfficialEnergyClampInput
                  readOnly={readOnly}
                  id="officialNighttimeOperatingHours"
                  className="input"
                  step={1}
                  min={0}
                  max={8760}
                  inputMode="numeric"
                  value={hoursSplit.nighttimeOperatingHours}
                  parse={parseOfficialAnnualOperatingHoursInput}
                  onCommit={(nighttimeOperatingHours) => {
                    patchScene((s) => {
                      const energy = officialEnergyOf(s);
                      const split = officialOperatingHoursSplit(energy);
                      if (
                        !split.userSet &&
                        Math.abs(nighttimeOperatingHours - split.nighttimeOperatingHours) < 1e-6
                      ) {
                        return s;
                      }
                      return {
                        ...s,
                        energy: officialEnergyWithNighttimeOperatingHours(
                          energy,
                          nighttimeOperatingHours
                        ),
                      };
                    });
                  }}
                  data-energy-nighttime-hours=""
                />
                <label className="flex items-center gap-2 text-xs" htmlFor="officialUseHoursSplit">
                  <input
                    id="officialUseHoursSplit"
                    type="checkbox"
                    className="accent-[var(--accent)]"
                    disabled={readOnly || energySettings.automaticDaylightDimming}
                    checked={hoursSplit.inUse}
                    onChange={(e) => {
                      const enabled = e.target.checked;
                      patchScene((s) => ({
                        ...s,
                        energy: enabled
                          ? officialEnergyWithHoursSplitEnabled(officialEnergyOf(s))
                          : officialEnergyWithHoursSplitCleared(officialEnergyOf(s)),
                      }));
                    }}
                    data-energy-use-hours-split=""
                  />
                  <span>{tx("Use day/night hours split / 使用日間／夜間時數分配")}</span>
                </label>
                <p className="text-[10px] text-[var(--muted)]" data-energy-hours-split-status="">
                  {hoursSplit.inUse
                    ? tx(
                        "Split in use: annual energy = power × Fo × Fc × (tD × Fd + tN) ÷ 1000. / 已使用分配：年能耗＝功率×Fo×Fc×（tD×Fd＋tN）÷1000。"
                      )
                    : tx(
                        "Split not in use: Fd applies to all annual hours. / 未使用分配：Fd 作用於全部年運行時數。"
                      )}
                  {" "}
                  {hoursSplit.userSet
                    ? tx("User-set split. / 使用者設定的分配。")
                    : tx(
                        "Default split: 90% daytime, 10% nighttime of the annual hours. / 預設分配：年運行時數的 90% 日間、10% 夜間。"
                      )}
                  {" "}
                  {tx(
                    `tD + tN = annual hours (${formatOfficialOperatingHours(hoursSplit.annualOperatingHours)} h/a). Editing tD or tN keeps the annual hours and adjusts the other. / tD＋tN＝年運行時數（${formatOfficialOperatingHours(hoursSplit.annualOperatingHours)} 小時／年）。修改 tD 或 tN 時年運行時數不變，另一項會相應調整。`
                  )}
                </p>
                <label className="label" htmlFor="officialOccupancyFactor">
                  {tx("Occupancy / absence factor Fo / 在室係數 Fo")}
                </label>
                <OfficialEnergyClampInput
                  readOnly={readOnly}
                  id="officialOccupancyFactor"
                  className="input"
                  step={0.01}
                  min={0}
                  max={1}
                  inputMode="decimal"
                  value={energySettings.occupancyFactor ?? DEFAULT_OCCUPANCY_FACTOR}
                  parse={(raw) =>
                    parseOfficialEnergyFactorInput(raw, DEFAULT_OCCUPANCY_FACTOR)
                  }
                  onCommit={(occupancyFactor) => {
                    patchScene((s) => ({
                      ...s,
                      energy: {
                        ...officialEnergyOf(s),
                        occupancyFactor,
                      },
                    }));
                  }}
                  data-energy-occupancy-factor=""
                />
                <label className="label" htmlFor="officialOccupancyControlType">
                  {tx("Occupancy control type / 在室控制類型")}
                </label>
                <select
                  id="officialOccupancyControlType"
                  className="select"
                  disabled={readOnly}
                  value={parseOfficialOccupancyControlType(energySettings.occupancyControlType)}
                  onChange={(e) => {
                    const occupancyControlType = parseOfficialOccupancyControlType(e.target.value);
                    patchScene((s) => ({
                      ...s,
                      energy: {
                        ...officialEnergyOf(s),
                        occupancyControlType,
                      },
                    }));
                  }}
                  data-energy-occupancy-control-type=""
                >
                  {OFFICIAL_OCCUPANCY_CONTROL_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {tx(officialOccupancyControlTypeLabel(type))}
                    </option>
                  ))}
                </select>
                <label className="label" htmlFor="officialAbsenceFactor">
                  {tx("Absence factor FA (optional) / 缺席係數 FA（可選）")}
                </label>
                <OfficialEnergyOptionalFactorInput
                  readOnly={readOnly}
                  id="officialAbsenceFactor"
                  className="input"
                  step={0.01}
                  min={0}
                  max={1}
                  inputMode="decimal"
                  placeholder={tx("Not set / 未設定")}
                  value={officialAbsenceFactor(energySettings)}
                  parse={(raw) => parseOfficialAbsenceFactorInput(raw)}
                  onCommit={(absenceFactor) => {
                    patchScene((s) => ({
                      ...s,
                      energy: officialEnergyWithAbsenceFactor(
                        officialEnergyOf(s),
                        absenceFactor
                      ),
                    }));
                  }}
                  data-energy-absence-factor=""
                />
                <p className="text-[10px] text-[var(--muted)]" data-energy-fo-effective="">
                  {(() => {
                    const occ = officialResolveOccupancyFactor(energySettings);
                    const eff = occ.effectiveOccupancyFactor.toFixed(2);
                    const user = occ.userOccupancyFactor.toFixed(2);
                    if (occ.absenceFactor != null) {
                      const fa = occ.absenceFactor.toFixed(2);
                      const foc = officialOccupancyControlFactor(occ.occupancyControlType).toFixed(2);
                      // Build each language separately so the nested control label cannot break the bilingual split.
                      const controlLabel = officialOccupancyControlTypeLabel(occ.occupancyControlType);
                      const controlEn = localizeBilingualText("en", controlLabel);
                      const controlZh = localizeBilingualText("zh", controlLabel);
                      return lang === "zh"
                        ? `有效 Fo ${eff} 由缺席係數 FA ${fa} 推導（${controlZh}，FOC ${foc}；簡化 EN 15193-1 附錄 E 曲線）。使用者 Fo ${user} 會保留，但設定 FA 期間不會使用。清空 FA 即回復原本行為。`
                        : `Effective Fo ${eff} from absence factor FA ${fa} (${controlEn}, FOC ${foc}; simplified EN 15193-1 Annex E curve). User-set Fo ${user} is kept but not used while FA is set. Clear FA to return to the previous behaviour.`;
                    }
                    if (!occ.automatic) {
                      return tx(
                        `Effective Fo ${eff} = user-set Fo (manual on/off, default). Automatic presence detection: FOC 0.95 auto on / dimmed or off, FOC 0.90 auto on / auto off. / 有效 Fo ${eff}＝使用者 Fo（手動開關，預設）。自動在室偵測：自動開啟／調暗或關閉 FOC 0.95，自動開啟／自動關閉 FOC 0.90。`
                      );
                    }
                    const foc = officialOccupancyControlFactor(occ.occupancyControlType).toFixed(2);
                    if (occ.impliedAbsenceFactor == null) {
                      return tx(
                        `Effective Fo ${eff} (FOC ${foc}): user-set Fo is 1.0, so no absence is indicated and Fo stays 1.0. Set Fo below 1 to represent absence. / 有效 Fo ${eff}（FOC ${foc}）：使用者 Fo 為 1.0，未表示有缺席，因此 Fo 維持 1.0。如要表示缺席，請把 Fo 設為小於 1。`
                      );
                    }
                    return tx(
                      `Effective Fo ${eff} (FOC ${foc}), from user-set Fo ${user} read as the manual on/off Fo (simplified EN 15193-style, not a full standard table). / 有效 Fo ${eff}（FOC ${foc}），由使用者 Fo ${user} 視為手動開關 Fo 推導（簡化 EN 15193 方式，不是完整標準表）。`
                    );
                  })()}
                </p>
                {activeRoom && (
                  <div className="space-y-1" data-energy-room-absence-factor-group="">
                    <label className="label" htmlFor="officialRoomAbsenceFactor">
                      {tx("Room absence factor FA / 房間缺席係數 FA")} · {activeRoom.name}
                    </label>
                    <OfficialEnergyOptionalFactorInput
                      readOnly={readOnly}
                      id="officialRoomAbsenceFactor"
                      className="input"
                      step={0.01}
                      min={0}
                      max={1}
                      inputMode="decimal"
                      placeholder={tx("Use project / 使用專案")}
                      value={officialRoomAbsenceFactor(activeRoom)}
                      parse={(raw) => parseOfficialAbsenceFactorInput(raw)}
                      onCommit={(absenceFactor) => {
                        const roomId = activeRoom.id;
                        patchScene((sc) => ({
                          ...sc,
                          rooms: sc.rooms.map((r) =>
                            r.id === roomId ? officialRoomWithAbsenceFactor(r, absenceFactor) : r
                          ),
                        }));
                      }}
                      data-energy-room-absence-factor=""
                    />
                    <p className="text-[10px] text-[var(--muted)]" data-energy-room-fo-effective="">
                      {(() => {
                        const occ = officialResolveOccupancyFactorForRoom(energySettings, activeRoom);
                        const eff = occ.effectiveOccupancyFactor.toFixed(2);
                        // Localize the control label per language: a nested tx() would put
                        // Chinese into the English half and stop the bilingual split.
                        const controlLabel = officialOccupancyControlTypeLabel(occ.occupancyControlType);
                        const controlEn = localizeBilingualText("en", controlLabel);
                        const controlZh = localizeBilingualText("zh", controlLabel);
                        if (occ.absenceFactorSource === "room" && occ.absenceFactor != null) {
                          return lang === "zh"
                            ? `本房間有效 Fo ${eff}，由房間缺席係數 FA ${occ.absenceFactor.toFixed(2)} 推導（${controlZh}）。清空此欄即使用專案設定。`
                            : `Effective Fo ${eff} for this room from room absence factor FA ${occ.absenceFactor.toFixed(2)} (${controlEn}). Clear the field to use the project setting.`;
                        }
                        if (occ.absenceFactorSource === "project" && occ.absenceFactor != null) {
                          return lang === "zh"
                            ? `本房間使用專案缺席係數 FA ${occ.absenceFactor.toFixed(2)}（有效 Fo ${eff}，${controlZh}）。輸入房間 FA 可只覆寫本房間。`
                            : `This room uses the project absence factor FA ${occ.absenceFactor.toFixed(2)} (effective Fo ${eff}, ${controlEn}). Enter a room FA to override it for this room only.`;
                        }
                        return lang === "zh"
                          ? `本房間使用專案在室設定（有效 Fo ${eff}，${controlZh}）。輸入房間 FA 可只覆寫本房間。`
                          : `This room uses the project occupancy setting (effective Fo ${eff}, ${controlEn}). Enter a room FA to override it for this room only.`;
                      })()}
                    </p>
                  </div>
                )}
                {activeRoom && (
                  <div className="space-y-1" data-energy-room-occupancy-control-type-group="">
                    <label className="label" htmlFor="officialRoomOccupancyControlType">
                      {tx("Room occupancy control type / 房間在室控制類型")} · {activeRoom.name}
                    </label>
                    <select
                      id="officialRoomOccupancyControlType"
                      className="select"
                      disabled={readOnly}
                      value={officialRoomOccupancyControlType(activeRoom) ?? ""}
                      onChange={(e) => {
                        const roomId = activeRoom.id;
                        const raw = e.target.value;
                        const occupancyControlType =
                          raw === "" ? null : parseOfficialOccupancyControlType(raw);
                        patchScene((sc) => ({
                          ...sc,
                          rooms: sc.rooms.map((r) =>
                            r.id === roomId
                              ? officialRoomWithOccupancyControlType(r, occupancyControlType)
                              : r
                          ),
                        }));
                      }}
                      data-energy-room-occupancy-control-type=""
                    >
                      <option value="">{tx("Use project / 使用專案")}</option>
                      {OFFICIAL_OCCUPANCY_CONTROL_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {tx(officialOccupancyControlTypeLabel(type))}
                        </option>
                      ))}
                    </select>
                    <p className="text-[10px] text-[var(--muted)]" data-energy-room-occupancy-control-type-status="">
                      {(() => {
                        const choice = officialOccupancyControlTypeForRoom(energySettings, activeRoom);
                        const occ = officialResolveOccupancyFactorForRoom(energySettings, activeRoom);
                        const labelFor = (l: "en" | "zh") =>
                          localizeBilingualText(l, officialOccupancyControlTypeLabel(choice.occupancyControlType));
                        const foc = officialOccupancyControlFactor(choice.occupancyControlType).toFixed(2);
                        const eff = occ.effectiveOccupancyFactor.toFixed(2);
                        const sourceFor = (l: "en" | "zh") =>
                          localizeBilingualText(
                            l,
                            choice.source === "room"
                              ? "room occupancy control type / 房間在室控制類型"
                              : "project occupancy control type / 專案在室控制類型"
                          );
                        const faSourceFor = (l: "en" | "zh") =>
                          localizeBilingualText(
                            l,
                            occ.absenceFactorSource === "room"
                              ? "room absence factor FA / 房間缺席係數 FA"
                              : occ.absenceFactorSource === "project"
                                ? "project absence factor FA / 專案缺席係數 FA"
                                : "user-set Fo / 使用者 Fo"
                          );
                        const fa =
                          occ.absenceFactor != null ? ` ${occ.absenceFactor.toFixed(2)}` : "";
                        // Build each language separately so nested labels cannot break the bilingual split.
                        return lang === "zh"
                          ? `${labelFor("zh")} · FOC ${foc}（${sourceFor("zh")}）。本房間有效 Fo ${eff}（${faSourceFor("zh")}${fa}）。選擇「使用專案」即使用專案在室控制類型。`
                          : `${labelFor("en")} · FOC ${foc} (${sourceFor("en")}). Effective Fo ${eff} for this room (${faSourceFor("en")}${fa}). Choose "Use project" to use the project occupancy control type.`;
                      })()}
                    </p>
                  </div>
                )}
                {activeRoom && (
                  <div className="space-y-1" data-energy-room-annual-hours-group="">
                    <label className="label" htmlFor="officialRoomAnnualOperatingHours">
                      {tx("Room annual operating hours / 房間年運行時數")} · {activeRoom.name}
                    </label>
                    <OfficialEnergyOptionalFactorInput
                      readOnly={readOnly}
                      id="officialRoomAnnualOperatingHours"
                      className="input"
                      step={1}
                      min={0}
                      max={8760}
                      inputMode="numeric"
                      placeholder={tx("Use project / 使用專案")}
                      value={officialRoomAnnualOperatingHours(activeRoom)}
                      parse={(raw) => parseOfficialRoomAnnualOperatingHoursInput(raw)}
                      onCommit={(annualOperatingHours) => {
                        const roomId = activeRoom.id;
                        patchScene((sc) => ({
                          ...sc,
                          rooms: sc.rooms.map((r) =>
                            r.id === roomId
                              ? officialRoomWithAnnualOperatingHours(r, annualOperatingHours)
                              : r
                          ),
                        }));
                      }}
                      data-energy-room-annual-hours=""
                    />
                    <p className="text-[10px] text-[var(--muted)]" data-energy-room-hours-effective="">
                      {(() => {
                        const projectHours = formatOfficialOperatingHours(
                          energySettings.annualOperatingHours ?? DEFAULT_ANNUAL_OPERATING_HOURS
                        );
                        const roomHours = officialRoomAnnualOperatingHours(activeRoom);
                        const roomSettings = officialEnergySettingsForRoomHours(
                          energySettings,
                          activeRoom
                        );
                        const split = officialOperatingHoursSplit(roomSettings);
                        // Same source words as the day/night split caption: "room split" when the
                        // room stores its own tD / tN, otherwise "project daytime share".
                        const ownSplit = officialRoomHasHoursSplitOverride(activeRoom);
                        const splitSourceFor = (l: "en" | "zh") =>
                          localizeBilingualText(
                            l,
                            ownSplit ? "room split / 房間分配" : "project daytime share / 專案日間比例"
                          );
                        const splitBody = `tD ${formatOfficialOperatingHours(
                          split.daytimeOperatingHours
                        )} h/a · tN ${formatOfficialOperatingHours(
                          split.nighttimeOperatingHours
                        )} h/a`;
                        const splitBodyZh = `tD ${formatOfficialOperatingHours(
                          split.daytimeOperatingHours
                        )} 小時／年 · tN ${formatOfficialOperatingHours(
                          split.nighttimeOperatingHours
                        )} 小時／年`;
                        // Build each language separately so the nested source label cannot break the bilingual split.
                        if (roomHours != null) {
                          const h = formatOfficialOperatingHours(roomHours);
                          return lang === "zh"
                            ? `本房間使用房間年運行時數 ${h} 小時／年${
                                split.inUse ? ` · ${splitBodyZh}（${splitSourceFor("zh")}）` : ""
                              }（專案年運行時數 ${projectHours} 小時／年）。清空此欄即使用專案時數。`
                            : `This room uses room annual operating hours ${h} h/a${
                                split.inUse ? ` · ${splitBody} (${splitSourceFor("en")})` : ""
                              } (project annual operating hours ${projectHours} h/a). Clear the field to use the project hours.`;
                        }
                        return lang === "zh"
                          ? `本房間使用專案年運行時數 ${projectHours} 小時／年。輸入房間年運行時數可只覆寫本房間。`
                          : `This room uses the project annual operating hours ${projectHours} h/a. Enter room annual operating hours to override them for this room only.`;
                      })()}
                    </p>
                  </div>
                )}
                {activeRoom && (
                  <div className="space-y-1" data-energy-room-hours-split-group="">
                    <label className="label" htmlFor="officialRoomDaytimeOperatingHours">
                      {tx("Room daytime operating hours tD (h/a) / 房間日間運行時數 tD（小時／年）")} · {activeRoom.name}
                    </label>
                    <OfficialEnergyOptionalFactorInput
                      readOnly={readOnly}
                      id="officialRoomDaytimeOperatingHours"
                      className="input"
                      step={1}
                      min={0}
                      max={8760}
                      inputMode="numeric"
                      placeholder={tx("Use project share / 使用專案比例")}
                      value={
                        officialRoomHasHoursSplitOverride(activeRoom)
                          ? officialRoomEffectiveHoursSplit(energySettings, activeRoom)?.daytimeOperatingHours ?? null
                          : null
                      }
                      parse={(raw) => parseOfficialRoomSplitHoursInput(raw)}
                      onCommit={(daytimeOperatingHours) => {
                        const roomId = activeRoom.id;
                        patchScene((sc) => ({
                          ...sc,
                          rooms: sc.rooms.map((r) =>
                            r.id === roomId
                              ? officialRoomWithDaytimeOperatingHours(r, officialEnergyOf(sc), daytimeOperatingHours)
                              : r
                          ),
                        }));
                      }}
                      data-energy-room-daytime-hours=""
                    />
                    <label className="label" htmlFor="officialRoomNighttimeOperatingHours">
                      {tx("Room nighttime operating hours tN (h/a) / 房間夜間運行時數 tN（小時／年）")} · {activeRoom.name}
                    </label>
                    <OfficialEnergyOptionalFactorInput
                      readOnly={readOnly}
                      id="officialRoomNighttimeOperatingHours"
                      className="input"
                      step={1}
                      min={0}
                      max={8760}
                      inputMode="numeric"
                      placeholder={tx("Use project share / 使用專案比例")}
                      value={
                        officialRoomHasHoursSplitOverride(activeRoom)
                          ? officialRoomEffectiveHoursSplit(energySettings, activeRoom)?.nighttimeOperatingHours ?? null
                          : null
                      }
                      parse={(raw) => parseOfficialRoomSplitHoursInput(raw)}
                      onCommit={(nighttimeOperatingHours) => {
                        const roomId = activeRoom.id;
                        patchScene((sc) => ({
                          ...sc,
                          rooms: sc.rooms.map((r) =>
                            r.id === roomId
                              ? officialRoomWithNighttimeOperatingHours(r, officialEnergyOf(sc), nighttimeOperatingHours)
                              : r
                          ),
                        }));
                      }}
                      data-energy-room-nighttime-hours=""
                    />
                    <p className="text-[10px] text-[var(--muted)]" data-energy-room-hours-split-effective="">
                      {(() => {
                        const annual = formatOfficialOperatingHours(
                          officialRoomEffectiveAnnualOperatingHours(energySettings, activeRoom)
                        );
                        const applied = officialRoomAppliedHoursSplit(energySettings, activeRoom);
                        const own = officialRoomHasHoursSplitOverride(activeRoom);
                        if (!applied) {
                          return tx(
                            own
                              ? `This room stores its own tD / tN, but the day/night split is not in use, so it does not change this room's energy. The room split applies only when the project uses the day/night split (automatic daylight-linked dimming on, or a stored project split). Clear either field to use the project share. / 本房間已儲存自己的 tD／tN，但日間／夜間分配未使用，因此不會改變本房間能耗。房間分配只在專案使用日間／夜間分配時（開啟自動日光聯動調光，或已儲存專案分配）才生效。清空任一欄即使用專案比例。`
                              : `Leave blank to use the project daytime share. The room split applies only when the project uses the day/night split. / 留空即使用專案日間比例。房間分配只在專案使用日間／夜間分配時才生效。`
                          );
                        }
                        const tD = formatOfficialOperatingHours(applied.daytimeOperatingHours);
                        const tN = formatOfficialOperatingHours(applied.nighttimeOperatingHours);
                        const srcFor = (l: "en" | "zh") =>
                          localizeBilingualText(
                            l,
                            own ? "room split / 房間分配" : "project daytime share / 專案日間比例"
                          );
                        // Build each language separately so the nested source label cannot break the bilingual split.
                        return lang === "zh"
                          ? `本房間使用 tD ${tD} 小時／年 · tN ${tN} 小時／年（${srcFor("zh")}）；tD＋tN＝${annual} 小時／年。修改 tD 或 tN 時另一項會相應調整。清空任一欄即使用專案比例。`
                          : `This room uses tD ${tD} h/a · tN ${tN} h/a (${srcFor("en")}); tD + tN = ${annual} h/a. Changing tD or tN updates the other. Clear either field to use the project share.`;
                      })()}
                    </p>
                  </div>
                )}
                {activeRoom && (
                  <div className="space-y-1" data-energy-room-daylight-control-type-group="">
                    <label className="label" htmlFor="officialRoomDaylightControlType">
                      {tx("Room daylight control type / 房間日光控制類型")} · {activeRoom.name}
                    </label>
                    <select
                      id="officialRoomDaylightControlType"
                      className="select"
                      disabled={readOnly}
                      value={officialRoomDaylightControlType(activeRoom) ?? ""}
                      onChange={(e) => {
                        const roomId = activeRoom.id;
                        const raw = e.target.value;
                        const daylightControlType =
                          raw === "" ? null : parseOfficialDaylightControlType(raw);
                        patchScene((sc) => ({
                          ...sc,
                          rooms: sc.rooms.map((r) =>
                            r.id === roomId
                              ? officialRoomWithDaylightControlType(r, daylightControlType)
                              : r
                          ),
                        }));
                      }}
                      data-energy-room-daylight-control-type=""
                    >
                      <option value="">{tx("Use project / 使用專案")}</option>
                      {OFFICIAL_DAYLIGHT_CONTROL_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {tx(officialDaylightControlTypeLabel(type))}
                        </option>
                      ))}
                    </select>
                    <p className="text-[10px] text-[var(--muted)]" data-energy-room-daylight-control-type-status="">
                      {(() => {
                        const choice = officialDaylightControlTypeForRoom(energySettings, activeRoom);
                        const label = tx(officialDaylightControlTypeLabel(choice.daylightControlType));
                        const fdc = officialDaylightControlFactor(choice.daylightControlType).toFixed(2);
                        const source =
                          choice.source === "room"
                            ? tx("room daylight control type / 房間日光控制類型")
                            : tx("project daylight control type / 專案日光控制類型");
                        const effect = energySettings.automaticDaylightDimming
                          ? tx(
                              "Used for this room's derived Fd while automatic daylight-linked dimming is on: Fd = 1 − FDS × FDC. / 自動日光聯動調光開啟時，用於本房間推導的 Fd：Fd＝1 − FDS × FDC。"
                            )
                          : tx(
                              "Automatic daylight-linked dimming is off, so the room daylight control type does not change annual energy or LENI. / 自動日光聯動調光已關閉，房間日光控制類型不會改變年能耗或 LENI。"
                            );
                        return `${label} · FDC ${fdc} (${source}). ${effect}`;
                      })()}
                    </p>
                  </div>
                )}
                <label className="label" htmlFor="officialConstantIlluminanceFactor">
                  {tx("Constant illuminance factor Fc / 恆照度係數 Fc")}
                </label>
                <OfficialEnergyClampInput
                  readOnly={readOnly}
                  id="officialConstantIlluminanceFactor"
                  className="input"
                  step={0.01}
                  min={0}
                  max={1}
                  inputMode="decimal"
                  value={
                    energySettings.constantIlluminanceFactor ?? DEFAULT_CONSTANT_ILLUMINANCE_FACTOR
                  }
                  parse={(raw) =>
                    parseOfficialEnergyFactorInput(
                      raw,
                      DEFAULT_CONSTANT_ILLUMINANCE_FACTOR
                    )
                  }
                  onCommit={(constantIlluminanceFactor) => {
                    patchScene((s) => ({
                      ...s,
                      energy: {
                        ...officialEnergyOf(s),
                        constantIlluminanceFactor,
                      },
                    }));
                  }}
                  data-energy-constant-illuminance-factor=""
                />
                <label className="label" htmlFor="officialConstantIlluminanceControl">
                  {tx("Constant illuminance control / 恆照度控制")}
                </label>
                <select
                  id="officialConstantIlluminanceControl"
                  className="select"
                  disabled={readOnly}
                  value={parseOfficialConstantIlluminanceControl(
                    energySettings.constantIlluminanceControl
                  )}
                  onChange={(e) => {
                    const constantIlluminanceControl = parseOfficialConstantIlluminanceControl(
                      e.target.value
                    );
                    patchScene((s) => ({
                      ...s,
                      energy: {
                        ...officialEnergyOf(s),
                        constantIlluminanceControl,
                      },
                    }));
                  }}
                  data-energy-constant-illuminance-control=""
                >
                  {OFFICIAL_CONSTANT_ILLUMINANCE_CONTROLS.map((control) => (
                    <option key={control} value={control}>
                      {tx(officialConstantIlluminanceControlLabel(control))}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-[var(--muted)]" data-energy-fc-effective="">
                  {(() => {
                    const userFc = (
                      energySettings.constantIlluminanceFactor ?? DEFAULT_CONSTANT_ILLUMINANCE_FACTOR
                    ).toFixed(2);
                    if (
                      activeRoom &&
                      officialRoomConstantIlluminanceControl(activeRoom) != null
                    ) {
                      return tx(
                        `${activeRoom.name}: the project text below does not apply; see "Room constant illuminance control" for this room's choice and effective Fc. / ${activeRoom.name}：以下專案說明不適用；本房間的選擇與有效 Fc 請見「房間恆照度控制」。`
                      );
                    }
                    if (
                      !activeRoom &&
                      officialRoomsHaveConstantIlluminanceControlOverride(scene.rooms)
                    ) {
                      const all = officialEffectiveConstantIlluminanceFactorForRooms(
                        scene.rooms,
                        results,
                        energySettings
                      );
                      return tx(
                        `Some rooms set their own constant illuminance control. Effective Fc ${all.effectiveConstantIlluminanceFactor.toFixed(2)} (power-weighted across calculated rooms, using each room's choice). User-set Fc ${userFc} is kept in the settings. / 部分房間自行設定了恆照度控制。有效 Fc ${all.effectiveConstantIlluminanceFactor.toFixed(2)}（已計算房間按功率加權，按各房間的選擇）。設定中保留使用者 Fc ${userFc}。`
                      );
                    }
                    if (!officialConstantIlluminanceControlOn(energySettings)) {
                      return tx(
                        `Effective Fc ${userFc} = user-set Fc (constant illuminance control none / off, default). Turn on constant illuminance control to derive Fc = (1 + MF) / 2 from each room's maintenance factor. / 有效 Fc ${userFc}＝使用者 Fc（恆照度控制：無／關閉，預設）。開啟恆照度控制後，會按各房維護係數以 Fc＝（1＋MF）÷2 推導。`
                      );
                    }
                    if (activeRoom) {
                      const r = officialResolveConstantIlluminanceForRoom(energySettings, activeRoom);
                      const eff = r.effectiveConstantIlluminanceFactor.toFixed(2);
                      if (r.source === "user-fallback-no-mf") {
                        return tx(
                          `${activeRoom.name}: no usable maintenance factor — user-set Fc ${userFc} kept. / ${activeRoom.name}：沒有可用的維護係數 — 沿用使用者 Fc ${userFc}。`
                        );
                      }
                      return tx(
                        `${activeRoom.name}: effective Fc ${eff} = (1 + MF ${(r.maintenanceFactor ?? 0).toFixed(2)}) / 2 (simplified, not a full EN 15193 model). User-set Fc ${userFc} is kept in the settings. / ${activeRoom.name}：有效 Fc ${eff}＝（1＋MF ${(r.maintenanceFactor ?? 0).toFixed(2)}）÷2（簡化，不是完整 EN 15193 模型）。設定中保留使用者 Fc ${userFc}。`
                      );
                    }
                    const all = officialEffectiveConstantIlluminanceFactorForRooms(
                      scene.rooms,
                      results,
                      energySettings
                    );
                    const eff = all.effectiveConstantIlluminanceFactor.toFixed(2);
                    const fb =
                      all.fallbackRooms > 0
                        ? tx(
                            ` ${all.fallbackRooms} room(s) without a usable maintenance factor keep the user-set Fc. / ${all.fallbackRooms} 個房間沒有可用的維護係數，沿用使用者 Fc。`
                          )
                        : "";
                    return tx(
                      `Effective Fc ${eff} (power-weighted across calculated rooms; simplified Fc = (1 + MF) / 2 per room, not a full EN 15193 model). User-set Fc ${userFc} is kept in the settings. / 有效 Fc ${eff}（已計算房間按功率加權；每房簡化 Fc＝（1＋MF）÷2，不是完整 EN 15193 模型）。設定中保留使用者 Fc ${userFc}。`
                    ) + fb;
                  })()}
                </p>
                {activeRoom && (
                  <div className="space-y-1" data-energy-room-constant-illuminance-control-group="">
                    <label className="label" htmlFor="officialRoomConstantIlluminanceControl">
                      {tx("Room constant illuminance control / 房間恆照度控制")} · {activeRoom.name}
                    </label>
                    <select
                      id="officialRoomConstantIlluminanceControl"
                      className="select"
                      disabled={readOnly}
                      value={officialRoomConstantIlluminanceControl(activeRoom) ?? ""}
                      onChange={(e) => {
                        const roomId = activeRoom.id;
                        const raw = e.target.value;
                        const constantIlluminanceControl =
                          raw === "" ? null : parseOfficialConstantIlluminanceControl(raw);
                        patchScene((sc) => ({
                          ...sc,
                          rooms: sc.rooms.map((r) =>
                            r.id === roomId
                              ? officialRoomWithConstantIlluminanceControl(r, constantIlluminanceControl)
                              : r
                          ),
                        }));
                      }}
                      data-energy-room-constant-illuminance-control=""
                    >
                      <option value="">{tx("Use project / 使用專案")}</option>
                      {OFFICIAL_CONSTANT_ILLUMINANCE_CONTROLS.map((control) => (
                        <option key={control} value={control}>
                          {tx(officialConstantIlluminanceControlLabel(control))}
                        </option>
                      ))}
                    </select>
                    <p className="text-[10px] text-[var(--muted)]" data-energy-room-constant-illuminance-control-status="">
                      {(() => {
                        const choice = officialConstantIlluminanceControlForRoom(energySettings, activeRoom);
                        const r = officialResolveConstantIlluminanceForRoom(energySettings, activeRoom);
                        const label = tx(officialConstantIlluminanceControlLabel(choice.constantIlluminanceControl));
                        const source =
                          choice.source === "room"
                            ? tx("room constant illuminance control / 房間恆照度控制")
                            : tx("project constant illuminance control / 專案恆照度控制");
                        const userFc = r.userConstantIlluminanceFactor.toFixed(2);
                        const eff = r.effectiveConstantIlluminanceFactor.toFixed(2);
                        const fcText =
                          r.source === "constant-illuminance"
                            ? tx(
                                `Effective Fc ${eff} = (1 + MF ${(r.maintenanceFactor ?? 0).toFixed(2)}) / 2 for this room (simplified). User-set Fc ${userFc} is kept. / 本房間有效 Fc ${eff}＝（1＋MF ${(r.maintenanceFactor ?? 0).toFixed(2)}）÷2（簡化）。使用者 Fc ${userFc} 會保留。`
                              )
                            : r.source === "user-fallback-no-mf"
                              ? tx(
                                  `No usable maintenance factor — user-set Fc ${userFc} kept for this room. / 沒有可用的維護係數 — 本房間沿用使用者 Fc ${userFc}。`
                                )
                              : tx(
                                  `Effective Fc ${eff} = user-set Fc for this room. / 本房間有效 Fc ${eff}＝使用者 Fc。`
                                );
                        return `${label} (${source}). ${fcText} ${tx(
                          'Choose "Use project" to use the project constant illuminance control. / 選擇「使用專案」即使用專案恆照度控制。'
                        )}`;
                      })()}
                    </p>
                  </div>
                )}
                <label className="flex items-center gap-2 text-xs" htmlFor="officialAutomaticDaylightDimming">
                  <input
                    id="officialAutomaticDaylightDimming"
                    type="checkbox"
                    className="accent-[var(--accent)]"
                    disabled={readOnly}
                    checked={
                      energySettings.automaticDaylightDimming ?? DEFAULT_AUTOMATIC_DAYLIGHT_DIMMING
                    }
                    onChange={(e) => {
                      const automaticDaylightDimming = e.target.checked;
                      patchScene((s) => ({
                        ...s,
                        energy: {
                          ...officialEnergyOf(s),
                          automaticDaylightDimming,
                        },
                      }));
                    }}
                    data-energy-automatic-daylight-dimming=""
                  />
                  <span>
                    {tx(
                      "Automatic daylight-linked dimming / 自動日光聯動調光"
                    )}
                  </span>
                </label>
                <label className="label" htmlFor="officialDaylightControlType">
                  {tx("Daylight control type / 日光控制類型")}
                </label>
                <select
                  id="officialDaylightControlType"
                  className="select"
                  disabled={readOnly}
                  value={parseOfficialDaylightControlType(energySettings.daylightControlType)}
                  onChange={(e) => {
                    const daylightControlType = parseOfficialDaylightControlType(e.target.value);
                    patchScene((s) => ({
                      ...s,
                      energy: {
                        ...officialEnergyOf(s),
                        daylightControlType,
                      },
                    }));
                  }}
                  data-energy-daylight-control-type=""
                >
                  {OFFICIAL_DAYLIGHT_CONTROL_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {tx(officialDaylightControlTypeLabel(type))}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-[var(--muted)]" data-energy-daylight-control-type-status="">
                  {tx(
                    `FDC ${officialDaylightControlFactor(energySettings.daylightControlType).toFixed(2)} (continuous dimming 0.9, automatic on/off 0.6, no daylight control 0). / FDC ${officialDaylightControlFactor(energySettings.daylightControlType).toFixed(2)}（連續調光 0.9、自動開關 0.6、無日光控制 0）。`
                  )}{" "}
                  {energySettings.automaticDaylightDimming
                    ? tx(
                        "Used by automatic daylight-linked dimming: Fd = 1 − FDS × FDC. / 供自動日光聯動調光使用：Fd＝1 − FDS × FDC。"
                      )
                    : tx(
                        "Automatic daylight-linked dimming is off, so the control type does not change annual energy or LENI. / 自動日光聯動調光已關閉，控制類型不會改變年能耗或 LENI。"
                      )}
                </p>
                <label className="label" htmlFor="officialDaylightDependencyFactor">
                  {tx(
                    energySettings.automaticDaylightDimming
                      ? "User-set Fd (fallback) / 使用者 Fd（後備）"
                      : "Daylight dependency factor Fd / 日光依存係數 Fd"
                  )}
                </label>
                <OfficialEnergyClampInput
                  readOnly={readOnly}
                  id="officialDaylightDependencyFactor"
                  className="input"
                  step={0.01}
                  min={0}
                  max={1}
                  inputMode="decimal"
                  value={
                    energySettings.daylightDependencyFactor ?? DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR
                  }
                  parse={(raw) =>
                    parseOfficialEnergyFactorInput(
                      raw,
                      DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR
                    )
                  }
                  onCommit={(daylightDependencyFactor) => {
                    patchScene((s) => ({
                      ...s,
                      energy: {
                        ...officialEnergyOf(s),
                        daylightDependencyFactor,
                      },
                    }));
                  }}
                  data-energy-daylight-dependency-factor=""
                />
                <p className="text-[10px] text-[var(--muted)]" data-energy-fd-effective="">
                  {tx("Effective Fd / 有效 Fd")}
                  {": "}
                  {formatOfficialDaylightDependencyFactor(stripDaylightDependencyFactor)}
                  {(() => {
                    if (stripFdResolution.source === "automatic-daylight") {
                      return tx(" (from daylight) / （由日光推導）");
                    }
                    const roomSrc =
                      activeRoom != null
                        ? officialDaylightDependencyFactorSourceForRoom(
                            energySettings,
                            activeRoom,
                            stripFdResolution.source
                          )
                        : null;
                    if (stripFdResolution.source === "user-fallback-no-daylight") {
                      return roomSrc === "room-fallback-no-daylight"
                        ? tx(" (no daylight — room Fd) / （未有日光 — 用房間 Fd）")
                        : tx(" (no daylight — user Fd) / （未有日光 — 用使用者 Fd）");
                    }
                    return roomSrc === "room"
                      ? tx(" (room Fd) / （房間 Fd）")
                      : tx(" (user-set) / （使用者設定）");
                  })()}
                  {stripFdResolution.source === "automatic-daylight" && stripFdResolution.daylightBasis
                    ? `${tx(" · Basis: / · 依據：")}${tx(officialDaylightDependencyBasisLabel(stripFdResolution.daylightBasis))}`
                    : ""}
                  {energySettings.automaticDaylightDimming
                    ? tx(
                        lang === "zh"
                          ? ` · 控制：${officialDaylightControlTypeLabelZh(energySettings.daylightControlType)} · FDC ${officialDaylightControlFactor(energySettings.daylightControlType).toFixed(2)}`
                          : ` · Control: ${officialDaylightControlTypeLabelEn(energySettings.daylightControlType)} · FDC ${officialDaylightControlFactor(energySettings.daylightControlType).toFixed(2)}`
                      )
                    : ""}
                </p>
                {activeRoom && (
                  <div className="space-y-1" data-energy-room-daylight-dependency-factor-group="">
                    <label className="label" htmlFor="officialRoomDaylightDependencyFactor">
                      {tx("Room daylight dependency factor Fd / 房間日光依存係數 Fd")} · {activeRoom.name}
                    </label>
                    <OfficialEnergyOptionalFactorInput
                      readOnly={readOnly}
                      id="officialRoomDaylightDependencyFactor"
                      className="input"
                      step={0.01}
                      min={0}
                      max={1}
                      inputMode="decimal"
                      placeholder={tx("Use project / 使用專案")}
                      value={officialRoomDaylightDependencyFactor(activeRoom)}
                      parse={(raw) => parseOfficialRoomDaylightDependencyFactorInput(raw)}
                      onCommit={(daylightDependencyFactor) => {
                        const roomId = activeRoom.id;
                        patchScene((sc) => ({
                          ...sc,
                          rooms: sc.rooms.map((r) =>
                            r.id === roomId
                              ? officialRoomWithDaylightDependencyFactor(r, daylightDependencyFactor)
                              : r
                          ),
                        }));
                      }}
                      data-energy-room-daylight-dependency-factor=""
                    />
                    <p className="text-[10px] text-[var(--muted)]" data-energy-room-fd-effective="">
                      {(() => {
                        const resolved = officialResolveDaylightDependencyForRoom(
                          energySettings,
                          activeRoom,
                          activeDaylightResults,
                          scene.ui.lightingStandard
                        );
                        const src = officialDaylightDependencyFactorSourceForRoom(
                          energySettings,
                          activeRoom,
                          resolved.source
                        );
                        const eff = formatOfficialDaylightDependencyFactor(resolved.daylightDependencyFactor);
                        const projectFd = formatOfficialDaylightDependencyFactor(
                          energySettings.daylightDependencyFactor ?? DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR
                        );
                        const roomFdRaw = officialRoomDaylightDependencyFactor(activeRoom);
                        const roomFd = roomFdRaw != null ? formatOfficialDaylightDependencyFactor(roomFdRaw) : "";
                        const clearFor = (l: "en" | "zh") =>
                          localizeBilingualText(l, "Clear the field to use the project Fd. / 清空此欄即使用專案 Fd。");
                        if (src === "derived") {
                          // Build each language separately so the nested clear sentence cannot break the bilingual split.
                          return roomFdRaw != null
                            ? lang === "zh"
                              ? `本房間有效 Fd ${eff} 由日光推導。房間 Fd ${roomFd} 不會覆寫由日光推導的 Fd，因此本房間有已計算日光期間不會使用。${clearFor("zh")}`
                              : `Effective Fd ${eff} for this room is derived from daylight. Room Fd ${roomFd} does not override the Fd derived from daylight, so it is not used while this room has calculated daylight. ${clearFor("en")}`
                            : lang === "zh"
                              ? `本房間有效 Fd ${eff} 由日光推導。房間 Fd 不會覆寫由日光推導的 Fd。`
                              : `Effective Fd ${eff} for this room is derived from daylight. A room Fd would not override the Fd derived from daylight.`;
                        }
                        if (src === "room-fallback-no-daylight") {
                          return lang === "zh"
                            ? `本房間未有計算日光 — 有效 Fd ${eff}＝房間 Fd（專案 Fd ${projectFd} 後備不適用於本房間）。${clearFor("zh")}`
                            : `No daylight calculated for this room — effective Fd ${eff} = room Fd (project Fd ${projectFd} fallback does not apply to this room). ${clearFor("en")}`;
                        }
                        if (src === "project-fallback-no-daylight") {
                          return tx(
                            `No daylight calculated for this room — effective Fd ${eff} = project Fd fallback. Enter a room Fd to use it as this room's fallback. / 本房間未有計算日光 — 有效 Fd ${eff}＝專案 Fd 後備。輸入房間 Fd 可作為本房間的後備。`
                          );
                        }
                        if (src === "room") {
                          return lang === "zh"
                            ? `本房間有效 Fd ${eff}＝房間 Fd（專案 Fd ${projectFd} 不適用於本房間）。${clearFor("zh")}`
                            : `Effective Fd ${eff} for this room = room Fd (project Fd ${projectFd} does not apply to this room). ${clearFor("en")}`;
                        }
                        return tx(
                          `This room uses the project Fd ${projectFd}. Enter a room Fd to override it for this room only. / 本房間使用專案 Fd ${projectFd}。輸入房間 Fd 可只覆寫本房間。`
                        );
                      })()}
                    </p>
                  </div>
                )}
                <p className="text-xs font-semibold pt-1">{tx("Parasitic / standby energy / 寄生／待機能耗")}</p>
                <label className="label" htmlFor="officialControlStandbyPowerDensity">
                  {tx("Control standby power Pci (W/m²) / 控制待機功率 Pci（W／m²）")}
                </label>
                <OfficialEnergyClampInput
                  readOnly={readOnly}
                  id="officialControlStandbyPowerDensity"
                  className="input"
                  step={0.01}
                  min={0}
                  max={MAX_PARASITIC_POWER_DENSITY}
                  inputMode="decimal"
                  value={
                    energySettings.controlStandbyPowerDensity ?? DEFAULT_CONTROL_STANDBY_POWER_DENSITY
                  }
                  parse={parseOfficialParasiticPowerDensityInput}
                  onCommit={(controlStandbyPowerDensity) => {
                    patchScene((s) => ({
                      ...s,
                      energy: {
                        ...officialEnergyOf(s),
                        controlStandbyPowerDensity,
                      },
                    }));
                  }}
                  data-energy-control-standby-power=""
                />
                <label className="label" htmlFor="officialEmergencyChargingPowerDensity">
                  {tx(
                    "Emergency-lighting charging power Pem (W/m²) / 應急照明充電功率 Pem（W／m²）"
                  )}
                </label>
                <OfficialEnergyClampInput
                  readOnly={readOnly}
                  id="officialEmergencyChargingPowerDensity"
                  className="input"
                  step={0.01}
                  min={0}
                  max={MAX_PARASITIC_POWER_DENSITY}
                  inputMode="decimal"
                  value={
                    energySettings.emergencyChargingPowerDensity ??
                    DEFAULT_EMERGENCY_CHARGING_POWER_DENSITY
                  }
                  parse={parseOfficialParasiticPowerDensityInput}
                  onCommit={(emergencyChargingPowerDensity) => {
                    patchScene((s) => ({
                      ...s,
                      energy: {
                        ...officialEnergyOf(s),
                        emergencyChargingPowerDensity,
                      },
                    }));
                  }}
                  data-energy-emergency-charging-power=""
                />
                {activeRoom && (
                  <div className="space-y-1" data-energy-room-parasitic-power-group="">
                    <label className="label" htmlFor="officialRoomControlStandbyPowerDensity">
                      {tx("Room control standby power Pci (W/m²) / 房間控制待機功率 Pci（W／m²）")} · {activeRoom.name}
                    </label>
                    <OfficialEnergyOptionalFactorInput
                      readOnly={readOnly}
                      id="officialRoomControlStandbyPowerDensity"
                      className="input"
                      step={0.01}
                      min={0}
                      max={MAX_PARASITIC_POWER_DENSITY}
                      inputMode="decimal"
                      placeholder={tx("Use project / 使用專案")}
                      value={officialRoomControlStandbyPowerDensity(activeRoom)}
                      parse={(raw) => parseOfficialRoomParasiticPowerDensityInput(raw)}
                      onCommit={(controlStandbyPowerDensity) => {
                        const roomId = activeRoom.id;
                        patchScene((sc) => ({
                          ...sc,
                          rooms: sc.rooms.map((r) =>
                            r.id === roomId
                              ? officialRoomWithControlStandbyPowerDensity(r, controlStandbyPowerDensity)
                              : r
                          ),
                        }));
                      }}
                      data-energy-room-control-standby-power=""
                    />
                    <label className="label" htmlFor="officialRoomEmergencyChargingPowerDensity">
                      {tx(
                        "Room emergency charging power Pem (W/m²) / 房間應急充電功率 Pem（W／m²）"
                      )} · {activeRoom.name}
                    </label>
                    <OfficialEnergyOptionalFactorInput
                      readOnly={readOnly}
                      id="officialRoomEmergencyChargingPowerDensity"
                      className="input"
                      step={0.01}
                      min={0}
                      max={MAX_PARASITIC_POWER_DENSITY}
                      inputMode="decimal"
                      placeholder={tx("Use project / 使用專案")}
                      value={officialRoomEmergencyChargingPowerDensity(activeRoom)}
                      parse={(raw) => parseOfficialRoomParasiticPowerDensityInput(raw)}
                      onCommit={(emergencyChargingPowerDensity) => {
                        const roomId = activeRoom.id;
                        patchScene((sc) => ({
                          ...sc,
                          rooms: sc.rooms.map((r) =>
                            r.id === roomId
                              ? officialRoomWithEmergencyChargingPowerDensity(r, emergencyChargingPowerDensity)
                              : r
                          ),
                        }));
                      }}
                      data-energy-room-emergency-charging-power=""
                    />
                    <p className="text-[10px] text-[var(--muted)]" data-energy-room-parasitic-power-status="">
                      {(() => {
                        const rs = officialEnergySettingsForRoomParasitic(energySettings, activeRoom);
                        const info = officialParasiticEnergy(rs, 0);
                        const roomPci = officialRoomControlStandbyPowerDensity(activeRoom);
                        const roomPem = officialRoomEmergencyChargingPowerDensity(activeRoom);
                        const pci = info.controlStandbyPowerDensity.toFixed(2);
                        const pem = info.emergencyChargingPowerDensity.toFixed(2);
                        const pciSrcFor = (l: "en" | "zh") =>
                          localizeBilingualText(l, roomPci != null ? "room Pci / 房間 Pci" : "project Pci / 專案 Pci");
                        const pemSrcFor = (l: "en" | "zh") =>
                          localizeBilingualText(
                            l,
                            roomPem != null ? "room Pem / 房間 Pem" : "project Pem / 專案 Pem"
                          );
                        const roomHours = officialRoomAnnualOperatingHours(activeRoom);
                        const tp = formatOfficialOperatingHours(info.parasiticHours);
                        // Build each language separately so nested labels cannot break the bilingual split.
                        return lang === "zh"
                          ? `本房間使用 Pci ${pci} W／m²（${pciSrcFor("zh")}）、Pem ${pem} W／m²（${pemSrcFor("zh")}）；寄生時數 tp＝${tp} 小時／年${
                              roomHours != null ? "（房間時數）" : ""
                            }。房間寄生能耗＝（Pci＋Pem）×房間樓面面積×tp÷1000（kWh／年）。任何房間設定了房間 Pci 或 Pem 時，樓層與專案寄生能耗為各房間寄生能耗之和。清空欄位即使用專案值。`
                          : `This room uses Pci ${pci} W/m² (${pciSrcFor("en")}) and Pem ${pem} W/m² (${pemSrcFor("en")}); parasitic hours tp = ${tp} h/a${
                              roomHours != null ? " (room hours)" : ""
                            }. Room parasitic energy = (Pci + Pem) × room floor area × tp ÷ 1000 (kWh/a). When any room sets a room Pci or Pem, storey and project parasitic energy are the sum of the room parasitic energies. Clear a field to use the project value.`;
                      })()}
                    </p>
                  </div>
                )}
                <p className="text-[10px] text-[var(--muted)]" data-energy-parasitic-status="">
                  {tx(
                    `Defaults Pci 0, Pem 0 W/m² (range 0–${MAX_PARASITIC_POWER_DENSITY}). Parasitic hours tp = 8760 − annual operating hours = ${formatOfficialOperatingHours(parasiticInfo.parasiticHours)} h/a. Parasitic energy = (Pci + Pem) × floor area × tp ÷ 1000 (kWh/a), added to annual lighting energy and simplified LENI when greater than 0. / 預設 Pci 0、Pem 0 W／m²（範圍 0–${MAX_PARASITIC_POWER_DENSITY}）。寄生時數 tp＝8760 − 年運行時數＝${formatOfficialOperatingHours(parasiticInfo.parasiticHours)} 小時／年。寄生能耗＝（Pci＋Pem）×樓面面積×tp÷1000（kWh／年），大於 0 時加入年照明能耗與簡化 LENI。`
                  )}
                  {parasiticInfo.inputsSet && !(parasiticInfo.parasiticHours > 0)
                    ? tx(
                        " Annual operating hours are 8760 h/a, so parasitic hours are 0 and parasitic energy is 0. / 年運行時數為 8760 小時／年，因此寄生時數為 0，寄生能耗為 0。"
                      )
                    : ""}
                </p>
                <p className="text-[10px] text-[var(--muted)]">
                  {tx(
                    "Official defaults: 2500 h/a, Fo 1.0, Fc 1.0, Fd 1.0; automatic daylight-linked dimming off. Annual energy = installed power × hours × Fo × Fc × Fd ÷ 1000 (kWh/a). Simplified LENI = annual energy ÷ floor area (kWh/m²·a). Installed power and LPD are not multiplied by Fo/Fc/Fd. When automatic daylight-linked dimming is on, Fd is derived from each room's calculated daylight (simplified EN 15193-style); rooms without daylight keep the user-set Fd. Not a full EN 15193 / DIN V 18599 model. Day/night split: when automatic dimming is on, or when a split is set, Fd applies to daytime hours tD only and nighttime hours tN use full lighting (annual hours = tD + tN). View-only cannot edit these fields. / 官方預設：2500 小時／年、Fo 1.0、Fc 1.0、Fd 1.0；自動日光聯動調光關閉。年能耗＝裝置功率×時數×Fo×Fc×Fd÷1000（kWh／年）。簡化 LENI＝年能耗÷樓面面積（kWh／m²·年）。裝置功率與 LPD 不乘 Fo／Fc／Fd。開啟自動日光聯動調光時，Fd 由各房已計算日光以簡化 EN 15193 方式推導；未有日光的房間沿用使用者 Fd。不是完整 EN 15193／DIN V 18599 模型。日間／夜間分配：開啟自動調光或設定分配時，Fd 只作用於日間時數 tD，夜間時數 tN 用全功率照明（年運行時數＝tD＋tN）。唯讀不能改這些欄位。"
                  )}
                </p>
              </div>
                </div>
              </details>
              <details
                className="calc-props-group space-y-2"
                data-calc-props-group="daylight"
                open={calcPropsOpen === "daylight"}
                onToggle={(e) => {
                  if (e.target !== e.currentTarget) return;
                  const nextOpen = (e.target as HTMLDetailsElement).open;
                  setCalcPropsOpen((prev) => {
                    if (nextOpen) return "daylight";
                    return prev === "daylight" ? null : prev;
                  });
                }}
              >
                <summary className="cursor-pointer text-xs font-semibold">{tx("Daylight / 日光採光")}</summary>
                <div className="space-y-2 pt-1">
              <div className="border-t border-[var(--border)] pt-2 mt-2 space-y-2" data-official-daylight-settings="">
                <p className="text-xs font-semibold">{tx("Daylight / 日光採光")}</p>
                <label className="flex items-center gap-2 text-[11px]">
                  <input
                    type="checkbox"
                    checked={daylightSettings.include}
                    disabled={readOnly}
                    onChange={(e) => {
                      applyOfficialDaylightPatch({ include: e.target.checked });
                    }}
                    data-daylight-include=""
                  />
                  {tx("Include daylight in Calculate / 計算時包含日光")}
                </label>
                <label className="label" htmlFor="officialDaylightSkyType">
                  {tx("Sky type / 天空類型")}
                </label>
                <OfficialMaybeSelect
                  readOnly={readOnly}
                  id="officialDaylightSkyType"
                  className="select"
                  value={daylightSettings.skyType}
                  onChange={(e) => {
                    const v = e.target.value;
                    const skyType =
                      v === "cie_clear" || v === "cie_intermediate" || v === "cie_overcast"
                        ? v
                        : "cie_overcast";
                    applyOfficialDaylightPatch({ skyType });
                  }}
                >
                  <option value="cie_overcast">{tx("CIE overcast / CIE 陰天")}</option>
                  <option value="cie_clear">{tx("CIE clear / CIE 晴天")}</option>
                  <option value="cie_intermediate">{tx("CIE intermediate / CIE 中間天空")}</option>
                </OfficialMaybeSelect>
                <label className="label" htmlFor="officialDaylightLat">
                  {tx("Latitude (°N) / 緯度（北緯°）")}
                </label>
                <OfficialMaybeInput
                  readOnly={readOnly}
                  id="officialDaylightLat"
                  className="input"
                  type="number"
                  step={0.0001}
                  min={-90}
                  max={90}
                  value={daylightSettings.latitudeDeg ?? DEFAULT_SITE_LATITUDE_DEG}
                  onChange={(e) => {
                    const latitudeDeg = Number(e.target.value);
                    if (!Number.isFinite(latitudeDeg)) return;
                    applyOfficialDaylightPatch({ latitudeDeg });
                  }}
                />
                <label className="label" htmlFor="officialDaylightLon">
                  {tx("Longitude (°E) / 經度（東經°）")}
                </label>
                <OfficialMaybeInput
                  readOnly={readOnly}
                  id="officialDaylightLon"
                  className="input"
                  type="number"
                  step={0.0001}
                  min={-180}
                  max={180}
                  value={daylightSettings.longitudeDeg ?? DEFAULT_SITE_LONGITUDE_DEG}
                  onChange={(e) => {
                    const longitudeDeg = Number(e.target.value);
                    if (!Number.isFinite(longitudeDeg)) return;
                    applyOfficialDaylightPatch({ longitudeDeg });
                  }}
                />
                <label className="label" htmlFor="officialDaylightNorth">
                  {tx("North from +Y (° CW) / 北向（自 +Y 順時針°）")}
                </label>
                <OfficialMaybeInput
                  readOnly={readOnly}
                  id="officialDaylightNorth"
                  className="input"
                  type="number"
                  step={1}
                  min={0}
                  max={360}
                  value={daylightSettings.northDegCwFromPosY ?? DEFAULT_NORTH_DEG_CW_FROM_POS_Y}
                  onChange={(e) => {
                    const northDegCwFromPosY = Number(e.target.value);
                    if (!Number.isFinite(northDegCwFromPosY)) return;
                    applyOfficialDaylightPatch({ northDegCwFromPosY });
                  }}
                />
                <label className="label" htmlFor="officialDaylightDate">
                  {tx("Date (local) / 日期（本地）")}
                </label>
                <OfficialMaybeInput
                  readOnly={readOnly}
                  id="officialDaylightDate"
                  className="input"
                  type="date"
                  value={daylightSettings.dateLocal ?? DEFAULT_DAYLIGHT_DATE_LOCAL}
                  onChange={(e) => {
                    const dateLocal = e.target.value;
                    if (!dateLocal) return;
                    applyOfficialDaylightPatch({ dateLocal });
                  }}
                />
                <label className="label" htmlFor="officialDaylightTime">
                  {tx("Time (local) / 時間（本地）")}
                </label>
                <OfficialMaybeInput
                  readOnly={readOnly}
                  id="officialDaylightTime"
                  className="input"
                  type="time"
                  value={daylightSettings.timeLocal ?? DEFAULT_DAYLIGHT_TIME_LOCAL}
                  onChange={(e) => {
                    const timeLocal = e.target.value;
                    if (!timeLocal) return;
                    applyOfficialDaylightPatch({ timeLocal });
                  }}
                />
                <label className="label" htmlFor="officialDaylightGroundRho">
                  {tx("Ground reflectance ρ / 地面反射率 ρ")}
                </label>
                <OfficialMaybeInput
                  readOnly={readOnly}
                  id="officialDaylightGroundRho"
                  className="input"
                  type="number"
                  step={0.05}
                  min={0}
                  max={1}
                  value={daylightSettings.groundReflectance ?? DEFAULT_GROUND_REFLECTANCE}
                  onChange={(e) => {
                    const groundReflectance = Number(e.target.value);
                    if (!Number.isFinite(groundReflectance)) return;
                    applyOfficialDaylightPatch({
                      groundReflectance: Math.min(1, Math.max(0, groundReflectance)),
                    });
                  }}
                  data-daylight-ground-rho=""
                />
                <p className="text-[10px] text-[var(--muted)]">
                  {tx(
                    "Civil local time in Asia/Hong_Kong (UTC+8). Default site Hong Kong. North is degrees clockwise from scene +Y. Ground ρ (default 0.2) feeds the simplified externally reflected daylight component (ERC) from an unobstructed ground plane. DF only for CIE overcast (design Eext 10000 lx; includes IRC + ERC). Clear/intermediate include direct sun through room windows and skylights — not certified. / 本地民用時 Asia/Hong_Kong（UTC+8）。預設場地香港。北向為自場景 +Y 順時針度數。地面 ρ（預設 0.2）用於簡化室外反射分量（ERC，無遮擋地面）。DF 僅用於 CIE 陰天（設計 Eext 10000 lx；含 IRC + ERC）。晴天／中間天空含經房間窗戶與天窗的直射陽光 — 非認證。"
                  )}
                </p>
              </div>
                </div>
              </details>
              <div className="flex items-center justify-between gap-1">
                <label className="label mb-0">
                  {tx(lightingStandardAssistHeading(lightingStandardFromUi(scene.ui)))}
                </label>
                <HelpTip helpKey="room.en12464" />
              </div>
              <OfficialMaybeSelect
                  readOnly={readOnly}
                className="select"
                data-help-key="room.en12464"
                value={activeRoom.calc.en12464TemplateId ?? ""}
                onChange={(e) => {
                  const id = e.target.value;
                  patchScene((s) => ({
                    ...s,
                    rooms: s.rooms.map((r) =>
                      r.id === activeRoom.id
                        ? { ...r, calc: { ...r.calc, en12464TemplateId: id } }
                        : r
                    ),
                  }));
                }}>
                {assistTemplatesForStandard(lightingStandardFromUi(scene.ui)).map((row) => (
                  <option key={row.id || "none"} value={row.id}>
                    {tx(assistTemplateBilingualLabel(row))}
                  </option>
                ))}
              </OfficialMaybeSelect>
              <p className="text-[10px] text-[var(--muted)] leading-snug">
                {tx("Assist only — not certification. / 僅為輔助，不是認證。")}
              </p>
              {(() => {
                const baseTemplate = getAssistTemplate(
                  lightingStandardFromUi(scene.ui),
                  activeRoom.calc.en12464TemplateId
                );
                if (!baseTemplate || !(baseTemplate.em > 0)) return null;
                const steps = normalizeOfficialContextModifierSteps(activeRoom.calc.contextModifierSteps);
                const modified = officialShiftIlluminanceBySteps(baseTemplate.em, steps);
                return (
                  <div className="space-y-1" data-context-modifier="">
                    <label className="label" htmlFor="contextModifierSteps">
                      {tx("Context modifier (design assist) / 情境修正（設計輔助）")}
                    </label>
                    <OfficialMaybeSelect
                      readOnly={readOnly}
                      id="contextModifierSteps"
                      className="select"
                      value={String(steps)}
                      onChange={(e) => {
                        if (readOnly) return;
                        const next = normalizeOfficialContextModifierSteps(Number(e.target.value));
                        endCoalesce();
                        patchScene((s) => ({
                          ...s,
                          rooms: s.rooms.map((r) => {
                            if (r.id !== activeRoom.id) return r;
                            const calc = { ...r.calc };
                            if (next) calc.contextModifierSteps = next;
                            else delete calc.contextModifierSteps;
                            return { ...r, calc };
                          }),
                        }));
                      }}
                    >
                      {[-2, -1, 0, 1, 2].map((v) => (
                        <option key={v} value={String(v)}>
                          {v === 0
                            ? tx("0 — template value / 0 — 範本數值")
                            : tx(
                                `${v > 0 ? "+" : ""}${v} step${Math.abs(v) > 1 ? "s" : ""} on the illuminance scale / 照度等級${v > 0 ? "提高" : "降低"} ${Math.abs(v)} 級`
                              )}
                        </option>
                      ))}
                    </OfficialMaybeSelect>
                    <p className="text-[10px] text-[var(--muted)] leading-snug">
                      {tx(
                        `Template Ēm ${baseTemplate.em} lx → modified Ēm ${modified} lx. Moves the target along the illuminance scale (… 200, 300, 500, 750 …). Used by the assist check, automatic placement target, and energy target. Design assist only — not certification. / 範本 Ēm ${baseTemplate.em} lx → 修正後 Ēm ${modified} lx。沿照度等級（… 200、300、500、750 …）調整目標。用於輔助檢查、自動佈燈目標及能源目標。僅為設計輔助，不是認證。`
                      )}
                    </p>
                  </div>
                );
              })()}
              {en12464Check && (
                <div className="text-xs space-y-1 pt-1 border-t border-[var(--line)]">
                  <p className="text-[var(--muted)]">
                    {tx(`Maintained Ēm ${en12464Check.maintainedEave.toFixed(0)} lx / 維持照度 Ēm ${en12464Check.maintainedEave.toFixed(0)} lx`)}
                  </p>
                  <PassRow label="Task Em" check={en12464Check.checks.taskEm} />
                  <PassRow label="Task Uo" check={en12464Check.checks.taskUo} />
                  <PassRow label="Surr. Em" check={en12464Check.checks.surroundingEm} />
                  <PassRow label="Background Em" check={en12464Check.checks.backgroundEm} />
                  <PassRow label="UGR" check={en12464Check.checks.ugr} />
                </div>
              )}
            </div>
          )}

          {showRightFixtureProps && (
            <div
              className="cad-props-card space-y-2"
              data-fixture-properties=""
            >
              <p className="text-xs uppercase text-[var(--muted)]">{tx("Selected fixture / 所選燈具")}</p>
              <OfficialMaybeInput
                  readOnly={readOnly}
                className="input"
                value={selected.name}
                onChange={(e) =>
                  patchScene((s) => ({
                    ...s,
                    instances: s.instances.map((i) =>
                      i.instanceId === selected.instanceId
                        ? { ...i, name: e.target.value }
                        : i
                    ),
                  }))
                }
               />
              {(["x", "y", "z"] as const).map((axis) => (
                <div key={axis}>
                  <label className="label">{tx(`${axis.toUpperCase()} (m) / ${axis.toUpperCase()}（米）`)}</label>
                  <OfficialMaybeInput
                  readOnly={readOnly}
                    className="input"
                    type="number"
                    step={0.1}
                    value={selected.position[axis]}
                    onChange={(e) =>
                      updateInstancePosition(
                        selected.instanceId,
                        axis,
                        Number(e.target.value)
                      )
                    }
                   />
                </div>
              ))}
              <div>
                <label className="label">{tx("Rotation (°) / 旋轉（°）")}</label>
                <div className="flex gap-2">
                  <OfficialMaybeInput
                  readOnly={readOnly}
                    className="input flex-1"
                    type="number"
                    step={1}
                    min={0}
                    max={359.999999}
                    value={formatRotationDegDisplay(selected.rotationDeg)}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (!Number.isFinite(v)) return;
                      updateInstanceRotation(selected.instanceId, v);
                    }}
                   />
                  {!readOnly && (
                    <>
                      <button
                        type="button"
                        className="btn btn-secondary !px-2 !text-xs"
                        onClick={() =>
                          updateInstanceRotation(
                            selected.instanceId,
                            formatRotationDegDisplay(selected.rotationDeg) - 90
                          )
                        }
                      >
                        −90°
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary !px-2 !text-xs"
                        onClick={() =>
                          updateInstanceRotation(
                            selected.instanceId,
                            formatRotationDegDisplay(selected.rotationDeg) + 90
                          )
                        }
                      >
                        +90°
                      </button>
                    </>
                  )}
                </div>
                <p className="text-[10px] text-[var(--muted)] mt-1">
                  {tx(
                    "Heading stays in 0–360°. Drag the Top-view C0 arrow to rotate; drag the fixture body to move. / 角度保持在 0–360°。拖曳俯視圖 C0 箭頭旋轉；拖曳燈具本體移動。"
                  )}
                </p>
              </div>
              <div data-fixture-emergency="">
                {selectedLightingScene && (
                  <>
                    <label className="label mt-2">
                      {tx("Scene dim (0–1) / 情境調光（0–1）")} · {selectedLightingScene.name}
                    </label>
                    <OfficialDraftNumberInput
                      key={`scene-dim-${selectedLightingScene.id}-${selected.instanceId}`}
                      readOnly={readOnly}
                      className="input"
                      step={0.05}
                      min={0}
                      max={1}
                      value={officialFixtureSceneDim(scene, selected.instanceId)}
                      onCommit={(v) => setSelectedFixtureSceneDim(String(v))}
                      onBlur={endCoalesce}
                    />
                    <p className="text-[10px] text-[var(--muted)] mt-1">
                      {tx(
                        "1 = full output for this scene. Applied when that scene is active during Calc. / 1＝此情境全輸出。該情境啟用並計算時套用。"
                      )}
                    </p>
                  </>
                )}
                <label className="label mt-2">{tx("Control role / 控制角色")}</label>
                <OfficialMaybeSelect
                  readOnly={readOnly}
                  className="select"
                  value={officialFixtureControlRole(selected)}
                  onChange={(e) =>
                    setSelectedFixtureControlRole(
                      e.target.value as "normal" | "daylightControlled" | "alwaysOn" | "alwaysOff"
                    )
                  }
                >
                  <option value="normal">{tx("Normal / 一般")}</option>
                  <option value="daylightControlled">{tx("Daylight-controlled / 日光控制")}</option>
                  <option value="alwaysOn">{tx("Always on / 常開")}</option>
                  <option value="alwaysOff">{tx("Always off / 常關")}</option>
                </OfficialMaybeSelect>
                <p className="text-[10px] text-[var(--muted)] mt-1">
                  {tx(
                    "Sensor-planning mark only. Does not change Calc intensity in this slice. / 僅感測規劃標記。本切片不改變計算光強。"
                  )}
                </p>
                <label className="label mt-2">{tx("Aim tilt from nadir (°) / 自天底瞄準傾角（°）")}</label>
                <OfficialDraftNumberInput
                  key={`aim-tilt-${selected.instanceId}`}
                  readOnly={readOnly}
                  className="input"
                  min={0}
                  max={90}
                  value={officialFixtureAimTiltDeg(selected)}
                  onCommit={(v) => setSelectedFixtureAimTiltDeg(String(v))}
                  onBlur={endCoalesce}
                />
                <p className="text-[10px] text-[var(--muted)] mt-1">
                  {tx(
                    "0 = straight down. Floodlights often 30–70°. Aiming only — not a certified glare or obtrusive assessment. / 0 = 垂直向下。投光燈常用 30–70°。僅瞄準，非眩光或溢光認證。"
                  )}
                </p>
                <label className="label">{tx("Emergency use / 緊急照明用途")}</label>
                <OfficialMaybeSelect
                  readOnly={readOnly}
                  className="select"
                  value={officialFixtureEmergencyMode(selected)}
                  onChange={(e) =>
                    setSelectedFixtureEmergencyMode(
                      e.target.value as "normal" | "emergency" | "both"
                    )
                  }
                >
                  <option value="normal">{tx("Normal only / 只作正常")}</option>
                  <option value="emergency">{tx("Emergency only / 只作緊急")}</option>
                  <option value="both">{tx("Both / 正常與緊急")}</option>
                </OfficialMaybeSelect>
                <label className="label mt-2">{tx("Emergency flux factor / 緊急光通量係數")}</label>
                <OfficialMaybeInput
                  readOnly={readOnly}
                  className="input"
                  type="number"
                  step={0.05}
                  min={0.01}
                  max={10}
                  value={selected.emergencyFluxFactor ?? 1}
                  onChange={(e) => setSelectedFixtureEmergencyFluxFactor(e.target.value)}
                  onBlur={endCoalesce}
                />
                <p className="text-[10px] text-[var(--muted)] mt-1">
                  {tx(
                    "Default 1. Applied only to emergency calculation. Emergency-only fixtures are excluded from normal indoor, outdoor, and road results. / 預設 1。只用於緊急計算。「只作緊急」的燈具不參與正常室內、室外與道路結果。"
                  )}
                </p>
              </div>
              <FixtureLightConePreview
                photo={photoCache[selected.luminaireId]}
                fixtureZ={selected.position.z}
                room={scene.rooms.find((r) => r.id === selected.roomId) ?? null}
                aimTiltDeg={officialFixtureAimTiltDeg(selected)}
              />
            </div>
          )}

          {workflow === "light" && (
            <div className="space-y-2" data-light-automation="">
              <p className="cad-section-title !mt-0">{tx("Automation / 自動化")}</p>
              {!readOnly && (
                <PlanCodePlacePanel
                  disabled={!underlay || !officialHasParsedCadLinework(underlay)}
                  rooms={scene.rooms.filter((r) => r.storeyId === scene.ui.activeStoreyId)}
                  storeyId={scene.ui.activeStoreyId}
                  codeMapRules={scene.fixtureCodeMap ?? []}
                  luminaireNames={codeMapLuminaireNames}
                  rows={planCodeRows}
                  onRowsChange={setPlanCodeRows}
                  scanning={planCodeScanning}
                  onScan={() => void runPlanCodeScan()}
                  calcAfterCommit={calcAfterPlanCode}
                  onCalcAfterCommitChange={setCalcAfterPlanCode}
                  replaceExisting={replacePlanCodeFixtures}
                  onReplaceExistingChange={setReplacePlanCodeFixtures}
                  committing={planCodeCommitting}
                  onCommit={(opts) => void runPlanCodeCommit(opts)}
                />
              )}
              <RcpDetectPanel
                disabled={!underlay || (!underlay.pageRasterAssetId && underlay.kind !== "image")}
                detecting={rcpDetecting}
                proposals={scene.rcpProposals ?? []}
                codeMapRules={scene.fixtureCodeMap ?? []}
                luminaireNames={codeMapLuminaireNames}
                selectedId={selectedRcpId}
                onSelectId={setSelectedRcpId}
                onProposalsChange={(next) => patchScene((s) => ({ ...s, rcpProposals: next }))}
                showOverlay={showRcpOverlay}
                onShowOverlayChange={setShowRcpOverlay}
                onDetect={() => void runRcpDetect()}
                lastWarnings={rcpWarnings}
                scene={scene}
                committing={rcpCommitting}
                onCommit={(opts) => runRcpCommit(opts)}
              />
              {!readOnly && (
                <FixtureArrayPanel
                  room={activeRoom}
                  lightingStandard={lightingStandardFromUi(scene.ui)}
                  existingInstances={scene.instances}
                  luminaires={arrayLuminaireOptions}
                  preview={arrayPreview}
                  onPreviewChange={setArrayPreview}
                  calcAfterPlace={calcAfterPlace}
                  onCalcAfterPlaceChange={setCalcAfterPlace}
                  applying={arrayApplying}
                  onApply={(params, luminaireId) => void applyFixtureArray(params, luminaireId)}
                  onCancel={() => {
                    setArrayPreview(null);
                    setLinePick(EMPTY_LINE_PICK);
                    setCirclePick(EMPTY_CIRCLE_PICK);
                    setPolygonPick(EMPTY_POLYGON_PATH_PICK);
                  }}
                  linePick={linePick}
                  onLinePickChange={setLinePick}
                  onLinePickActiveChange={setLinePickActive}
                  circlePick={circlePick}
                  onCirclePickChange={setCirclePick}
                  onCirclePickActiveChange={setCirclePickActive}
                  polygonPick={polygonPick}
                  onPolygonPickChange={setPolygonPick}
                  onPolygonPickActiveChange={setPolygonPickActive}
                  runOfficialWait={officialWait.run}
                  automationFirst
                />
              )}
            </div>
          )}

          {workflow === "light" && (
            <ScheduleImportPanel
              room={activeRoom}
              rooms={scene.rooms.filter((r) => r.storeyId === scene.ui.activeStoreyId)}
              storeyId={scene.ui.activeStoreyId}
              codeMapRules={scene.fixtureCodeMap ?? []}
              luminaireNames={codeMapLuminaireNames}
              rows={scheduleRows}
              onRowsChange={setScheduleRows}
              parseErrors={scheduleParseErrors}
              onParseErrorsChange={setScheduleParseErrors}
              calcAfterCommit={calcAfterSchedule}
              onCalcAfterCommitChange={setCalcAfterSchedule}
              committing={scheduleCommitting}
              onCommit={(opts) => void runScheduleCommit(opts)}
            />
          )}

          {workflow === "light" && (
            <FixtureCodeMapPanel
              rules={scene.fixtureCodeMap ?? []}
              luminaires={codeMapLuminaires}
              onChange={(rules) => patchScene((s) => ({ ...s, fixtureCodeMap: rules }))}
            />
          )}

          {showRightFixtureLibrary && (
          <div className="border-t border-[#3d5563] pt-2 space-y-2" data-fixture-library="">
            <p className="cad-section-title">{tx("Fixture library / 燈具庫")}</p>
{!readOnly && (
            <>
          <div>
            <label className="label">{tx("Add from org library / 從機構燈具庫加入")}</label>
            <OfficialMaybeSelect
                  readOnly={readOnly}
              className="select"
              defaultValue=""
              onChange={(e) => {
                addFromLibrary(e.target.value);
                e.target.value = "";
              }}>
              <option value="">{tx("Select… / 選擇…")}</option>
              {library.map((l) => (
                <option key={l.id} value={l.id}>
                  {luminaireListLabel(l.name, l)}
                </option>
              ))}
            </OfficialMaybeSelect>
          </div>

          <div className="flex flex-col gap-2">
            <input
              ref={fileRef}
              className="sr-only"
              type="file"
              accept=".ies,.ldt,.gldf"
              disabled={uploading}
              tabIndex={-1}
              aria-hidden="true"
              onChange={(e) => void onUploadPhotometry(e.target.files?.[0] ?? null)}
            />
            <button
              type="button"
              className="btn btn-secondary w-full !text-xs"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
            >
              {tx("Upload IES / LDT / GLDF / 上載 IES / LDT / GLDF")}
            </button>
            <button
              type="button"
              className="btn btn-secondary w-full !text-xs"
              onClick={() => setGenerateLdtOpen(true)}
            >
              {tx("Generate LDT / 產生 LDT")}
            </button>
            <p className="text-[10px] text-[var(--muted)]">
              {tx("Adds to list only — drag to place on the plan. / 只加入列表 — 請拖到圖則上放置。")}
            </p>
          </div>

            </>
          )}
          <ul className="space-y-2">
            {projectFixtures.map((lum) => (
              <li
                key={lum.id}
                draggable={!readOnly}
                onDragStart={(e) => {
                  if (readOnly) {
                    e.preventDefault();
                    return;
                  }
                  e.dataTransfer.setData("application/x-luxsim-luminaire", lum.id);
                  e.dataTransfer.effectAllowed = "copy";
                }}
                className={`border border-[#3d5563] p-2 bg-[#243540] rounded-sm${readOnly ? "" : " cursor-grab active:cursor-grabbing"}`}
              >
                <div className="text-sm font-medium">{lum.name}</div>
                <div className="text-[10px] text-[var(--muted)] mb-1">
                  {libraryConeLabel(lum) ? `${libraryConeLabel(lum)} · ` : ""}
                  {lum.lumens ? Math.round(lum.lumens) : "—"} lm ·{" "}
                  {lum.watts ? Math.round(lum.watts) : "—"} W{readOnly ? "" : tx(" · drag to plan /  · 拖到圖則")}
                </div>
                {photoCache[lum.id] && (
                  <>
                    <PolarPreview photo={photoCache[lum.id]!} size={120} />
                    <PhotometricColorQuality
                      photo={photoCache[lum.id]!}
                      className="mt-1 grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px]"
                    />
                  </>
                )}
              </li>
            ))}
            {!projectFixtures.length && (
              <li className="text-xs text-[var(--muted)]">No fixtures in project yet.</li>
            )}
          </ul>
          </div>
          )}

          </>
          )}
        </aside>
        )}
      </div>

      {showResultsStrip && (
      <div
        className={
          mobileReview
            ? "cad-results-chrome cad-results-chrome--review"
            : chromeMin.results
            ? "cad-results-chrome cad-results-chrome--minimized"
            : "cad-results-chrome"
        }
      >
        {mobileReview ? (
      <MobileReviewResultsPanel
        groups={reviewResultsGroups}
        selection={reviewSelection}
        results={stripResultsForDisplay}
        daylightResults={stripDaylightForDisplay}
        combinedResults={stripCombinedForDisplay}
        en12464Check={reviewEn12464Check}
        annualOperatingHours={stripAnnualOperatingHoursForDisplay}
        occupancyFactor={energySettings.occupancyFactor}
        constantIlluminanceFactor={stripFcResolution.effectiveConstantIlluminanceFactor}
        constantIlluminanceInfo={stripFcResolution}
        daylightDependencyFactor={stripDaylightDependencyFactorForDisplay}
        daylightDependencySource={stripFdResolutionForDisplay.source}
        daylightDependencyBasis={stripFdResolutionForDisplay.daylightBasis}
        daylightSupplyClassDisplay={stripSupplyClassDisplayForDisplay}
        energySettings={stripEnergySettingsForDisplay}
        occupancyRoom={stripRoomForDisplay}
        occupancyScopeRooms={stripScopeRoomsForOccupancy}
        daylightDependencyFactorScope={stripFdScopeForDisplay}
        projectEnergySettings={energySettings}
        energyMetricsOverride={stripStoreyEnergyOverride}
        maintenanceFactor={
          reviewSelectedRow?.mf
            ?? (stripRoomForDisplay
              ? resolveMaintenanceFactor({
                  maintenanceFactor: stripRoomForDisplay.calc.maintenanceFactor,
                  mfBreakdown: stripRoomForDisplay.calc.mfBreakdown,
                }).mf
              : reviewStoreyAggregate?.maintenanceFactor ?? 0.8)
        }
        roomName={
          reviewSelectedRow?.name
            ?? stripRoomForDisplay?.name
            ?? reviewStripStorey?.name
            ?? null
        }
        scope={reviewSelection?.scope ?? "room"}
        hasAnyResults={projectHasCalcResults(results)}
        emptyHint={tx("No calculation results in this project / 此專案尚未有計算結果")}
        onSelect={selectMobileReviewTarget}
      />
        ) : (
        <>
        {chromeMin.results && (
          <p className="cad-section-title cad-chrome-panel-bar__label">{tx("Calculation results / 計算結果")}</p>
        )}
        {!chromeMin.results && (
      <EditorResultsStrip
        results={stripResultsForDisplay}
        daylightResults={stripDaylightForDisplay}
        combinedResults={stripCombinedForDisplay}
        en12464Check={activeRoom ? en12464Check : null}
        annualOperatingHours={stripAnnualOperatingHoursForDisplay}
        occupancyFactor={energySettings.occupancyFactor}
        constantIlluminanceFactor={stripFcResolution.effectiveConstantIlluminanceFactor}
        constantIlluminanceInfo={stripFcResolution}
        daylightDependencyFactor={stripDaylightDependencyFactorForDisplay}
        daylightDependencySource={stripFdResolutionForDisplay.source}
        daylightDependencyBasis={stripFdResolutionForDisplay.daylightBasis}
        daylightSupplyClassDisplay={stripSupplyClassDisplayForDisplay}
        energySettings={stripEnergySettingsForDisplay}
        occupancyRoom={stripRoomForDisplay}
        occupancyScopeRooms={stripScopeRoomsForOccupancy}
        daylightDependencyFactorScope={stripFdScopeForDisplay}
        projectEnergySettings={energySettings}
        energyMetricsOverride={stripStoreyEnergyOverride}
        maintenanceFactor={
          stripRoomForDisplay
            ? resolveMaintenanceFactor({
                maintenanceFactor: stripRoomForDisplay.calc.maintenanceFactor,
                mfBreakdown: stripRoomForDisplay.calc.mfBreakdown,
              }).mf
            : storeyAggregate?.maintenanceFactor ?? 0.8
        }
        roomName={stripRoomForDisplay?.name ?? activeStorey?.name ?? null}
        scope={stripRoomForDisplay ? "room" : activeStorey ? "storey" : "room"}
        wallResults={
          stripRoomForDisplay
            ? results.wallsByRoomId?.[stripRoomForDisplay.id] ?? null
            : null
        }
        taskAreaResults={
          stripRoomForDisplay
            ? results.taskAreasByRoomId?.[stripRoomForDisplay.id] ?? null
            : null
        }
        outdoorAreaResults={
          activeStorey
            ? results.outdoorAreasByStoreyId?.[activeStorey.id] ?? null
            : null
        }
        selectedOutdoorAreaId={selectedOutdoorAreaId}
        roadResults={
          activeStorey
            ? results.roadsByStoreyId?.[activeStorey.id] ?? null
            : null
        }
        selectedRoadId={selectedRoadId}
        escapeRouteResults={
          activeStorey
            ? results.escapeRoutesByStoreyId?.[activeStorey.id] ?? null
            : null
        }
        selectedEscapeRouteId={selectedEscapeRouteId}
        antiPanicAreaResults={
          activeStorey
            ? results.antiPanicAreasByStoreyId?.[activeStorey.id] ?? null
            : null
        }
        selectedAntiPanicAreaId={selectedAntiPanicAreaId}
        obtrusiveObserverResults={
          activeStorey
            ? results.obtrusiveObserversByStoreyId?.[activeStorey.id] ?? null
            : null
        }
        selectedObtrusiveObserverId={selectedObtrusiveObserverId}
        sportsAreaResults={
          activeStorey
            ? results.sportsAreasByStoreyId?.[activeStorey.id] ?? null
            : null
        }
        selectedSportsAreaId={selectedSportsAreaId}
        verticalCalcSurfaceResults={
          stripRoomForDisplay
            ? results.verticalCalcSurfacesByRoomId?.[stripRoomForDisplay.id] ?? null
            : null
        }
        selectedVerticalCalcSurfaceId={selectedVerticalCalcSurfaceId}
        tiltedCalcSurfaceResults={
          stripRoomForDisplay
            ? results.tiltedCalcSurfacesByRoomId?.[stripRoomForDisplay.id] ?? null
            : null
        }
        selectedTiltedCalcSurfaceId={selectedTiltedCalcSurfaceId}
        calcSurfaceResults={
          stripRoomForDisplay
            ? results.calcSurfacesByRoomId?.[stripRoomForDisplay.id] ?? null
            : null
        }
        ceilingResult={
          stripRoomForDisplay
            ? results.ceilingsByRoomId?.[stripRoomForDisplay.id] ?? null
            : null
        }
        selectedTaskAreaId={selectedTaskAreaId}
        selectedCalcSurfaceId={selectedCalcSurfaceId}
      />
        )}
        <EditorChromeToggle
          panel="results"
          minimized={chromeMin.results}
          onToggle={() => setChromePanelMinimized("results", !chromeMin.results)}
        />
        </>
        )}
      </div>
      )}

      {!mobileReview && (
      <div className="cad-status-bar">
        {tx(
          pairOfficialEditorStatus(
            status ||
              (readOnly
                ? "View only · browse this project — editing is not allowed / 唯讀 · 可以瀏覽此專案，但不能編輯"
                : scene.ui.tool === "drawRoom"
                  ? "Click corners to draw a room. Close on the start. Esc cancels. / 點選角點畫房。閉合起點。Esc 取消。"
                  : scene.ui.tool === "drawStoreyContour"
                    ? "Click corners to draw the storey contour. Close on the start. Esc cancels. / 點選角點畫樓層輪廓。閉合起點。Esc 取消。"
                    : scene.ui.tool === "addWindow"
                      ? ADD_WINDOW_HINT_STATUS
                      : scene.ui.tool === "addDoor"
                        ? ADD_DOOR_HINT_STATUS
                        : scene.ui.tool === "addSkylight"
                          ? ADD_SKYLIGHT_HINT_STATUS
                          : scene.ui.tool === "calibrate"
                            ? "Set real distance, then click two points on the plan. / 設定實際距離後，在圖則上點兩點。"
                            : scene.ui.tool === "drawTaskArea"
                              ? "Click corners to draw a task area. Close on the start. Esc cancels. / 點選角點畫作業區。閉合起點。Esc 取消。"
                              : scene.ui.tool === "drawOutdoorArea"
                                ? "Click corners to draw an outdoor area. Close on the start. Esc cancels. / 點選角點畫室外區域。閉合起點。Esc 取消。"
                                : scene.ui.tool === "placeObtrusiveObserver"
                                  ? OBTRUSIVE_DRAW_HINT_STATUS
                                : scene.ui.tool === "placeLightingSensor"
                                  ? LIGHTING_SENSOR_DRAW_HINT_STATUS
                                : scene.ui.tool === "drawSportsArea"
                                  ? SPORTS_AREA_DRAW_HINT_STATUS
                                : scene.ui.tool === "drawRoad"
                                  ? ROAD_DRAW_HINT_STATUS
                                  : scene.ui.tool === "drawEscapeRoute"
                                    ? ESCAPE_ROUTE_DRAW_HINT_STATUS
                                  : scene.ui.tool === "drawAntiPanicArea"
                                    ? ANTI_PANIC_DRAW_HINT_STATUS
                              : scene.ui.tool === "drawCalcSurface"
                                ? "Click corners to draw a calculation surface. Close on the start. Esc cancels. / 點選角點畫計算面。閉合起點。Esc 取消。"
                                : scene.ui.tool === "drawVerticalCalcSurface"
                                  ? "Click an open plan line for a vertical calculation surface. Enter finishes. Esc cancels. / 點選開放平面線畫垂直計算面。Enter 完成。Esc 取消。"
                                  : scene.ui.tool === "drawTiltedCalcSurface"
                                    ? "Click corners to draw a tilted calculation surface. Close on the start. Esc cancels. / 點選角點畫傾斜計算面。閉合起點。Esc 取消。"
                                    : scene.ui.tool === "placeUgrObserver"
                                      ? "Click inside the room on the Top plan to place a UGR observer. Esc cancels. / 在俯視圖房間內點一下放置 UGR 觀測點。Esc 取消。"
                                      : "Select a tool to begin. / 選取工具開始。")
          )
        )}
        {assets.length > 0 && (
          <span className="ml-3 opacity-70">{tx("Assets: / 資產：")} {assets.map((a) => a.fileName).join(", ")}</span>
        )}
        <span className="cad-status-bar__selection-count ml-auto pl-3 shrink-0" data-selection-count="">
          {tx(
            `Selected: ${officialSelectionCount(scene, zoomSelectionOrderRef.current)} / 已選取：${officialSelectionCount(scene, zoomSelectionOrderRef.current)}`
          )}
        </span>
      </div>
      )}
      <BuildModelFirstDialog
        open={buildModelFirstOpen}
        onDismiss={() => setBuildModelFirstOpen(false)}
      />
      <AskBuildAfterPlanDialog
        open={askBuildAfterPlanOpen && !readOnly}
        onSelfBuild={() => setAskBuildAfterPlanOpen(false)}
        onCreateFromPlan={() => void createStoreyAndRoomsFromPlan()}
      />
      <DiscardResultsDialog
        open={pendingDiscard != null && !readOnly}
        onConfirm={confirmDiscardResults}
        onCancel={cancelDiscardResults}
        titleEn={
          pendingDiscard?.kind === "command" ? DISCARD_RESULTS_COMMAND_TITLE_EN : undefined
        }
        titleZh={
          pendingDiscard?.kind === "command" ? DISCARD_RESULTS_COMMAND_TITLE_ZH : undefined
        }
        bodyEn={
          pendingDiscard?.kind === "command" ? DISCARD_RESULTS_COMMAND_BODY_EN : undefined
        }
        bodyZh={
          pendingDiscard?.kind === "command" ? DISCARD_RESULTS_COMMAND_BODY_ZH : undefined
        }
        scopeOptions={
          pendingDiscard?.kind === "command"
            ? [
                {
                  id: "room",
                  labelEn: DISCARD_RESULTS_SCOPE_ROOM_EN,
                  labelZh: DISCARD_RESULTS_SCOPE_ROOM_ZH,
                  disabled: !planDiscardResults(
                    results,
                    "room",
                    scene.ui.activeRoomId
                  ).ok,
                },
                {
                  id: "all",
                  labelEn: DISCARD_RESULTS_SCOPE_ALL_EN,
                  labelZh: DISCARD_RESULTS_SCOPE_ALL_ZH,
                  disabled: !planDiscardResults(results, "all", scene.ui.activeRoomId).ok,
                },
              ]
            : undefined
        }
        scope={pendingDiscard?.kind === "command" ? pendingDiscard.scope : undefined}
        onScopeChange={(id) =>
          setPendingDiscard((current) =>
            current?.kind === "command"
              ? { kind: "command", scope: id as DiscardResultsScope }
              : current
          )
        }
        confirmDisabled={
          pendingDiscard?.kind === "command" &&
          !planDiscardResults(results, pendingDiscard.scope, scene.ui.activeRoomId).ok
        }
      />
            <EditorShortcutSettingsDialog
        open={shortcutSettingsOpen}
        settings={editorShortcuts}
        onClose={() => setShortcutSettingsOpen(false)}
        onSave={(next) => {
          setEditorShortcuts(next);
          saveEditorShortcutSettings(next);
          setStatus(
            tx("Keyboard shortcuts saved in this browser. / 已在此瀏覽器儲存鍵盤快捷鍵。")
          );
        }}
      />
<SaveReminderDialog
        open={saveReminderOpen}
        saving={saving}
        onSave={saveFromReminder}
        onLater={deferSaveReminder}
      />
      <UnsavedLeaveDialog
        open={leaveGuard.leaveOpen}
        saving={saving}
        lastEditorLiveUnsaved={sceneSync.lastEditorLiveUnsaved}
        onStay={leaveGuard.cancelLeave}
        onLeave={leaveGuard.confirmLeave}
        onSave={() => void saveFromLeave()}
      />
      {!readOnly && (
        <OfficialSyncConflictDialog
          open={syncConflictOpen}
          overlaps={sceneSync.overlaps}
          onClose={() => setSyncConflictOpen(false)}
          onResolve={sceneSync.resolve}
        />
      )}
      {!readOnly && (
        <GenerateLdtDialog
          open={generateLdtOpen}
          onClose={() => setGenerateLdtOpen(false)}
          onCreated={async (lum, photometric) => {
            await loadLibrary();
            setPhotoCache((c) => ({ ...c, [lum.id]: photometric }));
            patchScene((s) => ({
              ...s,
              fixtureLibraryIds: s.fixtureLibraryIds.includes(lum.id)
                ? s.fixtureLibraryIds
                : [...s.fixtureLibraryIds, lum.id],
            }));
            setStatus(`Generated “${lum.name}” and added to project fixture list (not placed)`);
          }}
        />
      )}
    </div>
  );
}


const OFFICIAL_ROOM_ALIGN_AXIS_LABEL_ZH = {
  left: "左",
  right: "右",
  top: "上",
  bottom: "下",
  hcentre: "水平中心",
  vcentre: "垂直中心",
} as const;

const OFFICIAL_ROOM_DISTRIBUTE_AXIS_LABEL_ZH = {
  horizontal: "水平",
  vertical: "垂直",
} as const;

const PASS_ROW_LABEL_COPY: Record<string, string> = {
  "Task Em": "Task Em / 作業面照度",
  "Task Uo": "Task Uo / 作業面均勻度",
  "Surr. Em": "Surr. Em / 周圍照度",
  "Background Em": "Background Em / 背景照度",
  UGR: "UGR / 統一眩光值",
};

function PassRow({
  label,
  check,
}: {
  label: string;
  check: { pass: boolean | null; target: number | null; actual: number | null; note?: string };
}) {
  const { tx } = useLocalizedText();
  if (check.pass === null && check.target == null && !check.note) return null;
  const displayLabel = tx(PASS_ROW_LABEL_COPY[label] ?? label);
  const detail =
    check.actual != null && check.target != null
      ? label.includes("Uo")
        ? `${check.actual.toFixed(2)} / ${check.target}`
        : label.includes("UGR")
          ? `${check.actual.toFixed(1)} / ${check.target}`
          : `${check.actual.toFixed(0)} / ${check.target} lx`
      : check.target != null
        ? tx(
            `target ${check.target}${label.includes("UGR") ? "" : " lx"} / 目標 ${check.target}${label.includes("UGR") ? "" : " lx"}`
          )
        : "";
  if (check.pass === null) {
    const pending = enAssistPendingStatus(check);
    const pendingText = tx(pairOfficialEnAssistStatus(pending.label));
    return (
      <div className="flex flex-col gap-0.5 text-[var(--muted)]">
        <span>
          {displayLabel} {detail && `(${detail})`} — {pendingText}
        </span>
        {pending.showNoteBelow && check.note && <span className="text-[10px]">{tx(pairOfficialEnAssistStatus(check.note))}</span>}
      </div>
    );
  }
  return (
    <div className="flex items-center justify-between gap-2">
      <span>
        {displayLabel} {detail && <span className="text-[var(--muted)]">({detail})</span>}
      </span>
      <span className={`pass-badge ${check.pass ? "ok" : "fail"}`}>
        {check.pass ? tx("pass / 通過") : tx("fail / 不合格")}
      </span>
    </div>
  );
}

function roomBoundsSafe(room: { polygon: { x: number; y: number }[] }) {
  const xs = room.polygon.map((p) => p.x);
  const ys = room.polygon.map((p) => p.y);
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
  };
}
