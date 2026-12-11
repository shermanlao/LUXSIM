import type { ProjectSceneV2 } from "./types";

/**
 * Official Full PDF chapters the app already generates.
 * Do not add ids for content the report does not have.
 */
export const OFFICIAL_FULL_PDF_SECTION_IDS = [
  "cover",
  "projectSummary",
  "luminaireList",
  "roomList",
  "calculationObjects",
  "lightingPlan",
  "threeDViews",
  "threeDIsolines",
  "perRoomSummary",
  "productSheets",
  "luminaireSchedule",
] as const;

export type OfficialFullPdfSectionId = (typeof OFFICIAL_FULL_PDF_SECTION_IDS)[number];

export type OfficialFullPdfSelection = {
  sections: OfficialFullPdfSectionId[];
  /** Null means every room in the project (today's full report). */
  roomIds: string[] | null;
};

export function defaultOfficialFullPdfSections(): OfficialFullPdfSectionId[] {
  return [...OFFICIAL_FULL_PDF_SECTION_IDS];
}

export function defaultOfficialFullPdfSelection(): OfficialFullPdfSelection {
  return { sections: defaultOfficialFullPdfSections(), roomIds: null };
}

export function officialFullPdfIncludes(
  sections: OfficialFullPdfSectionId[] | undefined,
  id: OfficialFullPdfSectionId
): boolean {
  if (sections == null) return true;
  return sections.includes(id);
}

export function isFullOfficialPdfSelection(
  selection: OfficialFullPdfSelection,
  allRoomIds: string[]
): boolean {
  const sectionSet = new Set(selection.sections);
  if (OFFICIAL_FULL_PDF_SECTION_IDS.some((id) => !sectionSet.has(id))) return false;
  if (selection.roomIds == null) return true;
  if (selection.roomIds.length !== allRoomIds.length) return false;
  const selected = new Set(selection.roomIds);
  return allRoomIds.every((id) => selected.has(id));
}

/**
 * Restrict a scene to the chosen rooms so lighting plan, totals, 3D, and
 * per-room chapters all omit the same rooms. Null or a complete id list
 * returns the original scene.
 */
export function filterSceneForOfficialReport(
  scene: ProjectSceneV2,
  roomIds: string[] | null
): ProjectSceneV2 {
  if (roomIds == null) return scene;
  const allowed = new Set(roomIds);
  if (allowed.size === scene.rooms.length && scene.rooms.every((room) => allowed.has(room.id))) {
    return scene;
  }
  const rooms = scene.rooms.filter((room) => allowed.has(room.id));
  const storeyIds = new Set(rooms.map((room) => room.storeyId));
  const storeys = scene.storeys.filter((storey) => storeyIds.has(storey.id));
  const instances = scene.instances.filter((inst) => inst.roomId != null && allowed.has(inst.roomId));
  const used = new Set(instances.map((inst) => inst.luminaireId));
  const fixtureLibraryIds = scene.fixtureLibraryIds.filter((id) => used.has(id));
  const activeRoomId = rooms.some((room) => room.id === scene.ui.activeRoomId)
    ? scene.ui.activeRoomId
    : rooms[0]?.id ?? null;
  const activeStoreyId = storeys.some((storey) => storey.id === scene.ui.activeStoreyId)
    ? scene.ui.activeStoreyId
    : rooms[0]?.storeyId ?? storeys[0]?.id ?? scene.ui.activeStoreyId;
  return {
    ...scene,
    storeys,
    rooms,
    instances,
    fixtureLibraryIds,
    ui: { ...scene.ui, activeRoomId, activeStoreyId },
  };
}

export function officialFullPdfNeedsPhotometry(sections: OfficialFullPdfSectionId[] | undefined): boolean {
  const need: OfficialFullPdfSectionId[] = [
    "luminaireList",
    "roomList",
    "calculationObjects",
    "lightingPlan",
    "perRoomSummary",
    "productSheets",
    "luminaireSchedule",
    "projectSummary",
  ];
  return need.some((id) => officialFullPdfIncludes(sections, id));
}

export function officialFullPdfNeedsFalseColorSnapshots(
  sections: OfficialFullPdfSectionId[] | undefined
): boolean {
  return officialFullPdfIncludes(sections, "perRoomSummary");
}

export function officialFullPdfNeedsIsoluxSnapshots(
  sections: OfficialFullPdfSectionId[] | undefined
): boolean {
  return officialFullPdfIncludes(sections, "perRoomSummary");
}

export function officialFullPdfNeedsProject3dViews(
  sections: OfficialFullPdfSectionId[] | undefined
): boolean {
  return officialFullPdfIncludes(sections, "threeDViews");
}

export function officialFullPdfNeedsProject3dIsolines(
  sections: OfficialFullPdfSectionId[] | undefined
): boolean {
  return officialFullPdfIncludes(sections, "threeDIsolines");
}

export function officialFullPdfNeedsRoom3dViews(
  sections: OfficialFullPdfSectionId[] | undefined
): boolean {
  return officialFullPdfIncludes(sections, "threeDViews") && officialFullPdfIncludes(sections, "perRoomSummary");
}

export function officialFullPdfNeedsRoom3dIsolines(
  sections: OfficialFullPdfSectionId[] | undefined
): boolean {
  return officialFullPdfIncludes(sections, "threeDIsolines") && officialFullPdfIncludes(sections, "perRoomSummary");
}

export function officialFullPdfNeedsAny3d(sections: OfficialFullPdfSectionId[] | undefined): boolean {
  return (
    officialFullPdfNeedsProject3dViews(sections) ||
    officialFullPdfNeedsProject3dIsolines(sections) ||
    officialFullPdfNeedsRoom3dViews(sections) ||
    officialFullPdfNeedsRoom3dIsolines(sections)
  );
}

export function officialFullPdfNeedsCoverShare(sections: OfficialFullPdfSectionId[] | undefined): boolean {
  return officialFullPdfIncludes(sections, "cover");
}
