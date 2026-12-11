"use client";

import { useState } from "react";
import type {
  En12464Check,
  OfficialDaylightDependencyBasis,
  OfficialDaylightSupplyClassDisplay,
  OfficialEnergySettings,
  OfficialLightingEnergyMetrics,
  RoomV2,
  OfficialDaylightDependencyFactorScopeSummary,
} from "@luxsim/project-io";
import type { CalcResults, CombinedIlluminanceResults, DaylightResults } from "@luxsim/solver";
import { useLocalizedText } from "@/components/AppLangProvider";
import {
  formatReviewEm,
  formatReviewUgr,
  formatReviewUo,
  isMobileReviewRowSelected,
  type MobileReviewResultsGroup,
  type MobileReviewScope,
  type MobileReviewSelection,
} from "@/lib/mobile-review-results";
import { EditorResultsStrip, type ConstantIlluminanceStripInfo } from "./EditorResultsStrip";

type Props = {
  groups: MobileReviewResultsGroup[];
  selection: MobileReviewSelection | null;
  results: CalcResults | null;
  daylightResults?: DaylightResults | null;
  combinedResults?: CombinedIlluminanceResults | null;
  en12464Check: En12464Check | null;
  maintenanceFactor: number;
  roomName: string | null;
  scope: MobileReviewScope;
  annualOperatingHours?: number;
  occupancyFactor?: number;
  constantIlluminanceFactor?: number;
  constantIlluminanceInfo?: ConstantIlluminanceStripInfo | null;
  daylightDependencyFactor?: number;
  daylightDependencySource?: "user" | "automatic-daylight" | "user-fallback-no-daylight";
  daylightDependencyBasis?: OfficialDaylightDependencyBasis | null;
  daylightSupplyClassDisplay?: OfficialDaylightSupplyClassDisplay | null;
  energySettings?: OfficialEnergySettings | null;
  occupancyRoom?: RoomV2 | null;
  occupancyScopeRooms?: RoomV2[] | null;
  /** Effective-Fd summary of the shown storey's rooms ("Fd differs by room"). */
  daylightDependencyFactorScope?: OfficialDaylightDependencyFactorScopeSummary | null;
  /** Project energy settings (before room overrides), for room / storey override labels. */
  projectEnergySettings?: OfficialEnergySettings | null;
  energyMetricsOverride?: OfficialLightingEnergyMetrics | null;
  hasAnyResults: boolean;
  emptyHint: string;
  onSelect: (scope: MobileReviewScope, id: string) => void;
};

export function MobileReviewResultsPanel({
  groups,
  selection,
  results,
  daylightResults = null,
  combinedResults = null,
  en12464Check,
  maintenanceFactor,
  roomName,
  scope,
  annualOperatingHours,
  occupancyFactor,
  constantIlluminanceFactor,
  constantIlluminanceInfo,
  daylightDependencyFactor,
  daylightDependencySource,
  daylightDependencyBasis,
  daylightSupplyClassDisplay,
  energySettings,
  occupancyRoom = null,
  occupancyScopeRooms = null,
  daylightDependencyFactorScope = null,
  projectEnergySettings = null,
  energyMetricsOverride = null,
  hasAnyResults,
  emptyHint,
  onSelect,
}: Props) {
  const { tx } = useLocalizedText();
  const [listOpen, setListOpen] = useState(true);
  const hasRows = groups.some((group) => group.rooms.length > 0 || group.storey.id);
  const listLabel = listOpen
    ? tx("Hide room list / 隱藏房間列表")
    : tx("Show room list / 顯示房間列表");

  return (
    <div className="review-results" data-review-results="">
      <div className="review-results__toolbar">
        <p className="review-results__heading">{tx("Calculation results / 計算結果")}</p>
        {hasRows && (
          <button
            type="button"
            className="review-results__toggle"
            aria-expanded={listOpen}
            aria-controls="mobile-review-room-list"
            onClick={() => setListOpen((open) => !open)}
          >
            {listLabel}
          </button>
        )}
      </div>
      <EditorResultsStrip
        results={results}
        daylightResults={daylightResults}
        combinedResults={combinedResults}
        en12464Check={en12464Check}
        maintenanceFactor={maintenanceFactor}
        roomName={roomName}
        scope={scope}
        annualOperatingHours={annualOperatingHours}
        occupancyFactor={occupancyFactor}
        constantIlluminanceFactor={constantIlluminanceFactor}
        constantIlluminanceInfo={constantIlluminanceInfo}
        daylightDependencyFactor={daylightDependencyFactor}
        daylightDependencySource={daylightDependencySource}
        daylightDependencyBasis={daylightDependencyBasis}
        daylightSupplyClassDisplay={daylightSupplyClassDisplay}
        energySettings={energySettings}
        occupancyRoom={occupancyRoom}
        occupancyScopeRooms={occupancyScopeRooms}
        daylightDependencyFactorScope={daylightDependencyFactorScope}
        projectEnergySettings={projectEnergySettings}
        energyMetricsOverride={energyMetricsOverride}
        emptyHint={emptyHint}
      />
      {listOpen && hasRows && (
        <div
          id="mobile-review-room-list"
          className="review-results__list"
          role="listbox"
          aria-label={tx("Rooms and storeys / 房間與樓層")}
        >
          {!hasAnyResults && (
            <p className="review-results__empty">{emptyHint}</p>
          )}
          {groups.map((group) => (
            <div key={group.storey.id} className="review-results__group">
              <ReviewResultOption
                name={group.storey.name}
                scopeLabel={tx("Storey / 樓層")}
                scope="storey"
                selected={isMobileReviewRowSelected(group.storey, selection)}
                hasResults={group.storey.hasResults}
                eave={group.storey.eave}
                uo={group.storey.uo}
                ugr={group.storey.ugr}
                onSelect={() => onSelect("storey", group.storey.id)}
              />
              {group.rooms.map((room) => (
                <ReviewResultOption
                  key={room.id}
                  name={room.name}
                  scopeLabel={tx("Room / 房間")}
                  scope="room"
                  selected={isMobileReviewRowSelected(room, selection)}
                  hasResults={room.hasResults}
                  eave={room.eave}
                  uo={room.uo}
                  ugr={room.ugr}
                  onSelect={() => onSelect("room", room.id)}
                />
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ReviewResultOption({
  name,
  scopeLabel,
  scope,
  selected,
  hasResults,
  eave,
  uo,
  ugr,
  onSelect,
}: {
  name: string;
  scopeLabel: string;
  scope: MobileReviewScope;
  selected: boolean;
  hasResults: boolean;
  eave: number | null;
  uo: number | null;
  ugr: number | null;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      className={`review-results__option review-results__option--${scope}${selected ? " is-selected" : ""}`}
      onClick={onSelect}
    >
      <span className="review-results__option-main">
        <span className="review-results__option-scope">{scopeLabel}</span>
        <span className="review-results__option-name">{name}</span>
      </span>
      <span className="review-results__option-metrics">
        <span>
          <span className="review-results__sym">Ēm</span> {hasResults ? formatReviewEm(eave) : "—"}
        </span>
        <span>
          <span className="review-results__sym">Uo</span> {hasResults ? formatReviewUo(uo) : "—"}
        </span>
        <span>
          <span className="review-results__sym">UGR</span> {hasResults ? formatReviewUgr(ugr) : "—"}
        </span>
      </span>
    </button>
  );
}
