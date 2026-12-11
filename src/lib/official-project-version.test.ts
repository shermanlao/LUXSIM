import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import { defaultSceneV2, type ProjectSceneV2, type ResultsV2 } from "@luxsim/project-io";
import {
  officialApplyVersionSceneToEditor,
  officialCompareVersionPayloads,
  officialFormatVersionCompareDeltaLux,
  officialFormatVersionCompareLux,
  officialFormatVersionSavedAt,
  officialVersionComparePayload,
  officialVersionContentChanged,
  officialVersionHistoryAllowedInEditor,
  officialVersionListItemFrom,
  officialVersionPersistableScene,
  officialVersionResultsJson,
  officialVersionSavedByFrom,
  officialVersionSceneJson,
  normalizeOfficialVersionLabel,
  OFFICIAL_VERSION_TIME_ZONE,
  parseOfficialVersionSnapshot,
} from "./official-project-version";

const root = process.cwd();
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");

function sampleScene(): ProjectSceneV2 {
  const scene = defaultSceneV2();
  const storeyId = scene.storeys[0]!.id;
  return {
    ...scene,
    underlays: [
      {
        id: "u1",
        storeyId,
        assetId: "a1",
        kind: "dxf",
        opacity: 1,
        metersPerUnit: 1,
        offsetX: 0,
        offsetY: 0,
        rotationDeg: 0,
        scaleCalibrated: true,
        dxfEntities: [{ type: "line", points: [{ x: 0, y: 0 }, { x: 1, y: 0 }] } as never],
      },
    ],
    rooms: [
      {
        id: "room-1",
        storeyId,
        name: "Office",
        polygon: [
          { x: 0, y: 0 },
          { x: 4, y: 0 },
          { x: 4, y: 3 },
          { x: 0, y: 3 },
        ],
        heightM: 3,
        workplaneHeightM: 0.8,
        reflectance: { ceiling: 0.7, wall: 0.5, floor: 0.2 },
        calc: {
          gridSpacing: 0.5,
          interreflection: true,
          bounces: 3,
          computeUgr: false,
          maintenanceFactor: 0.8,
          en12464TemplateId: "",
        },
      },
    ],
  };
}

describe("official version labels and people", () => {
  it("trims and caps an optional short label", () => {
    expect(normalizeOfficialVersionLabel("  Design freeze  ")).toBe("Design freeze");
    expect(normalizeOfficialVersionLabel("   ")).toBeNull();
    expect(normalizeOfficialVersionLabel(null)).toBeNull();
    expect(normalizeOfficialVersionLabel("x".repeat(100))?.length).toBe(80);
  });

  it("uses the official display name, with email fallback, and invents nothing", () => {
    expect(officialVersionSavedByFrom({ id: "u1", name: "  Sherman Lao  ", email: "s@example.com" })).toEqual({
      userId: "u1",
      name: "Sherman Lao",
      email: "s@example.com",
      label: "Sherman Lao",
      usedEmailFallback: false,
    });
    expect(officialVersionSavedByFrom({ id: "u2", name: "  ", email: "editor@example.com" })).toEqual({
      userId: "u2",
      name: null,
      email: "editor@example.com",
      label: "editor@example.com",
      usedEmailFallback: true,
    });
    expect(officialVersionSavedByFrom(null).label).toBe("");
  });

  it("formats saved-at times in Asia/Hong_Kong", () => {
    expect(OFFICIAL_VERSION_TIME_ZONE).toBe("Asia/Hong_Kong");
    const label = officialFormatVersionSavedAt("2026-12-05T01:30:00.000Z", "en");
    expect(label).toMatch(/2026/);
    expect(label).toMatch(/09:30|9:30/);
  });
});

