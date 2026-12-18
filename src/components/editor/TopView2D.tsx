"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useViewElementSize } from "@/lib/use-view-element-size";
import {
  OFFICIAL_OBJECT_VISIBILITY_ALL_SHOWN,
  type OfficialObjectVisibility,
} from "@/lib/official-object-visibility";
import { useLocalizedText } from "@/components/AppLangProvider";
import { officialPlanToolPair } from "@/lib/official-plan-chrome-lang";
import { usePlanPointerNav } from "./usePlanPointerNav";
import type { DxfEntity, FalseColorScale, ProjectSceneV2, ResultsV2, RoomV2, RcpDetectionProposal, Vec2 } from "@luxsim/project-io";
import { DxfSnapMarkerLayer, type DxfSnapMarkerApi, type PlanSnapMarkerHit } from "./DxfSnapMarkerLayer";
import {
  gridSnapDisplayLines,
  nearestGridSnapIntersection,
  officialGridSnapEnabled,
  officialGridSnapSpacingM,
} from "@/lib/official-top-grid-snap";
import {
  collectPerpendicularSnapSegments,
  officialDraftSnapOwner,
  officialPerpendicularSnapEnabled,
  perpendicularRightAngleMarkerPoints,
  perpendicularSnapLock,
  perpendicularSnapRadiusM,
  type PerpendicularSnapHit,
} from "@/lib/official-top-perpendicular-snap";
import {
  officialPolarTrackingEnabled,
  officialPolarTrackingIncrementDeg,
  polarTrackingAngleLabel,
  polarTrackingLock,
  type PolarTrackingLock,
} from "@/lib/official-top-polar-tracking";
import {
  findRoomAt,
  draftCloseSnapM,
  legacyScaleToMetersPerPixel,
  mToMm,
  parseLengthToM,
  pointerPrefersDraftClose,
  resolveDraftPoint,
  isDisplayableRasterUnderlay,
  officialUnderlayDisplayVisible,
  officialDrawRoomAllowed,
  officialDxfEntitiesToWorld,
  officialDxfPolylineStrokePoints,
  officialRoomRingVertices,
  underlayWorldSize,
  VERTEX_DELETE_NO_TARGET_STATUS,
  commitDeletedRoomPolygon,
  commitStretchedRoomPolygon,
  deleteRoomVertex,
  moveRoomVertex,
  resolveOfficialEdgeInsert,
  officialWindowsOnStorey,
  officialWindowHostPolygon,
  officialWindowPlanEnds,
  officialWindowEdge,
  officialSkylightsOnStorey,
  officialFurnitureOnStorey,
  officialDisplayModelsOnStorey,
  officialDisplayModelWorld,
  officialMeshEdges,
  officialPlanConvexHull,
  officialFurniturePlanCorners,
  officialSkylightPlanRect,
  officialDoorsOnStorey,
  officialDoorPlanEnds,
  officialTaskAreasOf,
  officialOutdoorAreasOf,
  officialRoadsOf,
  officialRoadCarriagewayPolygon,
  officialRoadLaneDividerSegments,
  officialEscapeRoutesOf,
  officialEscapeRouteOutlinePolygon,
  officialAntiPanicAreasOf,
  officialObtrusiveObserversOf,
  buildIsoluxModel,
  officialCalcSurfacesOf,
  officialVerticalCalcSurfacesOf,
  officialTiltedCalcSurfacesOf,
  officialUgrUserObserversOf,
  pointInOrOnPolygon,
  buildChordRadiusArcSegment,
  expandDraftCornersWithArcs,
  previewArcIntermediates,
  previewCurveWallRefusalStatus,
  officialArcInteriorVertexIndices,
  isOfficialCircularArcChordEdge,
  type DrawArcSegmentMeta,
} from "@luxsim/project-io";
import { clientToSvgPoint } from "./svg-coords";
import { applyRoomDrag, ROOM_TRANSLATE_ENABLED, shouldBeginRoomDrag } from "@/lib/room-drag";
import {
  hitRoomEdgeInsert,
  hitRoomVertexHandle,
  officialVertexDeleteKeyAction,
  resolveVertexDeleteTarget,
  roomEdgeInsertAffordances,
  shouldBeginEdgeInsert,
  shouldBeginVertexStretch,
  vertexHandleRadiusM,
} from "@/lib/room-vertex-stretch";
import { applyStoreyDrag, isStoreyDragClick, shouldBeginStoreyDrag } from "@/lib/storey-drag";
import { applyDrawRoomBackspace, drawRoomEscapeAction } from "@/lib/draw-room-keys";
import {
  applyLineEndpointPick,
  EMPTY_LINE_PICK,
  isLinePickInProgress,
  linePickEscapeAction,
  type LinePickState,
} from "@/lib/line-array-pick";
import { roomUnionPickEscapeAction } from "@/lib/room-union-pick";
import {
  applyCircleCentrePick,
  EMPTY_CIRCLE_PICK,
  circlePickEscapeAction,
  isCircleCentrePicked,
  type CirclePickState,
} from "@/lib/circle-array-pick";
import {
  applyPolygonPathVertexPick,
  EMPTY_POLYGON_PATH_PICK,
  finishOpenPolygonPath,
  isCloseToPolygonPathStart,
  isPolygonPathComplete,
  isPolygonPathInProgress,
  polygonPathCloseSnapM,
  polygonPathEnterAction,
  polygonPathEscapeAction,
  worldMetresPerCssPixel,
  type PolygonPathPickState,
} from "@/lib/polygon-array-pick";
import {
  dxfObjectSnapRadiusM,
  officialDxfSnapEntities,
  pickDxfObjectSnap,
  type DxfSnapHit,
} from "@/lib/official-dxf-object-snap";
import {
  OFFICIAL_PLAN_VIEW_H,
  OFFICIAL_PLAN_VIEW_W,
  officialPlanFitTransform,
  officialPlanWorldBounds,
} from "@/lib/official-plan-world-bounds";
import {
  DEFAULT_PLAN_ZOOM,
  PLAN_PAN_BUTTON,
  planViewTransform,
  reanchorPlanViewAfterFitChange,
  type PlanFitBase,
  type PlanWorldAnchor,
} from "@/lib/plan-zoom";
import {
  topPlanZoomForSelection,
  type OfficialSelectionBounds,
} from "@/lib/official-zoom-selection";
import {
  visibleWorldAabbFromPlanScreen,
  type PlanAabb,
} from "@/lib/editor-calc-view";

export type TopViewQueryApi = {
  getVisibleWorldAabb: () => PlanAabb | null;
  /** Zoom to selection: fit the plan to a world box. Returns false if the view is not ready. */
  fitWorldBox?: (bounds: OfficialSelectionBounds) => boolean;
};
import { officialPlanIsoluxModels } from "@/lib/plan-falsecolor-layer";
import { paintStaticPlanLayer, PLAN_DXF_STROKE } from "@/lib/plan-static-raster";
import {
  officialPlanIsoluxPaintOrder,
  officialPlanRoomFillPaintOrder,
  officialPlanSurfaceOutlineVisibleRoomIds,
} from "@/lib/plan-shared-footprint-display";
import type { PhotometricData } from "@luxsim/photometry";
import { planSymbolGeom } from "./LuminaireBody";
import { normalizeRotationDeg, rotationDegFromPlanDelta } from "@/lib/fixture-rotation";

