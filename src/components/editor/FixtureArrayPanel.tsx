"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocalizedText } from "@/components/AppLangProvider";
import type { RoomV2 } from "@luxsim/project-io";
import { clampUtilance, DEFAULT_UTILANCE } from "@/lib/arrange-by-em";
import {
  AUTOMATIC_PLACEMENT_HINT,
  automaticPlacementDefaultsFromRoom,
  DEFAULT_MAX_SPACING_TO_HM,
  DEFAULT_TARGET_EM_MAINTAINED_LX,
  formatAutomaticPlacementRefusal,
  planAutomaticPlacement,
  type AutomaticPlacementEstimate,
  type AutomaticPlacementRefusal,
} from "@/lib/automatic-placement";
import { OFFICIAL_WAIT_COPY, type OfficialWaitCopy } from "@/lib/official-wait-dialog";
import { defaultCircleRadiusM, planFixtureArray, type ArrayMode, type ArrayParams, type ArrayPoint, type ArrayPathAlignment } from "@/lib/arrange-array";
import {
  filterPointsOccupiedInRoom,
  type OccupiedFixtureRef,
} from "@/lib/array-occupied";
import { HelpTip } from "@/components/HelpTip";
import {
  EMPTY_LINE_PICK,
  LINE_ARRAY_PICK_HINT,
  LINE_ARRAY_ROTATION_REASON,
  LINE_ARRAY_SPACING_Y_REASON,
  isLinePickComplete,
  lineArrayDerivedSpacingM,
  type LinePickState,
} from "@/lib/line-array-pick";
import {
  ARRAY_PATH_ALIGNMENT_INWARD,
  ARRAY_PATH_ALIGNMENT_LABEL,
  ARRAY_PATH_ALIGNMENT_OFF,
  ARRAY_PATH_ALIGNMENT_TANGENT,
} from "@/lib/array-path-alignment";
import {
  CIRCLE_ARRAY_PICK_HINT,
  CIRCLE_ARRAY_ROTATION_REASON,
  CIRCLE_ARRAY_UNUSED_FIELDS_REASON,
  EMPTY_CIRCLE_PICK,
  isCircleCentrePicked,
  type CirclePickState,
} from "@/lib/circle-array-pick";
import {
  POLYGON_ARRAY_ALIGNMENT_INWARD,
  POLYGON_ARRAY_ALIGNMENT_LABEL,
  POLYGON_ARRAY_ALIGNMENT_OFF,
  POLYGON_ARRAY_ALIGNMENT_TANGENT,
  POLYGON_ARRAY_HINT,
  POLYGON_ARRAY_INWARD_OPEN_STATUS,
  POLYGON_ARRAY_ROTATION_REASON,
  POLYGON_ARRAY_UNUSED_FIELDS_REASON,
} from "@/lib/polygon-array";
import {
  EMPTY_POLYGON_PATH_PICK,
  isPolygonPathComplete,
  isPolygonPathInProgress,
  type PolygonPathPickState,
} from "@/lib/polygon-array-pick";
import { clampMf, resolveMaintenanceFactor } from "@luxsim/project-io";

type LumOption = { id: string; name: string; fluxLm: number | null };

type PanelMode = ArrayMode | "automatic";

type Props = {
  room: RoomV2 | null;
  /** Project lighting standard; omitted keeps EN 12464-1:2021 assist targets. */
  lightingStandard?: string | null;
  /** Scene instances used to omit already-occupied XY from Preview (same room, 1 mm). */
  existingInstances: OccupiedFixtureRef[];
  luminaires: LumOption[];
  preview: ArrayPoint[] | null;
  onPreviewChange: (points: ArrayPoint[] | null) => void;
  calcAfterPlace: boolean;
  onCalcAfterPlaceChange: (v: boolean) => void;
  applying: boolean;
  onApply: (params: ArrayParams, luminaireId: string) => void;
  onCancel: () => void;
  linePick: LinePickState;
  onLinePickChange: (next: LinePickState) => void;
  onLinePickActiveChange: (active: boolean) => void;
  circlePick: CirclePickState;
  onCirclePickChange: (next: CirclePickState) => void;
  onCirclePickActiveChange: (active: boolean) => void;
  polygonPick: PolygonPathPickState;
  onPolygonPickChange: (next: PolygonPathPickState) => void;
  onPolygonPickActiveChange: (active: boolean) => void;
  runOfficialWait?: <T>(copy: OfficialWaitCopy, work: () => Promise<T> | T) => Promise<T>;
  /** Show Automatic placement as a visible control above Arrange modes (not only a chip). */
  automationFirst?: boolean;
};

