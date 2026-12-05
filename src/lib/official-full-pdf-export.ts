import {
  buildFullReportPdfAsync,
  filterSceneForOfficialReport,
  officialFullPdfNeedsAny3d,
  officialFullPdfNeedsCoverShare,
  officialFullPdfNeedsFalseColorSnapshots,
  officialFullPdfNeedsIsoluxSnapshots,
  officialFullPdfNeedsPhotometry,
  officialFullPdfNeedsProject3dIsolines,
  officialFullPdfNeedsProject3dViews,
  officialFullPdfNeedsRoom3dIsolines,
  officialFullPdfNeedsRoom3dViews,
  collectOfficialIsoluxSnapshotsAsync,
  fitOverviewCamera,
  gridToFalseColorJpegDataUrlAsync,
  type OfficialFullPdfSelection,
  type ProjectSceneV2,
  type ResultsV2,
  type FalseColorScale,
} from "@luxsim/project-io";
import type { PhotometricData } from "@luxsim/photometry";
import { captureOfficialReport3dViewsAsync } from "@/lib/official-pdf-3d-capture";
import { renderAllReport3dViewsAsync } from "@/lib/render-scene-3d";
import { officialSaveBlob, OFFICIAL_SAVE_TYPES, type OfficialSaveDestination } from "@/lib/official-save-file";
import { officialPublicHref } from "@/lib/official-export-public-url";
import type { OfficialWaitProgressReporter } from "@/lib/official-wait-dialog";
import { officialWaitYield } from "@/lib/official-wait-dialog";

export type OfficialFullPdfExportInput = {
  projectName: string;
  projectId: string;
  scene: ProjectSceneV2;
  results: ResultsV2;
  library: Array<{ id: string; watts: number | null }>;
  selection: OfficialFullPdfSelection;
  scale: FalseColorScale;
  lang: "en" | "zh";
  readOnly: boolean;
  webglCaptureAvailable: () => boolean;
  ensurePhotometry: (id: string) => Promise<PhotometricData | null | undefined>;
  reportProgress?: OfficialWaitProgressReporter;
  yieldTo?: () => Promise<void>;
  setStatus?: (status: string) => void;
  /** Chosen on Export click before the long async build, when possible. */
  saveDestination?: OfficialSaveDestination;
};

type ProgressClock = {
  stage: (en: string, zh: string) => Promise<void>;
  complete: (weight?: number) => Promise<void>;
};

function createClock(
  totalWeight: number,
  report: OfficialWaitProgressReporter | undefined,
  yieldTo: () => Promise<void>
): ProgressClock {
  let done = 0;
  let stageEn = "";
  let stageZh = "";
  const emit = async () => {
    const percent = totalWeight <= 0 ? 100 : Math.min(100, Math.floor((100 * done) / totalWeight));
    report?.({ percent, stageEn, stageZh });
    await yieldTo();
  };
  return {
    async stage(en, zh) {
      stageEn = en;
      stageZh = zh;
      await emit();
    },
    async complete(weight = 1) {
      done += weight;
      await emit();
    },
  };
}

