"use client";

import { OfficialOverlay } from "@/components/OfficialOverlay";
import { useEffect, useMemo, useState } from "react";
import { useAppLang, useLocalizedText } from "@/components/AppLangProvider";
import {
  OFFICIAL_FULL_PDF_SECTION_IDS,
  defaultOfficialFullPdfSelection,
  isFullOfficialPdfSelection,
  type OfficialFullPdfSectionId,
  type OfficialFullPdfSelection,
} from "@luxsim/project-io";
import { reportChrome, type ReportLang } from "@luxsim/project-io";
import type { ProjectSceneV2 } from "@luxsim/project-io";

type Props = {
  open: boolean;
  scene: ProjectSceneV2;
  onCancel: () => void;
  onExport: (selection: OfficialFullPdfSelection) => void;
};

const SECTION_LABEL: Record<OfficialFullPdfSectionId, OfficialFullPdfSectionId> = {
  cover: "cover",
  projectSummary: "projectSummary",
  luminaireList: "luminaireList",
  roomList: "roomList",
  calculationObjects: "calculationObjects",
  lightingPlan: "lightingPlan",
  threeDViews: "threeDViews",
  threeDIsolines: "threeDIsolines",
  perRoomSummary: "perRoomSummary",
  productSheets: "productSheets",
  luminaireSchedule: "luminaireSchedule",
};

export function OfficialFullPdfExportDialog({ open, scene, onCancel, onExport }: Props) {
  const { lang } = useAppLang();
  const { tx } = useLocalizedText();
  const reportLang: ReportLang = lang === "zh" ? "zh" : "en";
  const allRoomIds = useMemo(() => scene.rooms.map((room) => room.id), [scene.rooms]);
  const showRooms = scene.rooms.length > 1;
  const [sections, setSections] = useState<OfficialFullPdfSectionId[]>(() => defaultOfficialFullPdfSelection().sections);
  const [roomIds, setRoomIds] = useState<string[] | null>(null);

  useEffect(() => {
    if (!open) return;
    const def = defaultOfficialFullPdfSelection();
    setSections(def.sections);
    setRoomIds(null);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel]);

  if (!open) return null;

  const selection: OfficialFullPdfSelection = {
    sections,
    roomIds: showRooms ? roomIds ?? allRoomIds : null,
  };
  const isFull = isFullOfficialPdfSelection(
    { sections, roomIds: showRooms ? roomIds : null },
    allRoomIds
  );
  const canExport = sections.length > 0 && (!showRooms || (selection.roomIds?.length ?? 0) > 0);

  const toggleSection = (id: OfficialFullPdfSectionId) => {
    setSections((prev) => (prev.includes(id) ? prev.filter((s) => s !== id) : [...OFFICIAL_FULL_PDF_SECTION_IDS.filter((s) => prev.includes(s) || s === id)]));
  };

  const setFull = (on: boolean) => {
    if (on) {
      setSections([...OFFICIAL_FULL_PDF_SECTION_IDS]);
      setRoomIds(null);
      return;
    }
    setSections([]);
    if (showRooms) setRoomIds([]);
  };

  const toggleRoom = (id: string) => {
    setRoomIds((prev) => {
      const current = prev ?? allRoomIds;
      return current.includes(id) ? current.filter((r) => r !== id) : [...current, id];
    });
  };

  const toggleStorey = (storeyId: string, selected: boolean) => {
    const ids = scene.rooms.filter((room) => room.storeyId === storeyId).map((room) => room.id);
    setRoomIds((prev) => {
      const current = new Set(prev ?? allRoomIds);
      for (const id of ids) {
        if (selected) current.add(id);
        else current.delete(id);
      }
      return [...current];
    });
  };

  return (
    <OfficialOverlay>
    <div className="official-pdf-export-backdrop" role="presentation" onClick={onCancel}>
      <div
        className="official-pdf-export-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="official-pdf-export-title"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="official-pdf-export-title" className="display">
          {tx("Full PDF report / 完整 PDF 報告")}
        </h2>
        <p>
          {tx(
            "Choose the sections to include. The default is the full report. Unselected parts are not generated, so a smaller report is faster. / 選擇要匯出的章節。預設是完整報告。未選的部分不會產生，因此較小的報告會更快完成。"
          )}
        </p>
        <label className="official-pdf-export-option official-pdf-export-option--full">
          <input
            type="checkbox"
            checked={isFull}
            onChange={(event) => setFull(event.target.checked)}
          />
          <span>{tx("Full report / 完整報告")}</span>
        </label>
        <fieldset className="official-pdf-export-set">
          <legend>{tx("Sections / 章節")}</legend>
          {OFFICIAL_FULL_PDF_SECTION_IDS.map((id) => (
            <label key={id} className="official-pdf-export-option">
              <input
                type="checkbox"
                checked={sections.includes(id)}
                onChange={() => toggleSection(id)}
              />
              <span>{reportChrome(reportLang, SECTION_LABEL[id])}</span>
            </label>
          ))}
        </fieldset>
        {showRooms && (
          <fieldset className="official-pdf-export-set">
            <legend>{tx("Rooms / 房間")}</legend>
            {scene.storeys.map((storey) => {
              const rooms = scene.rooms.filter((room) => room.storeyId === storey.id);
              if (!rooms.length) return null;
              const selected = rooms.filter((room) => (roomIds ?? allRoomIds).includes(room.id));
              const allOn = selected.length === rooms.length;
              return (
                <div key={storey.id} className="official-pdf-export-storey">
                  <label className="official-pdf-export-option official-pdf-export-option--storey">
                    <input
                      type="checkbox"
                      checked={allOn}
                      onChange={(event) => toggleStorey(storey.id, event.target.checked)}
                    />
                    <span>{storey.name}</span>
                  </label>
                  {rooms.map((room) => (
                    <label key={room.id} className="official-pdf-export-option official-pdf-export-option--room">
                      <input
                        type="checkbox"
                        checked={(roomIds ?? allRoomIds).includes(room.id)}
                        onChange={() => toggleRoom(room.id)}
                      />
                      <span>{room.name}</span>
                    </label>
                  ))}
                </div>
              );
            })}
          </fieldset>
        )}
        <div className="official-pdf-export-actions">
          <button type="button" className="btn btn-secondary" onClick={onCancel}>
            {tx("Cancel / 取消")}
          </button>
          <button
            type="button"
            className="btn btn-accent"
            disabled={!canExport}
            onClick={() => onExport({ sections, roomIds: showRooms ? roomIds : null })}
          >
            {tx("Export / 匯出")}
          </button>
        </div>
      </div>
    </div>
    </OfficialOverlay>
  );
}