describe("official version snapshots", () => {
  it("stores persistable scenes without dense CAD dxfEntities", () => {
    const scene = sampleScene();
    const persisted = officialVersionPersistableScene(scene);
    expect(persisted.underlays[0]).not.toHaveProperty("dxfEntities");
    expect(JSON.parse(officialVersionSceneJson(scene)).underlays[0]).not.toHaveProperty("dxfEntities");
    expect(officialVersionResultsJson({ version: 2, byRoomId: {} })).toContain("byRoomId");
  });

  it("keeps a version only when persistable content changed", () => {
    const scene = sampleScene();
    const sceneJson = officialVersionSceneJson(scene);
    const resultsJson = officialVersionResultsJson({ version: 2, byRoomId: {} });
    expect(
      officialVersionContentChanged({
        nextName: "A",
        nextSceneJson: sceneJson,
        nextResultsJson: resultsJson,
        previous: null,
      })
    ).toBe(true);
    expect(
      officialVersionContentChanged({
        nextName: "A",
        nextSceneJson: sceneJson,
        nextResultsJson: resultsJson,
        previous: { name: "A", sceneJson, resultsJson },
      })
    ).toBe(false);
    expect(
      officialVersionContentChanged({
        nextName: "B",
        nextSceneJson: sceneJson,
        nextResultsJson: resultsJson,
        previous: { name: "A", sceneJson, resultsJson },
      })
    ).toBe(true);
  });

  it("applies a restored scene while keeping local CAD strokes and view chrome", () => {
    const local = sampleScene();
    local.ui = { ...local.ui, tool: "drawRoom", viewMode: "persp3d", activeRoomId: "room-1" };
    const versionScene = officialVersionPersistableScene({
      ...sampleScene(),
      rooms: [{ ...sampleScene().rooms[0]!, id: "room-1", name: "Lobby" }],
    });
    const applied = officialApplyVersionSceneToEditor(local, versionScene);
    expect(applied.rooms[0]?.name).toBe("Lobby");
    expect(applied.underlays[0]?.dxfEntities?.length).toBe(1);
    expect(applied.ui.tool).toBe("drawRoom");
    expect(applied.ui.viewMode).toBe("persp3d");
    expect(applied.ui.activeRoomId).toBe("room-1");
  });

  it("parses a stored row and builds the official compare payload", () => {
    const scene = officialVersionPersistableScene(sampleScene());
    const results: ResultsV2 = {
      version: 2,
      byRoomId: {
        "room-1": {
          version: 1,
          grid: { originX: 0, originY: 0, spacing: 0.5, nx: 1, ny: 1, z: 0.8, lux: [400] },
          summary: {
            eave: 400,
            emin: 300,
            emax: 500,
            uo: 0.75,
            ugr: null,
            lpd: null,
            totalWatts: 40,
            areaM2: 12,
          },
          meta: {
            interreflection: true,
            bounces: 3,
            calculatedAt: "2026-12-05T01:00:00.000Z",
            disclaimer: "assist",
          },
        },
      },
    };
    const snapshot = parseOfficialVersionSnapshot({
      id: "v1",
      versionNumber: 3,
      label: "Freeze",
      name: "Tower",
      sceneJson: JSON.stringify(scene),
      resultsJson: JSON.stringify(results),
      createdAt: new Date("2026-12-05T01:00:00.000Z"),
      savedBy: { id: "u1", name: "Sherman", email: "s@example.com" },
    });
    expect(snapshot.versionNumber).toBe(3);
    expect(snapshot.savedBy.label).toBe("Sherman");
    const compare = officialVersionComparePayload(snapshot);
    expect(compare.roomIds).toEqual(["room-1"]);
    expect(compare.resultRoomIds).toEqual(["room-1"]);
    expect(compare.hasResults).toBe(true);
    expect(compare.roomResults[0]?.eave).toBe(400);
    expect(compare.sceneJson).toContain("room-1");
    expect(officialVersionListItemFrom({
      id: "v1",
      versionNumber: 3,
      label: "Freeze",
      name: "Tower",
      createdAt: "2026-12-05T01:00:00.000Z",
      savedBy: { id: "u1", name: "Sherman", email: "s@example.com" },
    }).label).toBe("Freeze");
  });
});

