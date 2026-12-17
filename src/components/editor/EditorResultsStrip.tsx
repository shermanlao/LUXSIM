"use client";

import {
  clampMf,
  DEFAULT_ANNUAL_OPERATING_HOURS,
  DEFAULT_CONSTANT_ILLUMINANCE_FACTOR,
  DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR,
  DEFAULT_OCCUPANCY_FACTOR,
  resultsStripEnergyMetrics,
  resultsStripEnergyMetricsFromMetrics,
  officialDaylightControlFactor,
  officialDaylightDependencyBasisLabel,
  officialDaylightControlTypeLabel,
  officialDaylightSupplyClassDisplayLabel,
  officialDaylightSupplyDfFraction,
  officialResolveDaylightSupplyClassDisplay,
  officialOccupancyControlTypeLabel,
  officialResolveOccupancyFactor,
  officialResolveOccupancyFactorForRoom,
  officialAbsenceFactorScopeSummary,
  officialAbsenceFactor,
  officialRoomAnnualOperatingHours,
  officialRoomHasHoursSplitOverride,
  officialRoomsHaveHoursSplitOverride,
  officialOperatingHoursScopeSummary,
  formatOfficialOperatingHours,
  formatOfficialHoursSplit,
  officialOperatingHoursSplit,
  officialNormalizeEnergySettings,
  officialRoomDaylightControlType,
  officialDaylightControlTypeForRoom,
  officialDaylightControlTypeScopeSummary,
  officialRoomOccupancyControlType,
  officialOccupancyControlTypeScopeSummary,
  officialRoomConstantIlluminanceControl,
  officialConstantIlluminanceControlForRoom,
  officialConstantIlluminanceControlScopeSummary,
  officialConstantIlluminanceControlLabel,
  officialRoomDaylightDependencyFactor,
  officialDaylightDependencyFactorSourceForRoom,
  officialRoomHasParasiticPowerOverride,
  officialRoomControlStandbyPowerDensity,
  officialRoomEmergencyChargingPowerDensity,
  officialEnergySettingsForRoomParasitic,
  officialParasiticPowerScopeSummary,
  officialParasiticEnergy,
  officialRoomsHaveParasiticPowerOverride,
  DEFAULT_DAYTIME_HOURS_SHARE,
  type OfficialLightingEnergyMetrics,
  type RoomV2,
  resultsStripLpdMetric,
  type En12464Check,
  type OfficialEnergySettings,
  type OfficialDaylightDependencyBasis,
  type OfficialDaylightSupplyClassDisplay,
  type OfficialDaylightDependencyFactorScopeSummary,
} from "@luxsim/project-io";
import type { CalcResults, CombinedIlluminanceResults, DaylightResults } from "@luxsim/solver";
import type { CalcSurfaceResult, CeilingSurfaceResult, OutdoorAreaResult, SportsAreaResult, RoadResult, EscapeRouteResult, AntiPanicAreaResult, ObtrusiveObserverResult, TaskAreaResult, TiltedCalcSurfaceResult, VerticalCalcSurfaceResult, WallSurfaceResult } from "@luxsim/project-io";
import { useLocalizedText } from "@/components/AppLangProvider";

/** Effective Fc for the results strip (constant illuminance control). */
export type ConstantIlluminanceStripInfo = {
  effectiveConstantIlluminanceFactor: number;
  userConstantIlluminanceFactor: number;
  on: boolean;
  /** True when the control is on but no usable maintenance factor was available. */
  fallback: boolean;
  maintenanceFactor: number | null;
  scope: "room" | "storey";
};

type Props = {
  results: CalcResults | null;
  daylightResults?: DaylightResults | null;
  combinedResults?: CombinedIlluminanceResults | null;
  en12464Check: En12464Check | null;
  maintenanceFactor: number;
  roomName: string | null;
  scope?: "room" | "storey";
  /** Official annual operating hours (h/a) for energy / LENI. */
  annualOperatingHours?: number;
  /** Official occupancy / absence factor Fo (0–1). */
  occupancyFactor?: number;
  /** Official constant-illuminance factor Fc (0–1); effective Fc when the control is on. */
  constantIlluminanceFactor?: number;
  /** Constant illuminance control details for the Fc sub-label. */
  constantIlluminanceInfo?: ConstantIlluminanceStripInfo | null;
  /** Official daylight dependency factor Fd (0–1). */
  daylightDependencyFactor?: number;
  /** How the strip Fd was obtained (user-set, derived, or fallback). */
  daylightDependencySource?: "user" | "automatic-daylight" | "user-fallback-no-daylight";
  /** Daylight basis used for a derived Fd (daylight factor, daylight mean, or mixed). */
  daylightDependencyBasis?: OfficialDaylightDependencyBasis | null;
  /**
   * Display-only daylight supply class for storey / precomputed cases.
   * When omitted, the strip derives it from daylightResults + Fd source/basis.
   */
  daylightSupplyClassDisplay?: OfficialDaylightSupplyClassDisplay | null;
  /** Project energy settings, used to apply and show the day/night hours split when in use. */
  energySettings?: OfficialEnergySettings | null;
  /**
   * Room shown by the strip (room scope). When it stores a room absence factor FA,
   * the energy line shows that room FA and its effective Fo.
   */
  occupancyRoom?: RoomV2 | null;
  /**
   * Rooms of the shown storey (storey scope). When any of them stores a room FA,
   * the energy line says whether the absence factor differs by room.
   */
  occupancyScopeRooms?: RoomV2[] | null;
  /**
   * Effective-Fd summary of the shown storey's rooms, used when a room on the
   * storey stores a room Fd ("Fd differs by room").
   */
  daylightDependencyFactorScope?: OfficialDaylightDependencyFactorScopeSummary | null;
  /**
   * Project energy settings without room overrides, used for annual operating hours
   * display (room hours / "operating hours differ by room"). Defaults to energySettings.
   */
  projectEnergySettings?: OfficialEnergySettings | null;
  /**
   * Already-summed storey energy metrics, used instead of recomputing from total
   * power when rooms on the storey store different room FA overrides.
   */
  energyMetricsOverride?: OfficialLightingEnergyMetrics | null;
  /** When set, replaces the editor "run Calc" hint (used on the phone review path). */
  emptyHint?: string;
  /** Wall surface summaries for the active room (optional; workplane metrics stay). */
  wallResults?: WallSurfaceResult[] | null;
  /** Task-area summaries for the active room (optional; workplane metrics stay). */
  taskAreaResults?: TaskAreaResult[] | null;
  outdoorAreaResults?: OutdoorAreaResult[] | null;
  roadResults?: RoadResult[] | null;
  escapeRouteResults?: EscapeRouteResult[] | null;
  antiPanicAreaResults?: AntiPanicAreaResult[] | null;
  obtrusiveObserverResults?: ObtrusiveObserverResult[] | null;
  sportsAreaResults?: SportsAreaResult[] | null;
  /** User-drawn calculation-surface summaries for the active room (optional). */
  calcSurfaceResults?: CalcSurfaceResult[] | null;
  verticalCalcSurfaceResults?: VerticalCalcSurfaceResult[] | null;
  tiltedCalcSurfaceResults?: TiltedCalcSurfaceResult[] | null;
  /** Automatic ceiling summary for the active room (optional; workplane metrics stay). */
  ceilingResult?: CeilingSurfaceResult | null;
  /** Selected task area id — that area's figures are emphasised when present. */
  selectedTaskAreaId?: string | null;
  selectedOutdoorAreaId?: string | null;
  selectedRoadId?: string | null;
  selectedEscapeRouteId?: string | null;
  selectedAntiPanicAreaId?: string | null;
  selectedObtrusiveObserverId?: string | null;
  selectedSportsAreaId?: string | null;
  /** Selected calculation surface id — that surface's figures are emphasised when present. */
  selectedCalcSurfaceId?: string | null;
  selectedVerticalCalcSurfaceId?: string | null;
  selectedTiltedCalcSurfaceId?: string | null;
};

