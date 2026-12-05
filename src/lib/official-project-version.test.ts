import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import { defaultSceneV2, type ProjectSceneV2, type ResultsV2 } from "@luxsim/project-io";
import {
  officialApplyVersionSceneToEditor,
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

  it("parses a stored row and exposes a compare hook without building compare UI", () => {
    const scene = officialVersionPersistableScene(sampleScene());
    const results: ResultsV2 = { version: 2, byRoomId: { "room-1": { grid: [] } as never } };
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
    expect(compare.sceneJson).toContain("room-1");
    expect(compare.sceneJson.length).toBeGreaterThan(10);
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

    const guide = read("docs/USER_GUIDE.md");
    expect(guide).toMatch(/版本歷史 \/ Version history/);
    expect(guide).toContain("/docs/guide/version-history.svg");
    expect(guide.toLowerCase()).not.toContain("dialux");
    expect(guide.toLowerCase()).not.toContain("onshape");
    expect(guide.toLowerCase()).not.toContain("speckle");
    expect(guide.toLowerCase()).not.toContain("relux");

    const svg = read("public/docs/guide/version-history.svg");
    expect(svg).toContain("Version history");
    expect(svg.toLowerCase()).not.toContain("dialux");
  });
});