function calcResult(eave: number, emin: number, emax: number, uo: number) {
  return {
    version: 1 as const,
    grid: { originX: 0, originY: 0, spacing: 0.5, nx: 1, ny: 1, z: 0.8, lux: [eave] },
    summary: {
      eave,
      emin,
      emax,
      uo,
      ugr: null,
      lpd: null,
      totalWatts: 40,
      areaM2: 12,
    },
    meta: {
      interreflection: true,
      bounces: 3,
      calculatedAt: "2026-12-05T01:00:00.000Z",
      disclaimer: "assist",
    },
  };
}

describe("official compare two versions", () => {
  it("reports added, removed, and changed fixtures from the compare payload", () => {
    const base = sampleScene();
    const storeyId = base.storeys[0]!.id;
    const leftScene = {
      ...base,
      instances: [
        {
          instanceId: "fx-keep",
          luminaireId: "lum-a",
          storeyId,
          roomId: "room-1",
          name: "Keep",
          position: { x: 1, y: 1, z: 2.5 },
          rotationDeg: 0,
        },
        {
          instanceId: "fx-gone",
          luminaireId: "lum-b",
          storeyId,
          roomId: "room-1",
          name: "Gone",
          position: { x: 2, y: 1, z: 2.5 },
          rotationDeg: 0,
        },
        {
          instanceId: "fx-move",
          luminaireId: "lum-c",
          storeyId,
          roomId: "room-1",
          name: "Move",
          position: { x: 3, y: 1, z: 2.5 },
          rotationDeg: 0,
        },
      ],
    };
    const rightScene = {
      ...base,
      instances: [
        {
          instanceId: "fx-keep",
          luminaireId: "lum-a",
          storeyId,
          roomId: "room-1",
          name: "Keep",
          position: { x: 1, y: 1, z: 2.5 },
          rotationDeg: 0,
        },
        {
          instanceId: "fx-new",
          luminaireId: "lum-d",
          storeyId,
          roomId: "room-1",
          name: "New",
          position: { x: 4, y: 1, z: 2.5 },
          rotationDeg: 90,
        },
        {
          instanceId: "fx-move",
          luminaireId: "lum-c",
          storeyId,
          roomId: "room-1",
          name: "Move",
          position: { x: 3.5, y: 1, z: 2.5 },
          rotationDeg: 0,
        },
      ],
    };
    const left = officialVersionComparePayload({
      name: "A",
      scene: leftScene,
      results: { version: 2, byRoomId: {} },
    });
    const right = officialVersionComparePayload({
      name: "A",
      scene: rightScene,
      results: { version: 2, byRoomId: {} },
    });
    const diff = officialCompareVersionPayloads(left, right);
    expect(diff.fixtures.added.map((f) => f.instanceId)).toEqual(["fx-new"]);
    expect(diff.fixtures.removed.map((f) => f.instanceId)).toEqual(["fx-gone"]);
    expect(diff.fixtures.changed).toHaveLength(1);
    expect(diff.fixtures.changed[0]?.instanceId).toBe("fx-move");
    expect(diff.fixtures.changed[0]?.fields).toContain("position");
    expect(diff.fixtures.unchangedCount).toBe(1);
    expect(diff.illuminance.availability).toBe("neither");
  });

  it("diffs room Eavg/Emin/Emax/Uo when both versions have results, and does not invent missing results", () => {
    const scene = sampleScene();
    const left = officialVersionComparePayload({
      name: "A",
      scene,
      results: { version: 2, byRoomId: { "room-1": calcResult(400, 300, 500, 0.75) } },
    });
    const right = officialVersionComparePayload({
      name: "A",
      scene,
      results: { version: 2, byRoomId: { "room-1": calcResult(460, 320, 520, 0.7) } },
    });
    const both = officialCompareVersionPayloads(left, right);
    expect(both.illuminance.availability).toBe("both");
    expect(both.illuminance.rooms[0]?.status).toBe("both_changed");
    expect(both.illuminance.rooms[0]?.deltas?.eave).toBeCloseTo(60);
    expect(officialFormatVersionCompareLux(460)).toBe("460 lx");
    expect(officialFormatVersionCompareDeltaLux(60)).toBe("+60 lx");

    const onlyLeft = officialCompareVersionPayloads(
      left,
      officialVersionComparePayload({
        name: "A",
        scene,
        results: { version: 2, byRoomId: {} },
      })
    );
    expect(onlyLeft.illuminance.availability).toBe("left_only");
    expect(onlyLeft.illuminance.rooms[0]?.status).toBe("left_only");
    expect(onlyLeft.illuminance.rooms[0]?.right).toBeNull();
  });
});