export function EditorResultsStrip({
  results,
  daylightResults = null,
  combinedResults = null,
  en12464Check,
  maintenanceFactor,
  roomName,
  scope = "room",
  annualOperatingHours = DEFAULT_ANNUAL_OPERATING_HOURS,
  occupancyFactor = DEFAULT_OCCUPANCY_FACTOR,
  constantIlluminanceFactor = DEFAULT_CONSTANT_ILLUMINANCE_FACTOR,
  constantIlluminanceInfo = null,
  daylightDependencyFactor = DEFAULT_DAYLIGHT_DEPENDENCY_FACTOR,
  daylightDependencySource = "user",
  daylightDependencyBasis = null,
  daylightSupplyClassDisplay = null,
  energySettings = null,
  occupancyRoom = null,
  occupancyScopeRooms = null,
  daylightDependencyFactorScope = null,
  projectEnergySettings = null,
  energyMetricsOverride = null,
  emptyHint,
  wallResults = null,
  taskAreaResults = null,
  outdoorAreaResults = null,
  roadResults = null,
  escapeRouteResults = null,
  antiPanicAreaResults = null,
  obtrusiveObserverResults = null,
  sportsAreaResults = null,
  calcSurfaceResults = null,
  verticalCalcSurfaceResults = null,
  tiltedCalcSurfaceResults = null,
  ceilingResult = null,
  selectedTaskAreaId = null,
  selectedOutdoorAreaId = null,
  selectedRoadId = null,
  selectedEscapeRouteId = null,
  selectedAntiPanicAreaId = null,
  selectedObtrusiveObserverId = null,
  selectedSportsAreaId = null,
  selectedCalcSurfaceId = null,
  selectedVerticalCalcSurfaceId = null,
  selectedTiltedCalcSurfaceId = null,
}: Props) {
  const { tx, lang } = useLocalizedText();
  const mf = clampMf(maintenanceFactor);
  const s = results?.summary;
  const d = daylightResults?.summary;
  const c = combinedResults?.summary;
  const lpdMetric = resultsStripLpdMetric(s?.lpd, s?.eave);
  const computedEnergyMetric = resultsStripEnergyMetrics(
    s?.totalWatts,
    s?.areaM2,
    annualOperatingHours,
    occupancyFactor,
    constantIlluminanceFactor,
    daylightDependencyFactor,
    energySettings
  );
  // Annual operating hours display: a selected room with its own hours is labelled
  // "room hours"; a storey whose rooms use different hours says so.
  const hoursProjectSettings = projectEnergySettings ?? energySettings;
  const roomHoursLabel =
    !!occupancyRoom &&
    !!hoursProjectSettings &&
    officialRoomAnnualOperatingHours(occupancyRoom) != null;
  // Room day/night split: the room shown by the strip (in mobile review, the review
  // room, not the editor's active room) is labelled "room split" when it stores one
  // and the day/night split is in use.
  const roomSplitLabel =
    !!occupancyRoom &&
    !!hoursProjectSettings &&
    officialRoomHasHoursSplitOverride(occupancyRoom) &&
    officialOperatingHoursSplit(hoursProjectSettings).inUse;
  // Storey scope: rooms store their own day/night splits, so one tD / tN does not apply.
  const scopeRoomSplit =
    !occupancyRoom &&
    !!occupancyScopeRooms &&
    !!hoursProjectSettings &&
    officialOperatingHoursSplit(hoursProjectSettings).inUse &&
    officialRoomsHaveHoursSplitOverride(occupancyScopeRooms);
  const scopeHoursSummary =
    !occupancyRoom && occupancyScopeRooms && hoursProjectSettings
      ? officialOperatingHoursScopeSummary(hoursProjectSettings, occupancyScopeRooms)
      : null;
  const scopeHoursDiffer = !!scopeHoursSummary?.hasRoomOverride && !!scopeHoursSummary.differs;
  const scopeHoursShared =
    !!scopeHoursSummary?.hasRoomOverride && !scopeHoursSummary.differs
      ? scopeHoursSummary.sharedAnnualOperatingHours
      : null;
  const baseEnergyMetric = energyMetricsOverride
    ? resultsStripEnergyMetricsFromMetrics(energyMetricsOverride)
    : computedEnergyMetric;
  const energyMetricBeforeSplit = roomHoursLabel
    ? { ...baseEnergyMetric, hoursSub: `${baseEnergyMetric.hoursSub} (${tx("room hours / 房間時數")})` }
    : scopeHoursDiffer
      ? {
          ...baseEnergyMetric,
          hoursSub: `${baseEnergyMetric.hoursSub} (${tx("differ by room / 按房間不同")})`,
          hoursSplitSub: null,
        }
      : scopeHoursShared != null
        ? {
            ...baseEnergyMetric,
            hoursSub: `${formatOfficialOperatingHours(scopeHoursShared)} h/a (${tx("room hours / 房間時數")})`,
            hoursSplitSub: (() => {
              if (!baseEnergyMetric.hoursSplitSub || !hoursProjectSettings || scopeHoursShared == null) {
                return baseEnergyMetric.hoursSplitSub;
              }
              const sp = officialOperatingHoursSplit(hoursProjectSettings);
              const proj = officialNormalizeEnergySettings(hoursProjectSettings).annualOperatingHours;
              const share = sp.annualOperatingHours > 0
                ? sp.daytimeOperatingHours / sp.annualOperatingHours
                : DEFAULT_DAYTIME_HOURS_SHARE;
              const tD = Math.round(scopeHoursShared * Math.min(1, Math.max(0, share)) * 1000) / 1000;
              return formatOfficialHoursSplit(tD, Math.round((scopeHoursShared - tD) * 1000) / 1000);
            })(),
          }
        : baseEnergyMetric;
  const energyMetric =
    roomSplitLabel && energyMetricBeforeSplit.hoursSplitSub
      ? {
          ...energyMetricBeforeSplit,
          hoursSplitSub: `${energyMetricBeforeSplit.hoursSplitSub} (${tx("room split / 房間分配")})`,
        }
      : energyMetricBeforeSplit;
  const energyMetricShown =
    scopeRoomSplit && energyMetric.hoursSplitSub
      ? { ...energyMetric, hoursSplitSub: tx("tD / tN differ by room / tD／tN 按房間不同") }
      : energyMetric;
  // Chinese UI shows hour units as 小時／年 (the metric text is built with h/a and h).
  const localizeHoursUnit = (text: string | null | undefined): string | null | undefined =>
    lang === "zh" && text
      ? text.replace(/ h\/a\b/g, " 小時／年").replace(/(\d) h\b/g, "$1 小時／年")
      : text;
  const energyMetricLocalized =
    lang === "zh"
      ? {
          ...energyMetricShown,
          hoursSub: localizeHoursUnit(energyMetricShown.hoursSub) as string,
          hoursSplitSub: (localizeHoursUnit(energyMetricShown.hoursSplitSub) ?? null) as string | null,
        }
      : energyMetricShown;

  return (
    <div className="cad-results-strip" role="region" aria-label={tx("Calculation results / 計算結果")}>
      <div className="cad-results-strip__room">
        {roomName ? (
          <>
            <span className="cad-results-strip__label">
              {scope === "storey" ? tx("Active storey / 目前樓層") : tx("Active room / 目前房間")}
            </span>
            <span className="cad-results-strip__room-name">{roomName}</span>
          </>
        ) : (
          <span className="cad-results-strip__muted">
            {emptyHint ?? tx("Select a room · run Calc to populate / 請選擇房間並執行 Calc 以顯示數值")}
          </span>
        )}
      </div>
      <div className="cad-results-metrics">
        <Metric
          label={d || c ? tx("Electric Ēm / 電燈 Ēm") : "Ēm"}
          value={s ? `${s.eave.toFixed(0)} lx` : "—"}
        />
        <Metric
          label={tx("Maint. Ēm / 維持 Ēm")}
          value={s ? `${(s.eave * mf).toFixed(0)} lx` : "—"}
          sub={`MF ${mf.toFixed(2)}`}
        />
        <Metric
          label={d || c ? tx("Electric Uo / 電燈 Uo") : "Uo"}
          value={s ? s.uo.toFixed(2) : "—"}
          sub={s ? `Emin ${s.emin.toFixed(0)} lx` : undefined}
        />
        <Metric
          label="UGR"
          value={s?.ugr != null ? s.ugr.toFixed(1) : "—"}
          sub={
            s?.ugr != null
              ? scope === "storey"
                ? tx("max / 最大")
                : tx("max of defaults + placed / 預設與放置點最大值")
              : undefined
          }
          assist
        />
        <Metric
          label="LPD"
          value={lpdMetric.value}
          sub={lpdMetric.per100Lx}
        />
        <Metric
          label={tx("Power / 功率")}
          value={s ? energyMetric.power : "—"}
          sub={s ? energyMetricLocalized.hoursSub : undefined}
        />
        <Metric
          label={tx("Energy / 年能耗")}
          value={s ? energyMetric.energy : "—"}
          sub={
            s
              ? [
                  energyMetricLocalized.hoursSplitSub
                    ? `${energyMetricLocalized.hoursSub} · ${energyMetricLocalized.hoursSplitSub}`
                    : energyMetricLocalized.hoursSub,
                  energyMetric.breakdownSub ? tx(energyMetric.breakdownSub) : null,
                  (() => {
                    // Room Pci / Pem: the selected room shows its own Pci / Pem and room
                    // parasitic energy; a storey whose rooms use different Pci / Pem says so.
                    const projectSettings = projectEnergySettings ?? energySettings;
                    if (!projectSettings) return null;
                    if (occupancyRoom) {
                      if (!officialRoomHasParasiticPowerOverride(occupancyRoom)) return null;
                      const rs = officialEnergySettingsForRoomParasitic(projectSettings, occupancyRoom);
                      const info = officialParasiticEnergy(rs, s.areaM2);
                      const pciTag =
                        officialRoomControlStandbyPowerDensity(occupancyRoom) != null
                          ? ` (${tx("room Pci / 房間 Pci")})`
                          : "";
                      const pemTag =
                        officialRoomEmergencyChargingPowerDensity(occupancyRoom) != null
                          ? ` (${tx("room Pem / 房間 Pem")})`
                          : "";
                      const par =
                        energyMetric.breakdownSub && info.parasiticEnergyKwh > 0
                          ? ""
                          : ` · ${tx("room parasitic energy / 房間寄生能耗")} ${info.parasiticEnergyKwh.toFixed(1)} kWh/a`;
                      return `Pci ${info.controlStandbyPowerDensity.toFixed(2)}${pciTag} · Pem ${info.emergencyChargingPowerDensity.toFixed(2)}${pemTag} W/m²${par}`;
                    }
                    if (
                      occupancyScopeRooms &&
                      officialRoomsHaveParasiticPowerOverride(occupancyScopeRooms)
                    ) {
                      const scope = officialParasiticPowerScopeSummary(projectSettings, occupancyScopeRooms);
                      if (scope.differs) {
                        return tx("parasitic power differs by room / 寄生功率按房間不同");
                      }
                      if (scope.sharedControlStandbyPowerDensity != null) {
                        return `Pci ${scope.sharedControlStandbyPowerDensity.toFixed(2)} · Pem ${(
                          scope.sharedEmergencyChargingPowerDensity ?? 0
                        ).toFixed(2)} W/m² (${tx("room Pci / Pem / 房間 Pci／Pem")})`;
                      }
                    }
                    return null;
                  })(),
                  constantIlluminanceInfo
                    ? (() => {
                        const fc = constantIlluminanceInfo;
                        const eff = fc.effectiveConstantIlluminanceFactor.toFixed(2);
                        const projectSettings = projectEnergySettings ?? energySettings;
                        const roomOwn =
                          !!occupancyRoom &&
                          officialRoomConstantIlluminanceControl(occupancyRoom) != null;
                        const scope =
                          !occupancyRoom && occupancyScopeRooms && projectSettings
                            ? officialConstantIlluminanceControlScopeSummary(
                                projectSettings,
                                occupancyScopeRooms
                              )
                            : null;
                        const scopeOwn = !!scope?.hasRoomOverride;
                        const roomTag = roomOwn
                          ? ` (${tx("room constant illuminance control / 房間恆照度控制")})`
                          : scopeOwn && !(scope?.differs || scope?.sharedConstantIlluminanceControl == null)
                            ? ` (${tx("room constant illuminance control / 房間恆照度控制")})`
                            : "";
                        const differsTag =
                          scopeOwn && (scope?.differs || scope?.sharedConstantIlluminanceControl == null)
                            ? ` · ${tx(
                                "constant illuminance control differs by room / 恆照度控制按房間不同"
                              )}`
                            : "";
                        if (!fc.on) {
                          if (roomOwn || scopeOwn) {
                            const off = tx(
                              officialConstantIlluminanceControlLabel(
                                roomOwn && occupancyRoom
                                  ? officialConstantIlluminanceControlForRoom(projectSettings, occupancyRoom)
                                      .constantIlluminanceControl
                                  : scope?.sharedConstantIlluminanceControl ?? "none"
                              )
                            );
                            return `${tx("Fc")} ${eff}${differsTag ? differsTag : ` · ${off}${roomTag}`}`;
                          }
                          return `${tx("Fc")} ${eff}`;
                        }
                        if (fc.fallback) {
                          return `${tx("Effective Fc / 有效 Fc")} ${eff} · ${tx(
                            "constant illuminance control · no usable MF · user Fc / 恆照度控制 · 沒有可用 MF · 使用者 Fc"
                          )}${roomTag}${differsTag}`;
                        }
                        const mf =
                          fc.maintenanceFactor != null
                            ? ` · MF ${fc.maintenanceFactor.toFixed(2)}`
                            : fc.scope === "storey"
                              ? ` · ${tx("power-weighted / 按功率加權")}`
                              : "";
                        return `${tx("Effective Fc / 有效 Fc")} ${eff} · ${tx(
                          "constant illuminance control / 恆照度控制"
                        )}${mf} (${tx("user Fc / 使用者 Fc")} ${fc.userConstantIlluminanceFactor.toFixed(2)})${roomTag}${differsTag}`;
                      })()
                    : null,
                  energySettings
                    ? (() => {
                        if (occupancyRoom) {
                          const roomOcc = officialResolveOccupancyFactorForRoom(
                            energySettings,
                            occupancyRoom
                          );
                          if (officialRoomOccupancyControlType(occupancyRoom) != null) {
                            const projectSettings = projectEnergySettings ?? energySettings;
                            const projectType = tx(
                              officialOccupancyControlTypeLabel(
                                officialResolveOccupancyFactor(projectSettings).occupancyControlType
                              )
                            );
                            const faText =
                              roomOcc.absenceFactor != null
                                ? `; ${tx(
                                    roomOcc.absenceFactorSource === "room"
                                      ? "room absence factor FA / 房間缺席係數 FA"
                                      : "absence factor FA / 缺席係數 FA"
                                  )} ${roomOcc.absenceFactor.toFixed(2)}`
                                : "";
                            return `${tx("Effective Fo / 有效 Fo")} ${roomOcc.effectiveOccupancyFactor.toFixed(2)} · ${tx(
                              officialOccupancyControlTypeLabel(roomOcc.occupancyControlType)
                            )} (${tx("room occupancy control type / 房間在室控制類型")}${faText}; ${tx(
                              "project occupancy control type / 專案在室控制類型"
                            )}: ${projectType})`;
                          }
                          if (roomOcc.absenceFactorSource === "room" && roomOcc.absenceFactor != null) {
                            const projectFa = officialAbsenceFactor(energySettings);
                            return `${tx("Effective Fo / 有效 Fo")} ${roomOcc.effectiveOccupancyFactor.toFixed(2)} · ${tx(
                              officialOccupancyControlTypeLabel(roomOcc.occupancyControlType)
                            )} (${tx("room absence factor FA / 房間缺席係數 FA")} ${roomOcc.absenceFactor.toFixed(2)}${
                              projectFa != null
                                ? `; ${tx("project FA / 專案 FA")} ${projectFa.toFixed(2)}`
                                : ""
                            })`;
                          }
                        } else if (occupancyScopeRooms) {
                          const controlScope = officialOccupancyControlTypeScopeSummary(
                            projectEnergySettings ?? energySettings,
                            occupancyScopeRooms
                          );
                          if (controlScope.hasRoomOverride) {
                            const faScope = officialAbsenceFactorScopeSummary(
                              projectEnergySettings ?? energySettings,
                              occupancyScopeRooms
                            );
                            const faNote = faScope.hasRoomOverride
                              ? ` · ${tx(
                                  faScope.differs
                                    ? "absence factor FA differs by room / 缺席係數 FA 按房間不同"
                                    : "room absence factor FA / 房間缺席係數 FA"
                                )}`
                              : "";
                            if (controlScope.differs || controlScope.sharedOccupancyControlType == null) {
                              return `${tx(
                                "occupancy control type differs by room / 在室控制類型按房間不同"
                              )}${faNote}`;
                            }
                            const control = tx(
                              officialOccupancyControlTypeLabel(controlScope.sharedOccupancyControlType)
                            );
                            const roomTag = `(${tx("room occupancy control type / 房間在室控制類型")})`;
                            if (controlScope.sharedEffectiveOccupancyFactor == null) {
                              return `${control} ${roomTag}${faNote} · ${tx(
                                "effective Fo differs by room / 有效 Fo 按房間不同"
                              )}`;
                            }
                            return `${tx("Effective Fo / 有效 Fo")} ${controlScope.sharedEffectiveOccupancyFactor.toFixed(2)} · ${control} ${roomTag}${faNote}`;
                          }
                          const scope = officialAbsenceFactorScopeSummary(
                            energySettings,
                            occupancyScopeRooms
                          );
                          if (scope.hasRoomOverride) {
                            const control = tx(
                              officialOccupancyControlTypeLabel(
                                officialResolveOccupancyFactor(energySettings).occupancyControlType
                              )
                            );
                            if (scope.differs) {
                              return `${control} · ${tx(
                                "absence factor FA differs by room / 缺席係數 FA 按房間不同"
                              )}`;
                            }
                            if (scope.sharedAbsenceFactor != null) {
                              const eff =
                                scope.sharedEffectiveOccupancyFactor != null
                                  ? scope.sharedEffectiveOccupancyFactor.toFixed(2)
                                  : "—";
                              return `${tx("Effective Fo / 有效 Fo")} ${eff} · ${control} (${tx(
                                "room absence factor FA / 房間缺席係數 FA"
                              )} ${scope.sharedAbsenceFactor.toFixed(2)})`;
                            }
                          }
                        }
                        const occ = officialResolveOccupancyFactor(energySettings);
                        const eff = occ.effectiveOccupancyFactor.toFixed(2);
                        if (occ.absenceFactor != null) {
                          return `${tx("Effective Fo / 有效 Fo")} ${eff} · ${tx(
                            officialOccupancyControlTypeLabel(occ.occupancyControlType)
                          )} (${tx("absence factor FA / 缺席係數 FA")} ${occ.absenceFactor.toFixed(2)})`;
                        }
                        return occ.automatic
                          ? `${tx("Effective Fo / 有效 Fo")} ${eff} · ${tx(
                              officialOccupancyControlTypeLabel(occ.occupancyControlType)
                            )} (${tx("user Fo / 使用者 Fo")} ${occ.userOccupancyFactor.toFixed(2)})`
                          : `${tx("Fo")} ${eff} · ${tx(
                              officialOccupancyControlTypeLabel(occ.occupancyControlType)
                            )}`;
                      })()
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")
              : undefined
          }
        />
        <Metric
          label="LENI"
          value={s ? energyMetric.leni : "—"}
          sub={tx("simplified / 簡化")}
        />
        <Metric
          label={tx("Fd / 日光依存")}
          value={s ? daylightDependencyFactor.toFixed(2) : "—"}
          sub={
            !s
              ? undefined
              : (() => {
                  const supply =
                    daylightSupplyClassDisplay ??
                    (energySettings
                      ? officialResolveDaylightSupplyClassDisplay({
                          automaticDaylightDimming: !!energySettings.automaticDaylightDimming,
                          source: daylightDependencySource,
                          daylightBasis: daylightDependencyBasis,
                          dfFraction: officialDaylightSupplyDfFraction(daylightResults),
                        })
                      : { kind: "hidden" as const });
                  const supplyLabel = officialDaylightSupplyClassDisplayLabel(supply);
                  // A room Fd used by the shown room (dimming off, or the no-daylight
                  // fallback with dimming on) is labelled "room Fd", not "user Fd".
                  const stripRoomFdUsed = (() => {
                    if (!occupancyRoom) return false;
                    if (officialRoomDaylightDependencyFactor(occupancyRoom) == null) return false;
                    const src = officialDaylightDependencyFactorSourceForRoom(
                      projectEnergySettings ?? energySettings,
                      occupancyRoom,
                      daylightDependencySource
                    );
                    return src === "room" || src === "room-fallback-no-daylight";
                  })();
                  return `${
                    daylightDependencySource === "automatic-daylight"
                      ? tx("from daylight / 由日光推導")
                      : daylightDependencySource === "user-fallback-no-daylight"
                        ? stripRoomFdUsed
                          ? tx("no daylight · room Fd / 未有日光 · 房間 Fd")
                          : tx("no daylight · user Fd / 未有日光 · 使用者 Fd")
                        : stripRoomFdUsed
                          ? tx("room Fd / 房間 Fd")
                          : tx("user-set / 使用者設定")
                  }${
                    daylightDependencySource === "automatic-daylight" && daylightDependencyBasis
                      ? ` · ${tx(officialDaylightDependencyBasisLabel(daylightDependencyBasis))}`
                      : ""
                  }${
                    energySettings?.automaticDaylightDimming
                      ? (() => {
                          const projectSettings = projectEnergySettings ?? energySettings;
                          if (occupancyRoom) {
                            const choice = officialDaylightControlTypeForRoom(
                              projectSettings,
                              occupancyRoom
                            );
                            const roomOwn = officialRoomDaylightControlType(occupancyRoom) != null;
                            return ` · ${tx(officialDaylightControlTypeLabel(choice.daylightControlType))} · FDC ${officialDaylightControlFactor(choice.daylightControlType).toFixed(2)}${
                              roomOwn
                                ? ` (${tx("room daylight control type / 房間日光控制類型")})`
                                : ""
                            }`;
                          }
                          const scope =
                            occupancyScopeRooms && projectSettings
                              ? officialDaylightControlTypeScopeSummary(
                                  projectSettings,
                                  occupancyScopeRooms
                                )
                              : null;
                          if (scope?.hasRoomOverride) {
                            if (scope.differs || scope.sharedDaylightControlType == null) {
                              return ` · ${tx(
                                "daylight control type differs by room / 日光控制類型按房間不同"
                              )}`;
                            }
                            return ` · ${tx(officialDaylightControlTypeLabel(scope.sharedDaylightControlType))} · FDC ${officialDaylightControlFactor(scope.sharedDaylightControlType).toFixed(2)} (${tx(
                              "room daylight control type / 房間日光控制類型"
                            )})`;
                          }
                          return ` · ${tx(officialDaylightControlTypeLabel(energySettings.daylightControlType))} · FDC ${officialDaylightControlFactor(energySettings.daylightControlType).toFixed(2)}`;
                        })()
                      : ""
                  }${(() => {
                    const projectSettings = projectEnergySettings ?? energySettings;
                    if (occupancyRoom) {
                      const roomFd = officialRoomDaylightDependencyFactor(occupancyRoom);
                      if (roomFd == null) return "";
                      const src = officialDaylightDependencyFactorSourceForRoom(
                        projectSettings,
                        occupancyRoom,
                        daylightDependencySource
                      );
                      if (src === "derived") {
                        return ` · ${tx(
                          "room Fd / 房間 Fd"
                        )} ${roomFd.toFixed(2)} ${tx(
                          "not used — derived from daylight / 不使用 — 由日光推導"
                        )}`;
                      }
                      return ` · ${tx("room Fd / 房間 Fd")}`;
                    }
                    const scope = daylightDependencyFactorScope;
                    if (!scope?.hasRoomOverride) return "";
                    if (scope.differs) {
                      return ` · ${tx("Fd differs by room / Fd 按房間不同")}`;
                    }
                    const notUsed =
                      scope.roomFdNotUsedRooms > 0
                        ? ` ${tx("(not used — derived from daylight) / （不使用 — 由日光推導）")}`
                        : "";
                    return ` · ${tx("room Fd / 房間 Fd")}${notUsed}`;
                  })()}${supplyLabel ? ` · ${tx(supplyLabel)}` : ""}`;
                })()
          }
        />
        {en12464Check && (
          <Metric
            label={tx("EN assist / EN 輔助")}
            value={en12464Check.overallPass === null ? "—" : en12464Check.overallPass ? tx("Pass / 通過") : tx("Fail / 不合格")}
            sub={en12464Check.templateLabel.replace(/ — .*/, "")}
          />
        )}
        {d && (
          <>
            <Metric
              label={tx("Daylight Ēm / 日光 Ēm")}
              value={`${d.eave.toFixed(0)} lx`}
              sub={
                daylightResults?.skyType === "cie_clear"
                  ? tx("CIE clear / CIE 晴天")
                  : daylightResults?.skyType === "cie_intermediate"
                    ? tx("CIE intermediate / CIE 中間天空")
                    : tx("CIE overcast / CIE 陰天")
              }
            />
            {d.dfAve != null ? (
              <Metric
                label={tx("DF avg / 平均 DF")}
                value={`${(d.dfAve * 100).toFixed(2)} %`}
                sub={
                  daylightResults
                    ? `Eext ${(daylightResults.outdoorHorizontalLux ?? daylightResults.designOutdoorHorizontalLux).toFixed(0)} lx`
                    : undefined
                }
              />
            ) : (
              <Metric
                label={tx("DF avg / 平均 DF")}
                value="—"
                sub={tx("Overcast only / 僅陰天")}
              />
            )}
            <Metric
              label={tx("Daylight Uo / 日光 Uo")}
              value={d.uo.toFixed(2)}
              sub={`Emin ${d.emin.toFixed(0)} · Emax ${d.emax.toFixed(0)} lx`}
            />
          </>
        )}
        {c && (
          <>
            <Metric
              label={tx("Combined Ēm / 合併 Ēm")}
              value={`${c.eave.toFixed(0)} lx`}
              sub={
                combinedResults?.source === "daylight"
                  ? tx("Daylight only / 僅日光")
                  : tx("Electric + daylight / 電燈＋日光")
              }
            />
            <Metric
              label={tx("Combined Uo / 合併 Uo")}
              value={c.uo.toFixed(2)}
              sub={`Emin ${c.emin.toFixed(0)} · Emax ${c.emax.toFixed(0)} lx`}
            />
          </>
        )}
        {(results?.ugrObservers ?? [])
          .filter((o) => o.kind === "user")
          .map((o) => (
            <Metric
              key={o.id ?? `${o.x},${o.y},${o.z}`}
              label={o.name ?? tx("UGR observer / UGR 觀測點")}
              value={o.ugr.toFixed(1)}
              sub={`${o.z.toFixed(2)} m`}
              assist
            />
          ))}
        {(wallResults ?? []).map((w) => (
          <Metric
            key={w.id}
            label={`${tx("Wall / 牆面")} · ${w.name}`}
            value={`${w.summary.eave.toFixed(0)} lx`}
            sub={`Emin ${w.summary.emin.toFixed(0)} · Emax ${w.summary.emax.toFixed(0)} · Uo ${w.summary.uo.toFixed(2)}`}
          />
        ))}
        {ceilingResult && (
          <Metric
            key={ceilingResult.id}
            label={tx("Ceiling / 天花")}
            value={`${ceilingResult.summary.eave.toFixed(0)} lx`}
            sub={`Emin ${ceilingResult.summary.emin.toFixed(0)} · Emax ${ceilingResult.summary.emax.toFixed(0)} · Uo ${ceilingResult.summary.uo.toFixed(2)}`}
          />
        )}
        {(taskAreaResults ?? []).map((t) => {
          const selected = selectedTaskAreaId != null && t.taskAreaId === selectedTaskAreaId;
          const a = t.assistCheck;
          const assist = a?.applied
            ? a.pass
              ? ` · assist Em/Uo pass / 輔助 Em／Uo 通過`
              : ` · assist Em/Uo fail / 輔助 Em／Uo 未達`
            : "";
          const assistSub = a?.applied
            ? ` · Maint. ${a.maintainedEave.toFixed(0)} lx · target Em ${a.targetEm.toFixed(0)} · Uo ${a.maintainedUo.toFixed(2)}/${a.targetUo.toFixed(2)} · design assist, not certified / 設計輔助，非認證`
            : "";
          return (
            <Metric
              key={t.id}
              label={`${selected ? "★ " : ""}${tx("Task area / 作業區")} · ${t.name}`}
              value={`${t.summary.eave.toFixed(0)} lx`}
              sub={`Emin ${t.summary.emin.toFixed(0)} · Emax ${t.summary.emax.toFixed(0)} · Uo ${t.summary.uo.toFixed(2)}${assist}${assistSub}`}
            />
          );
        })}
                {(outdoorAreaResults ?? []).map((a) => {
          const selected =
            selectedOutdoorAreaId != null && a.outdoorAreaId === selectedOutdoorAreaId;
          const mf = a.maintenanceFactor ?? 0.8;
          return (
            <Metric
              key={a.id}
              label={`${selected ? "★ " : ""}${tx("Outdoor area / 室外區域")} · ${a.name}`}
              value={`${a.summary.eave.toFixed(0)} lx`}
              sub={`Emin ${a.summary.emin.toFixed(0)} · Emax ${a.summary.emax.toFixed(0)} · Uo ${a.summary.uo.toFixed(2)} · Maint. ${(a.summary.eave * mf).toFixed(0)} lx`}
            />
          );
        })}
        {(roadResults ?? []).map((a) => {
          const selected =
            selectedRoadId != null && a.roadId === selectedRoadId;
          const mf = a.maintenanceFactor ?? 0.8;
          const L = a.luminanceEstimate;
          const Lsub = L
            ? ` · Lavg (est.) ${L.lavg.toFixed(2)} cd/m² · q0 ${L.q0.toFixed(3)} · not EN 13201 certified / 非 EN 13201 認證`
            : "";
          const lanes = a.laneSummaries?.length
            ? " · " +
              a.laneSummaries
                .map((lane) => `L${lane.laneIndex} ${lane.eave.toFixed(0)} lx`)
                .join(" · ")
            : a.laneCount && a.laneCount > 1
              ? ` · ${a.laneCount} lanes / ${a.laneCount} 線`
              : "";
          return (
            <Metric
              key={a.id}
              label={`${selected ? "★ " : ""}${tx("Road / 道路")} · ${a.name}`}
              value={`${a.summary.eave.toFixed(0)} lx`}
              sub={`Emin ${a.summary.emin.toFixed(0)} · Emax ${a.summary.emax.toFixed(0)} · Uo ${a.summary.uo.toFixed(2)} · Maint. ${(a.summary.eave * mf).toFixed(0)} lx${lanes}${Lsub}`}
            />
          );
        })}
        {(escapeRouteResults ?? []).map((a) => {
          const selected =
            selectedEscapeRouteId != null && a.escapeRouteId === selectedEscapeRouteId;
          const assist =
            a.assistCheck.applied && a.assistCheck.pass != null
              ? a.assistCheck.pass
                ? " · assist pass / 輔助通過"
                : " · assist fail / 輔助未達"
              : a.assistCheck.applied
                ? ""
                : " · assist N/A (>2 m) / 輔助不適用（>2 m）";
          return (
            <Metric
              key={a.id}
              label={`${selected ? "★ " : ""}${tx("Escape route / 逃生路線")} · ${a.name}`}
              value={`Emin ${a.summary.emin.toFixed(2)} lx`}
              sub={`Emax ${a.summary.emax.toFixed(2)} · Emin/Emax ${a.summary.eminOverEmax.toFixed(2)}${assist}`}
            />
          );
        })}
        {(antiPanicAreaResults ?? []).map((a) => {
          const selected =
            selectedAntiPanicAreaId != null && a.antiPanicAreaId === selectedAntiPanicAreaId;
          const assist = a.assistCheck.pass
            ? " · assist 0.5 lx pass / 輔助 0.5 lx 通過"
            : " · assist 0.5 lx fail / 輔助 0.5 lx 未達";
          return (
            <Metric
              key={a.id}
              label={`${selected ? "★ " : ""}${tx("Anti-panic area / 防恐慌區域")} · ${a.name}`}
              value={`Emin ${a.summary.emin.toFixed(2)} lx`}
              sub={`Eave ${a.summary.eave.toFixed(2)} · Emax ${a.summary.emax.toFixed(2)} · Uo ${a.summary.uo.toFixed(2)}${assist}`}
            />
          );
        })}
        {(sportsAreaResults ?? []).map((a) => {
          const selected =
            selectedSportsAreaId != null && a.sportsAreaId === selectedSportsAreaId;
          const assist = a.assistPass
            ? ` · assist ${a.targetEmLx.toFixed(0)} lx pass / 輔助通過`
            : ` · assist ${a.targetEmLx.toFixed(0)} lx fail / 輔助未達`;
          return (
            <Metric
              key={a.id}
              label={`${selected ? "★ " : ""}${tx("Sports area / 運動場區")} · ${a.name}`}
              value={`Ēm ${a.summary.eave.toFixed(0)} lx`}
              sub={`Emin ${a.summary.emin.toFixed(0)} · Emax ${a.summary.emax.toFixed(0)} · Uo ${a.summary.uo.toFixed(2)}${assist} · design assist, not certified / 設計輔助，非認證`}
            />
          );
        })}
        {(obtrusiveObserverResults ?? []).map((a) => {
          const selected =
            selectedObtrusiveObserverId != null && a.observerId === selectedObtrusiveObserverId;
          const assist = a.assistCheck.pass
            ? " · assist 25 lx pass / 輔助 25 lx 通過"
            : " · assist 25 lx fail / 輔助 25 lx 未達";
          return (
            <Metric
              key={a.id}
              label={`${selected ? "★ " : ""}${tx("Obtrusive observer / 溢光觀測點")} · ${a.name}`}
              value={`Ev ${a.ev.toFixed(1)} lx`}
              sub={`${a.heightM.toFixed(2)} m · facing ${a.facingDeg.toFixed(0)}°${assist}`}
            />
          );
        })}
{(calcSurfaceResults ?? []).map((s) => {
          const selected =
            selectedCalcSurfaceId != null && s.calcSurfaceId === selectedCalcSurfaceId;
          const a = s.assistCheck;
          const assist = a?.applied
            ? a.pass
              ? ` · assist Em/Uo pass / 輔助 Em／Uo 通過`
              : ` · assist Em/Uo fail / 輔助 Em／Uo 未達`
            : "";
          const assistSub = a?.applied
            ? ` · Maint. ${a.maintainedEave.toFixed(0)} lx · target Em ${a.targetEm.toFixed(0)} · Uo ${a.maintainedUo.toFixed(2)}/${a.targetUo.toFixed(2)} · design assist, not certified / 設計輔助，非認證`
            : "";
          return (
            <Metric
              key={s.id}
              label={`${selected ? "★ " : ""}${tx("Calculation surface / 計算面")} · ${s.name}`}
              value={`${s.summary.eave.toFixed(0)} lx`}
              sub={`${s.heightM.toFixed(2)} m · Emin ${s.summary.emin.toFixed(0)} · Emax ${s.summary.emax.toFixed(0)} · Uo ${s.summary.uo.toFixed(2)}${assist}${assistSub}`}
            />
          );
        })}
        {(verticalCalcSurfaceResults ?? []).map((s) => {
          const selected =
            selectedVerticalCalcSurfaceId != null &&
            s.verticalCalcSurfaceId === selectedVerticalCalcSurfaceId;
          return (
            <Metric
              key={s.id}
              label={`${selected ? "★ " : ""}${tx("Vertical calculation surface / 垂直計算面")} · ${s.name}`}
              value={`${s.summary.eave.toFixed(0)} lx`}
              sub={`${s.bottomM.toFixed(2)}–${s.topM.toFixed(2)} m · Emin ${s.summary.emin.toFixed(0)} · Emax ${s.summary.emax.toFixed(0)} · Uo ${s.summary.uo.toFixed(2)}`}
            />
          );
        })}
        {(tiltedCalcSurfaceResults ?? []).map((s) => {
          const selected =
            selectedTiltedCalcSurfaceId != null &&
            s.tiltedCalcSurfaceId === selectedTiltedCalcSurfaceId;
          return (
            <Metric
              key={s.id}
              label={`${selected ? "★ " : ""}${tx("Tilted calculation surface / 傾斜計算面")} · ${s.name}`}
              value={`${s.summary.eave.toFixed(0)} lx`}
              sub={`${s.heightM.toFixed(2)} m · ${s.tiltDeg.toFixed(0)}° · Emin ${s.summary.emin.toFixed(0)} · Emax ${s.summary.emax.toFixed(0)} · Uo ${s.summary.uo.toFixed(2)}`}
            />
          );
        })}
      </div>
    </div>
  );
}

function Metric({
  label,
  value,
  sub,
  assist,
}: {
  label: string;
  value: string;
  sub?: string;
  assist?: boolean;
}) {
  const { tx } = useLocalizedText();
  return (
    <div className="cad-metric">
      <div className="cad-metric__label">
        {label}
        {assist && <span className="cad-metric__assist">{tx("assist / 輔助")}</span>}
      </div>
      <div className="cad-metric__value">{value}</div>
      {sub && <div className="cad-metric__sub">{sub}</div>}
    </div>
  );
}