export function officialFullPdfWorkWeight(opts: {
  selection: OfficialFullPdfSelection;
  roomCount: number;
  luminaireCount: number;
  capture3d: boolean;
}): { total: number; photometry: number; falseColor: number; isolux: number; still: number; chapter: number; finish: number } {
  const sections = opts.selection.sections;
  const rooms = Math.max(0, opts.roomCount);
  const photometry = officialFullPdfNeedsPhotometry(sections) ? Math.max(1, opts.luminaireCount) : 0;
  const falseColor = officialFullPdfNeedsFalseColorSnapshots(sections) ? rooms * 3 : 0;
  const isolux = officialFullPdfNeedsIsoluxSnapshots(sections) ? rooms * 2 : 0;
  let still = 0;
  if (opts.capture3d && officialFullPdfNeedsAny3d(sections)) {
    if (officialFullPdfNeedsProject3dViews(sections)) still += 2;
    if (officialFullPdfNeedsProject3dIsolines(sections)) still += 1;
    if (officialFullPdfNeedsRoom3dViews(sections)) still += rooms * 2;
    if (officialFullPdfNeedsRoom3dIsolines(sections)) still += rooms * 1;
  }
  const site = officialFullPdfNeedsCoverShare(sections) ? 1 : 0;
  const fonts = 1;
  let chapter = 1; // contents
  if (sections.includes("cover")) chapter += 1;
  if (sections.includes("projectSummary")) chapter += 1;
  if (sections.includes("luminaireList")) chapter += 1;
  if (sections.includes("roomList")) chapter += 1;
  if (sections.includes("calculationObjects")) chapter += 1;
  if (sections.includes("lightingPlan")) chapter += 1;
  if (sections.includes("threeDViews")) chapter += 1;
  if (sections.includes("threeDIsolines")) chapter += 1;
  if (sections.includes("perRoomSummary")) chapter += Math.max(1, rooms);
  if (sections.includes("productSheets")) chapter += 1;
  if (sections.includes("luminaireSchedule")) chapter += 1;
  const finish = 1;
  return {
    photometry,
    falseColor,
    isolux,
    still,
    chapter,
    finish,
    total: photometry + falseColor + isolux + still + site + fonts + chapter + finish,
  };
}