describe("official version history access chrome", () => {
  it("stays out of view-only and embed editors", () => {
    expect(officialVersionHistoryAllowedInEditor({ readOnly: false, holdServerPersist: false })).toBe(true);
    expect(officialVersionHistoryAllowedInEditor({ readOnly: true })).toBe(false);
    expect(officialVersionHistoryAllowedInEditor({ holdServerPersist: true })).toBe(false);
  });

  it("is wired on official Save, not on live sync, and not on /revision", () => {
    const patch = read("src/app/api/projects/[id]/route.ts");
    expect(patch).toContain("officialKeepProjectVersionAfterSave");
    expect(patch).toContain("requireProjectAccess");

    const sync = read("src/app/api/projects/[id]/sync/route.ts");
    expect(sync).not.toContain("officialKeepProjectVersionAfterSave");
    const syncSaved = read("src/app/api/projects/[id]/sync/saved/route.ts");
    expect(syncSaved).not.toContain("officialKeepProjectVersionAfterSave");

    const revision = read("src/app/api/projects/[id]/revision/route.ts");
    expect(revision).not.toContain("ProjectVersion");
    expect(revision).not.toContain("officialKeepProjectVersionAfterSave");

    const editor = read("src/components/editor/BuildingEditor.tsx");
    expect(editor).toContain("ProjectVersionHistoryPanel");
    expect(editor).toContain("restoreOfficialVersion");
    expect(editor).toContain("{!readOnly && (");
    expect(editor).toContain("<ProjectVersionHistoryPanel");

    const view = read("src/components/editor/ViewOnlyProject.tsx");
    expect(view).toContain("readOnly");
    expect(view).not.toContain("ProjectVersionHistoryPanel");

    const panel = read("src/components/editor/ProjectVersionHistoryPanel.tsx");
    expect(panel).toContain("data-official-version-compare");
    expect(panel).toContain("/versions/compare");
    expect(panel).toContain("Compare versions");
    expect(panel).toContain("data-official-version-history-loading");
    expect(panel).toContain("Loading version history");
    expect(panel).toContain("listLoaded");

    const compareRoute = read("src/app/api/projects/[id]/versions/compare/route.ts");
    expect(compareRoute).toContain("requireProjectAccess");
    expect(compareRoute).toContain("officialCompareProjectVersions");

    const guide = read("docs/USER_GUIDE.md");
    expect(guide).toMatch(/版本歷史 \/ Version history/);
    expect(guide).toContain("Compare");
    expect(guide).toContain("/docs/guide/version-history.svg");
    expect(guide.toLowerCase()).not.toContain("dialux");
    expect(guide.toLowerCase()).not.toContain("onshape");
    expect(guide.toLowerCase()).not.toContain("speckle");
    expect(guide.toLowerCase()).not.toContain("relux");

    const svg = read("public/docs/guide/version-history.svg");
    expect(svg).toContain("Compare versions");
    expect(svg).toContain("Version history");
    expect(svg.toLowerCase()).not.toContain("dialux");
  });
});