export function FixtureArrayPanel({
  room,
  lightingStandard = null,
  existingInstances,
  luminaires,
  preview,
  onPreviewChange,
  calcAfterPlace,
  onCalcAfterPlaceChange,
  applying,
  onApply,
  onCancel,
  linePick,
  onLinePickChange,
  onLinePickActiveChange,
  circlePick,
  onCirclePickChange,
  onCirclePickActiveChange,
  polygonPick,
  onPolygonPickChange,
  onPolygonPickActiveChange,
  runOfficialWait,
  automationFirst = false,
}: Props) {
  const { lang, tx } = useLocalizedText();
  const [mode, setMode] = useState<PanelMode>(automationFirst ? "automatic" : "rect");
  const [luminaireId, setLuminaireId] = useState(luminaires[0]?.id ?? "");
  const [rows, setRows] = useState("2");
  const [cols, setCols] = useState("3");
  const [count, setCount] = useState("4");
  const [spacingX, setSpacingX] = useState("1.5");
  const [spacingY, setSpacingY] = useState("1.5");
  const [wallOffset, setWallOffset] = useState("0.5");
  const [rotationDeg, setRotationDeg] = useState("0");
  const [pathAlignment, setPathAlignment] = useState<ArrayPathAlignment>("off");
  const [radius, setRadius] = useState("1");

  const [targetEm, setTargetEm] = useState(String(DEFAULT_TARGET_EM_MAINTAINED_LX));
  const [utilance, setUtilance] = useState(String(DEFAULT_UTILANCE));
  const [utilanceTouched, setUtilanceTouched] = useState(false);
  const [maxSOverHm, setMaxSOverHm] = useState(String(DEFAULT_MAX_SPACING_TO_HM));
  const [emEstimate, setEmEstimate] = useState<AutomaticPlacementEstimate | null>(null);
  const [placementRefusal, setPlacementRefusal] = useState<AutomaticPlacementRefusal | null>(null);
  const [previewSkippedOccupied, setPreviewSkippedOccupied] = useState(0);

  useEffect(() => {
    if (luminaires.length && !luminaires.some((l) => l.id === luminaireId)) {
      setLuminaireId(luminaires[0]!.id);
    }
  }, [luminaires, luminaireId]);

  useEffect(() => {
    if (!preview) setPreviewSkippedOccupied(0);
  }, [preview]);

  useEffect(() => {
    onLinePickActiveChange(mode === "line" && Boolean(room));
    return () => onLinePickActiveChange(false);
  }, [mode, room, onLinePickActiveChange]);

  useEffect(() => {
    onCirclePickActiveChange(mode === "circle" && Boolean(room));
    return () => onCirclePickActiveChange(false);
  }, [mode, room, onCirclePickActiveChange]);

  useEffect(() => {
    onPolygonPickActiveChange(mode === "polygon" && Boolean(room));
    return () => onPolygonPickActiveChange(false);
  }, [mode, room, onPolygonPickActiveChange]);

  useEffect(() => {
    if (mode !== "line" && (linePick.start || linePick.end)) {
      onLinePickChange(EMPTY_LINE_PICK);
    }
    if (mode !== "circle" && circlePick.centre) {
      onCirclePickChange(EMPTY_CIRCLE_PICK);
    }
    if (mode !== "polygon" && (polygonPick.vertices.length > 0 || polygonPick.finished)) {
      onPolygonPickChange(EMPTY_POLYGON_PATH_PICK);
    }
  }, [mode, linePick.start, linePick.end, circlePick.centre, polygonPick.vertices, polygonPick.finished, onLinePickChange, onCirclePickChange, onPolygonPickChange]);

  useEffect(() => {
    if (!room) return;
    setRadius(defaultCircleRadiusM(room).toFixed(2));
    const defaults = automaticPlacementDefaultsFromRoom(room, lightingStandard);
    setTargetEm(String(defaults.targetEmMaintainedLx));
    setMaxSOverHm(String(defaults.maxSpacingToHm));
    // Prefill from the selected room only; do not reset when the same room object identity changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.id, room?.calc.en12464TemplateId]);

  const selectedFlux = luminaires.find((l) => l.id === luminaireId)?.fluxLm ?? null;

  const maintenanceFactor = useMemo(() => {
    if (!room) return 0.8;
    return resolveMaintenanceFactor({
      maintenanceFactor: room.calc.maintenanceFactor,
      mfBreakdown: room.calc.mfBreakdown,
    }).mf;
  }, [room]);

  function buildParams(): ArrayParams | null {
    if (!room) return null;
    const sx = Number(spacingX);
    const sy = Number(spacingY);
    const wo = Number(wallOffset);
    const rot = Number(rotationDeg);
    const rad = Number(radius);
    if (![sx, sy, wo, rot, rad].every((n) => Number.isFinite(n))) return null;
    if (mode === "circle" && rad < 0) return null;
    const lineComplete = mode === "line" && isLinePickComplete(linePick);
    const circlePicked = mode === "circle" && isCircleCentrePicked(circlePick);
    const pathComplete = mode === "polygon" && isPolygonPathComplete(polygonPick);
    return {
      mode: mode === "automatic" ? "rect" : mode,
      rows: Math.max(1, Math.floor(Number(rows) || 1)),
      cols: Math.max(1, Math.floor(Number(cols) || 1)),
      count: Math.max(1, Math.floor(Number(count) || 1)),
      spacingX: sx,
      spacingY: sy,
      wallOffset: wo,
      rotationDeg: rot,
      estimateByTargetEm: mode === "automatic",
      automaticPlacement: mode === "automatic",
      lineStart: lineComplete ? linePick.start : null,
      lineEnd: lineComplete ? linePick.end : null,
      radius: rad,
      circleCentre: circlePicked ? circlePick.centre : null,
      polygonPath: pathComplete ? polygonPick.vertices : null,
      polygonPathClosed: pathComplete ? polygonPick.closed : false,
      polygonAlignment: mode === "polygon" ? pathAlignment : "off",
      lineAlignment: mode === "line" ? (pathAlignment === "inward" ? "tangent" : pathAlignment) : "off",
      circleAlignment: mode === "circle" ? pathAlignment : "off",
    };
  }

  function buildAutomaticInput() {
    if (!room) return null;
    const em = Number(targetEm);
    const eta = clampUtilance(Number(utilance));
    const wo = Number(wallOffset);
    const rot = Number(rotationDeg);
    const maxS = Number(maxSOverHm);
    if (!Number.isFinite(em) || em <= 0 || !Number.isFinite(wo) || !Number.isFinite(rot)) return null;
    if (!Number.isFinite(maxS) || maxS <= 0) return null;
    if (!selectedFlux || selectedFlux <= 0) return null;
    return {
      targetEmMaintainedLx: em,
      luminousFluxLm: selectedFlux,
      utilance: eta,
      maintenanceFactor: clampMf(maintenanceFactor),
      wallOffset: wo,
      rotationDeg: rot,
      maxSpacingToHm: maxS,
      utilanceIsDefault: !utilanceTouched,
      standardId: lightingStandard,
    };
  }

  function publishPreview(inside: ArrayPoint[]) {
    if (!room) {
      setPreviewSkippedOccupied(0);
      onPreviewChange(null);
      return;
    }
    const filtered = filterPointsOccupiedInRoom(inside, existingInstances, room.id);
    setPreviewSkippedOccupied(filtered.skippedOccupied.length);
    // Keep an empty array (not null) so an all-skipped preview can still show the skip count.
    onPreviewChange(filtered.placeable);
  }

  function runAutomaticPreview() {
    const input = buildAutomaticInput();
    if (!room || !input) {
      onPreviewChange(null);
      setEmEstimate(null);
      setPlacementRefusal(null);
      setPreviewSkippedOccupied(0);
      return;
    }
    const out = planAutomaticPlacement(room, input);
    if (!out.ok) {
      onPreviewChange(null);
      setEmEstimate(null);
      setPlacementRefusal(out.reason);
      setPreviewSkippedOccupied(0);
      return;
    }
    setPlacementRefusal(null);
    setEmEstimate(out.estimate);
    publishPreview(out.points);
  }

  function handlePreview() {
    if (!room) {
      onPreviewChange(null);
      setEmEstimate(null);
      setPlacementRefusal(null);
      setPreviewSkippedOccupied(0);
      return;
    }
    if (mode === "automatic") {
      if (runOfficialWait) {
        void runOfficialWait(OFFICIAL_WAIT_COPY.planningAutomaticPlacement, () => {
          runAutomaticPreview();
        });
        return;
      }
      runAutomaticPreview();
      return;
    }
    setEmEstimate(null);
    const params = buildParams();
    if (!params) {
      onPreviewChange(null);
      setPreviewSkippedOccupied(0);
      return;
    }
    const plan = planFixtureArray(room, params);
    publishPreview(plan.inside);
  }

  function handleApplyClick() {
    if (mode === "automatic") {
      const input = buildAutomaticInput();
      if (!input || !luminaireId) return;
      onApply(
        {
          mode: "rect",
          rows: 1,
          cols: 1,
          count: 1,
          spacingX: 0.01,
          spacingY: 0.01,
          wallOffset: input.wallOffset,
          rotationDeg: input.rotationDeg,
          estimateByTargetEm: true,
          automaticPlacement: true,
          targetEmMaintainedLx: input.targetEmMaintainedLx,
          luminousFluxLm: input.luminousFluxLm,
          utilance: input.utilance,
          maintenanceFactor: input.maintenanceFactor,
          maxSpacingToHm: input.maxSpacingToHm,
          utilanceIsDefault: input.utilanceIsDefault,
        },
        luminaireId
      );
      return;
    }
    const params = buildParams();
    if (!params || !luminaireId) return;
    onApply(params, luminaireId);
  }

  useEffect(() => {
    if (mode !== "line" || !room) return;
    if (isLinePickComplete(linePick)) {
      const params = buildParams();
      if (!params) return;
      const plan = planFixtureArray(room, params);
      publishPreview(plan.inside);
      return;
    }
    if (linePick.start && !linePick.end) {
      setPreviewSkippedOccupied(0);
      onPreviewChange(null);
    }
    // Numeric fallback is previewed only when the user presses Preview.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, room, linePick.start, linePick.end, count, rotationDeg, pathAlignment, existingInstances, luminaireId]);

  useEffect(() => {
    if (mode !== "circle" || !room) return;
    if (isCircleCentrePicked(circlePick)) {
      const params = buildParams();
      if (!params) return;
      const plan = planFixtureArray(room, params);
      publishPreview(plan.inside);
    }
    // Numeric room-centre fallback is previewed only when the user presses Preview.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, room, circlePick.centre, count, radius, rotationDeg, pathAlignment, existingInstances, luminaireId]);

  useEffect(() => {
    if (mode !== "polygon" || !room) return;
    if (isPolygonPathComplete(polygonPick)) {
      const params = buildParams();
      if (!params) return;
      const plan = planFixtureArray(room, params);
      publishPreview(plan.inside);
      return;
    }
    if (isPolygonPathInProgress(polygonPick)) {
      setPreviewSkippedOccupied(0);
      onPreviewChange(null);
    }
    // Room-outline fallback is previewed only when the user presses Preview.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, room, polygonPick.vertices, polygonPick.finished, polygonPick.closed, count, rotationDeg, pathAlignment, existingInstances, luminaireId]);

  const lineComplete = mode === "line" && isLinePickComplete(linePick);
  const derivedLineSpacing =
    lineComplete
      ? lineArrayDerivedSpacingM(linePick.start, linePick.end, Math.max(1, Math.floor(Number(count) || 1)))
      : null;

  const previewCount = preview?.length ?? 0;
  const fluxBlocked = mode === "automatic" && (!selectedFlux || selectedFlux <= 0);
  const placementDefaults = room ? automaticPlacementDefaultsFromRoom(room, lightingStandard) : null;

  function selectMode(next: PanelMode) {
    setMode(next);
    setEmEstimate(null);
    setPlacementRefusal(null);
    setPreviewSkippedOccupied(0);
    onPreviewChange(null);
    if (next !== "line") onLinePickChange(EMPTY_LINE_PICK);
    if (next !== "circle") onCirclePickChange(EMPTY_CIRCLE_PICK);
  }

  const modeEntries: readonly (readonly [PanelMode, string, string])[] = automationFirst
    ? (
        [
          ["rect", "Rectangular", "矩形"],
          ["line", "Line", "直線"],
          ["circle", "Circle", "圓形"],
          ["polygon", "Polygon", "多邊形"],
        ] as const
      )
    : (
        [
          ["rect", "Rectangular", "矩形"],
          ["line", "Line", "直線"],
          ["circle", "Circle", "圓形"],
          ["polygon", "Polygon", "多邊形"],
          ["automatic", "Automatic placement", "自動佈燈"],
        ] as const
      );

  return (
    <div className="cad-props-card space-y-2" data-fixture-array-panel={automationFirst ? "automation-first" : "default"}>
      {automationFirst ? (
        <>
          <p className="cad-section-title !mt-0 flex items-center gap-1">
            {tx("Automatic placement / 自動佈燈")}
            <HelpTip helpKey="tool.automaticPlacement" />
          </p>
          <button
            type="button"
            data-help-key="tool.automaticPlacement"
            data-automatic-placement-open=""
            className={`btn w-full !text-xs justify-start ${mode === "automatic" ? "btn-accent" : "btn-secondary"}`}
            onClick={() => selectMode("automatic")}
          >
            {tx("Automatic placement / 自動佈燈")}
          </button>
          <p className="cad-section-title flex items-center gap-1 pt-1">
            {tx("Arrange · array / 排列")}
            {mode === "line" && <HelpTip helpKey="tool.lineArray" />}
            {mode === "circle" && <HelpTip helpKey="tool.circleArray" />}
            {mode === "polygon" && <HelpTip helpKey="tool.polygonArray" />}
          </p>
        </>
      ) : (
        <p className="cad-section-title !mt-0 flex items-center gap-1">
          {tx("Arrange · array / 排列")}
          {mode === "line" && <HelpTip helpKey="tool.lineArray" />}
          {mode === "circle" && <HelpTip helpKey="tool.circleArray" />}
          {mode === "polygon" && <HelpTip helpKey="tool.polygonArray" />}
          {mode === "automatic" && <HelpTip helpKey="tool.automaticPlacement" />}
        </p>
      )}
      {!room && (
        <p className="text-xs text-[#8fa3ad]">{tx("Select a room in the building tree first. / 請先在左側選房間。")}</p>
      )}

      <div className="flex flex-wrap gap-1">
        {modeEntries.map(([m, en, zh]) => (
          <button
            key={m}
            type="button"
            className={`btn !text-[10px] flex-1 min-w-[18%] ${mode === m ? "btn-accent" : "btn-secondary"}`}
            onClick={() => selectMode(m)}
          >
            {lang === "zh" ? zh : en}
          </button>
        ))}
      </div>

      <label className="label">{tx("Fixture / 燈具")}</label>
      <select
        className="select"
        value={luminaireId}
        onChange={(e) => setLuminaireId(e.target.value)}
        disabled={!luminaires.length}
      >
        {!luminaires.length && <option value="">{tx("Add fixtures to project / 請先把燈具加入專案")}</option>}
        {luminaires.map((l) => (
          <option key={l.id} value={l.id}>
            {l.name}
            {l.fluxLm ? ` · ${Math.round(l.fluxLm)} lm` : ""}
          </option>
        ))}
      </select>

      {fluxBlocked && (
        <p className="text-[10px] text-[#ffb088]">
          {tx("Luminous flux Φ unknown — upload IES/LDT or set lumens in Library. / 缺少光通量 — 請上載")}
          IES/LDT。
        </p>
      )}

      {mode === "automatic" ? (
        <>
          <p className="text-[10px] text-[#8fa3ad]">{tx(AUTOMATIC_PLACEMENT_HINT)}</p>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">{tx("Target maint. Ēm (lx) / 目標維持照度")}</label>
              <input className="input" value={targetEm} onChange={(e) => setTargetEm(e.target.value)} />
            </div>
            <div>
              <label className="label">{tx("Utilance η / 利用系數")}</label>
              <input
                className="input"
                value={utilance}
                onChange={(e) => {
                  setUtilance(e.target.value);
                  setUtilanceTouched(true);
                }}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">{tx("Max S/Hm / 最大距高比")}</label>
              <input className="input" value={maxSOverHm} onChange={(e) => setMaxSOverHm(e.target.value)} />
            </div>
            <div>
              <label className="label">{tx("Wall offset (m) / 離牆")}</label>
              <input className="input" value={wallOffset} onChange={(e) => setWallOffset(e.target.value)} />
            </div>
          </div>
          <p className="text-[10px] text-[#8fa3ad]">
            {tx(
              `n ≈ ceil((Ēm×A)/(Φ×η×MF)) · MF ${maintenanceFactor.toFixed(2)} from room settings / n ≈ ceil((Ēm×A)/(Φ×η×MF)) · MF ${maintenanceFactor.toFixed(2)} 來自房間設定`
            )}
            {placementDefaults?.templateEm
              ? tx(` · EN assist ${placementDefaults.templateLabel ?? ""} Ēm ${placementDefaults.templateEm} lx, Uo ${placementDefaults.templateUo ?? "—"} (reference only, not certification) / EN 輔助目標（僅供參考，並非認證）`)
              : ""}
          </p>
          {!utilanceTouched && (
            <p className="text-[10px] text-[#ffb088]">
              {tx(
                `Default η=${DEFAULT_UTILANCE} — adjust for room finishes / 預設利用系數 η=${DEFAULT_UTILANCE}，請按實際修正。`
              )}
            </p>
          )}
          {placementRefusal && (
            <p className="text-[10px] text-[#ffb088]">{tx(formatAutomaticPlacementRefusal(placementRefusal))}</p>
          )}
          {emEstimate && (
            <div className="text-[10px] text-[#c5d4dc] border border-[#3d5563] rounded p-2 space-y-0.5">
              <p>
                {(() => {
                  const shm =
                    emEstimate.mountingHeightAboveWorkplaneM > 0
                      ? (emEstimate.maxSpacingM / emEstimate.mountingHeightAboveWorkplaneM).toFixed(2)
                      : "—";
                  const sx = emEstimate.spacingX.toFixed(2);
                  const sy = emEstimate.spacingY.toFixed(2);
                  const maxS = emEstimate.maxSpacingToHm.toFixed(2);
                  const lumenEn =
                    emEstimate.fixtureCount !== emEstimate.lumenMethodCount
                      ? ` (lumen method ${emEstimate.lumenMethodCount})`
                      : "";
                  const lumenZh =
                    emEstimate.fixtureCount !== emEstimate.lumenMethodCount
                      ? `（光通量法 ${emEstimate.lumenMethodCount}）`
                      : "";
                  return tx(
                    `n=${emEstimate.fixtureCount}${lumenEn} · rows ${emEstimate.rows} · spacing ${sx}×${sy} m · S/Hm ${shm} (max ${maxS}) / n=${emEstimate.fixtureCount}${lumenZh} · 列 ${emEstimate.rows} · 間距 ${sx}×${sy} m · S/Hm ${shm}（最大 ${maxS}）`
                  );
                })()}
              </p>
              <p>
                {tx(
                  `Est. avg maint. Ēm ≈ ${emEstimate.estimatedMaintainedEmLx.toFixed(0)} lx (not calc) / 估算平均維持照度 ≈ ${emEstimate.estimatedMaintainedEmLx.toFixed(0)} lx（非計算結果）`
                )}
              </p>
              {emEstimate.templateEm != null && (
                <p>
                  {tx(
                    `EN assist target ${emEstimate.templateEm} lx, Uo ${emEstimate.templateUo ?? "—"} (reference only) / EN 輔助目標 ${emEstimate.templateEm} lx，Uo ${emEstimate.templateUo ?? "—"}（僅供參考）`
                  )}
                </p>
              )}
              <p className="text-[#ffb088]">
                {tx("Estimate only — run Calc for final Ēm / 僅供估算 — 請用 Calc 確認")}
              </p>
            </div>
          )}
          <div>
            <label className="label">{tx("Rotation (°) / 旋轉（°）")}</label>
            <input
              className="input"
              value={rotationDeg}
              onChange={(e) => setRotationDeg(e.target.value)}
            />
          </div>
        </>
      ) : mode === "rect" ? (
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="label">{tx("Rows / 列")}</label>
            <input className="input" value={rows} onChange={(e) => setRows(e.target.value)} />
          </div>
          <div>
            <label className="label">{tx("Cols / 欄")}</label>
            <input className="input" value={cols} onChange={(e) => setCols(e.target.value)} />
          </div>
        </div>
      ) : mode === "circle" ? (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">{tx("Count / 數量")}</label>
              <input className="input" value={count} onChange={(e) => setCount(e.target.value)} />
            </div>
            <div>
              <label className="label">{tx("Radius (m) / 半徑")}</label>
              <input className="input" value={radius} onChange={(e) => setRadius(e.target.value)} />
            </div>
          </div>
          <p className="text-[10px] text-[#8fa3ad]">{tx(CIRCLE_ARRAY_PICK_HINT)}</p>
          <p className="text-[10px] text-[#8fa3ad]">{tx(CIRCLE_ARRAY_ROTATION_REASON)}</p>
          <div>
            <label className="label">{tx(ARRAY_PATH_ALIGNMENT_LABEL)}</label>
            <select
              className="input"
              value={pathAlignment}
              onChange={(e) => setPathAlignment(e.target.value as ArrayPathAlignment)}
            >
              <option value="off">{tx(ARRAY_PATH_ALIGNMENT_OFF)}</option>
              <option value="tangent">{tx(ARRAY_PATH_ALIGNMENT_TANGENT)}</option>
              <option value="inward">{tx(ARRAY_PATH_ALIGNMENT_INWARD)}</option>
            </select>
          </div>
          {!room ? null : !circlePick.centre ? (
            <p className="text-[10px] text-[#c5d4dc]">
              {tx("Optional: click once on the Top plan to set the centre / 可在平面圖點一下設定圓心")}
            </p>
          ) : (
            <p className="text-[10px] text-[#c5d4dc]">
              {tx(
                `Centre at (${circlePick.centre.x.toFixed(2)}, ${circlePick.centre.y.toFixed(2)}) m / 圓心 (${circlePick.centre.x.toFixed(2)}, ${circlePick.centre.y.toFixed(2)}) m · 已設定`
              )}
            </p>
          )}
          {circlePick.centre && (
            <button
              type="button"
              className="btn btn-secondary !text-[10px]"
              onClick={() => {
                onCirclePickChange(EMPTY_CIRCLE_PICK);
                setPreviewSkippedOccupied(0);
                onPreviewChange(null);
              }}
            >
              {tx("Clear centre / 清除圓心")}
            </button>
          )}
        </div>
      ) : mode === "polygon" ? (
        <div className="space-y-2">
          <div>
            <label className="label">{tx("Count / 數量")}</label>
            <input className="input" value={count} onChange={(e) => setCount(e.target.value)} />
          </div>
          <p className="text-[10px] text-[#8fa3ad]">{tx(POLYGON_ARRAY_HINT)}</p>
          <p className="text-[10px] text-[#8fa3ad]">{tx(POLYGON_ARRAY_ROTATION_REASON)}</p>
          <div>
            <label className="label">{tx(POLYGON_ARRAY_ALIGNMENT_LABEL)}</label>
            <select
              className="input"
              value={pathAlignment}
              onChange={(e) => setPathAlignment(e.target.value as ArrayPathAlignment)}
            >
              <option value="off">{tx(POLYGON_ARRAY_ALIGNMENT_OFF)}</option>
              <option value="tangent">{tx(POLYGON_ARRAY_ALIGNMENT_TANGENT)}</option>
              <option value="inward">{tx(POLYGON_ARRAY_ALIGNMENT_INWARD)}</option>
            </select>
          </div>
          {pathAlignment === "inward" &&
            isPolygonPathComplete(polygonPick) &&
            !polygonPick.closed && (
              <p className="text-[10px] text-[#ffb088]">{tx(POLYGON_ARRAY_INWARD_OPEN_STATUS)}</p>
            )}
          {!room ? null : polygonPick.vertices.length === 0 ? (
            <p className="text-[10px] text-[#c5d4dc]">
              {tx("Optional: click on the Top plan to set a custom path / 可在平面圖點選自訂路徑")}
            </p>
          ) : !polygonPick.finished ? (
            <p className="text-[10px] text-[#c5d4dc]">
              {tx("Click to add vertices, Enter or double-click to finish, or click near the first vertex to close / 請繼續點選頂點，Enter 或雙擊完成開放路徑，或點近起點閉合")}
            </p>
          ) : polygonPick.closed ? (
            <p className="text-[10px] text-[#c5d4dc]">
              {tx(
                `Closed path with ${polygonPick.vertices.length} vertices / 已設定封閉路徑（${polygonPick.vertices.length} 個頂點）`
              )}
            </p>
          ) : (
            <p className="text-[10px] text-[#c5d4dc]">
              {tx(
                `Open path with ${polygonPick.vertices.length} vertices / 已設定開放路徑（${polygonPick.vertices.length} 個頂點）`
              )}
            </p>
          )}
          {(polygonPick.vertices.length > 0 || polygonPick.finished) && (
            <button
              type="button"
              className="btn btn-secondary !text-[10px]"
              onClick={() => {
                onPolygonPickChange(EMPTY_POLYGON_PATH_PICK);
                setPreviewSkippedOccupied(0);
                onPreviewChange(null);
              }}
            >
              {tx("Clear path / 清除路徑")}
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <div>
            <label className="label">{tx("Count / 數量")}</label>
            <input className="input" value={count} onChange={(e) => setCount(e.target.value)} />
          </div>
          <p className="text-[10px] text-[#8fa3ad]">{tx(LINE_ARRAY_PICK_HINT)}</p>
          <p className="text-[10px] text-[#8fa3ad]">{tx(LINE_ARRAY_ROTATION_REASON)}</p>
          <div>
            <label className="label">{tx(ARRAY_PATH_ALIGNMENT_LABEL)}</label>
            <select
              className="input"
              value={pathAlignment === "inward" ? "tangent" : pathAlignment}
              onChange={(e) => setPathAlignment(e.target.value as ArrayPathAlignment)}
            >
              <option value="off">{tx(ARRAY_PATH_ALIGNMENT_OFF)}</option>
              <option value="tangent">{tx(ARRAY_PATH_ALIGNMENT_TANGENT)}</option>
            </select>
          </div>
          {!room ? null : !linePick.start ? (
            <p className="text-[10px] text-[#c5d4dc]">
              {tx("Optional: click two points on the Top plan / 可在平面圖點兩下設定線段")}
            </p>
          ) : !linePick.end ? (
            <p className="text-[10px] text-[#c5d4dc]">
              {tx("Click the end point on the Top plan / 請在平面圖點選終點")}
            </p>
          ) : (
            <p className="text-[10px] text-[#c5d4dc]">
              {tx(
                `Line from (${linePick.start.x.toFixed(2)}, ${linePick.start.y.toFixed(2)}) to (${linePick.end.x.toFixed(2)}, ${linePick.end.y.toFixed(2)}) m / 線段 (${linePick.start.x.toFixed(2)}, ${linePick.start.y.toFixed(2)}) → (${linePick.end.x.toFixed(2)}, ${linePick.end.y.toFixed(2)}) m · 已設定`
              )}
            </p>
          )}
          {(linePick.start || linePick.end) && (
            <button
              type="button"
              className="btn btn-secondary !text-[10px]"
              onClick={() => {
                onLinePickChange(EMPTY_LINE_PICK);
                setPreviewSkippedOccupied(0);
                onPreviewChange(null);
              }}
            >
              {tx("Clear line / 清除線段")}
            </button>
          )}
        </div>
      )}

      {mode !== "automatic" && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">
                {lineComplete ? tx("Along line (m) / 沿線間距") : tx("Spacing X (m) / 間距 X（米）")}
              </label>
              <input
                className="input"
                value={
                  lineComplete
                    ? derivedLineSpacing != null
                      ? derivedLineSpacing.toFixed(2)
                      : "—"
                    : spacingX
                }
                onChange={(e) => setSpacingX(e.target.value)}
                disabled={lineComplete || mode === "circle" || mode === "polygon"}
              />
            </div>
            <div>
              <label className="label">{tx("Spacing Y (m) / 間距 Y（米）")}</label>
              <input
                className="input"
                value={spacingY}
                onChange={(e) => setSpacingY(e.target.value)}
                disabled={mode === "line" || mode === "circle" || mode === "polygon"}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">{tx("Wall offset (m) / 離牆")}</label>
              <input
                className="input"
                value={wallOffset}
                onChange={(e) => setWallOffset(e.target.value)}
                disabled={mode === "line" || mode === "circle" || mode === "polygon"}
              />
            </div>
            <div>
              <label className="label">{tx("Rotation (°) / 旋轉（°）")}</label>
              <input
                className="input"
                value={rotationDeg}
                onChange={(e) => setRotationDeg(e.target.value)}
              />
            </div>
          </div>
          {mode === "line" && (
            <p className="text-[10px] text-[#8fa3ad]">{tx(LINE_ARRAY_SPACING_Y_REASON)}</p>
          )}
          {mode === "circle" && (
            <p className="text-[10px] text-[#8fa3ad]">{tx(CIRCLE_ARRAY_UNUSED_FIELDS_REASON)}</p>
          )}
          {mode === "polygon" && (
            <p className="text-[10px] text-[#8fa3ad]">{tx(POLYGON_ARRAY_UNUSED_FIELDS_REASON)}</p>
          )}
          {lineComplete && derivedLineSpacing == null && (
            <p className="text-[10px] text-[#8fa3ad]">
              {tx("One fixture is placed at the midpoint of the line. / 單盞放在線段中點。")}
            </p>
          )}
        </>
      )}

      <label className="flex items-center gap-2 text-xs text-[#c5d4dc] cursor-pointer">
        <input
          type="checkbox"
          checked={calcAfterPlace}
          onChange={(e) => onCalcAfterPlaceChange(e.target.checked)}
        />
        {tx("Calc after place / 放置後計算")}
      </label>

      {(previewCount > 0 || previewSkippedOccupied > 0) && (
        <p className="text-[10px] text-[#8fa3ad]">
          {tx(
            previewSkippedOccupied > 0
              ? `Preview: ${previewCount} fixture(s) inside room · ${previewSkippedOccupied} skipped (already at that position) / 預覽：房間內 ${previewCount} 盞 · 已跳過 ${previewSkippedOccupied} 個既有位置`
              : `Preview: ${previewCount} fixture(s) inside room / 預覽：房間內 ${previewCount} 盞`
          )}
        </p>
      )}

      <div className="flex flex-wrap gap-2 pt-1">
        <button
          type="button"
          className="btn btn-secondary !text-xs flex-1"
          onClick={handlePreview}
          disabled={!room || fluxBlocked}
        >
          {tx("Preview / 預覽")}
        </button>
        <button
          type="button"
          className="btn btn-accent !text-xs flex-1"
          onClick={handleApplyClick}
          disabled={!room || !luminaireId || applying || fluxBlocked}
        >
          {applying ? tx("Applying… / 套用中…") : tx("Apply / 套用")}
        </button>
        <button type="button" className="btn btn-secondary !text-xs" onClick={onCancel}>
          {tx("Cancel / 取消")}
        </button>
      </div>
    </div>
  );
}