type Props = {
  scene: ProjectSceneV2;
  /** Top = look-down; Bottom = look-up (X-mirrored plan). */
  variant?: "top" | "bottom";
  underlayUrl?: string | null;
  dxfEntities?: DxfEntity[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onDropLuminaire: (luminaireId: string, x: number, y: number) => void;
  onMoveInstance: (instanceId: string, x: number, y: number) => void;
  onBeginMoveInstance?: (instanceId: string) => boolean;
  /** Top-view C0 arrow drag — heading in degrees, wrapped by the editor. */
  onRotateInstance?: (instanceId: string, rotationDeg: number) => void;
  onBeginRotateInstance?: (instanceId: string) => boolean;
  onDrawRoomPolygon: (points: Vec2[]) => void;
  onDrawStoreyContour?: (points: Vec2[]) => void;
  /** Curve-wall radius field (mm text) while Draw room / storey contour is active. */
  wallCurveRadiusMm?: string;
  /** Explicit curve-wall bulge side: +1 = left of previous→next (default), -1 = right. */
  wallCurveBulgeSide?: 1 | -1;
  /** Reports draft corner count so the parent can show the radius field only mid-draw. */
  onDrawingDraftCornerCountChange?: (count: number) => void;
  onDrawTaskAreaPolygon?: (points: Vec2[]) => void;
  onDrawOutdoorAreaPolygon?: (points: Vec2[]) => void;
  onDrawCalcSurfacePolygon?: (points: Vec2[]) => void;
  onDrawVerticalCalcSurfacePolyline?: (points: Vec2[]) => void;
  onDrawTiltedCalcSurfacePolygon?: (points: Vec2[]) => void;
  onMoveRoom?: (roomId: string, dx: number, dy: number) => void;
  onSetRoomPolygon?: (roomId: string, polygon: Vec2[], opts?: { discrete?: boolean }) => void;
  onVertexStretchStatus?: (status: string) => void;
  onMoveStorey?: (storeyId: string, dx: number, dy: number) => void;
  onSelectRoom?: (roomId: string) => void;
  onCalibratePoints?: (a: { x: number; y: number }, b: { x: number; y: number }) => void;
  /** Persist native pixel size (and migrate legacy scale) for older underlays. */
  onUnderlaySourceSize?: (widthPx: number, heightPx: number) => void;
  /** Array tool preview positions (world m, Top plan). */
  arrayPreview?: { x: number; y: number; rotationDeg: number }[];
  rcpProposals?: RcpDetectionProposal[];
  showRcpOverlay?: boolean;
  selectedRcpId?: string | null;
  photometry?: Record<string, PhotometricData>;
  /** Official Line-array click-to-pick (world m). */
  linePick?: LinePickState;
  linePickActive?: boolean;
  onLinePickChange?: (next: LinePickState) => void;
  /** Official Circle-array click-to-pick (world m). */
  circlePick?: CirclePickState;
  circlePickActive?: boolean;
  onCirclePickChange?: (next: CirclePickState) => void;
  /** Official Polygon-array custom path click-to-pick (world m). */
  polygonPick?: PolygonPathPickState;
  polygonPickActive?: boolean;
  onPolygonPickChange?: (next: PolygonPathPickState) => void;
  /** Official Union / Subtract / Intersect / XOR / Align / Distribute rooms pick (Select idle). */
  unionPickActive?: boolean;
  unionPickMode?: "union" | "subtract" | "intersect" | "xor" | "align" | "distribute";
  onUnionRoomPick?: (roomId: string) => void;
  onUnionPickCancel?: () => void;
  onDistributeApply?: () => void;
  /** Official Fillet corner pick (Select idle): room, then a corner handle. */
  filletPickActive?: boolean;
  onFilletPickRoom?: (roomId: string) => void;
  onFilletCornerPick?: (roomId: string, vertexIndex: number) => void;
  onFilletPickCancel?: () => void;
  /** Official Fillet all corners pick (Select idle): click a room to apply. */
  filletAllPickActive?: boolean;
  onFilletAllPickRoom?: (roomId: string) => void;
  onFilletAllPickCancel?: () => void;
  /** Calculation results for the plan isolux / value-label overlay. */
  results?: ResultsV2 | null;
  showFalseColor?: boolean;
  /** When false, omit the colour / greyscale field from the static plan bitmap. Isolines stay. */
  paintFalseColorField?: boolean;
  showIsolines?: boolean;
  showValueLabels?: boolean;
  falseColorScale?: FalseColorScale;
  /** Called after the static plan bitmap has been painted with the applied field. */
  onFalseColorFieldReady?: () => void;
  /** When false, hide lighting fixture symbols and do not let them take hits. Default shown. */
  showFixtures?: boolean;
  /** Show / hide object categories (furniture, openings, calculation objects, sensors and observers). Default all shown. */
  objectVisibility?: OfficialObjectVisibility;
  /** View-only: select is allowed, edit handles and moves are not. */
  readOnly?: boolean;
  /** When false, keep the plan mounted but ignore window shortcuts and pointer input. */
  active?: boolean;
  selectedWindowId?: string | null;
  onSelectWindow?: (id: string | null) => void;
  onAddWindowAt?: (point: Vec2, maxDistanceM: number) => void;
  onMoveWindowOffset?: (windowId: string, offsetM: number, opts?: { discrete?: boolean }) => void;
  onDeleteWindow?: (windowId: string) => void;
  onCancelAddWindow?: () => void;
  selectedDoorId?: string | null;
  onSelectDoor?: (id: string | null) => void;
  onAddDoorAt?: (point: Vec2, maxDistanceM: number) => void;
  onMoveDoorOffset?: (doorId: string, offsetM: number, opts?: { discrete?: boolean }) => void;
  onDeleteDoor?: (doorId: string) => void;
  onCancelAddDoor?: () => void;
  selectedSkylightId?: string | null;
  onSelectSkylight?: (id: string | null) => void;
  onAddSkylightAt?: (point: Vec2) => void;
  onMoveSkylightCenter?: (
    skylightId: string,
    center: { x: number; y: number },
    opts?: { discrete?: boolean }
  ) => void;
  onDeleteSkylight?: (skylightId: string) => void;
  onCancelAddSkylight?: () => void;
  selectedFurnitureId?: string | null;
  onSelectFurniture?: (id: string | null) => void;
  onAddFurnitureAt?: (point: Vec2) => void;
  onMoveFurnitureCenter?: (
    furnitureId: string,
    center: { x: number; y: number },
    opts?: { discrete?: boolean }
  ) => void;
  onDeleteFurniture?: (furnitureId: string) => void;
  onCancelAddFurniture?: () => void;
  /** Display-only imported 3D models (OBJ). */
  selectedDisplayModelId?: string | null;
  onSelectDisplayModel?: (id: string | null) => void;
  onPlaceDisplayModelAt?: (point: Vec2) => void;
  onMoveDisplayModelCenter?: (
    modelId: string,
    center: { x: number; y: number },
    opts?: { discrete?: boolean }
  ) => void;
  onDeleteDisplayModel?: (modelId: string) => void;
  onCancelPlaceDisplayModel?: () => void;
  selectedTaskAreaId?: string | null;
  onSelectTaskArea?: (id: string | null) => void;
  onDeleteTaskArea?: (taskAreaId: string) => void;
  onCancelDrawTaskArea?: () => void;
  selectedOutdoorAreaId?: string | null;
  onSelectOutdoorArea?: (id: string | null) => void;
  onDeleteOutdoorArea?: (outdoorAreaId: string) => void;
  onCancelDrawOutdoorArea?: () => void;
  onDrawRoadCentreLine?: (start: Vec2, end: Vec2) => void;
  selectedRoadId?: string | null;
  onSelectRoad?: (id: string | null) => void;
  onDeleteRoad?: (roadId: string) => void;
  onCancelDrawRoad?: () => void;
  onDrawEscapeRoutePolyline?: (points: Vec2[]) => void;
  selectedEscapeRouteId?: string | null;
  onSelectEscapeRoute?: (id: string | null) => void;
  onDeleteEscapeRoute?: (routeId: string) => void;
  onCancelDrawEscapeRoute?: () => void;
  onDrawAntiPanicAreaPolygon?: (points: Vec2[]) => void;
  selectedAntiPanicAreaId?: string | null;
  onSelectAntiPanicArea?: (id: string | null) => void;
  onDeleteAntiPanicArea?: (areaId: string) => void;
  onCancelDrawAntiPanicArea?: () => void;
  selectedCalcSurfaceId?: string | null;
  onSelectCalcSurface?: (id: string | null) => void;
  onDeleteCalcSurface?: (surfaceId: string) => void;
  onCancelDrawCalcSurface?: () => void;
  selectedVerticalCalcSurfaceId?: string | null;
  onSelectVerticalCalcSurface?: (id: string | null) => void;
  onDeleteVerticalCalcSurface?: (surfaceId: string) => void;
  onCancelDrawVerticalCalcSurface?: () => void;
  selectedTiltedCalcSurfaceId?: string | null;
  onSelectTiltedCalcSurface?: (id: string | null) => void;
  onDeleteTiltedCalcSurface?: (surfaceId: string) => void;
  onCancelDrawTiltedCalcSurface?: () => void;
  selectedUgrUserObserverId?: string | null;
  onSelectUgrUserObserver?: (id: string | null) => void;
  onPlaceUgrUserObserverAt?: (point: Vec2) => void;
  onPlaceObtrusiveObserverAt?: (point: Vec2) => void;
  onPlaceLightingSensorAt?: (point: Vec2) => void;
  onDrawSportsAreaPolygon?: (points: Vec2[]) => void;
  selectedLightingSensorId?: string | null;
  onSelectLightingSensor?: (id: string | null) => void;
  lightingSensors?: { id: string; roomId: string; position: Vec2; kind: string; coverageRadiusM?: number; name: string }[];
  selectedSportsAreaId?: string | null;
  onSelectSportsArea?: (id: string | null) => void;
  sportsAreas?: { id: string; storeyId: string; polygon: Vec2[]; name: string }[];
  selectedObtrusiveObserverId?: string | null;
  onSelectObtrusiveObserver?: (id: string | null) => void;
  onDeleteObtrusiveObserver?: (id: string) => void;
  onCancelPlaceObtrusiveObserver?: () => void;
  obtrusiveObserverResults?: { observerId: string; ev: number }[] | null;
  onMoveUgrUserObserverTo?: (observerId: string, point: Vec2) => void;
  onMoveLightingSensorTo?: (sensorId: string, point: Vec2) => void;
  onMoveObtrusiveObserverTo?: (observerId: string, point: Vec2) => void;
  onDeleteUgrUserObserver?: (observerId: string) => void;
  onCancelPlaceUgrUserObserver?: () => void;
  /** Optional API for Calc current view — visible plan AABB after pan/zoom. */
  viewQueryApiRef?: React.MutableRefObject<TopViewQueryApi | null>;
};

function isTypingField(el: EventTarget | null) {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
}

export function TopView2D({
  scene,
  variant = "top",
  underlayUrl,
  dxfEntities = [],
  selectedId,
  onSelect,
  onDropLuminaire,
  onMoveInstance,
  onBeginMoveInstance,
  onRotateInstance,
  onBeginRotateInstance,
  onDrawRoomPolygon,
  onDrawStoreyContour,
  wallCurveRadiusMm = "",
  wallCurveBulgeSide = 1,
  onDrawingDraftCornerCountChange,
  onDrawTaskAreaPolygon,
  onDrawOutdoorAreaPolygon,
  onDrawCalcSurfacePolygon,
  onDrawVerticalCalcSurfacePolyline,
  onDrawTiltedCalcSurfacePolygon,
  onMoveRoom,
  onSetRoomPolygon,
  onVertexStretchStatus,
  onMoveStorey,
  onSelectRoom,
  onCalibratePoints,
  onUnderlaySourceSize,
  arrayPreview = [],
  rcpProposals = [],
  showRcpOverlay = false,
  selectedRcpId = null,
  photometry,
  linePick,
  linePickActive = false,
  onLinePickChange,
  circlePick,
  circlePickActive = false,
  onCirclePickChange,
  polygonPick,
  polygonPickActive = false,
  onPolygonPickChange,
  unionPickActive = false,
  unionPickMode = "union",
  onUnionRoomPick,
  onUnionPickCancel,
  onDistributeApply,
  filletPickActive = false,
  onFilletPickRoom,
  onFilletCornerPick,
  onFilletPickCancel,
  filletAllPickActive = false,
  onFilletAllPickRoom,
  onFilletAllPickCancel,
  results = null,
  showFalseColor = true,
  paintFalseColorField,
  showIsolines = false,
  showValueLabels = false,
  showFixtures = true,
  objectVisibility = OFFICIAL_OBJECT_VISIBILITY_ALL_SHOWN,
  falseColorScale,
  onFalseColorFieldReady,
  readOnly = false,
  active = true,
  selectedWindowId = null,
  onSelectWindow,
  onAddWindowAt,
  onMoveWindowOffset,
  onDeleteWindow,
  onCancelAddWindow,
  selectedDoorId = null,
  onSelectDoor,
  onAddDoorAt,
  onMoveDoorOffset,
  onDeleteDoor,
  onCancelAddDoor,
  selectedSkylightId = null,
  onSelectSkylight,
  onAddSkylightAt,
  onMoveSkylightCenter,
  onDeleteSkylight,
  onCancelAddSkylight,
  selectedFurnitureId = null,
  onSelectFurniture,
  onAddFurnitureAt,
  onMoveFurnitureCenter,
  onDeleteFurniture,
  onCancelAddFurniture,
  selectedDisplayModelId = null,
  onSelectDisplayModel,
  onPlaceDisplayModelAt,
  onMoveDisplayModelCenter,
  onDeleteDisplayModel,
  onCancelPlaceDisplayModel,
  selectedTaskAreaId = null,
  onSelectTaskArea,
  onDeleteTaskArea,
  onCancelDrawTaskArea,
  selectedOutdoorAreaId = null,
  onSelectOutdoorArea,
  onDeleteOutdoorArea,
  onCancelDrawOutdoorArea,
  onDrawRoadCentreLine,
  selectedRoadId = null,
  onSelectRoad,
  onDeleteRoad,
  onCancelDrawRoad,
  onDrawEscapeRoutePolyline,
  selectedEscapeRouteId = null,
  onSelectEscapeRoute,
  onDeleteEscapeRoute,
  onCancelDrawEscapeRoute,
  onDrawAntiPanicAreaPolygon,
  selectedAntiPanicAreaId = null,
  onSelectAntiPanicArea,
  onDeleteAntiPanicArea,
  onCancelDrawAntiPanicArea,
  selectedCalcSurfaceId = null,
  onSelectCalcSurface,
  onDeleteCalcSurface,
  onCancelDrawCalcSurface,
  selectedVerticalCalcSurfaceId = null,
  onSelectVerticalCalcSurface,
  onDeleteVerticalCalcSurface,
  onCancelDrawVerticalCalcSurface,
  selectedTiltedCalcSurfaceId = null,
  onSelectTiltedCalcSurface,
  onDeleteTiltedCalcSurface,
  onCancelDrawTiltedCalcSurface,
  selectedUgrUserObserverId = null,
  onSelectUgrUserObserver,
  onPlaceUgrUserObserverAt,
  onPlaceObtrusiveObserverAt,
  onPlaceLightingSensorAt,
  onDrawSportsAreaPolygon,
  selectedLightingSensorId = null,
  onSelectLightingSensor,
  lightingSensors = [],
  selectedSportsAreaId = null,
  onSelectSportsArea,
  sportsAreas = [],
  selectedObtrusiveObserverId = null,
  onSelectObtrusiveObserver,
  onDeleteObtrusiveObserver,
  onCancelPlaceObtrusiveObserver,
  obtrusiveObserverResults = null,
  onMoveUgrUserObserverTo,
  onMoveLightingSensorTo,
  onMoveObtrusiveObserverTo,
  onDeleteUgrUserObserver,
  onCancelPlaceUgrUserObserver,
  viewQueryApiRef,
}: Props) {
  const anyFilletPickActive = filletPickActive || filletAllPickActive;
  const { tx } = useLocalizedText();
  const hostRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const panningRef = useRef(false);
  const [planView, setPlanView] = useState(DEFAULT_PLAN_ZOOM);
  const navGroupRef = useRef<SVGGElement | null>(null);
  const navSnapshotRef = useRef<HTMLCanvasElement | null>(null);
  const staticRasterRef = useRef<HTMLCanvasElement | null>(null);
  const staticPaintGenRef = useRef(0);
  const onFalseColorFieldReadyRef = useRef(onFalseColorFieldReady);
  onFalseColorFieldReadyRef.current = onFalseColorFieldReady;
  const underlayImageRef = useRef<HTMLImageElement | null>(null);
  const [underlayImageGen, setUnderlayImageGen] = useState(0);
  const liveViewRef = useRef(planView);
  const committedViewRef = useRef(planView);
  const [draft, setDraft] = useState<Vec2[]>([]);
  const [draftSegMeta, setDraftSegMeta] = useState<Array<DrawArcSegmentMeta | null>>([]);
  const [cursor, setCursor] = useState<Vec2 | null>(null);
  const [lengthBuf, setLengthBuf] = useState("");
  const [ortho, setOrtho] = useState(false);
  const [movingId, setMovingId] = useState<string | null>(null);
  const [rotatingId, setRotatingId] = useState<string | null>(null);
  const [movingRoomId, setMovingRoomId] = useState<string | null>(null);
  const [movingStoreyId, setMovingStoreyId] = useState<string | null>(null);
  const [stretchingVertex, setStretchingVertex] = useState<{ roomId: string; index: number } | null>(
    null
  );
  const [activeVertex, setActiveVertex] = useState<{ roomId: string; index: number } | null>(null);
  const lastPointerRef = useRef<{ clientX: number; clientY: number; world: Vec2 } | null>(null);
  const windowDragRef = useRef<{ id: string; a: Vec2; b: Vec2 } | null>(null);
  const doorDragRef = useRef<{ id: string; a: Vec2; b: Vec2 } | null>(null);
  const grabOffset = useRef({ x: 0, y: 0 });
  const roomDragOrigin = useRef<Vec2 | null>(null);
  const roomDragApplied = useRef<Vec2>({ x: 0, y: 0 });
  const storeyDragOrigin = useRef<Vec2 | null>(null);
  const storeyDragApplied = useRef<Vec2>({ x: 0, y: 0 });
  const storeyDragClientOrigin = useRef<{ x: number; y: number } | null>(null);
  const storeyDragMoved = useRef(false);
  const calib = useRef<{ x: number; y: number } | null>(null);
  const roadPick = useRef<{ x: number; y: number } | null>(null);
  const [resolvedSource, setResolvedSource] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [lineCursor, setLineCursor] = useState<{ x: number; y: number } | null>(null);
  const [polygonCursor, setPolygonCursor] = useState<{ x: number; y: number } | null>(null);
  const snapMarkerRef = useRef<DxfSnapMarkerApi | null>(null);
  const polygonPickRef = useRef<PolygonPathPickState>(polygonPick ?? EMPTY_POLYGON_PATH_PICK);
  polygonPickRef.current = polygonPick ?? EMPTY_POLYGON_PATH_PICK;

  const storeyId = scene.ui.activeStoreyId;
  const rooms = useMemo(
    () => scene.rooms.filter((r) => r.storeyId === storeyId),
    [scene.rooms, storeyId]
  );
  const instances = useMemo(
    () => scene.instances.filter((i) => i.storeyId === storeyId),
    [scene.instances, storeyId]
  );
  const underlay = scene.underlays.find((u) => u.storeyId === storeyId);
  const gridSnapEnabled = variant === "top" && officialGridSnapEnabled(scene.ui);
  const gridSnapSpacingM = officialGridSnapSpacingM(scene.ui);
  const polarTrackingEnabled = variant === "top" && officialPolarTrackingEnabled(scene.ui);
  const polarTrackingIncrementDeg = officialPolarTrackingIncrementDeg(scene.ui);
  const drawingContour = scene.ui.tool === "drawStoreyContour";
  const drawingTaskArea = scene.ui.tool === "drawTaskArea";
  const drawingOutdoorArea = scene.ui.tool === "drawOutdoorArea";
  const drawingRoad = scene.ui.tool === "drawRoad";
  const drawingEscapeRoute = scene.ui.tool === "drawEscapeRoute";
  const drawingAntiPanicArea = scene.ui.tool === "drawAntiPanicArea";
  const drawingSportsArea = scene.ui.tool === "drawSportsArea";
  const drawingCalcSurface = scene.ui.tool === "drawCalcSurface";
  const drawingVerticalCalcSurface = scene.ui.tool === "drawVerticalCalcSurface";
  const drawingTiltedCalcSurface = scene.ui.tool === "drawTiltedCalcSurface";
  const drawing =
    ((scene.ui.tool === "drawRoom" || drawingContour) &&
      officialDrawRoomAllowed(underlay)) ||
    drawingTaskArea ||
    drawingOutdoorArea ||
    drawingCalcSurface ||
    drawingVerticalCalcSurface ||
    drawingTiltedCalcSurface ||
    drawingEscapeRoute ||
    drawingAntiPanicArea ||
    drawingSportsArea;
  const activeStorey = scene.storeys.find((s) => s.id === storeyId);
  const storeyOutlines = useMemo(
    () => (activeStorey?.outline ? [activeStorey.outline] : []),
    [activeStorey?.outline]
  );

  const sourceWidthPx = underlay?.sourceWidthPx ?? resolvedSource?.width;
  const sourceHeightPx = underlay?.sourceHeightPx ?? resolvedSource?.height;

  useEffect(() => {
    setResolvedSource(null);
  }, [underlay?.id, underlayUrl]);

  useEffect(() => {
    if (!drawing) {
      setDraft([]);
      setDraftSegMeta([]);
      setCursor(null);
      setLengthBuf("");
    }
  }, [drawing]);

  useEffect(() => {
    onDrawingDraftCornerCountChange?.(drawing ? draft.length : 0);
  }, [drawing, draft.length, onDrawingDraftCornerCountChange]);

  useEffect(() => {
    if (!linePickActive) setLineCursor(null);
  }, [linePickActive]);

  useEffect(() => {
    if (!polygonPickActive) setPolygonCursor(null);
  }, [polygonPickActive]);

  const fitAnchorRef = useRef<{
    fit: PlanFitBase;
    world: PlanWorldAnchor;
  } | null>(null);

  useEffect(() => {
    setPlanView(DEFAULT_PLAN_ZOOM);
    fitAnchorRef.current = null;
  }, [storeyId]);

  useEffect(() => {
    if (!underlayUrl || !underlay) return;
    if (
      typeof underlay.sourceWidthPx === "number" &&
      typeof underlay.sourceHeightPx === "number" &&
      underlay.sourceWidthPx > 0 &&
      underlay.sourceHeightPx > 0
    ) {
      return;
    }
    if (!isDisplayableRasterUnderlay(underlay)) return;

    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      const width = img.naturalWidth;
      const height = img.naturalHeight;
      if (!(width > 0 && height > 0)) return;
      setResolvedSource({ width, height });
      onUnderlaySourceSize?.(width, height);
    };
    img.onerror = () => {
      /* PDF or unsupported raster — leave underlay unset */
    };
    img.src = underlayUrl;
    return () => {
      cancelled = true;
    };
  }, [underlay, underlayUrl, onUnderlaySourceSize]);

  useEffect(() => {
    if (!underlayUrl || !underlay || !isDisplayableRasterUnderlay(underlay)) {
      underlayImageRef.current = null;
      setUnderlayImageGen((n) => n + 1);
      return;
    }
    const img = new Image();
    img.decoding = "async";
    underlayImageRef.current = img;
    const mark = () => setUnderlayImageGen((n) => n + 1);
    img.onload = mark;
    img.onerror = mark;
    img.src = underlayUrl;
    return () => {
      if (underlayImageRef.current === img) underlayImageRef.current = null;
    };
  }, [underlay, underlayUrl]);

  const underlaySize = useMemo(() => {
    if (!underlay || !(sourceWidthPx && sourceHeightPx)) return null;
    return underlayWorldSize({
      sourceWidthPx,
      sourceHeightPx,
      metersPerUnit:
        underlay.sourceWidthPx && underlay.sourceHeightPx
          ? underlay.metersPerUnit
          : legacyScaleToMetersPerPixel(underlay.metersPerUnit, sourceWidthPx),
    });
  }, [underlay, sourceWidthPx, sourceHeightPx]);

  const world = useMemo(
    () => officialPlanWorldBounds({ rooms, dxfEntities, underlay, underlaySize, storeyOutlines }),
    [rooms, dxfEntities, underlay, underlaySize, storeyOutlines]
  );

  const { viewW, viewH } = useViewElementSize(
    hostRef,
    OFFICIAL_PLAN_VIEW_W,
    OFFICIAL_PLAN_VIEW_H
  );
  const { scale: fitScale, ox: fitOx, oy: fitOy } = officialPlanFitTransform(world, viewW, viewH);

  useLayoutEffect(() => {
    const nextFit: PlanFitBase = { fitOx, fitOy, fitScale, viewW, viewH };
    const nextWorld: PlanWorldAnchor = {
      minX: world.minX,
      minY: world.minY,
      depth: world.depth,
    };
    const prev = fitAnchorRef.current;
    fitAnchorRef.current = { fit: nextFit, world: nextWorld };
    if (!prev) return;
    const live = liveViewRef.current;
    const next = reanchorPlanViewAfterFitChange(
      live,
      prev.fit,
      prev.world,
      nextFit,
      nextWorld
    );
    if (next === live) return;
    liveViewRef.current = next;
    committedViewRef.current = next;
    setPlanView(next);
  }, [fitOx, fitOy, fitScale, viewW, viewH, world.minX, world.minY, world.depth]);

  const { scale, ox, oy } = planViewTransform(fitOx, fitOy, fitScale, viewW, viewH, planView);
  const gridLines = useMemo(() => {
    if (!gridSnapEnabled || !(scale > 0)) return null;
    const box = visibleWorldAabbFromPlanScreen(world, { scale, ox, oy }, viewW, viewH);
    const marginM = Math.max(box.maxX - box.minX, box.maxY - box.minY) * 0.25;
    const lines = gridSnapDisplayLines(box, gridSnapSpacingM, scale, marginM);
    return {
      ...lines,
      box: {
        minX: box.minX - marginM,
        maxX: box.maxX + marginM,
        minY: box.minY - marginM,
        maxY: box.maxY + marginM,
      },
    };
  }, [gridSnapEnabled, gridSnapSpacingM, world, scale, ox, oy, viewW, viewH]);
  /**
   * Look-down plan: +X right, +Y up (north), matching world coordinates,
   * the 3D view, and a typical CAD / lighting-plan top view.
   * Do not mirror X — that flipped the floor plate relative to 3D.
   */
  const toScreen = (x: number, y: number) => ({
    x: ox + (x - world.minX) * scale,
    y: oy + (world.minY + world.depth - y) * scale,
  });

  const toWorld = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const { x: svgX, y: svgY } = clientToSvgPoint(svg, clientX, clientY);
    const live = planViewTransform(fitOx, fitOy, fitScale, viewW, viewH, liveViewRef.current);
    return {
      x: world.minX + (svgX - live.ox) / live.scale,
      y: world.minY + world.depth - (svgY - live.oy) / live.scale,
    };
  };

  useEffect(() => {
    if (!viewQueryApiRef) return;
    viewQueryApiRef.current = {
      getVisibleWorldAabb: () => {
        const live = planViewTransform(fitOx, fitOy, fitScale, viewW, viewH, liveViewRef.current);
        if (!(live.scale > 0) || !(viewW > 0) || !(viewH > 0)) return null;
        return visibleWorldAabbFromPlanScreen(world, live, viewW, viewH);
      },
      fitWorldBox: (bounds) => {
        const next = topPlanZoomForSelection(bounds, {
          world,
          fitOx,
          fitOy,
          fitScale,
          viewW,
          viewH,
        });
        if (!next) return false;
        liveViewRef.current = next;
        committedViewRef.current = next;
        setPlanView(next);
        return true;
      },
    };
    return () => {
      viewQueryApiRef.current = null;
    };
  }, [viewQueryApiRef, fitOx, fitOy, fitScale, viewW, viewH, world]);

  function offsetAlongSegment(a: Vec2, b: Vec2, point: Vec2): number {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    if (!(len2 > 0)) return 0;
    const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / len2));
    return Math.sqrt(len2) * t;
  }

  function addWindowPickDistanceM(clientX: number, clientY: number): number {
    return Math.max(0.2, 12 * worldMetresPerCssPixel(toWorld, clientX, clientY));
  }

  const storeyWindows = officialWindowsOnStorey(scene, storeyId);
  const storeySkylights = officialSkylightsOnStorey(scene, storeyId);
  const storeyFurniture = officialFurnitureOnStorey(scene, storeyId);
  const storeyDisplayModels = officialDisplayModelsOnStorey(scene, storeyId);
  const storeyTaskAreas = useMemo(
    () => officialTaskAreasOf(scene).filter((t) => t.storeyId === storeyId),
    [scene.taskAreas, storeyId]
  );
  const storeyOutdoorAreas = useMemo(
    () => officialOutdoorAreasOf(scene).filter((a) => a.storeyId === storeyId),
    [scene.outdoorAreas, storeyId]
  );

  const storeyRoads = useMemo(
    () => officialRoadsOf(scene).filter((r) => r.storeyId === storeyId),
    [scene.roads, storeyId]
  );

  const storeyEscapeRoutes = useMemo(
    () => officialEscapeRoutesOf(scene).filter((r) => r.storeyId === storeyId),
    [scene.escapeRoutes, storeyId]
  );
  const storeyAntiPanicAreas = useMemo(
    () => officialAntiPanicAreasOf(scene).filter((a) => a.storeyId === storeyId),
    [scene.antiPanicAreas, storeyId]
  );
  const storeyObtrusiveObservers = useMemo(
    () => officialObtrusiveObserversOf(scene).filter((o) => o.storeyId === storeyId),
    [scene.obtrusiveObservers, storeyId]
  );
  const storeyCalcSurfaces = useMemo(
    () => officialCalcSurfacesOf(scene).filter((s) => s.storeyId === storeyId),
    [scene.calcSurfaces, storeyId]
  );
  const storeyVerticalCalcSurfaces = useMemo(
    () => officialVerticalCalcSurfacesOf(scene).filter((s) => s.storeyId === storeyId),
    [scene.verticalCalcSurfaces, storeyId]
  );
  const storeyTiltedCalcSurfaces = useMemo(
    () => officialTiltedCalcSurfacesOf(scene).filter((s) => s.storeyId === storeyId),
    [scene.tiltedCalcSurfaces, storeyId]
  );
  const storeyUgrUserObservers = useMemo(() => {
    const out: { roomId: string; observer: ReturnType<typeof officialUgrUserObserversOf>[number] }[] = [];
    for (const room of scene.rooms) {
      if (room.storeyId !== storeyId) continue;
      for (const observer of officialUgrUserObserversOf(room)) {
        out.push({ roomId: room.id, observer });
      }
    }
    return out;
  }, [scene.rooms, storeyId]);
  const storeyDoors = officialDoorsOnStorey(scene, storeyId);

  const dxfWorldEntities = useMemo(
    () => officialDxfEntitiesToWorld(dxfEntities, underlay),
    [dxfEntities, underlay]
  );
  const dxfStrokePolylines = useMemo(
    () =>
      dxfWorldEntities.map((ent) => officialDxfPolylineStrokePoints(ent)).filter((pts) => pts.length >= 2),
    [dxfWorldEntities]
  );
  const snapEntities = officialDxfSnapEntities(underlay, dxfWorldEntities);
  const perpendicularSnapEnabled =
    variant === "top" && officialPerpendicularSnapEnabled(scene.ui);
  // Full source linework, independent of the display-only Show plan toggle.
  const perpendicularSnapSegments = useMemo(
    () =>
      perpendicularSnapEnabled && snapEntities.length > 0
        ? collectPerpendicularSnapSegments(snapEntities)
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [perpendicularSnapEnabled, dxfWorldEntities, underlay]
  );

  /**
   * Official perpendicular snap candidate for a draft pointer relative to the
   * previous draft point, or null.
   */
  function perpendicularLockFor(
    previousPoint: Vec2 | null,
    lp: { clientX: number; clientY: number; world: Vec2 } | null
  ): PerpendicularSnapHit | null {
    if (!perpendicularSnapEnabled || !drawing || !previousPoint || !lp) return null;
    if (perpendicularSnapSegments.length === 0) return null;
    return perpendicularSnapLock(
      previousPoint,
      lp.world,
      perpendicularSnapSegments,
      perpendicularSnapRadiusM(worldMetresPerCssPixel(toWorld, lp.clientX, lp.clientY))
    );
  }

  function snappedWorldAt(
    clientX: number,
    clientY: number
  ): { x: number; y: number; hit: DxfSnapHit | null; grid: boolean } {
    const raw = toWorld(clientX, clientY);
    if (snapEntities.length > 0) {
      const radiusM = dxfObjectSnapRadiusM(worldMetresPerCssPixel(toWorld, clientX, clientY));
      const hit = pickDxfObjectSnap(raw, snapEntities, radiusM);
      // DXF object snap inside the 8 CSS px aperture wins over grid snap.
      if (hit) return { x: hit.point.x, y: hit.point.y, hit, grid: false };
    }
    if (gridSnapEnabled) {
      const g = nearestGridSnapIntersection(raw, gridSnapSpacingM);
      return { x: g.x, y: g.y, hit: null, grid: true };
    }
    return { ...raw, hit: null, grid: false };
  }

  /** Marker for a snapped Top pick: object-snap kind, or the distinct grid-snap marker. */
  function snapMarkerFor(snapped: { x: number; y: number; hit: DxfSnapHit | null; grid: boolean }): PlanSnapMarkerHit | null {
    if (snapped.hit) return snapped.hit;
    if (snapped.grid) return { kind: "grid", point: { x: snapped.x, y: snapped.y } };
    return null;
  }

  /**
   * Draft (Draw room / contour / task area / calc surface) hover marker.
   * A typed length locks the point off the grid, so no grid marker. Otherwise
   * a grid hit is marked at the point that will be committed, i.e. after
   * Shift ortho projects it onto the horizontal / vertical line from the last
   * corner (which stays on the nearest grid line of the free axis).
   */
  /**
   * True when official perpendicular snap owns the draft point for the current
   * pointer (no close, no discrete endpoint / midpoint / intersection in range).
   * Used to hide the hover object / grid marker so only the perpendicular
   * guide and marker are shown.
   */
  function perpendicularOwnsDraftPoint(lastPoint: Vec2 | null): boolean {
    const lp = lastPointerRef.current;
    if (!lp || !lastPoint) return false;
    const candidate = perpendicularLockFor(lastPoint, lp);
    if (!candidate) return false;
    const closeNow =
      drawing &&
      !drawingVerticalCalcSurface && !drawingEscapeRoute &&
      pointerPrefersDraftClose(
        lp.world,
        draft[0],
        draft.length,
        draftCloseSnapM(worldMetresPerCssPixel(toWorld, lp.clientX, lp.clientY))
      );
    return (
      officialDraftSnapOwner({
        prefersClose: closeNow,
        objectSnapKind: snappedWorldAt(lp.clientX, lp.clientY).hit?.kind ?? null,
        perpendicularLocked: true,
        ortho: false,
        polarLocked: false,
        gridLocked: false,
      }) === "perpendicular"
    );
  }

  function draftMarkerFor(
    snapped: { x: number; y: number; hit: DxfSnapHit | null; grid: boolean },
    lastPoint: Vec2 | null,
    shiftKey: boolean
  ): PlanSnapMarkerHit | null {
    if (perpendicularOwnsDraftPoint(lastPoint)) return null;
    if (snapped.hit) return snapped.hit;
    if (!snapped.grid) return null;
    const locked = parseLengthToM(lengthBuf);
    if (locked != null && locked > 0) return null;
    if (polarOwnsDraftPoint(lastPoint, shiftKey)) return null;
    const point = lastPoint
      ? resolveDraftPoint(lastPoint, { x: snapped.x, y: snapped.y }, null, shiftKey || ortho)
      : { x: snapped.x, y: snapped.y };
    return { kind: "grid", point };
  }

  /**
   * True when official polar tracking (not object snap / Shift ortho / close)
   * would lock the draft point for the current pointer. Used to hide the grid
   * marker so only the polar guide marks the point.
   */
  function polarOwnsDraftPoint(lastPoint: Vec2 | null, shiftKey: boolean): boolean {
    const lp = lastPointerRef.current;
    if (!polarTrackingEnabled || !drawing || !lastPoint || !lp) return false;
    if (shiftKey || ortho) return false;
    if (
      !drawingVerticalCalcSurface && !drawingEscapeRoute &&
      pointerPrefersDraftClose(lp.world, draft[0], draft.length, draftCloseSnapM(worldMetresPerCssPixel(toWorld, lp.clientX, lp.clientY)))
    ) {
      return false;
    }
    if (snappedWorldAt(lp.clientX, lp.clientY).hit) return false;
    return (
      polarTrackingLock(
        lastPoint,
        lp.world,
        polarTrackingIncrementDeg,
        worldMetresPerCssPixel(toWorld, lp.clientX, lp.clientY)
      ) != null
    );
  }

  const radiusM = parseLengthToM(lengthBuf);
  const last = draft[draft.length - 1] ?? null;
  const lastPointer = lastPointerRef.current;
  const closeSnapM = lastPointer
    ? draftCloseSnapM(worldMetresPerCssPixel(toWorld, lastPointer.clientX, lastPointer.clientY))
    : draftCloseSnapM(0);
  const rawPointer = lastPointer?.world ?? cursor;
  const prefersClose = pointerPrefersDraftClose(
    rawPointer ?? { x: 0, y: 0 },
    draft[0],
    draft.length,
    closeSnapM
  );
  // A typed length locks the distance. Its direction still follows a DXF object
  // snap in range (as before grid snap). Grid snap must not steer that direction,
  // so a grid hit falls back to the unsnapped pointer.
  const typedLengthLocked = radiusM != null && radiusM > 0;
  let pointerSnap: { x: number; y: number; hit: DxfSnapHit | null; grid: boolean } | null = null;
  let previewDirection = cursor;
  if (typedLengthLocked && lastPointer) {
    pointerSnap = snappedWorldAt(lastPointer.clientX, lastPointer.clientY);
    previewDirection = pointerSnap.hit ? { x: pointerSnap.x, y: pointerSnap.y } : lastPointer.world;
  }
  // Official polar tracking (drafts only, needs a previous point). Priority after
  // closing on the start: DXF object snap in range > Shift ortho > polar > grid > raw.
  // A typed-length direction may follow a polar lock, but never grid snap.
  let polarLock: PolarTrackingLock | null = null;
  if (
    polarTrackingEnabled &&
    drawing &&
    last &&
    lastPointer &&
    !prefersClose &&
    !ortho
  ) {
    if (!pointerSnap) pointerSnap = snappedWorldAt(lastPointer.clientX, lastPointer.clientY);
    if (!pointerSnap.hit) {
      polarLock = polarTrackingLock(
        last,
        lastPointer.world,
        polarTrackingIncrementDeg,
        worldMetresPerCssPixel(toWorld, lastPointer.clientX, lastPointer.clientY)
      );
    }
  }
  if (polarLock) previewDirection = polarLock.point;
  // Official perpendicular snap (drafts only, needs a previous point). Inserted
  // between discrete DXF snaps (endpoint / midpoint / intersection) and the
  // nearest-on-segment object snap. Shift ortho is skipped only when
  // perpendicular itself owns the point; nearest-vs-Shift is unchanged.
  const perpendicularCandidate = perpendicularLockFor(last, lastPointer);
  if (!pointerSnap && lastPointer && drawing && last) {
    pointerSnap = snappedWorldAt(lastPointer.clientX, lastPointer.clientY);
  }
  const draftSnapOwner = officialDraftSnapOwner({
    prefersClose: drawing && !drawingVerticalCalcSurface && !drawingEscapeRoute && prefersClose,
    objectSnapKind: pointerSnap?.hit?.kind ?? null,
    perpendicularLocked: perpendicularCandidate != null,
    ortho,
    polarLocked: polarLock != null,
    gridLocked: Boolean(pointerSnap?.grid),
  });
  const perpendicularLock =
    draftSnapOwner === "perpendicular" ? perpendicularCandidate : null;
  if (perpendicularLock) {
    previewDirection = perpendicularLock.point;
    // Perpendicular is above polar: no polar guide when it owns the point.
    polarLock = null;
  }
  const previewOrtho = ortho && !perpendicularLock;
  const preview = prefersClose
    ? draft[0]!
    : last && previewDirection
      ? resolveDraftPoint(last, previewDirection, radiusM, previewOrtho)
      : cursor;

  const willClose = Boolean(
    drawing &&
      !drawingVerticalCalcSurface && !drawingEscapeRoute &&
      prefersClose &&
      draft[0] &&
      last &&
      preview
  );

  const curveWallDrawing =
    (scene.ui.tool === "drawRoom" || drawingContour) && officialDrawRoomAllowed(underlay);
  const wallCurveRadiusM = curveWallDrawing ? parseLengthToM(wallCurveRadiusMm) : null;
  // The bulge side comes only from the explicit Bulge left / Bulge right choice,
  // never from the pointer (the pointer usually lies on the chord).
  const wallCurveSide: 1 | -1 = wallCurveBulgeSide === -1 ? -1 : 1;

  // Live preview: when a curve radius is set but the rubber-band (or closing)
  // chord is too long, show the same refusal as commit — and clear it again
  // when the radius is valid or blank so the normal drawing hint returns.
  const curvePreviewEnd =
    willClose && draft[0] ? draft[0] : preview;
  const curvePreviewRefusal =
    curveWallDrawing &&
    last &&
    curvePreviewEnd &&
    wallCurveRadiusM != null &&
    wallCurveRadiusM > 0
      ? previewCurveWallRefusalStatus(
          last,
          curvePreviewEnd,
          wallCurveRadiusM,
          last,
          wallCurveSide
        )
      : null;
  const curveRefusalPostedRef = useRef(false);
  useEffect(() => {
    if (!drawing || !curveWallDrawing) {
      if (curveRefusalPostedRef.current) {
        onVertexStretchStatus?.("");
        curveRefusalPostedRef.current = false;
      }
      return;
    }
    if (curvePreviewRefusal) {
      onVertexStretchStatus?.(curvePreviewRefusal);
      curveRefusalPostedRef.current = true;
      return;
    }
    if (curveRefusalPostedRef.current) {
      onVertexStretchStatus?.("");
      curveRefusalPostedRef.current = false;
    }
  }, [
    drawing,
    curveWallDrawing,
    curvePreviewRefusal,
    onVertexStretchStatus,
  ]);

  function clearDraftState() {
    setDraft([]);
    setDraftSegMeta([]);
    setCursor(null);
    setLengthBuf("");
  }

  function finishDraft(points: Vec2[]) {
    if (drawingContour && onDrawStoreyContour) onDrawStoreyContour(points);
    else if (drawingTaskArea && onDrawTaskAreaPolygon) onDrawTaskAreaPolygon(points);
    else if (drawingAntiPanicArea && onDrawAntiPanicAreaPolygon) onDrawAntiPanicAreaPolygon(points);
    else if (drawingSportsArea && onDrawSportsAreaPolygon) onDrawSportsAreaPolygon(points);
    else if (drawingOutdoorArea && onDrawOutdoorAreaPolygon) onDrawOutdoorAreaPolygon(points);
    else if (drawingCalcSurface && onDrawCalcSurfacePolygon) onDrawCalcSurfacePolygon(points);
    else if (drawingTiltedCalcSurface && onDrawTiltedCalcSurfacePolygon) {
      onDrawTiltedCalcSurfacePolygon(points);
    } else if (drawingVerticalCalcSurface && onDrawVerticalCalcSurfacePolyline) {
      onDrawVerticalCalcSurfacePolyline(points);
    } else if (drawingEscapeRoute && onDrawEscapeRoutePolyline) {
      onDrawEscapeRoutePolyline(points);
    } else onDrawRoomPolygon(points);
    clearDraftState();
  }

  function finishClosedDraft(corners: Vec2[], openMeta: Array<DrawArcSegmentMeta | null>) {
    let closing: DrawArcSegmentMeta | null = null;
    if (
      curveWallDrawing &&
      wallCurveRadiusM != null &&
      wallCurveRadiusM > 0 &&
      corners.length >= 3
    ) {
      const a = corners[corners.length - 1]!;
      const b = corners[0]!;
      const built = buildChordRadiusArcSegment(a, b, wallCurveRadiusM, a, wallCurveSide);
      if (!built.ok) {
        onVertexStretchStatus?.(built.status);
        return;
      }
      closing = { radiusM: wallCurveRadiusM, side: built.side };
    }
    const expanded = curveWallDrawing
      ? expandDraftCornersWithArcs(corners, openMeta, closing)
      : corners;
    finishDraft(expanded);
  }

  function commitPoint(raw: Vec2) {
    const start = draft[0];
    const pointer = rawPointer ?? raw;
    if (
      !drawingVerticalCalcSurface && !drawingEscapeRoute &&
      start &&
      pointerPrefersDraftClose(pointer, start, draft.length, closeSnapM)
    ) {
      finishClosedDraft(draft, draftSegMeta);
      return;
    }
    const last = draft[draft.length - 1];
    if (curveWallDrawing && last && wallCurveRadiusM != null && wallCurveRadiusM > 0) {
      const built = buildChordRadiusArcSegment(last, raw, wallCurveRadiusM, last, wallCurveSide);
      if (!built.ok) {
        onVertexStretchStatus?.(built.status);
        return;
      }
      setDraftSegMeta((m) => [...m, { radiusM: wallCurveRadiusM, side: built.side }]);
    } else if (curveWallDrawing && last) {
      setDraftSegMeta((m) => [...m, null]);
    }
    setDraft((pts) => [...pts, raw]);
    setLengthBuf("");
  }

  useEffect(() => {
    if (!active || !drawing) return;
    const onKey = (e: KeyboardEvent) => {
      if (isTypingField(e.target)) return;
      if (e.key === "Shift") {
        setOrtho(true);
        return;
      }
      if (e.key === "Escape") {
        if (drawRoomEscapeAction(lengthBuf, draft.length) === "pass") return;
        e.preventDefault();
        e.stopImmediatePropagation();
        clearDraftState();
        return;
      }
      if (e.key === "Backspace") {
        e.preventDefault();
        const next = applyDrawRoomBackspace(lengthBuf, draft);
        setLengthBuf(next.lengthBuf);
        if (next.draft.length < draft.length) {
          setDraftSegMeta((m) => m.slice(0, Math.max(0, next.draft.length - 1)));
        }
        setDraft(next.draft);
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        if ((drawingVerticalCalcSurface || drawingEscapeRoute) && draft.length >= 2) {
          finishDraft(draft);
          return;
        }
        if (willClose && draft.length >= 3) {
          finishClosedDraft(draft, draftSegMeta);
          return;
        }
        if (last && preview) commitPoint(preview);
        return;
      }
      if (e.key === "." || e.key === ",") {
        e.preventDefault();
        setLengthBuf((s) => (s.includes(".") ? s : `${s}.`));
        return;
      }
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        setLengthBuf((s) => s + e.key);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.key === "Shift") setOrtho(false);
    };
    window.addEventListener("keydown", onKey, { capture: true });
    window.addEventListener("keyup", onUp);
    return () => {
      window.removeEventListener("keydown", onKey, { capture: true });
      window.removeEventListener("keyup", onUp);
    };
    // commitPoint uses latest draft/preview via closure; lengthBuf + draft keep it current
  }, [active, drawing, drawingContour, drawingVerticalCalcSurface, drawingEscapeRoute, lengthBuf, last, preview, draft, willClose]);

  useEffect(() => {
    setActiveVertex((current) => {
      if (!current) return current;
      if (current.roomId !== scene.ui.activeRoomId) return null;
      const room = scene.rooms.find((r) => r.id === current.roomId);
      if (!room) return null;
      if (current.index >= officialRoomRingVertices(room.polygon).length) return null;
      return current;
    });
  }, [scene.ui.activeRoomId, scene.rooms]);

  useEffect(() => {
    if (!active || drawing) return;
    const onKey = (e: KeyboardEvent) => {
      if (isTypingField(e.target)) return;
      if (e.key === "Escape" && scene.ui.tool === "addWindow") {
        e.preventDefault();
        onCancelAddWindow?.();
        return;
      }
      if (e.key === "Escape" && scene.ui.tool === "addDoor") {
        e.preventDefault();
        onCancelAddDoor?.();
        return;
      }
      if (e.key === "Escape" && scene.ui.tool === "addSkylight") {
        e.preventDefault();
        onCancelAddSkylight?.();
        return;
      }
      if (e.key === "Escape" && scene.ui.tool === "placeDisplayModel") {
        e.preventDefault();
        onCancelPlaceDisplayModel?.();
        return;
      }
      if (e.key === "Escape" && scene.ui.tool === "addFurniture") {
        e.preventDefault();
        onCancelAddFurniture?.();
        return;
      }
      if (e.key === "Escape" && scene.ui.tool === "drawTaskArea") {
        e.preventDefault();
        onCancelDrawTaskArea?.();
        return;
      }
      if (e.key === "Escape" && scene.ui.tool === "drawOutdoorArea") {
        e.preventDefault();
        onCancelDrawOutdoorArea?.();
        return;
      }
      if (e.key === "Escape" && scene.ui.tool === "drawRoad") {
        e.preventDefault();
        roadPick.current = null;
        onCancelDrawRoad?.();
        return;
      }
      if (e.key === "Escape" && scene.ui.tool === "drawEscapeRoute") {
        e.preventDefault();
        onCancelDrawEscapeRoute?.();
        return;
      }
      if (e.key === "Escape" && scene.ui.tool === "drawAntiPanicArea") {
        clearDraftState();
        onCancelDrawAntiPanicArea?.();
        return;
      }
      if (e.key === "Escape" && scene.ui.tool === "drawCalcSurface") {
        e.preventDefault();
        onCancelDrawCalcSurface?.();
        return;
      }
      if (e.key === "Escape" && scene.ui.tool === "drawTiltedCalcSurface") {
        e.preventDefault();
        onCancelDrawTiltedCalcSurface?.();
        return;
      }
      if (e.key === "Escape" && scene.ui.tool === "drawVerticalCalcSurface") {
        e.preventDefault();
        onCancelDrawVerticalCalcSurface?.();
        return;
      }
      if (e.key === "Escape" && scene.ui.tool === "placeUgrObserver") {
        e.preventDefault();
        onCancelPlaceUgrUserObserver?.();
        return;
      }
      if (e.key === "Escape" && scene.ui.tool === "placeObtrusiveObserver") {
        onCancelPlaceObtrusiveObserver?.();
        return;
      }
      if (
        (e.key === "Delete" || e.key === "Backspace") &&
        selectedSkylightId &&
        onDeleteSkylight &&
        !readOnly
      ) {
        e.preventDefault();
        onDeleteSkylight(selectedSkylightId);
        return;
      }
      if (
        (e.key === "Delete" || e.key === "Backspace") &&
        selectedFurnitureId &&
        onDeleteFurniture &&
        !readOnly
      ) {
        e.preventDefault();
        onDeleteFurniture(selectedFurnitureId);
        return;
      }
      if (
        (e.key === "Delete" || e.key === "Backspace") &&
        selectedDisplayModelId &&
        onDeleteDisplayModel &&
        !readOnly
      ) {
        e.preventDefault();
        onDeleteDisplayModel(selectedDisplayModelId);
        return;
      }
      if (
        (e.key === "Delete" || e.key === "Backspace") &&
        selectedTaskAreaId &&
        onDeleteTaskArea &&
        !readOnly
      ) {
        e.preventDefault();
        onDeleteTaskArea(selectedTaskAreaId);
        return;
      }
      if (
        (e.key === "Delete" || e.key === "Backspace") &&
        selectedOutdoorAreaId &&
        onDeleteOutdoorArea &&
        !readOnly
      ) {
        e.preventDefault();
        onDeleteOutdoorArea(selectedOutdoorAreaId);
        return;
      }
      if (
        (e.key === "Delete" || e.key === "Backspace") &&
        selectedRoadId &&
        onDeleteRoad &&
        !readOnly
      ) {
        e.preventDefault();
        onDeleteRoad(selectedRoadId);
        return;
      }
      if (
        (e.key === "Delete" || e.key === "Backspace") &&
        selectedEscapeRouteId &&
        onDeleteEscapeRoute &&
        !readOnly
      ) {
        e.preventDefault();
        onDeleteEscapeRoute(selectedEscapeRouteId);
        return;
      }
      if (
        !readOnly &&
        selectedAntiPanicAreaId &&
        onDeleteAntiPanicArea &&
        (e.key === "Delete" || e.key === "Backspace")
      ) {
        e.preventDefault();
        onDeleteAntiPanicArea(selectedAntiPanicAreaId);
        return;
      }
      if (
        !readOnly &&
        selectedObtrusiveObserverId &&
        onDeleteObtrusiveObserver &&
        (e.key === "Delete" || e.key === "Backspace")
      ) {
        e.preventDefault();
        onDeleteObtrusiveObserver(selectedObtrusiveObserverId);
        return;
      }
      if (
        (e.key === "Delete" || e.key === "Backspace") &&
        selectedCalcSurfaceId &&
        onDeleteCalcSurface &&
        !readOnly
      ) {
        e.preventDefault();
        onDeleteCalcSurface(selectedCalcSurfaceId);
        return;
      }
      if (
        (e.key === "Delete" || e.key === "Backspace") &&
        selectedVerticalCalcSurfaceId &&
        onDeleteVerticalCalcSurface &&
        !readOnly
      ) {
        e.preventDefault();
        onDeleteVerticalCalcSurface(selectedVerticalCalcSurfaceId);
        return;
      }

      if (
        (e.key === "Delete" || e.key === "Backspace") &&
        selectedTiltedCalcSurfaceId &&
        onDeleteTiltedCalcSurface &&
        !readOnly
      ) {
        e.preventDefault();
        onDeleteTiltedCalcSurface(selectedTiltedCalcSurfaceId);
        return;
      }
      if (
        (e.key === "Delete" || e.key === "Backspace") &&
        selectedUgrUserObserverId &&
        onDeleteUgrUserObserver &&
        !readOnly
      ) {
        e.preventDefault();
        onDeleteUgrUserObserver(selectedUgrUserObserverId);
        return;
      }
      if (
        (e.key === "Delete" || e.key === "Backspace") &&
        selectedDoorId &&
        onDeleteDoor &&
        !readOnly
      ) {
        e.preventDefault();
        onDeleteDoor(selectedDoorId);
        return;
      }
      if (
        (e.key === "Delete" || e.key === "Backspace") &&
        selectedWindowId &&
        onDeleteWindow &&
        !readOnly
      ) {
        e.preventDefault();
        onDeleteWindow(selectedWindowId);
        return;
      }
      if (
        officialVertexDeleteKeyAction({
          key: e.key,
          tool: scene.ui.tool,
          drawing,
          calibrating: scene.ui.tool === "calibrate",
          linePickActive,
          circlePickActive,
          polygonPickActive,
          unionPickActive,
          filletPickActive: anyFilletPickActive,
          stretching: stretchingVertex != null,
        }) !== "delete"
      ) {
        return;
      }
      e.preventDefault();
      const room = rooms.find((r) => r.id === scene.ui.activeRoomId);
      if (!room || !onSetRoomPolygon) {
        onVertexStretchStatus?.(VERTEX_DELETE_NO_TARGET_STATUS);
        return;
      }
      const pointer = lastPointerRef.current;
      const radiusM = pointer
        ? vertexRadiusMAt(pointer.clientX, pointer.clientY)
        : vertexHandleRadiusM(0);
      const target = resolveVertexDeleteTarget({
        pointer: pointer?.world ?? null,
        polygon: room.polygon,
        radiusM,
        activeVertexIndex: activeVertex?.roomId === room.id ? activeVertex.index : null,
      });
      if (target == null) {
        onVertexStretchStatus?.(VERTEX_DELETE_NO_TARGET_STATUS);
        return;
      }
      const result = commitDeletedRoomPolygon(room.polygon, deleteRoomVertex(room.polygon, target));
      if (result.reverted) {
        if (result.status) onVertexStretchStatus?.(result.status);
        return;
      }
      onSetRoomPolygon(room.id, result.polygon, { discrete: true });
      setActiveVertex(null);
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [
    active,
    drawing,
    rooms,
    scene.ui.tool,
    scene.ui.activeRoomId,
    linePickActive,
    circlePickActive,
    polygonPickActive,
    unionPickActive,
    filletPickActive,
    filletAllPickActive,
    stretchingVertex,
    activeVertex,
    onSetRoomPolygon,
    onVertexStretchStatus,
    selectedWindowId,
    onDeleteWindow,
    onCancelAddWindow,
    selectedDoorId,
    onDeleteDoor,
    onCancelAddDoor,
    selectedUgrUserObserverId,
    onDeleteUgrUserObserver,
    onCancelPlaceUgrUserObserver,
    onCancelDrawTaskArea,
    onCancelDrawCalcSurface,
    onCancelDrawTiltedCalcSurface,
    onCancelDrawVerticalCalcSurface,
    onCancelAddSkylight,
    readOnly,
  ]);

  useEffect(() => {
    if (!active || !linePickActive || !linePick || drawing) return;
    const onKey = (e: KeyboardEvent) => {
      if (isTypingField(e.target)) return;
      if (e.key !== "Escape") return;
      if (linePickEscapeAction(linePick) === "pass") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      setLineCursor(null);
      onLinePickChange?.(EMPTY_LINE_PICK);
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [active, linePickActive, linePick, drawing, onLinePickChange]);

  useEffect(() => {
    if (!active || !unionPickActive || drawing) return;
    const onKey = (e: KeyboardEvent) => {
      if (isTypingField(e.target)) return;
      if (e.key === "Enter" && unionPickMode === "distribute") {
        e.preventDefault();
        e.stopImmediatePropagation();
        onDistributeApply?.();
        return;
      }
      if (e.key !== "Escape") return;
      if (roomUnionPickEscapeAction({ active: true, firstRoomId: null }) === "pass") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      onUnionPickCancel?.();
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [active, unionPickActive, unionPickMode, drawing, onUnionPickCancel, onDistributeApply]);

  useEffect(() => {
    if (!active || !anyFilletPickActive || drawing) return;
    const onKey = (e: KeyboardEvent) => {
      if (isTypingField(e.target)) return;
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (filletAllPickActive) onFilletAllPickCancel?.();
      else onFilletPickCancel?.();
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [
    active,
    anyFilletPickActive,
    filletAllPickActive,
    drawing,
    onFilletPickCancel,
    onFilletAllPickCancel,
  ]);

  useEffect(() => {
    if (!active || !circlePickActive || !circlePick || drawing) return;
    const onKey = (e: KeyboardEvent) => {
      if (isTypingField(e.target)) return;
      if (e.key !== "Escape") return;
      if (circlePickEscapeAction(circlePick) === "pass") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      onCirclePickChange?.(EMPTY_CIRCLE_PICK);
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [active, circlePickActive, circlePick, drawing, onCirclePickChange]);

  useEffect(() => {
    if (!active || !polygonPickActive || drawing) return;
    const onKey = (e: KeyboardEvent) => {
      if (isTypingField(e.target)) return;
      const current = polygonPickRef.current;
      if (e.key === "Escape") {
        if (polygonPathEscapeAction(current) === "pass") return;
        e.preventDefault();
        e.stopImmediatePropagation();
        setPolygonCursor(null);
        const next = EMPTY_POLYGON_PATH_PICK;
        polygonPickRef.current = next;
        onPolygonPickChange?.(next);
        return;
      }
      if (e.key === "Enter") {
        if (polygonPathEnterAction(current) === "pass") return;
        e.preventDefault();
        const next = finishOpenPolygonPath(current);
        polygonPickRef.current = next;
        onPolygonPickChange?.(next);
      }
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [active, polygonPickActive, polygonPick, drawing, onPolygonPickChange]);

  function closeSnapMAt(clientX: number, clientY: number): number {
    return polygonPathCloseSnapM(worldMetresPerCssPixel(toWorld, clientX, clientY));
  }

  function currentPolygonCloseSnapM(): number {
    const svg = svgRef.current;
    if (!svg) return polygonPathCloseSnapM(0);
    const rect = svg.getBoundingClientRect();
    return closeSnapMAt(rect.left + rect.width / 2, rect.top + rect.height / 2);
  }

  function commitPolygonPathClick(clientX: number, clientY: number) {
    if (!onPolygonPickChange) return;
    const snapped = snappedWorldAt(clientX, clientY);
    const next = applyPolygonPathVertexPick(
      polygonPickRef.current,
      { x: snapped.x, y: snapped.y },
      { closeSnapM: closeSnapMAt(clientX, clientY) }
    );
    polygonPickRef.current = next;
    onPolygonPickChange(next);
  }

  function polyPoints(room: RoomV2) {
    return room.polygon
      .map((p) => {
        const s = toScreen(p.x, p.y);
        return `${s.x},${s.y}`;
      })
      .join(" ");
  }

  function beginMove(instanceId: string, clientX: number, clientY: number, pos: { x: number; y: number }) {
    const w = toWorld(clientX, clientY);
    grabOffset.current = { x: w.x - pos.x, y: w.y - pos.y };
    setMovingId(instanceId);
  }

  function endRoomDrag() {
    setMovingRoomId(null);
    roomDragOrigin.current = null;
    roomDragApplied.current = { x: 0, y: 0 };
  }

  function endStoreyDrag() {
    setMovingStoreyId(null);
    storeyDragOrigin.current = null;
    storeyDragApplied.current = { x: 0, y: 0 };
    storeyDragClientOrigin.current = null;
    storeyDragMoved.current = false;
  }

  function beginStoreyDrag(hitRoomId: string, start: Vec2, client: { x: number; y: number }) {
    setActiveVertex(null);
    const targetStoreyId = storeyId;
    storeyDragOrigin.current = start;
    storeyDragApplied.current = { x: 0, y: 0 };
    storeyDragClientOrigin.current = client;
    storeyDragMoved.current = false;
    setMovingStoreyId(targetStoreyId);
    const move = (ev: MouseEvent) => {
      const origin = storeyDragOrigin.current;
      const clientOrigin = storeyDragClientOrigin.current;
      if (!origin || !clientOrigin) return;
      if (!storeyDragMoved.current) {
        if (isStoreyDragClick(clientOrigin, { x: ev.clientX, y: ev.clientY })) return;
        storeyDragMoved.current = true;
      }
      const w = toWorld(ev.clientX, ev.clientY);
      storeyDragApplied.current = applyStoreyDrag(
        onMoveStorey,
        targetStoreyId,
        origin,
        storeyDragApplied.current,
        w,
        ev.shiftKey
      );
    };
    const up = (ev: MouseEvent) => {
      const clientOrigin = storeyDragClientOrigin.current;
      const wasClick =
        !storeyDragMoved.current &&
        !!clientOrigin &&
        isStoreyDragClick(clientOrigin, { x: ev.clientX, y: ev.clientY });
      endStoreyDrag();
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      if (wasClick) onSelectRoom?.(hitRoomId);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  }

  function beginRoomDrag(roomId: string, start: Vec2) {
    setActiveVertex(null);
    roomDragOrigin.current = start;
    roomDragApplied.current = { x: 0, y: 0 };
    setMovingRoomId(roomId);
    const move = (ev: MouseEvent) => {
      const origin = roomDragOrigin.current;
      if (!origin) return;
      const w = toWorld(ev.clientX, ev.clientY);
      roomDragApplied.current = applyRoomDrag(
        onMoveRoom,
        roomId,
        origin,
        roomDragApplied.current,
        w,
        ev.shiftKey
      );
    };
    const up = () => {
      endRoomDrag();
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  }

  function vertexRadiusMAt(clientX: number, clientY: number): number {
    return vertexHandleRadiusM(worldMetresPerCssPixel(toWorld, clientX, clientY));
  }

  function handleRadiusSvg(): number {
    const svg = svgRef.current;
    if (!svg) return 8;
    const rect = svg.getBoundingClientRect();
    const radiusM = vertexRadiusMAt(rect.left + rect.width / 2, rect.top + rect.height / 2);
    return Math.max(5, radiusM * scale);
  }

  function beginVertexStretch(
    roomId: string,
    index: number,
    sourcePolygon: Vec2[],
    commitOriginal: Vec2[] = sourcePolygon,
    opts?: { selectOnClick?: boolean; startClient?: { x: number; y: number } }
  ) {
    const source = sourcePolygon.map((p) => ({ x: p.x, y: p.y }));
    const original = commitOriginal.map((p) => ({ x: p.x, y: p.y }));
    const selectOnClick = Boolean(opts?.selectOnClick && opts.startClient);
    const startClient = opts?.startClient;
    let dragged = !selectOnClick;
    if (!selectOnClick) setStretchingVertex({ roomId, index });
    const applyAt = (clientX: number, clientY: number, commit: boolean) => {
      const snapped = snappedWorldAt(clientX, clientY);
      snapMarkerRef.current?.setHit(snapMarkerFor(snapped));
      const next = moveRoomVertex(source, index, { x: snapped.x, y: snapped.y });
      if (commit) {
        const result = commitStretchedRoomPolygon(original, next);
        onSetRoomPolygon?.(roomId, result.polygon);
        if (result.reverted && result.status) onVertexStretchStatus?.(result.status);
        return;
      }
      onSetRoomPolygon?.(roomId, next);
    };
    const move = (ev: MouseEvent) => {
      if (!dragged) {
        if (startClient && isStoreyDragClick(startClient, { x: ev.clientX, y: ev.clientY })) {
          return;
        }
        dragged = true;
        setStretchingVertex({ roomId, index });
      }
      applyAt(ev.clientX, ev.clientY, false);
    };
    const up = (ev: MouseEvent) => {
      if (!dragged) {
        setActiveVertex({ roomId, index });
        setStretchingVertex(null);
        window.removeEventListener("mousemove", move);
        window.removeEventListener("mouseup", up);
        return;
      }
      applyAt(ev.clientX, ev.clientY, true);
      setStretchingVertex(null);
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  }

  function beginEdgeInsert(
    roomId: string,
    original: Vec2[],
    edgeIndex: number,
    pointer: Vec2,
    clientX: number,
    clientY: number
  ) {
    const snapped = snappedWorldAt(clientX, clientY);
    // Mid-edge insert without an object snap stays on the edge, so no grid marker here.
    snapMarkerRef.current?.setHit(snapped.hit);
    const resolved = resolveOfficialEdgeInsert(
      original,
      edgeIndex,
      pointer,
      snapped.hit ? { x: snapped.x, y: snapped.y } : null
    );
    if (!resolved) return;
    setActiveVertex(null);
    onSetRoomPolygon?.(roomId, resolved.polygon);
    beginVertexStretch(roomId, resolved.vertexIndex, resolved.polygon, original);
  }

  const underlayScreen = useMemo(() => {
    if (!underlay || !underlaySize) return null;
    return {
      x: ox + (underlay.offsetX - world.minX) * scale,
      y:
        oy +
        (world.minY + world.depth - (underlay.offsetY + underlaySize.heightM)) * scale,
      width: underlaySize.widthM * scale,
      height: underlaySize.heightM * scale,
      flipImageX: false,
      flipImageY: true,
    };
  }, [underlay, underlaySize, ox, oy, scale, world.minX, world.minY, world.depth]);

  const isoluxScaleKey = falseColorScale
    ? `${falseColorScale.minLux}:${falseColorScale.maxLux}:${falseColorScale.tMin ?? 0}:${falseColorScale.tMax ?? 1}:${falseColorScale.winMin ?? falseColorScale.minLux}:${falseColorScale.winMax ?? falseColorScale.maxLux}`
    : "";
  const isoluxModels = useMemo(() => {
    if (!results || (!showFalseColor && !showIsolines && !showValueLabels)) return [];
    const entries = officialPlanIsoluxModels({
      rooms,
      results,
      fixtures: scene.instances,
      showFalseColor,
      showIsolines,
      showValueLabels,
      colorScale: falseColorScale,
    }).map(({ room, model }) => ({
      roomId: room.id,
      model,
      clipPolygon: room.polygon.map((p) => ({ x: p.x, y: p.y })),
    }));
    // Outdoor false colour: same official scale mapping as rooms.
    const outdoorResults = (objectVisibility.calcObjects ? results.outdoorAreasByStoreyId?.[storeyId] ?? [] : []);
    for (const oa of outdoorResults) {
      const fakeRoom = {
        id: oa.id,
        storeyId: oa.storeyId,
        name: oa.name,
        polygon: oa.polygon.map((p) => ({ x: p.x, y: p.y })),
        heightM: Math.max(3, oa.heightM + 1),
        workplaneHeightM: oa.heightM,
        reflectance: { floor: 0, ceiling: 0, walls: 0 },
        calc: {
          gridSpacing: oa.grid.spacing,
          interreflection: false,
          bounces: 0,
          computeUgr: false,
          maintenanceFactor: oa.maintenanceFactor,
          en12464TemplateId: "",
        },
      };
      const calc = {
        grid: {
          originX: oa.grid.originX,
          originY: oa.grid.originY,
          spacing: oa.grid.spacing,
          nx: oa.grid.nx,
          ny: oa.grid.ny,
          z: oa.grid.z,
          lux: oa.grid.lux,
        },
        summary: {
          eave: oa.summary.eave,
          emin: oa.summary.emin,
          emax: oa.summary.emax,
          uo: oa.summary.uo,
          areaM2: oa.summary.areaM2,
          totalWatts: 0,
          lpd: null,
          annualEnergyKwh: null,
          leni: null,
          ugr: null,
        },
      };
      const model = buildIsoluxModel(fakeRoom as never, calc as never, {
        mode: showFalseColor ? "falsecolor" : "isolines",
        colorScale: falseColorScale,
        includeContours: showIsolines,
        includeValueLabels: showValueLabels,
        targetLongSide: 800,
      });
      if (model) {
        entries.push({
          roomId: oa.id,
          model,
          clipPolygon: oa.polygon.map((p) => ({ x: p.x, y: p.y })),
        });
      }
    }

    // Road false colour: same official scale as rooms / outdoor.
    const roadResults = (objectVisibility.calcObjects ? results.roadsByStoreyId?.[storeyId] ?? [] : []);
    for (const rr of roadResults) {
      const fakeRoom = {
        id: rr.id,
        storeyId: rr.storeyId,
        name: rr.name,
        polygon: rr.polygon.map((p) => ({ x: p.x, y: p.y })),
        heightM: Math.max(3, rr.heightM + 1),
        workplaneHeightM: rr.heightM,
        reflectance: { floor: 0, ceiling: 0, walls: 0 },
        calc: {
          gridSpacing: rr.grid.spacing,
          interreflection: false,
          bounces: 0,
          computeUgr: false,
          maintenanceFactor: rr.maintenanceFactor,
          en12464TemplateId: "",
        },
      };
      const calc = {
        grid: {
          originX: rr.grid.originX,
          originY: rr.grid.originY,
          spacing: rr.grid.spacing,
          nx: rr.grid.nx,
          ny: rr.grid.ny,
          z: rr.grid.z,
          lux: rr.grid.lux,
        },
        summary: {
          eave: rr.summary.eave,
          emin: rr.summary.emin,
          emax: rr.summary.emax,
          uo: rr.summary.uo,
          areaM2: rr.summary.areaM2,
          totalWatts: 0,
          lpd: null,
          annualEnergyKwh: null,
          leni: null,
          ugr: null,
        },
      };
      const model = buildIsoluxModel(fakeRoom as never, calc as never, {
        mode: showFalseColor ? "falsecolor" : "isolines",
        colorScale: falseColorScale,
        includeContours: showIsolines,
        includeValueLabels: showValueLabels,
        targetLongSide: 800,
      });
      if (model) {
        entries.push({
          roomId: rr.id,
          model,
          clipPolygon: rr.polygon.map((p) => ({ x: p.x, y: p.y })),
        });
      }
    }

    // Sports-area false colour: stored direct horizontal grid, same official scale as rooms / outdoor / roads.
    const sportsResults = (objectVisibility.calcObjects ? results.sportsAreasByStoreyId?.[storeyId] ?? [] : []);
    for (const sr of sportsResults) {
      if (!sr.grid || !Array.isArray(sr.grid.lux) || !(sr.grid.nx > 0) || !(sr.grid.ny > 0)) continue;
      const fakeRoom = {
        id: sr.id,
        storeyId: sr.storeyId,
        name: sr.name,
        polygon: sr.polygon.map((p) => ({ x: p.x, y: p.y })),
        heightM: 8,
        workplaneHeightM: sr.grid.z,
        reflectance: { floor: 0, ceiling: 0, walls: 0 },
        calc: {
          gridSpacing: sr.grid.spacing,
          interreflection: false,
          bounces: 0,
          computeUgr: false,
          maintenanceFactor: 0.8,
          en12464TemplateId: "",
        },
      };
      const calc = {
        grid: {
          originX: sr.grid.originX,
          originY: sr.grid.originY,
          spacing: sr.grid.spacing,
          nx: sr.grid.nx,
          ny: sr.grid.ny,
          z: sr.grid.z,
          lux: sr.grid.lux,
        },
        summary: {
          eave: sr.summary.eave,
          emin: sr.summary.emin,
          emax: sr.summary.emax,
          uo: sr.summary.uo,
          areaM2: 0,
          totalWatts: 0,
          lpd: null,
          annualEnergyKwh: null,
          leni: null,
          ugr: null,
        },
      };
      const model = buildIsoluxModel(fakeRoom as never, calc as never, {
        mode: showFalseColor ? "falsecolor" : "isolines",
        colorScale: falseColorScale,
        includeContours: showIsolines,
        includeValueLabels: showValueLabels,
        targetLongSide: 800,
      });
      if (model) {
        entries.push({
          roomId: sr.id,
          model,
          clipPolygon: sr.polygon.map((p) => ({ x: p.x, y: p.y })),
        });
      }
    }


    // Anti-panic area false colour: emergency direct floor grid, same official scale as rooms / outdoor / roads / sports.
    const antiPanicResults = (objectVisibility.calcObjects ? results.antiPanicAreasByStoreyId?.[storeyId] ?? [] : []);
    for (const ap of antiPanicResults) {
      if (!ap.grid || !Array.isArray(ap.grid.lux) || !(ap.grid.nx > 0) || !(ap.grid.ny > 0)) continue;
      const fakeRoom = {
        id: ap.id,
        storeyId: ap.storeyId,
        name: ap.name,
        polygon: ap.polygon.map((p) => ({ x: p.x, y: p.y })),
        heightM: 8,
        workplaneHeightM: ap.grid.z,
        reflectance: { floor: 0, ceiling: 0, walls: 0 },
        calc: {
          gridSpacing: ap.grid.spacing,
          interreflection: false,
          bounces: 0,
          computeUgr: false,
          maintenanceFactor: 0.8,
          en12464TemplateId: "",
        },
      };
      const calc = {
        grid: {
          originX: ap.grid.originX,
          originY: ap.grid.originY,
          spacing: ap.grid.spacing,
          nx: ap.grid.nx,
          ny: ap.grid.ny,
          z: ap.grid.z,
          lux: ap.grid.lux,
        },
        summary: {
          eave: ap.summary.eave,
          emin: ap.summary.emin,
          emax: ap.summary.emax,
          uo: ap.summary.uo,
          areaM2: ap.summary.areaM2,
          totalWatts: 0,
          lpd: null,
          annualEnergyKwh: null,
          leni: null,
          ugr: null,
        },
      };
      const model = buildIsoluxModel(fakeRoom as never, calc as never, {
        mode: showFalseColor ? "falsecolor" : "isolines",
        colorScale: falseColorScale,
        includeContours: showIsolines,
        includeValueLabels: showValueLabels,
        targetLongSide: 800,
      });
      if (model) {
        entries.push({
          roomId: ap.id,
          model,
          clipPolygon: ap.polygon.map((p) => ({ x: p.x, y: p.y })),
        });
      }
    }

    // Task-area false colour: same official scale as rooms / outdoor / roads / sports / anti-panic; height = room workplane.
    for (const room of rooms) {
      const taskResults = (objectVisibility.calcObjects ? results.taskAreasByRoomId?.[room.id] ?? [] : []);
      for (const ta of taskResults) {
        if (!ta.grid || !Array.isArray(ta.grid.lux) || !(ta.grid.nx > 0) || !(ta.grid.ny > 0)) continue;
        const wp = Number.isFinite(ta.workplaneHeightM) ? ta.workplaneHeightM : ta.grid.z;
        const fakeRoom = {
          id: ta.id,
          storeyId: room.storeyId,
          name: ta.name,
          polygon: ta.polygon.map((p) => ({ x: p.x, y: p.y })),
          heightM: Math.max(3, (Number.isFinite(wp) ? wp : 0) + 1, 8),
          workplaneHeightM: Number.isFinite(wp) ? wp : 0,
          reflectance: { floor: 0, ceiling: 0, walls: 0 },
          calc: {
            gridSpacing: ta.grid.spacing,
            interreflection: false,
            bounces: 0,
            computeUgr: false,
            maintenanceFactor: 0.8,
            en12464TemplateId: "",
          },
        };
        const calc = {
          grid: {
            originX: ta.grid.originX,
            originY: ta.grid.originY,
            spacing: ta.grid.spacing,
            nx: ta.grid.nx,
            ny: ta.grid.ny,
            z: ta.grid.z,
            lux: ta.grid.lux,
          },
          summary: {
            eave: ta.summary.eave,
            emin: ta.summary.emin,
            emax: ta.summary.emax,
            uo: ta.summary.uo,
            areaM2: ta.summary.areaM2,
            totalWatts: 0,
            lpd: null,
            annualEnergyKwh: null,
            leni: null,
            ugr: null,
          },
        };
        const model = buildIsoluxModel(fakeRoom as never, calc as never, {
          mode: showFalseColor ? "falsecolor" : "isolines",
          colorScale: falseColorScale,
          includeContours: showIsolines,
          includeValueLabels: showValueLabels,
          targetLongSide: 800,
        });
        if (model) {
          entries.push({
            roomId: ta.id,
            model,
            clipPolygon: ta.polygon.map((p) => ({ x: p.x, y: p.y })),
          });
        }
      }
    }

    // Horizontal calculation-surface false colour: same official scale; height = surface heightM.
    for (const room of rooms) {
      const calcSurfaceResults = (objectVisibility.calcObjects ? results.calcSurfacesByRoomId?.[room.id] ?? [] : []);
      for (const cs of calcSurfaceResults) {
        if (!cs.grid || !Array.isArray(cs.grid.lux) || !(cs.grid.nx > 0) || !(cs.grid.ny > 0)) continue;
        const hp = Number.isFinite(cs.heightM) ? cs.heightM : cs.grid.z;
        const fakeRoom = {
          id: cs.id,
          storeyId: room.storeyId,
          name: cs.name,
          polygon: cs.polygon.map((p) => ({ x: p.x, y: p.y })),
          heightM: Math.max(3, (Number.isFinite(hp) ? hp : 0) + 1, 8),
          workplaneHeightM: Number.isFinite(hp) ? hp : 0,
          reflectance: { floor: 0, ceiling: 0, walls: 0 },
          calc: {
            gridSpacing: cs.grid.spacing,
            interreflection: false,
            bounces: 0,
            computeUgr: false,
            maintenanceFactor: 0.8,
            en12464TemplateId: "",
          },
        };
        const calc = {
          grid: {
            originX: cs.grid.originX,
            originY: cs.grid.originY,
            spacing: cs.grid.spacing,
            nx: cs.grid.nx,
            ny: cs.grid.ny,
            z: cs.grid.z,
            lux: cs.grid.lux,
          },
          summary: {
            eave: cs.summary.eave,
            emin: cs.summary.emin,
            emax: cs.summary.emax,
            uo: cs.summary.uo,
            areaM2: cs.summary.areaM2,
            totalWatts: 0,
            lpd: null,
            annualEnergyKwh: null,
            leni: null,
            ugr: null,
          },
        };
        const model = buildIsoluxModel(fakeRoom as never, calc as never, {
          mode: showFalseColor ? "falsecolor" : "isolines",
          colorScale: falseColorScale,
          includeContours: showIsolines,
          includeValueLabels: showValueLabels,
          targetLongSide: 800,
        });
        if (model) {
          entries.push({
            roomId: cs.id,
            model,
            clipPolygon: cs.polygon.map((p) => ({ x: p.x, y: p.y })),
          });
        }
      }
    }

    return officialPlanIsoluxPaintOrder(entries, scene.ui.activeRoomId);
    // Rebuild when any of the six applied scale numbers change, not only object identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    results,
    showFalseColor,
    showIsolines,
    showValueLabels,
    rooms,
    scene.instances,
    isoluxScaleKey,
    scene.ui.activeRoomId,
    storeyId,
    results?.outdoorAreasByStoreyId,
    results?.roadsByStoreyId,
    results?.sportsAreasByStoreyId,
    results?.antiPanicAreasByStoreyId,
    results?.taskAreasByRoomId,
    results?.calcSurfacesByRoomId,
    objectVisibility.calcObjects,
  ]);

  const roomFillLayers = useMemo(() => {
    const ordered = officialPlanRoomFillPaintOrder(rooms, scene.ui.activeRoomId);
    return ordered.map((room) => ({
      polygon: room.polygon,
      fill:
        room.id === scene.ui.activeRoomId
          ? "rgba(31,111,139,0.25)"
          : "rgba(42,59,70,0.55)",
    }));
  }, [rooms, scene.ui.activeRoomId]);

  const surfaceOutlineRoomIds = useMemo(
    () =>
      officialPlanSurfaceOutlineVisibleRoomIds({
        rooms: rooms.map((r) => ({ id: r.id, polygon: r.polygon })),
        activeRoomId: scene.ui.activeRoomId,
      }),
    [rooms, scene.ui.activeRoomId]
  );

  const liveMm =
    last && preview ? Math.round(mToMm(Math.hypot(preview.x - last.x, preview.y - last.y))) : null;

  useLayoutEffect(() => {
    const canvas = staticRasterRef.current;
    const host = hostRef.current;
    if (!canvas || !host) return;
    const box = host.getBoundingClientRect();
    const underlayImage = underlayImageRef.current;
    const showPlan = officialUnderlayDisplayVisible(underlay);
    const underlayReady =
      showPlan &&
      underlay &&
      underlayScreen &&
      underlayImage &&
      underlayImage.complete &&
      underlayImage.naturalWidth > 0
        ? {
            image: underlayImage,
            x: underlayScreen.x,
            y: underlayScreen.y,
            width: underlayScreen.width,
            height: underlayScreen.height,
            flipImageX: underlayScreen.flipImageX,
            flipImageY: underlayScreen.flipImageY,
            opacity: underlay.opacity,
          }
        : null;
    const ok = paintStaticPlanLayer(canvas, {
      cssWidth: box.width,
      cssHeight: box.height,
      viewW,
      viewH,
      background: "#0f1c24",
      underlay: underlayReady,
      // CAD-only DWG/DXF has no raster payload; still fade linework with the slider.
      underlayOpacity: showPlan && underlay ? underlay.opacity : undefined,
      polylines: showPlan ? dxfStrokePolylines : [],
      toScreen,
      roomFills: roomFillLayers,
      falseColor: isoluxModels,
      falseColorOpacity: 0.92,
      showFalseColor: paintFalseColorField ?? showFalseColor,
      showIsolines,
      showValueLabels,
      stroke: PLAN_DXF_STROKE,
    });
    if (ok) {
      staticPaintGenRef.current += 1;
      if (paintFalseColorField ?? showFalseColor) {
        onFalseColorFieldReadyRef.current?.();
      }
    }
  }, [
    dxfStrokePolylines,
    underlay,
    underlayScreen,
    underlayImageGen,
    roomFillLayers,
    isoluxModels,
    showFalseColor,
    paintFalseColorField,
    showIsolines,
    showValueLabels,
    viewW,
    viewH,
    ox,
    oy,
    scale,
    world.minX,
    world.minY,
    world.depth,
  ]);

  usePlanPointerNav(svgRef, {
    viewW,
    viewH,
    fitOx,
    fitOy,
    fitScale,
    setPlanView,
    hostRef,
    snapshotRef: navSnapshotRef,
    staticRasterRef,
    contentKeyRef: staticPaintGenRef,
    panningRef,
    navGroupRef,
    liveViewRef,
    committedViewRef,
    planView,
    touchNav: readOnly,
  });

  return (
    <div
      ref={hostRef}
      className="relative w-full h-full min-h-0 overflow-hidden bg-[#0f1c24]"
      style={{ touchAction: "none" }}
      onDragOver={(e) => e.preventDefault()}
      onMouseLeave={() => {
        snapMarkerRef.current?.setHit(null);
        lastPointerRef.current = null;
      }}
      onDoubleClick={(e) => {
        if ((drawingVerticalCalcSurface || drawingEscapeRoute) && draft.length >= 2) {
          e.preventDefault();
          finishDraft(draft);
          return;
        }
        if (drawing || linePickActive || circlePickActive) return;
        if (polygonPickActive && polygonPathEnterAction(polygonPickRef.current) === "finish-open") {
          e.preventDefault();
          const next = finishOpenPolygonPath(polygonPickRef.current);
          polygonPickRef.current = next;
          onPolygonPickChange?.(next);
          return;
        }
        if (drawing || linePickActive || circlePickActive || polygonPickActive) return;
        const target = e.target;
        if (!(target instanceof Element) || !target.closest("[data-plan-bg]")) return;
        e.preventDefault();
        setPlanView(DEFAULT_PLAN_ZOOM);
      }}
      onDrop={(e) => {
        e.preventDefault();
        if (readOnly) return;
        const luminaireId = e.dataTransfer.getData("application/x-luxsim-luminaire");
        if (!luminaireId) return;
        const snapped = snappedWorldAt(e.clientX, e.clientY);
        onDropLuminaire(luminaireId, snapped.x, snapped.y);
      }}
    >
      <canvas
        ref={staticRasterRef}
        data-plan-static-raster=""
        className="pointer-events-none absolute inset-0 z-0"
        style={{ display: "block", transformOrigin: "0 0" }}
        aria-hidden
      />
      <canvas
        ref={navSnapshotRef}
        data-plan-nav-snapshot=""
        className="pointer-events-none absolute inset-0 z-[2]"
        style={{ display: "none", transformOrigin: "0 0" }}
        aria-hidden
      />
      <svg
        ref={svgRef}
        viewBox={`0 0 ${viewW} ${viewH}`}
        className="relative z-[1] w-full h-full"
        data-plan-live-svg=""
        preserveAspectRatio="xMidYMid meet"
        onMouseDown={(e) => {
          if (e.button === PLAN_PAN_BUTTON || e.button !== 0 || panningRef.current) return;
          const snapped = snappedWorldAt(e.clientX, e.clientY);
          const w = { x: snapped.x, y: snapped.y };
          snapMarkerRef.current?.setHit(
            drawing
              ? draftMarkerFor(snapped, draft[draft.length - 1] ?? null, e.shiftKey)
              : snapMarkerFor(snapped)
          );
          if (scene.ui.tool === "calibrate" && onCalibratePoints) {
            if (!calib.current) calib.current = w;
            else {
              onCalibratePoints(calib.current, w);
              calib.current = null;
            }
            return;
          }
          if (scene.ui.tool === "drawRoad" && onDrawRoadCentreLine && !readOnly) {
            if (!roadPick.current) roadPick.current = w;
            else {
              onDrawRoadCentreLine(roadPick.current, w);
              roadPick.current = null;
            }
            return;
          }
          if (drawing) {
            const raw = toWorld(e.clientX, e.clientY);
            const snapM = draftCloseSnapM(worldMetresPerCssPixel(toWorld, e.clientX, e.clientY));
            if (
              !drawingVerticalCalcSurface && !drawingEscapeRoute &&
              pointerPrefersDraftClose(raw, draft[0], draft.length, snapM)
            ) {
              finishClosedDraft(draft, draftSegMeta);
              return;
            }
            if (draft.length === 0) {
              setDraft([w]);
              setDraftSegMeta([]);
              setCursor(w);
              setLengthBuf("");
              return;
            }
            if (preview) commitPoint(preview);
            return;
          }
          if (linePickActive && onLinePickChange && e.detail === 1) {
            onLinePickChange(applyLineEndpointPick(linePick ?? EMPTY_LINE_PICK, w));
            return;
          }
          if (circlePickActive && onCirclePickChange && e.detail === 1) {
            onCirclePickChange(applyCircleCentrePick(circlePick ?? EMPTY_CIRCLE_PICK, w));
            return;
          }
          if (polygonPickActive && onPolygonPickChange && e.detail === 1) {
            commitPolygonPathClick(e.clientX, e.clientY);
            return;
          }
          if (scene.ui.tool === "addWindow" && onAddWindowAt && !readOnly) {
            onAddWindowAt(w, addWindowPickDistanceM(e.clientX, e.clientY));
            return;
          }
          if (scene.ui.tool === "addDoor" && onAddDoorAt && !readOnly) {
            onAddDoorAt(w, addWindowPickDistanceM(e.clientX, e.clientY));
            return;
          }
          if (scene.ui.tool === "addSkylight" && onAddSkylightAt && !readOnly) {
            onAddSkylightAt(w);
            return;
          }
          if (scene.ui.tool === "addFurniture" && onAddFurnitureAt && !readOnly) {
            onAddFurnitureAt(w);
            return;
          }
          if (scene.ui.tool === "placeDisplayModel" && onPlaceDisplayModelAt && !readOnly) {
            onPlaceDisplayModelAt(w);
            return;
          }
          if (scene.ui.tool === "placeUgrObserver" && onPlaceUgrUserObserverAt && !readOnly) {
            onPlaceUgrUserObserverAt(w);
            return;
          }
          if (scene.ui.tool === "placeObtrusiveObserver" && onPlaceObtrusiveObserverAt && !readOnly) {
            onPlaceObtrusiveObserverAt(w);
            return;
          }
          if (scene.ui.tool === "placeLightingSensor" && onPlaceLightingSensorAt && !readOnly) {
            onPlaceLightingSensorAt(w);
            return;
          }
          setActiveVertex(null);
          onSelect(null);
          onSelectUgrUserObserver?.(null);
          onSelectWindow?.(null);
          onSelectDoor?.(null);
          onSelectFurniture?.(null);
          onSelectDisplayModel?.(null);
        }}
        onMouseMove={(e) => {
          if (panningRef.current) return;
          setOrtho(e.shiftKey);
          const raw = toWorld(e.clientX, e.clientY);
          lastPointerRef.current = { clientX: e.clientX, clientY: e.clientY, world: raw };
          if (windowDragRef.current && onMoveWindowOffset && !readOnly) {
            const drag = windowDragRef.current;
            onMoveWindowOffset(drag.id, offsetAlongSegment(drag.a, drag.b, raw));
            snapMarkerRef.current?.setHit(null);
            return;
          }
          if (doorDragRef.current && onMoveDoorOffset && !readOnly) {
            const drag = doorDragRef.current;
            onMoveDoorOffset(drag.id, offsetAlongSegment(drag.a, drag.b, raw));
            snapMarkerRef.current?.setHit(null);
            return;
          }
          const snapNeeded =
            drawing ||
            scene.ui.tool === "calibrate" ||
            scene.ui.tool === "drawRoad" ||
            scene.ui.tool === "placeUgrObserver" ||
            scene.ui.tool === "placeObtrusiveObserver" ||
            scene.ui.tool === "addWindow" ||
            scene.ui.tool === "addDoor" ||
            scene.ui.tool === "addSkylight" ||
            linePickActive ||
            circlePickActive ||
            polygonPickActive ||
            Boolean(movingRoomId) ||
            Boolean(movingStoreyId) ||
            Boolean(stretchingVertex);
          if (!snapNeeded) {
            snapMarkerRef.current?.setHit(null);
            return;
          }
          const closeM = draftCloseSnapM(worldMetresPerCssPixel(toWorld, e.clientX, e.clientY));
          if (drawing && pointerPrefersDraftClose(raw, draft[0], draft.length, closeM)) {
            snapMarkerRef.current?.setHit(null);
            setCursor(draft[0]!);
            return;
          }
          const snapped = snappedWorldAt(e.clientX, e.clientY);
          const w = { x: snapped.x, y: snapped.y };
          if (drawing) {
            snapMarkerRef.current?.setHit(
              draftMarkerFor(snapped, draft[draft.length - 1] ?? null, e.shiftKey)
            );
            setCursor(w);
            return;
          }
          snapMarkerRef.current?.setHit(snapMarkerFor(snapped));
          if (linePickActive) {
            setLineCursor(w);
            return;
          }
          if (polygonPickActive) {
            setPolygonCursor(w);
            return;
          }
        }}
      >
        <rect data-plan-bg="true" width={viewW} height={viewH} fill="transparent" />
        <g ref={navGroupRef} data-plan-nav-layer="">
        {gridLines && (gridLines.xs.length > 0 || gridLines.ys.length > 0) && (
          <g data-top-grid-snap="" pointerEvents="none" stroke="#9fc4d6" strokeOpacity={0.22} strokeWidth={1}>
            {gridLines.xs.map((x) => {
              const a = toScreen(x, gridLines.box.minY);
              const b = toScreen(x, gridLines.box.maxY);
              return <line key={`gx${x}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} vectorEffect="non-scaling-stroke" />;
            })}
            {gridLines.ys.map((y) => {
              const a = toScreen(gridLines.box.minX, y);
              const b = toScreen(gridLines.box.maxX, y);
              return <line key={`gy${y}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} vectorEffect="non-scaling-stroke" />;
            })}
          </g>
        )}

        {rooms.map((room) => {
          const active = room.id === scene.ui.activeRoomId;
          return (
            <polygon
              key={room.id}
              points={polyPoints(room)}
              fill="transparent"
              stroke={active ? "#c45c26" : "#8aa0ad"}
              strokeWidth={active ? 2 : 1}
              style={{
                cursor:
                  movingRoomId === room.id || movingStoreyId === room.storeyId
                    ? "grabbing"
                    : ROOM_TRANSLATE_ENABLED && scene.ui.tool === "select"
                      ? "grab"
                      : "inherit",
              }}
              onMouseDown={(e) => {
                if (e.button !== 0 || panningRef.current) return;
                if (scene.ui.tool === "addWindow" && onAddWindowAt && !readOnly) {
                  e.stopPropagation();
                  const snapped = snappedWorldAt(e.clientX, e.clientY);
                  onAddWindowAt({ x: snapped.x, y: snapped.y }, addWindowPickDistanceM(e.clientX, e.clientY));
                  return;
                }
                if (scene.ui.tool === "addDoor" && onAddDoorAt && !readOnly) {
                  e.stopPropagation();
                  const snapped = snappedWorldAt(e.clientX, e.clientY);
                  onAddDoorAt({ x: snapped.x, y: snapped.y }, addWindowPickDistanceM(e.clientX, e.clientY));
                  return;
                }
                if (scene.ui.tool === "addSkylight" && onAddSkylightAt && !readOnly) {
                  e.stopPropagation();
                  const snapped = snappedWorldAt(e.clientX, e.clientY);
                  onAddSkylightAt({ x: snapped.x, y: snapped.y });
                  return;
                }
                if (scene.ui.tool === "addFurniture" && onAddFurnitureAt && !readOnly) {
                  e.stopPropagation();
                  const snapped = snappedWorldAt(e.clientX, e.clientY);
                  onAddFurnitureAt({ x: snapped.x, y: snapped.y });
                  return;
                }
                if (scene.ui.tool === "placeDisplayModel" && onPlaceDisplayModelAt && !readOnly) {
                  e.stopPropagation();
                  const snapped = snappedWorldAt(e.clientX, e.clientY);
                  onPlaceDisplayModelAt({ x: snapped.x, y: snapped.y });
                  return;
                }
                if (scene.ui.tool === "placeUgrObserver" && onPlaceUgrUserObserverAt && !readOnly) {
                  e.stopPropagation();
                  const snapped = snappedWorldAt(e.clientX, e.clientY);
                  onPlaceUgrUserObserverAt({ x: snapped.x, y: snapped.y });
                  return;
                }
                if (scene.ui.tool === "placeObtrusiveObserver" && onPlaceObtrusiveObserverAt && !readOnly) {
                  e.stopPropagation();
                  const snapped = snappedWorldAt(e.clientX, e.clientY);
                  onPlaceObtrusiveObserverAt({ x: snapped.x, y: snapped.y });
                  return;
                }
                if (scene.ui.tool === "placeLightingSensor" && onPlaceLightingSensorAt && !readOnly) {
                  e.stopPropagation();
                  const snapped = snappedWorldAt(e.clientX, e.clientY);
                  onPlaceLightingSensorAt({ x: snapped.x, y: snapped.y });
                  return;
                }
                if (drawing || scene.ui.tool === "calibrate") return;
                if (linePickActive && onLinePickChange) {
                  e.stopPropagation();
                  if (e.detail === 1) {
                    onLinePickChange(
                      applyLineEndpointPick(linePick ?? EMPTY_LINE_PICK, snappedWorldAt(e.clientX, e.clientY))
                    );
                  }
                  return;
                }
                if (circlePickActive && onCirclePickChange) {
                  e.stopPropagation();
                  if (e.detail === 1) {
                    onCirclePickChange(
                      applyCircleCentrePick(circlePick ?? EMPTY_CIRCLE_PICK, snappedWorldAt(e.clientX, e.clientY))
                    );
                  }
                  return;
                }
                if (polygonPickActive && onPolygonPickChange) {
                  e.stopPropagation();
                  if (e.detail === 1) {
                    commitPolygonPathClick(e.clientX, e.clientY);
                  }
                  return;
                }
                if (filletAllPickActive && onFilletAllPickRoom) {
                  e.stopPropagation();
                  onFilletAllPickRoom(room.id);
                  return;
                }
                if (filletPickActive && (onFilletPickRoom || onFilletCornerPick)) {
                  e.stopPropagation();
                  const handleIndex = hitRoomVertexHandle(
                    toWorld(e.clientX, e.clientY),
                    room.polygon,
                    vertexRadiusMAt(e.clientX, e.clientY)
                  );
                  if (handleIndex != null && onFilletCornerPick) {
                    onFilletCornerPick(room.id, handleIndex);
                    return;
                  }
                  onFilletPickRoom?.(room.id);
                  return;
                }
                if (unionPickActive && onUnionRoomPick) {
                  e.stopPropagation();
                  onUnionRoomPick(room.id);
                  return;
                }
                e.stopPropagation();
                if (room.id === scene.ui.activeRoomId) {
                  const handleIndex = hitRoomVertexHandle(
                    toWorld(e.clientX, e.clientY),
                    room.polygon,
                    vertexRadiusMAt(e.clientX, e.clientY)
                  );
                  if (
                    shouldBeginVertexStretch({
                      tool: scene.ui.tool,
                      drawing,
                      calibrating: false,
                      linePickActive,
                      circlePickActive,
                      polygonPickActive,
                      unionPickActive,
                      filletPickActive: anyFilletPickActive,
                      handleIndex,
                      onSetRoomPolygon,
                    })
                  ) {
                    beginVertexStretch(room.id, handleIndex!, room.polygon, room.polygon, {
                      selectOnClick: true,
                      startClient: { x: e.clientX, y: e.clientY },
                    });
                    return;
                  }
                  const edgeHit = hitRoomEdgeInsert(
                    toWorld(e.clientX, e.clientY),
                    room.polygon,
                    vertexRadiusMAt(e.clientX, e.clientY)
                  );
                  if (
                    shouldBeginEdgeInsert({
                      tool: scene.ui.tool,
                      drawing,
                      calibrating: false,
                      linePickActive,
                      circlePickActive,
                      polygonPickActive,
                      unionPickActive,
                      filletPickActive: anyFilletPickActive,
                      edgeIndex: edgeHit?.edgeIndex,
                      onSetRoomPolygon,
                    })
                  ) {
                    beginEdgeInsert(
                      room.id,
                      room.polygon,
                      edgeHit!.edgeIndex,
                      toWorld(e.clientX, e.clientY),
                      e.clientX,
                      e.clientY
                    );
                    return;
                  }
                }
                if (
                  shouldBeginStoreyDrag({
                    tool: scene.ui.tool,
                    drawing,
                    calibrating: false,
                    linePickActive,
                    circlePickActive,
                    polygonPickActive,
                    unionPickActive,
                    filletPickActive: anyFilletPickActive,
                    activeRoomId: scene.ui.activeRoomId,
                    activeStoreyId: scene.ui.activeStoreyId,
                    hitRoomStoreyId: room.storeyId,
                    onMoveStorey,
                  })
                ) {
                  beginStoreyDrag(
                    room.id,
                    toWorld(e.clientX, e.clientY),
                    { x: e.clientX, y: e.clientY }
                  );
                  return;
                }
                onSelectRoom?.(room.id);
                if (
                  !shouldBeginRoomDrag({
                    tool: scene.ui.tool,
                    drawing,
                    calibrating: false,
                    linePickActive,
                    circlePickActive,
                    polygonPickActive,
                    unionPickActive,
                    filletPickActive: anyFilletPickActive,
                    onMoveRoom,
                  })
                ) {
                  return;
                }
                beginRoomDrag(room.id, toWorld(e.clientX, e.clientY));
              }}
            />
          );
        })}

        {scene.ui.tool === "select" &&
          !readOnly &&
          !drawing &&
          !linePickActive &&
          !circlePickActive &&
          !polygonPickActive &&
          !unionPickActive &&
          !anyFilletPickActive &&
          rooms
            .filter((room) => room.id === scene.ui.activeRoomId)
            .map((room) => {
              const hitR = handleRadiusSvg();
              const radiusM = hitR / scale;
              return roomEdgeInsertAffordances(room.polygon, radiusM).map((edge) => {
                const mid = toScreen(edge.mid.x, edge.mid.y);
                const a = toScreen(edge.a.x, edge.a.y);
                const b = toScreen(edge.b.x, edge.b.y);
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const len = Math.hypot(dx, dy);
                const inset = Math.min(hitR, len / 2);
                const ux = len > 0 ? dx / len : 0;
                const uy = len > 0 ? dy / len : 0;
                const hx1 = a.x + ux * inset;
                const hy1 = a.y + uy * inset;
                const hx2 = b.x - ux * inset;
                const hy2 = b.y - uy * inset;
                const size = 3;
                return (
                  <g
                    key={`${room.id}-edge-insert-${edge.edgeIndex}`}
                    data-room-edge-insert={edge.edgeIndex}
                    style={{ cursor: "pointer" }}
                    onMouseDown={(e) => {
                      if (e.button !== 0 || panningRef.current) return;
                      if (drawing) return;
                      if (linePickActive || circlePickActive || polygonPickActive) return;
                      if (unionPickActive || anyFilletPickActive) return;
                      e.stopPropagation();
                      const pointer = toWorld(e.clientX, e.clientY);
                      const edgeHit =
                        hitRoomEdgeInsert(
                          pointer,
                          room.polygon,
                          vertexRadiusMAt(e.clientX, e.clientY)
                        ) ?? { edgeIndex: edge.edgeIndex, point: edge.mid };
                      if (
                        !shouldBeginEdgeInsert({
                          tool: scene.ui.tool,
                          drawing,
                          calibrating: false,
                          linePickActive,
                          circlePickActive,
                          polygonPickActive,
                          unionPickActive,
                          filletPickActive: anyFilletPickActive,
                          edgeIndex: edgeHit.edgeIndex,
                          onSetRoomPolygon,
                        })
                      ) {
                        return;
                      }
                      onSelectRoom?.(room.id);
                      beginEdgeInsert(
                        room.id,
                        room.polygon,
                        edgeHit.edgeIndex,
                        pointer,
                        e.clientX,
                        e.clientY
                      );
                    }}
                  >
                    <line
                      x1={hx1}
                      y1={hy1}
                      x2={hx2}
                      y2={hy2}
                      stroke="transparent"
                      strokeWidth={Math.max(2, 2 * hitR)}
                      strokeLinecap="butt"
                    />
                    <rect
                      x={mid.x - size}
                      y={mid.y - size}
                      width={size * 2}
                      height={size * 2}
                      fill="#7eb8da"
                      stroke="#1a1510"
                      strokeWidth={1}
                      transform={`rotate(45 ${mid.x} ${mid.y})`}
                    />
                  </g>
                );
              });
            })}

        {scene.ui.tool === "select" &&
          !readOnly &&
          !drawing &&
          !linePickActive &&
          !circlePickActive &&
          !polygonPickActive &&
          !unionPickActive &&
          rooms
            .filter((room) => room.id === scene.ui.activeRoomId)
            .map((room) => {
              const ring = officialRoomRingVertices(room.polygon);
              const hitR = handleRadiusSvg();
              const arcInteriors = officialArcInteriorVertexIndices(room.polygon);
              return ring.map((p, index) => {
                if (arcInteriors.has(index)) return null;
                const s = toScreen(p.x, p.y);
                const stretching =
                  stretchingVertex?.roomId === room.id && stretchingVertex.index === index;
                const selectedVertex =
                  activeVertex?.roomId === room.id && activeVertex.index === index;
                return (
                  <g
                    key={`${room.id}-vertex-${index}`}
                    data-room-vertex-handle={index}
                    data-room-vertex-active={selectedVertex ? "true" : undefined}
                    style={{ cursor: stretching ? "grabbing" : "pointer" }}
                    onMouseDown={(e) => {
                      if (e.button !== 0 || panningRef.current) return;
                      if (drawing) return;
                      if (linePickActive || circlePickActive || polygonPickActive) return;
                      if (unionPickActive) return;
                      if (filletAllPickActive) {
                        e.stopPropagation();
                        onFilletAllPickRoom?.(room.id);
                        return;
                      }
                      if (filletPickActive) {
                        e.stopPropagation();
                        onFilletCornerPick?.(room.id, index);
                        return;
                      }
                      e.stopPropagation();
                      if (
                        !shouldBeginVertexStretch({
                          tool: scene.ui.tool,
                          drawing,
                          calibrating: false,
                          linePickActive,
                          circlePickActive,
                          polygonPickActive,
                          unionPickActive,
                          filletPickActive: anyFilletPickActive,
                          handleIndex: index,
                          onSetRoomPolygon,
                        })
                      ) {
                        return;
                      }
                      onSelectRoom?.(room.id);
                      beginVertexStretch(room.id, index, room.polygon, room.polygon, {
                        selectOnClick: true,
                        startClient: { x: e.clientX, y: e.clientY },
                      });
                    }}
                  >
                    <circle cx={s.x} cy={s.y} r={hitR} fill="transparent" />
                    <circle
                      cx={s.x}
                      cy={s.y}
                      r={5}
                      fill={stretching || selectedVertex ? "#e8c27a" : "#f4d35e"}
                      stroke="#1a1510"
                      strokeWidth={selectedVertex && !stretching ? 2 : 1}
                    />
                  </g>
                );
              });
            })}

        {officialPlanRoomFillPaintOrder(rooms, scene.ui.activeRoomId).map((room) => {
          const active = room.id === scene.ui.activeRoomId;
          return (
            <polygon
              key={`outline-${room.id}`}
              points={polyPoints(room)}
              fill="none"
              stroke={active ? "#c45c26" : "#8aa0ad"}
              strokeWidth={active ? 2 : 1}
              pointerEvents="none"
              data-room-outline=""
            />
          );
        })}

        {activeStorey?.outline && activeStorey.outline.length >= 3 && (
          <polygon
            data-storey-contour=""
            points={activeStorey.outline
              .map((p) => {
                const s = toScreen(p.x, p.y);
                return `${s.x},${s.y}`;
              })
              .join(" ")}
            fill="rgba(42,168,160,0.08)"
            stroke="#2aa8a0"
            strokeWidth={2}
            strokeDasharray="8 4"
            pointerEvents="none"
          />
        )}


        {objectVisibility.calcObjects && (storeyTaskAreas
          .filter((task) => surfaceOutlineRoomIds.has(task.roomId))
          .map((task) => {
          const selected = task.id === selectedTaskAreaId;
          const pts = task.polygon
            .map((p) => {
              const s = toScreen(p.x, p.y);
              return `${s.x},${s.y}`;
            })
            .join(" ");
          return (
            <polygon
              key={`task-${task.id}`}
              data-task-area=""
              points={pts}
              fill={selected ? "rgba(232,194,122,0.22)" : "rgba(90,140,200,0.14)"}
              stroke={selected ? "#e8c27a" : "#5a8cc8"}
              strokeWidth={selected ? 2 : 1.25}
              strokeDasharray="6 3"
              style={{ cursor: scene.ui.tool === "select" ? "pointer" : "inherit" }}
              onMouseDown={(e) => {
                if (e.button !== 0 || readOnly) return;
                if (drawing || scene.ui.tool === "drawTaskArea" || scene.ui.tool === "drawOutdoorArea") return;
                if (scene.ui.tool !== "select") return;
                e.stopPropagation();
                onSelectTaskArea?.(task.id);
                onSelectOutdoorArea?.(null);
                onSelectCalcSurface?.(null);
                onSelectVerticalCalcSurface?.(null);
                onSelectRoom?.(task.roomId);
                onSelect?.(null);
                onSelectWindow?.(null);
                onSelectDoor?.(null);
                onSelectSkylight?.(null);
              }}
            />
          );
        }))}

        {objectVisibility.calcObjects && (storeyOutdoorAreas.map((area) => {
          const selected = area.id === selectedOutdoorAreaId;
          const pts = area.polygon
            .map((p) => {
              const s = toScreen(p.x, p.y);
              return `${s.x},${s.y}`;
            })
            .join(" ");
          return (
            <polygon
              key={`outdoor-${area.id}`}
              data-outdoor-area=""
              points={pts}
              fill={selected ? "rgba(90,180,120,0.22)" : "rgba(60,140,90,0.14)"}
              stroke={selected ? "#7dcc96" : "#4a9a68"}
              strokeWidth={selected ? 2 : 1.25}
              strokeDasharray="7 3"
              style={{ cursor: scene.ui.tool === "select" ? "pointer" : "inherit" }}
              onMouseDown={(e) => {
                if (e.button !== 0 || readOnly) return;
                if (drawing || scene.ui.tool === "drawOutdoorArea") return;
                if (scene.ui.tool !== "select") return;
                e.stopPropagation();
                onSelectOutdoorArea?.(area.id);
                onSelectTaskArea?.(null);
                onSelectCalcSurface?.(null);
                onSelectVerticalCalcSurface?.(null);
                onSelect?.(null);
                onSelectWindow?.(null);
                onSelectDoor?.(null);
                onSelectSkylight?.(null);
              }}
            />
          );
        }))}

        {objectVisibility.calcObjects && (storeyRoads.map((road) => {
          const selected = road.id === selectedRoadId;
          const poly = officialRoadCarriagewayPolygon(road);
          const pts = poly
            .map((p) => {
              const s = toScreen(p.x, p.y);
              return `${s.x},${s.y}`;
            })
            .join(" ");
          const a = toScreen(road.centreStart.x, road.centreStart.y);
          const b = toScreen(road.centreEnd.x, road.centreEnd.y);
          const laneLines = officialRoadLaneDividerSegments(road);
          return (
            <g key={`road-${road.id}`} data-road="">
              <polygon
                points={pts}
                fill={selected ? "rgba(120,150,210,0.22)" : "rgba(80,110,170,0.12)"}
                stroke={selected ? "#8eb0e8" : "#5a7ab0"}
                strokeWidth={selected ? 2 : 1.25}
                style={{ cursor: scene.ui.tool === "select" ? "pointer" : "inherit" }}
                onMouseDown={(e) => {
                  if (e.button !== 0 || readOnly) return;
                  if (drawing || scene.ui.tool === "drawRoad") return;
                  if (scene.ui.tool !== "select") return;
                  e.stopPropagation();
                  onSelectRoad?.(road.id);
                  onSelectOutdoorArea?.(null);
                  onSelectTaskArea?.(null);
                  onSelectCalcSurface?.(null);
                  onSelectVerticalCalcSurface?.(null);
                  onSelect?.(null);
                  onSelectWindow?.(null);
                  onSelectDoor?.(null);
                  onSelectSkylight?.(null);
                }}
              />
              <line
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={selected ? "#c8d8f0" : "#8aa0c0"}
                strokeWidth={1}
                strokeDasharray="4 3"
                pointerEvents="none"
              />
              {laneLines.map((seg, i) => {
                const s0 = toScreen(seg.start.x, seg.start.y);
                const s1 = toScreen(seg.end.x, seg.end.y);
                return (
                  <line
                    key={`road-${road.id}-lane-${i}`}
                    data-road-lane-divider=""
                    x1={s0.x}
                    y1={s0.y}
                    x2={s1.x}
                    y2={s1.y}
                    stroke={selected ? "#a8c0e0" : "#7088a8"}
                    strokeWidth={1}
                    strokeDasharray="2 4"
                    pointerEvents="none"
                  />
                );
              })}
            </g>
          );
        }))}

        {objectVisibility.calcObjects && (storeyEscapeRoutes.map((route) => {
          const selected = route.id === selectedEscapeRouteId;
          const poly = officialEscapeRouteOutlinePolygon(route);
          const pts = poly
            .map((p) => {
              const s = toScreen(p.x, p.y);
              return `${s.x},${s.y}`;
            })
            .join(" ");
          const linePts = route.centreLine
            .map((p) => {
              const s = toScreen(p.x, p.y);
              return `${s.x},${s.y}`;
            })
            .join(" ");
          return (
            <g key={`escape-${route.id}`} data-escape-route="">
              {pts ? (
                <polygon
                  points={pts}
                  fill={selected ? "rgba(220,160,80,0.2)" : "rgba(180,120,50,0.1)"}
                  stroke={selected ? "#e0a050" : "#b07830"}
                  strokeWidth={selected ? 2 : 1.25}
                  strokeDasharray="5 3"
                  style={{ cursor: scene.ui.tool === "select" ? "pointer" : "inherit" }}
                  onMouseDown={(e) => {
                    if (e.button !== 0 || readOnly) return;
                    if (drawing || scene.ui.tool === "drawEscapeRoute") return;
                    if (scene.ui.tool !== "select") return;
                    e.stopPropagation();
                    onSelectEscapeRoute?.(route.id);
                    onSelectRoad?.(null);
                    onSelectOutdoorArea?.(null);
                    onSelectTaskArea?.(null);
                    onSelect?.(null);
                  }}
                />
              ) : null}
              <polyline
                points={linePts}
                fill="none"
                stroke={selected ? "#f0c070" : "#c09040"}
                strokeWidth={2}
                pointerEvents="none"
              />
              {showValueLabels &&
                (results?.escapeRoutesByStoreyId?.[storeyId] ?? [])
                  .filter((er) => er.escapeRouteId === route.id || er.id === route.id)
                  .flatMap((er) =>
                    (er.samples ?? []).map((sm, i) => {
                      const sc = toScreen(sm.x, sm.y);
                      return (
                        <text
                          key={"escape-lux-" + route.id + "-" + i}
                          x={sc.x}
                          y={sc.y - 4}
                          fill="#f0d090"
                          fontSize={10}
                          textAnchor="middle"
                          pointerEvents="none"
                          data-escape-route-lux=""
                        >
                          {Math.round(sm.lux)}
                        </text>
                      );
                    })
                  )}
            </g>
          );
        }))}

        {objectVisibility.calcObjects && (storeyAntiPanicAreas
          .filter((area) => surfaceOutlineRoomIds.has(area.roomId))
          .map((area) => {
          const selected = area.id === selectedAntiPanicAreaId;
          const pts = area.polygon
            .map((p) => {
              const s = toScreen(p.x, p.y);
              return `${s.x},${s.y}`;
            })
            .join(" ");
          return (
            <polygon
              key={`antipanic-${area.id}`}
              data-anti-panic-area=""
              points={pts}
              fill={selected ? "rgba(220,120,80,0.24)" : "rgba(180,90,60,0.14)"}
              stroke={selected ? "#e89060" : "#c07050"}
              strokeWidth={selected ? 2 : 1.25}
              strokeDasharray="5 3"
              style={{ cursor: scene.ui.tool === "select" ? "pointer" : "inherit" }}
              onMouseDown={(e) => {
                if (e.button !== 0 || readOnly) return;
                if (drawing || scene.ui.tool === "drawAntiPanicArea" || scene.ui.tool === "drawEscapeRoute") return;
                if (scene.ui.tool !== "select") return;
                e.stopPropagation();
                onSelectAntiPanicArea?.(area.id);
                onSelectEscapeRoute?.(null);
                onSelectTaskArea?.(null);
                onSelectOutdoorArea?.(null);
                onSelectCalcSurface?.(null);
                onSelectVerticalCalcSurface?.(null);
                onSelectRoom?.(area.roomId);
                onSelect?.(null);
                onSelectWindow?.(null);
                onSelectDoor?.(null);
                onSelectSkylight?.(null);
              }}
            />
          );
        }))}

        {objectVisibility.sensorsObservers && (storeyObtrusiveObservers.map((obs) => {
          const selected = obs.id === selectedObtrusiveObserverId;
          const s = toScreen(obs.position.x, obs.position.y);
          return (
            <g
              key={`obtrusive-${obs.id}`}
              data-obtrusive-observer=""
              style={{ cursor: scene.ui.tool === "select" ? "pointer" : "inherit" }}
              onMouseDown={(e) => {
                if (e.button !== 0 || readOnly) return;
                if (drawing || scene.ui.tool === "placeObtrusiveObserver") return;
                if (scene.ui.tool !== "select") return;
                e.stopPropagation();
                onSelectObtrusiveObserver?.(obs.id);
                onSelectOutdoorArea?.(null);
                onSelect?.(null);
                if (onMoveObtrusiveObserverTo) {
                  const start = toWorld(e.clientX, e.clientY);
                  const origin = { x: obs.position.x, y: obs.position.y };
                  const onUp = (ev: MouseEvent) => {
                    window.removeEventListener("mouseup", onUp);
                    const now = toWorld(ev.clientX, ev.clientY);
                    const next = {
                      x: origin.x + (now.x - start.x),
                      y: origin.y + (now.y - start.y),
                    };
                    if (Math.hypot(next.x - origin.x, next.y - origin.y) < 1e-6) return;
                    onMoveObtrusiveObserverTo(obs.id, next);
                  };
                  window.addEventListener("mouseup", onUp);
                }
              }}
            >
              <circle
                cx={s.x}
                cy={s.y}
                r={selected ? 7 : 5}
                fill={selected ? "rgba(220,120,80,0.9)" : "rgba(180,90,60,0.75)"}
                stroke={selected ? "#fff" : "#c07050"}
                strokeWidth={1.5}
              />
              {(() => {
                const rad = (obs.facingDeg * Math.PI) / 180;
                const lenM = selected ? 1.2 : 0.9;
                const tip = toScreen(
                  obs.position.x + Math.sin(rad) * lenM,
                  obs.position.y + Math.cos(rad) * lenM
                );
                const dx = tip.x - s.x;
                const dy = tip.y - s.y;
                const L = Math.hypot(dx, dy) || 1;
                const ux = dx / L;
                const uy = dy / L;
                const ah = selected ? 8 : 6;
                const aw = selected ? 5 : 4;
                const bx = tip.x - ux * ah;
                const by = tip.y - uy * ah;
                const px = -uy;
                const py = ux;
                const pts =
                  tip.x +
                  "," +
                  tip.y +
                  " " +
                  (bx + px * aw) +
                  "," +
                  (by + py * aw) +
                  " " +
                  (bx - px * aw) +
                  "," +
                  (by - py * aw);
                return (
                  <g data-obtrusive-facing="" pointerEvents="none">
                    <line
                      x1={s.x}
                      y1={s.y}
                      x2={tip.x}
                      y2={tip.y}
                      stroke={selected ? "#ffe0c0" : "#d09070"}
                      strokeWidth={selected ? 2 : 1.5}
                    />
                    <polygon points={pts} fill={selected ? "#ffe0c0" : "#d09070"} />
                  </g>
                );
              })()}
              {showValueLabels &&
                (obtrusiveObserverResults ?? [])
                  .filter((r) => r.observerId === obs.id)
                  .map((r) => (
                    <text
                      key={"obtrusive-ev-" + obs.id}
                      x={s.x}
                      y={s.y - 10}
                      fill="#f0b080"
                      fontSize={10}
                      textAnchor="middle"
                      pointerEvents="none"
                      data-obtrusive-ev=""
                    >
                      Ev {Math.round(r.ev)}
                    </text>
                  ))}
            </g>
          );
        }))}

        {objectVisibility.sensorsObservers && (lightingSensors
          .filter((s) => rooms.some((r) => r.id === s.roomId))
          .map((sensor) => {
            const selected = sensor.id === selectedLightingSensorId;
            const s = toScreen(sensor.position.x, sensor.position.y);
            const coverM = sensor.coverageRadiusM ?? 3;
            const coverPx = Math.abs(toScreen(sensor.position.x + coverM, sensor.position.y).x - s.x);
            return (
              <g
                key={`lightsensor-${sensor.id}`}
                data-lighting-sensor=""
                style={{ cursor: scene.ui.tool === "select" ? "pointer" : "inherit" }}
                onMouseDown={(e) => {
                  if (e.button !== 0 || readOnly) return;
                  if (drawing || scene.ui.tool === "placeLightingSensor") return;
                  if (scene.ui.tool !== "select") return;
                  e.stopPropagation();
                  onSelectLightingSensor?.(sensor.id);
                  onSelect?.(null);
                  if (onMoveLightingSensorTo) {
                    const start = toWorld(e.clientX, e.clientY);
                    const origin = { x: sensor.position.x, y: sensor.position.y };
                    const onUp = (ev: MouseEvent) => {
                      window.removeEventListener("mouseup", onUp);
                      const now = toWorld(ev.clientX, ev.clientY);
                      const next = {
                        x: origin.x + (now.x - start.x),
                        y: origin.y + (now.y - start.y),
                      };
                      if (Math.hypot(next.x - origin.x, next.y - origin.y) < 1e-6) return;
                      onMoveLightingSensorTo(sensor.id, next);
                    };
                    window.addEventListener("mouseup", onUp);
                  }
                }}
              >
                <circle
                  cx={s.x}
                  cy={s.y}
                  r={coverPx}
                  fill={sensor.kind === "daylight" ? "rgba(80,160,220,0.12)" : "rgba(120,200,100,0.12)"}
                  stroke={sensor.kind === "daylight" ? "rgba(80,160,220,0.45)" : "rgba(120,200,100,0.45)"}
                  strokeWidth={1}
                  strokeDasharray="4 3"
                />
                <circle
                  cx={s.x}
                  cy={s.y}
                  r={selected ? 6 : 4}
                  fill={sensor.kind === "daylight" ? "rgba(70,150,210,0.9)" : "rgba(100,180,90,0.9)"}
                  stroke={selected ? "#fff" : "#609050"}
                  strokeWidth={1.5}
                />
              </g>
            );
          }))}

        {objectVisibility.calcObjects && (sportsAreas
          .filter((a) => a.storeyId === storeyId)
          .map((area) => {
            const selected = area.id === selectedSportsAreaId;
            const pts = area.polygon
              .map((p) => {
                const s = toScreen(p.x, p.y);
                return `${s.x},${s.y}`;
              })
              .join(" ");
            return (
              <polygon
                key={`sports-${area.id}`}
                data-sports-area=""
                points={pts}
                fill={selected ? "rgba(200,80,160,0.18)" : "rgba(180,60,140,0.1)"}
                stroke={selected ? "#e090c0" : "#c070a0"}
                strokeWidth={selected ? 2 : 1.25}
                style={{ cursor: scene.ui.tool === "select" ? "pointer" : "inherit" }}
                onMouseDown={(e) => {
                  if (e.button !== 0 || readOnly) return;
                  if (drawing || scene.ui.tool === "drawSportsArea") return;
                  if (scene.ui.tool !== "select") return;
                  e.stopPropagation();
                  onSelectSportsArea?.(area.id);
                  onSelect?.(null);
                }}
              />
            );
          }))}


        {objectVisibility.calcObjects && (storeyCalcSurfaces
          .filter((surface) => surfaceOutlineRoomIds.has(surface.roomId))
          .map((surface) => {
          const selected = surface.id === selectedCalcSurfaceId;
          const pts = surface.polygon
            .map((p) => {
              const s = toScreen(p.x, p.y);
              return `${s.x},${s.y}`;
            })
            .join(" ");
          return (
            <polygon
              key={`csurf-${surface.id}`}
              data-calc-surface=""
              points={pts}
              fill={selected ? "rgba(196,140,220,0.22)" : "rgba(140,110,180,0.14)"}
              stroke={selected ? "#c48cdc" : "#8c6eb4"}
              strokeWidth={selected ? 2 : 1.25}
              strokeDasharray="4 3"
              style={{ cursor: scene.ui.tool === "select" ? "pointer" : "inherit" }}
              onMouseDown={(e) => {
                if (e.button !== 0 || readOnly) return;
                if (
                  drawing ||
                  scene.ui.tool === "drawCalcSurface" ||
                  scene.ui.tool === "drawTiltedCalcSurface" ||
                  scene.ui.tool === "drawVerticalCalcSurface" ||
                  scene.ui.tool === "drawTaskArea"
                )
                  return;
                if (scene.ui.tool !== "select") return;
                e.stopPropagation();
                onSelectCalcSurface?.(surface.id);
                onSelectVerticalCalcSurface?.(null);
                onSelectTaskArea?.(null);
                onSelectRoom?.(surface.roomId);
                onSelect?.(null);
                onSelectWindow?.(null);
                onSelectDoor?.(null);
                onSelectSkylight?.(null);
              }}
            />
          );
        }))}


        {objectVisibility.calcObjects && (storeyTiltedCalcSurfaces
          .filter((surface) => surfaceOutlineRoomIds.has(surface.roomId))
          .map((surface) => {
          const selected = surface.id === selectedTiltedCalcSurfaceId;
          const pts = surface.polygon
            .map((p) => {
              const s = toScreen(p.x, p.y);
              return `${s.x},${s.y}`;
            })
            .join(" ");
          return (
            <polygon
              key={`tcsurf-${surface.id}`}
              data-tilted-calc-surface=""
              points={pts}
              fill={selected ? "rgba(100,180,220,0.22)" : "rgba(70,140,180,0.14)"}
              stroke={selected ? "#64b4dc" : "#468cb4"}
              strokeWidth={selected ? 2 : 1.25}
              strokeDasharray="6 3"
              style={{ cursor: scene.ui.tool === "select" ? "pointer" : "inherit" }}
              onMouseDown={(e) => {
                if (e.button !== 0 || readOnly) return;
                if (
                  drawing ||
                  scene.ui.tool === "drawCalcSurface" ||
                  scene.ui.tool === "drawTiltedCalcSurface" ||
                  scene.ui.tool === "drawVerticalCalcSurface" ||
                  scene.ui.tool === "drawTaskArea"
                )
                  return;
                if (scene.ui.tool !== "select") return;
                e.stopPropagation();
                onSelectTiltedCalcSurface?.(surface.id);
                onSelectCalcSurface?.(null);
                onSelectVerticalCalcSurface?.(null);
                onSelectTaskArea?.(null);
                onSelectRoom?.(surface.roomId);
                onSelect?.(null);
                onSelectWindow?.(null);
                onSelectDoor?.(null);
                onSelectSkylight?.(null);
              }}
            />
          );
        }))}

        {objectVisibility.sensorsObservers && (storeyUgrUserObservers.map(({ roomId, observer }) => {
          const selected = observer.id === selectedUgrUserObserverId;
          const screen = toScreen(observer.x, observer.y);
          return (
            <g
              key={observer.id}
              transform={`translate(${screen.x}, ${screen.y})`}
              style={{ cursor: readOnly ? "default" : "pointer" }}
              onPointerDown={(e) => {
                if (readOnly) return;
                e.stopPropagation();
                onSelectUgrUserObserver?.(observer.id);
                onSelectTiltedCalcSurface?.(null);
                onSelectCalcSurface?.(null);
                onSelectVerticalCalcSurface?.(null);
                onSelectTaskArea?.(null);
                onSelectRoom?.(roomId);
                onSelect?.(null);
                onSelectWindow?.(null);
                onSelectDoor?.(null);
                onSelectSkylight?.(null);
                if (onMoveUgrUserObserverTo && scene.ui.tool === "select") {
                  const start = toWorld(e.clientX, e.clientY);
                  const origin = { x: observer.x, y: observer.y };
                  const onUp = (ev: PointerEvent) => {
                    window.removeEventListener("pointerup", onUp);
                    const now = toWorld(ev.clientX, ev.clientY);
                    const next = {
                      x: origin.x + (now.x - start.x),
                      y: origin.y + (now.y - start.y),
                    };
                    if (Math.hypot(next.x - origin.x, next.y - origin.y) < 1e-6) return;
                    onMoveUgrUserObserverTo(observer.id, next);
                  };
                  window.addEventListener("pointerup", onUp);
                }
              }}
            >
              <circle
                r={selected ? 8 : 6}
                fill={selected ? "rgba(196,92,38,0.2)" : "rgba(31,111,139,0.15)"}
                stroke={selected ? "#c45c26" : "#1f6f8b"}
                strokeWidth={selected ? 2.2 : 1.6}
              />
              <circle r={2.2} fill={selected ? "#c45c26" : "#1f6f8b"} />
              <line
                x1={0}
                y1={-10}
                x2={0}
                y2={-4}
                stroke={selected ? "#c45c26" : "#1f6f8b"}
                strokeWidth={1.5}
              />
            </g>
          );
        }))}

        {objectVisibility.calcObjects && (storeyVerticalCalcSurfaces
          .filter((surface) => surfaceOutlineRoomIds.has(surface.roomId))
          .map((surface) => {
          const selected = surface.id === selectedVerticalCalcSurfaceId;
          const pts = surface.polyline
            .map((p) => {
              const s = toScreen(p.x, p.y);
              return `${s.x},${s.y}`;
            })
            .join(" ");
          return (
            <polyline
              key={`vcsurf-${surface.id}`}
              data-vertical-calc-surface=""
              points={pts}
              fill="none"
              stroke={selected ? "#e8a060" : "#c07840"}
              strokeWidth={selected ? 2.5 : 1.75}
              strokeDasharray="5 3"
              style={{ cursor: scene.ui.tool === "select" ? "pointer" : "inherit" }}
              onMouseDown={(e) => {
                if (e.button !== 0 || readOnly) return;
                if (
                  drawing ||
                  scene.ui.tool === "drawCalcSurface" ||
                  scene.ui.tool === "drawTiltedCalcSurface" ||
                  scene.ui.tool === "drawVerticalCalcSurface" ||
                  scene.ui.tool === "drawTaskArea"
                )
                  return;
                if (scene.ui.tool !== "select") return;
                e.stopPropagation();
                onSelectVerticalCalcSurface?.(surface.id);
                onSelectCalcSurface?.(null);
                onSelectTaskArea?.(null);
                onSelectRoom?.(surface.roomId);
                onSelect?.(null);
                onSelectWindow?.(null);
                onSelectDoor?.(null);
                onSelectSkylight?.(null);
              }}
            />
          );
        }))}

        {objectVisibility.openings && (storeySkylights.map((skylightItem) => {
          const rect = officialSkylightPlanRect(skylightItem);
          const selected = skylightItem.id === selectedSkylightId;
          const stroke = selected ? "#e8c27a" : "#7ec8a3";
          const a = toScreen(rect.minX, rect.minY);
          const b = toScreen(rect.maxX, rect.minY);
          const c = toScreen(rect.maxX, rect.maxY);
          const d = toScreen(rect.minX, rect.maxY);
          const pts = `${a.x},${a.y} ${b.x},${b.y} ${c.x},${c.y} ${d.x},${d.y}`;
          return (
            <g
              key={skylightItem.id}
              data-official-skylight={skylightItem.id}
              data-official-skylight-selected={selected ? "true" : undefined}
              style={{ cursor: "pointer" }}
              onMouseDown={(e) => {
                if (e.button !== 0 || panningRef.current) return;
                e.stopPropagation();
                onSelectSkylight?.(skylightItem.id);
                onSelect(null);
                onSelectWindow?.(null);
                onSelectDoor?.(null);
                onSelectFurniture?.(null);
                if (
                  readOnly ||
                  scene.ui.tool === "addWindow" ||
                  scene.ui.tool === "addDoor" ||
                  scene.ui.tool === "addSkylight"
                ) {
                  return;
                }
                if (!onMoveSkylightCenter) return;
                const startWorld = toWorld(e.clientX, e.clientY);
                const origin = { ...skylightItem.center };
                const onMove = (ev: MouseEvent) => {
                  const now = toWorld(ev.clientX, ev.clientY);
                  onMoveSkylightCenter(skylightItem.id, {
                    x: origin.x + (now.x - startWorld.x),
                    y: origin.y + (now.y - startWorld.y),
                  });
                };
                const finish = (ev: MouseEvent) => {
                  window.removeEventListener("mousemove", onMove);
                  window.removeEventListener("mouseup", finish);
                  const now = toWorld(ev.clientX, ev.clientY);
                  onMoveSkylightCenter(
                    skylightItem.id,
                    {
                      x: origin.x + (now.x - startWorld.x),
                      y: origin.y + (now.y - startWorld.y),
                    },
                    { discrete: true }
                  );
                };
                window.addEventListener("mousemove", onMove);
                window.addEventListener("mouseup", finish);
              }}
            >
              <polygon points={pts} fill={selected ? "rgba(232,194,122,0.18)" : "rgba(126,200,163,0.14)"} stroke="transparent" strokeWidth={10} />
              <polygon points={pts} fill="none" stroke={stroke} strokeWidth={selected ? 2.5 : 2} />
              <line x1={a.x} y1={a.y} x2={c.x} y2={c.y} stroke={stroke} strokeWidth={1} opacity={0.7} />
              <line x1={b.x} y1={b.y} x2={d.x} y2={d.y} stroke={stroke} strokeWidth={1} opacity={0.7} />
              {(skylightItem.revealDepthM ?? 0) > 1e-6 ? (
                <polygon
                  points={pts}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={1}
                  strokeDasharray="4 3"
                  opacity={0.85}
                  data-official-skylight-reveal={skylightItem.id}
                />
              ) : null}
            </g>
          );
        }))}


        {objectVisibility.furniture && (storeyFurniture.map((furnitureItem) => {
          const corners = officialFurniturePlanCorners(furnitureItem);
          const selected = furnitureItem.id === selectedFurnitureId;
          const stroke = selected ? "#e8c27a" : "#c4a574";
          const pts = corners
            .map((p) => {
              const s = toScreen(p.x, p.y);
              return `${s.x},${s.y}`;
            })
            .join(" ");
          const label = toScreen(furnitureItem.center.x, furnitureItem.center.y);
          return (
            <g
              key={furnitureItem.id}
              data-official-furniture={furnitureItem.id}
              data-official-furniture-selected={selected ? "true" : undefined}
              style={{ cursor: "pointer" }}
              onMouseDown={(e) => {
                if (e.button !== 0 || panningRef.current) return;
                e.stopPropagation();
                onSelectFurniture?.(furnitureItem.id);
                onSelect(null);
                onSelectWindow?.(null);
                onSelectDoor?.(null);
                onSelectSkylight?.(null);
                if (
                  readOnly ||
                  scene.ui.tool === "addWindow" ||
                  scene.ui.tool === "addDoor" ||
                  scene.ui.tool === "addSkylight" ||
                  scene.ui.tool === "addFurniture"
                ) {
                  return;
                }
                if (!onMoveFurnitureCenter) return;
                const startWorld = toWorld(e.clientX, e.clientY);
                const origin = { ...furnitureItem.center };
                const onMove = (ev: MouseEvent) => {
                  const now = toWorld(ev.clientX, ev.clientY);
                  onMoveFurnitureCenter(furnitureItem.id, {
                    x: origin.x + (now.x - startWorld.x),
                    y: origin.y + (now.y - startWorld.y),
                  });
                };
                const finish = (ev: MouseEvent) => {
                  window.removeEventListener("mousemove", onMove);
                  window.removeEventListener("mouseup", finish);
                  const now = toWorld(ev.clientX, ev.clientY);
                  onMoveFurnitureCenter(
                    furnitureItem.id,
                    {
                      x: origin.x + (now.x - startWorld.x),
                      y: origin.y + (now.y - startWorld.y),
                    },
                    { discrete: true }
                  );
                };
                window.addEventListener("mousemove", onMove);
                window.addEventListener("mouseup", finish);
              }}
            >
              <polygon
                points={pts}
                fill={selected ? "rgba(232,194,122,0.22)" : "rgba(196,165,116,0.18)"}
                stroke="transparent"
                strokeWidth={10}
              />
              <polygon points={pts} fill="none" stroke={stroke} strokeWidth={selected ? 2.5 : 2} />
              <text
                x={label.x}
                y={label.y}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={stroke}
                fontSize={11}
                style={{ pointerEvents: "none", userSelect: "none" }}
              >
                {furnitureItem.name.split(" / ")[0]}
              </text>
            </g>
          );
        }))}

        {objectVisibility.furniture && storeyDisplayModels.map((model) => {
          const world = officialDisplayModelWorld(model);
          const hull = officialPlanConvexHull(world.plan);
          if (hull.length < 2) return null;
          const selected = model.id === selectedDisplayModelId;
          const stroke = selected ? "#7fd4ff" : "#6fb3d2";
          const pts = hull
            .map((p) => {
              const sc = toScreen(p.x, p.y);
              return `${sc.x},${sc.y}`;
            })
            .join(" ");
          const edges = officialMeshEdges(world.indices);
          const edgeStep = Math.max(1, Math.ceil(edges.length / 6000));
          let d = "";
          for (let i = 0; i < edges.length; i += edgeStep) {
            const [a, b] = edges[i]!;
            const pa = world.plan[a];
            const pb = world.plan[b];
            if (!pa || !pb) continue;
            const sa = toScreen(pa.x, pa.y);
            const sb = toScreen(pb.x, pb.y);
            d += `M${sa.x.toFixed(1)},${sa.y.toFixed(1)}L${sb.x.toFixed(1)},${sb.y.toFixed(1)}`;
          }
          const label = toScreen(model.center.x, model.center.y);
          return (
            <g
              key={model.id}
              data-official-display-model={model.id}
              data-official-display-model-selected={selected ? "true" : undefined}
              style={{ cursor: "pointer" }}
              onMouseDown={(e) => {
                if (e.button !== 0 || panningRef.current) return;
                e.stopPropagation();
                onSelectDisplayModel?.(model.id);
                onSelect(null);
                onSelectWindow?.(null);
                onSelectDoor?.(null);
                onSelectSkylight?.(null);
                onSelectFurniture?.(null);
                if (readOnly || scene.ui.tool !== "select") return;
                if (!onMoveDisplayModelCenter) return;
                const startWorld = toWorld(e.clientX, e.clientY);
                const origin = { ...model.center };
                const onMove = (ev: MouseEvent) => {
                  const now = toWorld(ev.clientX, ev.clientY);
                  onMoveDisplayModelCenter(model.id, {
                    x: origin.x + (now.x - startWorld.x),
                    y: origin.y + (now.y - startWorld.y),
                  });
                };
                const finish = (ev: MouseEvent) => {
                  window.removeEventListener("mousemove", onMove);
                  window.removeEventListener("mouseup", finish);
                  const now = toWorld(ev.clientX, ev.clientY);
                  onMoveDisplayModelCenter(
                    model.id,
                    {
                      x: origin.x + (now.x - startWorld.x),
                      y: origin.y + (now.y - startWorld.y),
                    },
                    { discrete: true }
                  );
                };
                window.addEventListener("mousemove", onMove);
                window.addEventListener("mouseup", finish);
              }}
            >
              <polygon
                points={pts}
                fill={selected ? "rgba(127,212,255,0.16)" : "rgba(111,179,210,0.08)"}
                stroke="transparent"
                strokeWidth={10}
              />
              <path d={d} fill="none" stroke={stroke} strokeWidth={selected ? 1.2 : 0.8} opacity={0.85} style={{ pointerEvents: "none" }} />
              <polygon
                points={pts}
                fill="none"
                stroke={stroke}
                strokeWidth={selected ? 2 : 1.4}
                strokeDasharray="6 3"
                style={{ pointerEvents: "none" }}
              />
              <text
                x={label.x}
                y={label.y}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={stroke}
                fontSize={11}
                style={{ pointerEvents: "none", userSelect: "none" }}
              >
                {model.name.split(" / ")[0]}
              </text>
            </g>
          );
        })}

        {objectVisibility.openings && (storeyWindows.map((windowItem) => {
          const polygon = officialWindowHostPolygon(scene, windowItem);
          if (!polygon) return null;
          const ends = officialWindowPlanEnds(polygon, windowItem);
          if (!ends) return null;
          const edge = officialWindowEdge(polygon, windowItem.wallIndex);
          const selected = windowItem.id === selectedWindowId;
          const stroke = selected ? "#e8c27a" : "#5cb8e6";
          const sa = toScreen(ends.a.x, ends.a.y);
          const sb = toScreen(ends.b.x, ends.b.y);
          const nlen = Math.hypot(ends.inward.x, ends.inward.y) || 1;
          const insetM = Math.max(0.04, 4 / Math.max(scale, 1));
          const ix = (ends.inward.x / nlen) * insetM;
          const iy = (ends.inward.y / nlen) * insetM;
          const ga = toScreen(ends.a.x + ix, ends.a.y + iy);
          const gb = toScreen(ends.b.x + ix, ends.b.y + iy);
          const gax2 = toScreen(ends.a.x - ix, ends.a.y - iy);
          const gbx2 = toScreen(ends.b.x - ix, ends.b.y - iy);
          return (
            <g
              key={windowItem.id}
              data-official-window={windowItem.id}
              data-official-window-selected={selected ? "true" : undefined}
              style={{ cursor: "pointer" }}
              onMouseDown={(e) => {
                if (e.button !== 0 || panningRef.current) return;
                e.stopPropagation();
                onSelectWindow?.(windowItem.id);
                onSelect(null);
                onSelectSkylight?.(null);
                if (readOnly || scene.ui.tool === "addWindow" || scene.ui.tool === "addDoor" || scene.ui.tool === "addSkylight") return;
                if (!edge || !onMoveWindowOffset) return;
                windowDragRef.current = { id: windowItem.id, a: edge.a, b: edge.b };
                const finish = (ev: MouseEvent) => {
                  window.removeEventListener("mouseup", finish);
                  const drag = windowDragRef.current;
                  if (!drag) return;
                  const worldPt = toWorld(ev.clientX, ev.clientY);
                  onMoveWindowOffset(drag.id, offsetAlongSegment(drag.a, drag.b, worldPt), {
                    discrete: true,
                  });
                  windowDragRef.current = null;
                };
                window.addEventListener("mouseup", finish);
              }}
            >
              <line
                x1={sa.x}
                y1={sa.y}
                x2={sb.x}
                y2={sb.y}
                stroke="transparent"
                strokeWidth={12}
              />
              <line
                x1={sa.x}
                y1={sa.y}
                x2={sb.x}
                y2={sb.y}
                stroke={stroke}
                strokeWidth={selected ? 3 : 2.5}
                strokeLinecap="butt"
              />
              <line
                x1={ga.x}
                y1={ga.y}
                x2={gb.x}
                y2={gb.y}
                stroke={stroke}
                strokeWidth={1.25}
                opacity={0.95}
              />
              <line x1={gax2.x} y1={gax2.y} x2={ga.x} y2={ga.y} stroke={stroke} strokeWidth={1.6} />
              <line x1={gbx2.x} y1={gbx2.y} x2={gb.x} y2={gb.y} stroke={stroke} strokeWidth={1.6} />
              {(() => {
                const oh = windowItem.overhangDepthM ?? 0;
                const fin = windowItem.finDepthM ?? 0;
                if (!(oh > 1e-6) && !(fin > 1e-6)) return null;
                const nlen2 = Math.hypot(ends.inward.x, ends.inward.y) || 1;
                const ox = -(ends.inward.x / nlen2);
                const oy = -(ends.inward.y / nlen2);
                const nodes: ReactNode[] = [];
                if (oh > 1e-6) {
                  const o0 = toScreen(ends.a.x + ox * oh, ends.a.y + oy * oh);
                  const o1 = toScreen(ends.b.x + ox * oh, ends.b.y + oy * oh);
                  nodes.push(
                    <polygon
                      key="oh"
                      data-official-window-overhang={windowItem.id}
                      points={`${sa.x},${sa.y} ${sb.x},${sb.y} ${o1.x},${o1.y} ${o0.x},${o0.y}`}
                      fill={selected ? "rgba(232,194,122,0.12)" : "rgba(92,184,230,0.10)"}
                      stroke={stroke}
                      strokeWidth={1}
                      strokeDasharray="4 3"
                      opacity={0.9}
                    />
                  );
                }
                if (fin > 1e-6) {
                  const fa0 = toScreen(ends.a.x + ox * fin, ends.a.y + oy * fin);
                  const fb0 = toScreen(ends.b.x + ox * fin, ends.b.y + oy * fin);
                  nodes.push(
                    <line
                      key="fin-a"
                      data-official-window-fin="a"
                      x1={sa.x}
                      y1={sa.y}
                      x2={fa0.x}
                      y2={fa0.y}
                      stroke={stroke}
                      strokeWidth={1.25}
                      strokeDasharray="3 2"
                    />,
                    <line
                      key="fin-b"
                      data-official-window-fin="b"
                      x1={sb.x}
                      y1={sb.y}
                      x2={fb0.x}
                      y2={fb0.y}
                      stroke={stroke}
                      strokeWidth={1.25}
                      strokeDasharray="3 2"
                    />
                  );
                }
                return nodes;
              })()}
            </g>
          );
        }))}

        {objectVisibility.openings && (storeyDoors.map((doorItem) => {
          const polygon = officialWindowHostPolygon(scene, doorItem);
          if (!polygon) return null;
          const ends = officialDoorPlanEnds(polygon, doorItem);
          if (!ends) return null;
          const edge = officialWindowEdge(polygon, doorItem.wallIndex);
          const selected = doorItem.id === selectedDoorId;
          const stroke = selected ? "#e8c27a" : "#c48a4a";
          const sa = toScreen(ends.a.x, ends.a.y);
          const sb = toScreen(ends.b.x, ends.b.y);
          const alongX = ends.b.x - ends.a.x;
          const alongY = ends.b.y - ends.a.y;
          const alongLen = Math.hypot(alongX, alongY) || 1;
          const ux = alongX / alongLen;
          const uy = alongY / alongLen;
          const nlen = Math.hypot(ends.inward.x, ends.inward.y) || 1;
          const nx = ends.inward.x / nlen;
          const ny = ends.inward.y / nlen;
          const swing = Math.PI / 5;
          const lx = ux * Math.cos(swing) + nx * Math.sin(swing);
          const ly = uy * Math.cos(swing) + ny * Math.sin(swing);
          const tip = toScreen(ends.a.x + lx * alongLen, ends.a.y + ly * alongLen);
          const arcPts: string[] = [];
          for (let i = 0; i <= 8; i += 1) {
            const ang = (swing * i) / 8;
            const px = ends.a.x + (ux * Math.cos(ang) + nx * Math.sin(ang)) * alongLen;
            const py = ends.a.y + (uy * Math.cos(ang) + ny * Math.sin(ang)) * alongLen;
            const s = toScreen(px, py);
            arcPts.push(`${s.x},${s.y}`);
          }
          return (
            <g
              key={doorItem.id}
              data-official-door={doorItem.id}
              data-official-door-selected={selected ? "true" : undefined}
              style={{ cursor: "pointer" }}
              onMouseDown={(e) => {
                if (e.button !== 0 || panningRef.current) return;
                e.stopPropagation();
                onSelectDoor?.(doorItem.id);
                onSelect(null);
                onSelectWindow?.(null);
                onSelectSkylight?.(null);
                if (readOnly || scene.ui.tool === "addWindow" || scene.ui.tool === "addDoor" || scene.ui.tool === "addSkylight") return;
                if (!edge || !onMoveDoorOffset) return;
                doorDragRef.current = { id: doorItem.id, a: edge.a, b: edge.b };
                const finish = (ev: MouseEvent) => {
                  window.removeEventListener("mouseup", finish);
                  const drag = doorDragRef.current;
                  if (!drag) return;
                  const worldPt = toWorld(ev.clientX, ev.clientY);
                  onMoveDoorOffset(drag.id, offsetAlongSegment(drag.a, drag.b, worldPt), {
                    discrete: true,
                  });
                  doorDragRef.current = null;
                };
                window.addEventListener("mouseup", finish);
              }}
            >
              <line
                x1={sa.x}
                y1={sa.y}
                x2={sb.x}
                y2={sb.y}
                stroke="transparent"
                strokeWidth={12}
              />
              <line
                x1={sa.x}
                y1={sa.y}
                x2={sb.x}
                y2={sb.y}
                stroke={stroke}
                strokeWidth={selected ? 3 : 2.5}
                strokeLinecap="butt"
              />
              <line x1={sa.x} y1={sa.y} x2={tip.x} y2={tip.y} stroke={stroke} strokeWidth={1.8} />
              <polyline
                points={arcPts.join(" ")}
                fill="none"
                stroke={stroke}
                strokeWidth={1.2}
                opacity={0.95}
              />
            </g>
          );
        }))}

        {draft.length > 0 && (() => {
          const end = preview ?? draft[draft.length - 1]!;
          let pts: Vec2[] = curveWallDrawing
            ? expandDraftCornersWithArcs(draft, draftSegMeta, null)
            : [...draft];
          if (preview && last) {
            const arcMid = curveWallDrawing
              ? previewArcIntermediates(last, end, wallCurveRadiusM, last, wallCurveSide)
              : [];
            // Avoid duplicating the last committed corner when appending preview.
            pts = [...pts, ...arcMid, end];
          }
          return (
          <polyline
            fill="none"
            stroke={drawingContour ? "#2aa8a0" : "#c45c26"}
            strokeWidth={2}
            points={pts
              .map((p) => {
                const s = toScreen(p.x, p.y);
                return `${s.x},${s.y}`;
              })
              .join(" ")}
          />
          );
        })()}

        {last && radiusM != null && radiusM > 0 && (
          <circle
            cx={toScreen(last.x, last.y).x}
            cy={toScreen(last.x, last.y).y}
            r={radiusM * scale}
            fill="none"
            stroke="#e8c27a"
            strokeDasharray="4 3"
            strokeWidth={1}
          />
        )}

        {draft.map((p, i) => {
          const s = toScreen(p.x, p.y);
          const start = i === 0 && draft.length >= 3;
          return (
            <circle
              key={i}
              cx={s.x}
              cy={s.y}
              r={start ? 5 : 3.5}
              fill={start ? (drawingContour ? "#7ee0d8" : "#e8c27a") : (drawingContour ? "#2aa8a0" : "#c45c26")}
              stroke="#fff"
              strokeWidth={1}
            />
          );
        })}

        {polarLock && last && preview && drawing && (() => {
          // Dashed polar guide from the last draft point along the locked ray,
          // extended past the next point, plus a violet diamond marker and angle label.
          const a = toScreen(last.x, last.y);
          const p = toScreen(preview.x, preview.y);
          const sdx = polarLock.dir.x;
          const sdy = -polarLock.dir.y;
          const alongPx = (p.x - a.x) * sdx + (p.y - a.y) * sdy;
          const endLen = Math.max(alongPx, 0) + 40;
          const end = { x: a.x + sdx * endLen, y: a.y + sdy * endLen };
          const labelAt = {
            x: p.x + sdx * 18 - sdy * 14,
            y: p.y + sdy * 18 + sdx * 14,
          };
          const r = 6;
          const colour = "#c792ea";
          return (
            <g data-polar-tracking-guide="" pointerEvents="none">
              <line
                x1={a.x}
                y1={a.y}
                x2={end.x}
                y2={end.y}
                stroke={colour}
                strokeWidth={1}
                strokeDasharray="6 4"
                vectorEffect="non-scaling-stroke"
              />
              <polygon
                points={`${p.x},${p.y - r} ${p.x + r},${p.y} ${p.x},${p.y + r} ${p.x - r},${p.y}`}
                fill="none"
                stroke={colour}
                strokeWidth={1.5}
              />
              <text
                x={labelAt.x}
                y={labelAt.y}
                fill={colour}
                fontSize={11}
                textAnchor="middle"
                dominantBaseline="middle"
                style={{ paintOrder: "stroke", stroke: "#0f1c24", strokeWidth: 3 }}
              >
                {polarTrackingAngleLabel(polarLock.angleDeg)}
              </text>
            </g>
          );
        })()}

        {perpendicularLock && last && preview && drawing && (() => {
          // Short guide from the previous draft point to the perpendicular foot,
          // plus a green right-angle marker at the foot (and at the committed
          // point when a typed length moves it along the same direction).
          const a = toScreen(last.x, last.y);
          const f = toScreen(perpendicularLock.point.x, perpendicularLock.point.y);
          const p = toScreen(preview.x, preview.y);
          const len = Math.hypot(f.x - a.x, f.y - a.y);
          const ux = len > 1e-9 ? (f.x - a.x) / len : 1;
          const uy = len > 1e-9 ? (f.y - a.y) / len : 0;
          // Wall direction = rotate guide 90° (u is already normal to the wall).
          const nx = -uy;
          const ny = ux;
          const alongPrev = (p.x - a.x) * ux + (p.y - a.y) * uy;
          const endLen = Math.max(len, alongPrev);
          const end = { x: a.x + ux * endLen, y: a.y + uy * endLen };
          const colour = "#6ee7b7";
          const rightAngle = (c: { x: number; y: number }, key: string) => {
            const [p0, p1, p2] = perpendicularRightAngleMarkerPoints(
              c,
              { x: ux, y: uy },
              { x: nx, y: ny },
              7
            );
            return (
              <polyline
                key={key}
                points={`${p0.x},${p0.y} ${p1.x},${p1.y} ${p2.x},${p2.y}`}
                fill="none"
                stroke={colour}
                strokeWidth={1.5}
              />
            );
          };
          const previewApart = Math.hypot(p.x - f.x, p.y - f.y) > 1;
          return (
            <g data-perpendicular-snap-guide="" pointerEvents="none">
              <line
                x1={a.x}
                y1={a.y}
                x2={end.x}
                y2={end.y}
                stroke={colour}
                strokeWidth={1}
                strokeDasharray="2 3"
                vectorEffect="non-scaling-stroke"
              />
              {rightAngle(f, "foot")}
              {previewApart && rightAngle(p, "preview")}
            </g>
          );
        })()}

        {preview && last && (
          <circle
            cx={toScreen(preview.x, preview.y).x}
            cy={toScreen(preview.x, preview.y).y}
            r={willClose ? 6 : 4}
            fill={willClose ? (drawingContour ? "#7ee0d8" : "#e8c27a") : "#fff"}
            stroke={drawingContour ? "#2aa8a0" : "#c45c26"}
            strokeWidth={1.5}
          />
        )}

        {showRcpOverlay &&
          rcpProposals.map((p) => {
            if (!p.pointM || p.status === "rejected" || p.status === "committed") return null;
            const s = toScreen(p.pointM.x, p.pointM.y);
            const selected = p.id === selectedRcpId;
            const accepted = p.status === "accepted" || p.status === "edited";
            return (
              <g key={p.id} pointerEvents="none">
                <circle
                  cx={s.x}
                  cy={s.y}
                  r={selected ? 10 : 7}
                  fill={accepted ? "#27ae60" : "#9b59b6"}
                  fillOpacity={selected ? 0.55 : 0.35}
                  stroke={selected ? "#fff" : "#e8d4ff"}
                  strokeWidth={selected ? 2.5 : 1.5}
                />
                <text
                  x={s.x + (selected ? 12 : 9)}
                  y={s.y - 6}
                  fill={selected ? "#fff" : "#e8d4ff"}
                  fontSize={selected ? 10 : 9}
                  fontFamily="system-ui,sans-serif"
                  fontWeight={selected ? "700" : "400"}
                >
                  {p.codeRaw}
                </text>
              </g>
            );
          })}

        {linePickActive && linePick?.start && (() => {
          const start = toScreen(linePick.start.x, linePick.start.y);
          const rubber = linePick.end ?? lineCursor;
          const end = rubber ? toScreen(rubber.x, rubber.y) : null;
          return (
            <g pointerEvents="none">
              {end && (
                <line
                  x1={start.x}
                  y1={start.y}
                  x2={end.x}
                  y2={end.y}
                  stroke="#7ec8e3"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                  opacity={0.9}
                />
              )}
              <circle cx={start.x} cy={start.y} r={4} fill="#7ec8e3" stroke="#fff" strokeWidth={1} />
              {linePick.end && end && (
                <circle cx={end.x} cy={end.y} r={4} fill="#7ec8e3" stroke="#fff" strokeWidth={1} />
              )}
            </g>
          );
        })()}

        {circlePickActive && isCircleCentrePicked(circlePick ?? EMPTY_CIRCLE_PICK) && (() => {
          const c = toScreen(circlePick!.centre!.x, circlePick!.centre!.y);
          return (
            <g pointerEvents="none">
              <circle cx={c.x} cy={c.y} r={4} fill="#7ec8e3" stroke="#fff" strokeWidth={1} />
            </g>
          );
        })()}

        {polygonPickActive && (polygonPick?.vertices.length ?? 0) > 0 && (() => {
          const vertices = polygonPick!.vertices;
          const rubber = !polygonPick!.finished ? polygonCursor : null;
          const first = vertices[0]!;
          const willClose = Boolean(
            rubber &&
              vertices.length >= 3 &&
              isCloseToPolygonPathStart(rubber, first, currentPolygonCloseSnapM())
          );
          const screenPts = [
            ...vertices,
            ...(polygonPick!.finished && polygonPick!.closed ? [first] : []),
            ...(rubber && !polygonPick!.finished ? [willClose ? first : rubber] : []),
          ].map((pt) => toScreen(pt.x, pt.y));
          return (
            <g pointerEvents="none">
              {screenPts.length >= 2 && (
                <polyline
                  fill="none"
                  stroke="#7ec8e3"
                  strokeWidth={1.5}
                  strokeDasharray="4 3"
                  opacity={0.9}
                  points={screenPts.map((pt) => `${pt.x},${pt.y}`).join(" ")}
                />
              )}
              {vertices.map((pt, idx) => {
                const s = toScreen(pt.x, pt.y);
                const start = idx === 0;
                return (
                  <circle
                    key={idx}
                    cx={s.x}
                    cy={s.y}
                    r={start ? 5 : 4}
                    fill={start && willClose ? "#e8c27a" : "#7ec8e3"}
                    stroke="#fff"
                    strokeWidth={1}
                  />
                );
              })}
            </g>
          );
        })()}

        {arrayPreview.map((ghost, idx) => {
          const s = toScreen(ghost.x, ghost.y);
          const heading = normalizeRotationDeg(ghost.rotationDeg);
          const len = 10;
          return (
            <g key={`ghost_${idx}`} transform={`translate(${s.x},${s.y})`} pointerEvents="none">
              <g transform={`rotate(${-heading})`} opacity={0.85}>
                <rect
                  x={-7}
                  y={-7}
                  width={14}
                  height={14}
                  fill="none"
                  stroke="#7ec8e3"
                  strokeWidth={1.5}
                  strokeDasharray="3 2"
                />
                <line
                  x1={0}
                  y1={0}
                  x2={len}
                  y2={0}
                  stroke="#7ec8e3"
                  strokeWidth={1.2}
                  strokeDasharray="2 2"
                />
              </g>
            </g>
          );
        })}

        {showFixtures && instances.map((inst) => {
          const s = toScreen(inst.position.x, inst.position.y);
          const selected = inst.instanceId === selectedId;
          const headingDeg = normalizeRotationDeg(inst.rotationDeg);
          return (
            <g
              key={inst.instanceId}
              transform={`translate(${s.x},${s.y})`}
              style={{
                cursor: readOnly
                  ? "pointer"
                  : rotatingId === inst.instanceId
                    ? "grabbing"
                    : movingId === inst.instanceId
                      ? "grabbing"
                      : "grab",
              }}
              onMouseDown={(e) => {
                if (e.button !== 0 || panningRef.current) return;
                e.stopPropagation();
                if (readOnly) {
                  onSelect(inst.instanceId);
                  return;
                }
                if (linePickActive && onLinePickChange) {
                  if (e.detail === 1) {
                    onLinePickChange(
                      applyLineEndpointPick(linePick ?? EMPTY_LINE_PICK, snappedWorldAt(e.clientX, e.clientY))
                    );
                  }
                  return;
                }
                if (circlePickActive && onCirclePickChange) {
                  if (e.detail === 1) {
                    onCirclePickChange(
                      applyCircleCentrePick(circlePick ?? EMPTY_CIRCLE_PICK, snappedWorldAt(e.clientX, e.clientY))
                    );
                  }
                  return;
                }
                if (polygonPickActive && onPolygonPickChange) {
                  if (e.detail === 1) {
                    commitPolygonPathClick(e.clientX, e.clientY);
                  }
                  return;
                }
                if (anyFilletPickActive) {
                  return;
                }
                onSelect(inst.instanceId);
                if (onBeginMoveInstance && !onBeginMoveInstance(inst.instanceId)) return;
                beginMove(inst.instanceId, e.clientX, e.clientY, inst.position);

                const move = (ev: MouseEvent) => {
                  const w = toWorld(ev.clientX, ev.clientY);
                  onMoveInstance(
                    inst.instanceId,
                    w.x - grabOffset.current.x,
                    w.y - grabOffset.current.y
                  );
                };
                const up = () => {
                  setMovingId(null);
                  window.removeEventListener("mousemove", move);
                  window.removeEventListener("mouseup", up);
                };
                window.addEventListener("mousemove", move);
                window.addEventListener("mouseup", up);
              }}
            >
              {(() => {
                const { body, rx, ry, hitR } = planSymbolGeom(photometry?.[inst.luminaireId], scale);
                const fill = selected ? "#c45c26" : body.housing === "black" ? "#2a2a2c" : "#d8d4cc";
                const len = selected ? Math.max(14, rx + 6) : Math.max(10, rx + 4);
                // SVG Y is down: negate plan heading so local +X follows C0 (cos θ, −sin θ).
                const symbolRotate = -headingDeg;
                const canRotate = Boolean(onRotateInstance) && !readOnly;
                return (
                  <>
                    <circle r={hitR} fill="transparent" />
                    <g transform={`rotate(${symbolRotate})`}>
                      {body.isCircular ? (
                        <>
                          <circle r={rx} fill={fill} stroke="#fff" strokeWidth={0.8} />
                          <circle r={rx * 0.62} fill="#f3e2b0" />
                        </>
                      ) : (
                        <rect
                          x={-rx}
                          y={-ry}
                          width={rx * 2}
                          height={ry * 2}
                          fill={fill}
                          stroke="#fff"
                          strokeWidth={0.8}
                        />
                      )}
                      <g
                        style={{ cursor: canRotate ? (rotatingId === inst.instanceId ? "grabbing" : "crosshair") : undefined }}
                        onMouseDown={(e) => {
                          if (!canRotate || e.button !== 0 || panningRef.current) return;
                          e.stopPropagation();
                          if (linePickActive || circlePickActive || polygonPickActive || anyFilletPickActive) {
                            return;
                          }
                          onSelect(inst.instanceId);
                          if (onBeginRotateInstance && !onBeginRotateInstance(inst.instanceId)) return;
                          setRotatingId(inst.instanceId);
                          const rotate = (ev: MouseEvent) => {
                            const w = toWorld(ev.clientX, ev.clientY);
                            onRotateInstance!(
                              inst.instanceId,
                              rotationDegFromPlanDelta(w.x - inst.position.x, w.y - inst.position.y)
                            );
                          };
                          rotate(e.nativeEvent);
                          const up = () => {
                            setRotatingId(null);
                            window.removeEventListener("mousemove", rotate);
                            window.removeEventListener("mouseup", up);
                          };
                          window.addEventListener("mousemove", rotate);
                          window.addEventListener("mouseup", up);
                        }}
                      >
                        <line
                          x1={0}
                          y1={0}
                          x2={len}
                          y2={0}
                          stroke={selected ? "#fff" : "#1f6f8b"}
                          strokeWidth={selected ? 2 : 1.5}
                          strokeLinecap="round"
                          style={{ pointerEvents: "none" }}
                        />
                        {/* Hit only the outer shaft + tip so the fixture body still starts a move. */}
                        <line
                          x1={len * 0.45}
                          y1={0}
                          x2={len}
                          y2={0}
                          stroke="transparent"
                          strokeWidth={12}
                          strokeLinecap="round"
                        />
                        <circle cx={len} cy={0} r={selected ? 4 : 2} fill={selected ? "#fff" : "#1f6f8b"} />
                        <circle cx={len} cy={0} r={10} fill="transparent" />
                      </g>
                    </g>
                    {selected && (
                      <text
                        x={Math.cos((headingDeg * Math.PI) / 180) * len + 4}
                        y={-Math.sin((headingDeg * Math.PI) / 180) * len - 4}
                        fill="#fff"
                        fontSize={9}
                        fontFamily="system-ui,sans-serif"
                        style={{ pointerEvents: "none" }}
                      >
                        {Math.round(headingDeg)}°
                      </text>
                    )}
                  </>
                );
              })()}
            </g>
          );
        })}

        <DxfSnapMarkerLayer toScreen={toScreen} apiRef={snapMarkerRef} />
        </g>
      </svg>
      <div className="absolute bottom-2 left-2 text-[10px] text-white/60">
        {variant === "bottom"
          ? tx("Bottom view · scroll to zoom / 底視圖 · 滾輪縮放")
          : tx("Top view · scroll to zoom / 俯視圖 · 滾輪縮放")}
        {planView.zoom !== 1
          ? tx(" · double-click empty area to reset / · 雙擊空白處重設")
          : ""}
        {" "}
        {tx("· drop fixtures into rooms / · 把燈具放入房間")} · {tx("tool / 工具")}:{" "}
        {tx(officialPlanToolPair(scene.ui.tool))}
        {filletAllPickActive && (
          <>
            {" "}
            {tx("· click a room to fillet all corners · Esc cancels / · 點選房間以全部圓角 · Esc 取消")}
          </>
        )}
        {filletPickActive && !filletAllPickActive && (
          <>
            {" "}
            {tx("· click a corner handle to fillet · Esc cancels / · 點選角點控制點以圓角 · Esc 取消")}
          </>
        )}
        {unionPickActive && (
          <>
            {" "}
            {unionPickMode === "subtract"
              ? tx("· click a room to subtract · Esc cancels / · 點選房間以減法 · Esc 取消")
              : unionPickMode === "intersect"
                ? tx("· click a room to intersect · Esc cancels / · 點選房間以交集 · Esc 取消")
                : unionPickMode === "xor"
                  ? tx("· click a room to XOR · Esc cancels / · 點選房間以互斥 · Esc 取消")
                  : unionPickMode === "align"
                    ? tx("· click a room to align · Esc cancels / · 點選房間以對齊 · Esc 取消")
                    : unionPickMode === "distribute"
                      ? tx(
                          "· click rooms to distribute · Enter applies when three or more are selected · Esc cancels / · 點選房間以均分 · 選滿三個或以上時按 Enter 套用 · Esc 取消",
                        )
                      : tx("· click a room to union · Esc cancels / · 點選房間以聯集 · Esc 取消")}
          </>
        )}
        {linePickActive && (
          <>
            {" "}
            {tx("· click two points to set the line / · 點兩點設定線段")}
            {isLinePickInProgress(linePick ?? { start: null, end: null })
              ? tx(" · click the end point · Esc cancels the start / · 再點終點 · Esc 取消起點")
              : linePick?.end
                ? tx(" · click again to start a new line / · 再點開始新線段")
                : ""}
          </>
        )}
        {circlePickActive && (
          <>
            {" "}
            {tx("· click to set the circle centre / · 點選以設定圓心")}
            {isCircleCentrePicked(circlePick ?? EMPTY_CIRCLE_PICK)
              ? tx(" · click again to move it · Esc clears the centre / · 再點可移動 · Esc 清除圓心")
              : ""}
          </>
        )}
        {polygonPickActive && (
          <>
            {" "}
            {tx("· click to add polygon path vertices / · 點選以加入多邊形路徑頂點")}
            {isPolygonPathInProgress(polygonPick ?? EMPTY_POLYGON_PATH_PICK)
              ? tx(
                  " · Enter or double-click finishes an open path · click near the first vertex to close · Esc cancels the path / · Enter 或雙擊完成開放路徑 · 點近第一個頂點可閉合 · Esc 取消路徑",
                )
              : isPolygonPathComplete(polygonPick ?? EMPTY_POLYGON_PATH_PICK)
                ? tx(" · click again to start a new path / · 再點開始新路徑")
                : ""}
          </>
        )}
        {drawing && (
          <>
            {" "}
            {tx("· click corners · type mm to lock length / · 點選角點 · 輸入毫米鎖定長度")}
            {drawingContour ? tx(" · storey contour / · 樓層輪廓") : ""}
            {curveWallDrawing && draft.length >= 1
              ? tx(
                  " · enter Curve radius (mm) for an arc wall (empty = straight) / · 輸入曲線半徑（毫米）畫弧牆（空白＝直線）",
                )
              : ""}
            {curveWallDrawing && wallCurveRadiusM != null && wallCurveRadiusM > 0
              ? ` · R ${Math.round(wallCurveRadiusM * 1000)} mm`
              : ""}
            {lengthBuf ? ` · ${lengthBuf} mm` : ""}
            {liveMm != null ? ` · ${liveMm} mm` : ""}
            {ortho ? tx(" · ortho / · 正交") : ""}
            {willClose ? tx(" · click to close / · 點選以閉合") : ""}
          </>
        )}
      </div>
    </div>
  );
}

export function roomAtPoint(scene: ProjectSceneV2, x: number, y: number): RoomV2 | null {
  return findRoomAt(scene.rooms, scene.ui.activeStoreyId, { x, y });
}
