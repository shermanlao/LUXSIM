import { normalizeScene, normalizeResults, type ProjectSceneV2, type ResultsV2 } from "@luxsim/project-io";
import { prisma } from "@/lib/prisma";
import {
  officialCompareVersionPayloads,
  officialVersionComparePayload,
  officialVersionContentChanged,
  officialVersionListItemFrom,
  officialVersionPersistableScene,
  officialVersionResultsJson,
  officialVersionSceneJson,
  normalizeOfficialVersionLabel,
  parseOfficialVersionSnapshot,
  type OfficialVersionComparison,
  type OfficialVersionListItem,
  type OfficialVersionSnapshot,
} from "@/lib/official-project-version";

const SAVED_BY_SELECT = { id: true, name: true, email: true } as const;

/**
 * After a successful official project PATCH that changed persistable content,
 * keep one durable history row. Live sync / presence must not call this.
 */
export async function officialKeepProjectVersionAfterSave(args: {
  projectId: string;
  savedById: string;
  name: string;
  scene: ProjectSceneV2;
  results: ResultsV2;
}): Promise<{ kept: boolean; versionNumber?: number; id?: string }> {
  const sceneJson = officialVersionSceneJson(args.scene);
  const resultsJson = officialVersionResultsJson(args.results);

  const previous = await prisma.projectVersion.findFirst({
    where: { projectId: args.projectId },
    orderBy: { versionNumber: "desc" },
    select: { name: true, sceneJson: true, resultsJson: true, versionNumber: true },
  });

  if (
    !officialVersionContentChanged({
      nextName: args.name,
      nextSceneJson: sceneJson,
      nextResultsJson: resultsJson,
      previous,
    })
  ) {
    return { kept: false };
  }

  const versionNumber = (previous?.versionNumber ?? 0) + 1;
  const created = await prisma.projectVersion.create({
    data: {
      projectId: args.projectId,
      versionNumber,
      name: args.name,
      sceneJson,
      resultsJson,
      savedById: args.savedById,
    },
    select: { id: true, versionNumber: true },
  });
  return { kept: true, versionNumber: created.versionNumber, id: created.id };
}

export async function officialListProjectVersions(
  projectId: string
): Promise<OfficialVersionListItem[]> {
  const rows = await prisma.projectVersion.findMany({
    where: { projectId },
    orderBy: { versionNumber: "desc" },
    include: { savedBy: { select: SAVED_BY_SELECT } },
  });
  return rows.map((row) => officialVersionListItemFrom(row));
}

export async function officialGetProjectVersion(
  projectId: string,
  versionId: string
): Promise<OfficialVersionSnapshot | null> {
  const row = await prisma.projectVersion.findFirst({
    where: { id: versionId, projectId },
    include: { savedBy: { select: SAVED_BY_SELECT } },
  });
  if (!row) return null;
  return parseOfficialVersionSnapshot(row);
}

export async function officialUpdateProjectVersionLabel(args: {
  projectId: string;
  versionId: string;
  label: unknown;
}): Promise<OfficialVersionListItem | null> {
  const existing = await prisma.projectVersion.findFirst({
    where: { id: args.versionId, projectId: args.projectId },
    select: { id: true },
  });
  if (!existing) return null;
  const label = normalizeOfficialVersionLabel(args.label);
  const row = await prisma.projectVersion.update({
    where: { id: existing.id },
    data: { label },
    include: { savedBy: { select: SAVED_BY_SELECT } },
  });
  return officialVersionListItemFrom(row);
}

/** Build the post-save scene/results used for the history row from the project row. */
export function officialVersionInputsFromProjectRow(project: {
  name: string;
  sceneJson: string;
  resultsJson: string | null;
}): { name: string; scene: ProjectSceneV2; results: ResultsV2 } {
  const scene = officialVersionPersistableScene(normalizeScene(JSON.parse(project.sceneJson)));
  const results = normalizeResults(
    project.resultsJson ? JSON.parse(project.resultsJson) : null,
    scene
  );
  return { name: project.name, scene, results };
}

export async function officialCompareProjectVersions(args: {
  projectId: string;
  leftVersionId: string;
  rightVersionId: string;
}): Promise<
  | {
      ok: true;
      left: OfficialVersionListItem;
      right: OfficialVersionListItem;
      comparison: OfficialVersionComparison;
    }
  | { ok: false; reason: "missing" | "same" }
> {
  if (args.leftVersionId === args.rightVersionId) return { ok: false, reason: "same" };
  const [leftRow, rightRow] = await Promise.all([
    prisma.projectVersion.findFirst({
      where: { id: args.leftVersionId, projectId: args.projectId },
      include: { savedBy: { select: SAVED_BY_SELECT } },
    }),
    prisma.projectVersion.findFirst({
      where: { id: args.rightVersionId, projectId: args.projectId },
      include: { savedBy: { select: SAVED_BY_SELECT } },
    }),
  ]);
  if (!leftRow || !rightRow) return { ok: false, reason: "missing" };
  const leftSnap = parseOfficialVersionSnapshot(leftRow);
  const rightSnap = parseOfficialVersionSnapshot(rightRow);
  return {
    ok: true,
    left: officialVersionListItemFrom(leftRow),
    right: officialVersionListItemFrom(rightRow),
    comparison: officialCompareVersionPayloads(
      officialVersionComparePayload(leftSnap),
      officialVersionComparePayload(rightSnap)
    ),
  };
}