export async function runOfficialFullPdfExport(input: OfficialFullPdfExportInput): Promise<void> {
  const yieldTo = input.yieldTo ?? officialWaitYield;
  const reportScene = filterSceneForOfficialReport(input.scene, input.selection.roomIds);
  const sections = input.selection.sections;
  const rooms = reportScene.rooms;
  const luminaireIds = officialFullPdfNeedsPhotometry(sections)
    ? (reportScene.fixtureLibraryIds.length
        ? reportScene.fixtureLibraryIds
        : [...new Set(reportScene.instances.map((inst) => inst.luminaireId))])
    : [];
  const weights = officialFullPdfWorkWeight({
    selection: { sections, roomIds: input.selection.roomIds },
    roomCount: rooms.length,
    luminaireCount: luminaireIds.length,
    capture3d: input.webglCaptureAvailable(),
  });
  const clock = createClock(weights.total, input.reportProgress, yieldTo);

  const photometry: Record<string, PhotometricData> = {};
  if (luminaireIds.length) {
    await clock.stage("Loading photometry…", "正在載入光度資料…");
    const loaded = await Promise.all(
      luminaireIds.map(async (id) => {
        const data = await input.ensurePhotometry(id);
        return [id, data] as const;
      })
    );
    for (const [id, data] of loaded) {
      if (data) photometry[id] = data;
    }
    await clock.complete(weights.photometry);
  }

  const wattsById: Record<string, number | null | undefined> = {};
  for (const row of input.library) wattsById[row.id] = row.watts;

  const falseColorSnapshots: Record<string, string> = {};
  if (officialFullPdfNeedsFalseColorSnapshots(sections)) {
    const perRoom = rooms.length > 0 ? weights.falseColor / rooms.length : 0;
    for (const room of rooms) {
      await clock.stage(
        `Preparing the false-colour plan for ${room.name}…`,
        `正在準備「${room.name}」的偽彩圖…`
      );
      const res = input.results.byRoomId[room.id];
      if (res) {
        const snap = await gridToFalseColorJpegDataUrlAsync(room, res, {
          yieldTo,
          colorScale: input.scale,
        });
        if (snap) falseColorSnapshots[room.id] = snap;
      }
      await clock.complete(perRoom);
      await yieldTo();
    }
  }

  const isoluxSnapshots: Record<string, string> = {};
  if (officialFullPdfNeedsIsoluxSnapshots(sections)) {
    const perRoom = rooms.length > 0 ? weights.isolux / rooms.length : 0;
    await clock.stage("Preparing isolux diagrams…", "正在準備等照度圖…");
    const collected = await collectOfficialIsoluxSnapshotsAsync(
      reportScene,
      input.results,
      undefined,
      async () => {
        await clock.complete(perRoom);
        await yieldTo();
      }
    );
    Object.assign(isoluxSnapshots, collected);
  }

  let projectPerspectiveGreyscale: string | undefined;
  let projectPerspectiveFalseColor: string | undefined;
  let projectPerspectiveIsolines: string | undefined;
  let persp3dGreyscale: Record<string, string> | undefined;
  let persp3dFalseColor: Record<string, string> | undefined;
  let persp3dIsolines: Record<string, string> | undefined;

  if (officialFullPdfNeedsAny3d(sections)) {
    await clock.stage("Capturing 3D views…", "正在擷取 3D 視圖…");
    let stillsLeft = weights.still;
    const captured3d = await captureOfficialReport3dViewsAsync({
      captureAvailable: input.webglCaptureAvailable,
      render: () =>
        renderAllReport3dViewsAsync(
          {
            scene: reportScene,
            results: input.results,
            photometry,
            overviewCamera: fitOverviewCamera(reportScene),
            falseColorScale: input.scale,
            parts: {
              projectGreyscaleFalseColor: officialFullPdfNeedsProject3dViews(sections),
              projectIsolines: officialFullPdfNeedsProject3dIsolines(sections),
              roomGreyscaleFalseColor: officialFullPdfNeedsRoom3dViews(sections),
              roomIsolines: officialFullPdfNeedsRoom3dIsolines(sections),
              onStill: async () => {
                if (stillsLeft <= 0) return;
                stillsLeft -= 1;
                await clock.complete(1);
              },
            },
          },
          yieldTo
        ),
    });
    if (captured3d.status) input.setStatus?.(captured3d.status);
    projectPerspectiveGreyscale = captured3d.views.projectPerspectiveGreyscale;
    projectPerspectiveFalseColor = captured3d.views.projectPerspectiveFalseColor;
    projectPerspectiveIsolines = captured3d.views.projectPerspectiveIsolines;
    persp3dGreyscale = captured3d.views.persp3dGreyscale;
    persp3dFalseColor = captured3d.views.persp3dFalseColor;
    persp3dIsolines = captured3d.views.persp3dIsolines;
    if (stillsLeft > 0) await clock.complete(stillsLeft);
  }

  let website: string | undefined;
  let shareUrl: string | undefined;
  if (officialFullPdfNeedsCoverShare(sections)) {
    await clock.stage("Loading report details…", "正在載入報告資料…");
    try {
      const siteRes = await fetch("/api/site");
      if (siteRes.ok) {
        const site = (await siteRes.json()) as { reportWebsite?: string };
        const trimmed = site.reportWebsite?.trim();
        if (trimmed) website = officialPublicHref(trimmed) ?? trimmed;
      }
    } catch {
      // Export still succeeds if the public site info cannot be loaded.
    }
    if (!input.readOnly) {
      try {
        const shareRes = await fetch(`/api/projects/${input.projectId}/share`);
        if (shareRes.ok) {
          const share = (await shareRes.json()) as { public?: boolean; url?: string | null };
          if (share.public && share.url) {
            const url = new URL(share.url, window.location.origin);
            shareUrl = officialPublicHref(url.toString()) ?? url.toString();
          }
        }
      } catch {
        // Cover QR is omitted when the share link cannot be loaded.
      }
    }
    await clock.complete(1);
  }

  const doc = await buildFullReportPdfAsync(
    {
      projectName: input.projectName,
      scene: reportScene,
      results: input.results,
      photometry,
      wattsById,
      falseColorSnapshots,
      colorScale: input.scale,
      isoluxSnapshots,
      projectPerspectiveGreyscale,
      projectPerspectiveFalseColor,
      projectPerspectiveIsolines,
      persp3dGreyscale,
      persp3dFalseColor,
      persp3dIsolines,
      luxsimVersion: "0.1.0",
      website,
      shareUrl,
      lang: input.lang,
      sections,
    },
    yieldTo,
    async (update) => {
      await clock.stage(update.stageEn, update.stageZh);
      await clock.complete(1);
    }
  );

  await clock.stage("Saving the PDF…", "正在儲存 PDF…");
  await yieldTo();
  const reportName = `${input.projectName.replace(/[^\w\-]+/g, "_")}-report.pdf`;
  await officialSaveBlob(doc.output("blob"), {
    suggestedName: reportName,
    types: [OFFICIAL_SAVE_TYPES.pdf],
    destination: input.saveDestination,
  });
  await clock.complete(weights.finish);
}
