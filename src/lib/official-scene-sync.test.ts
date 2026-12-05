import { afterEach, describe, expect, it, vi } from "vitest";
import { persistableScene } from "./project-autosave";
import {
  officialApplySyncDocumentToScene,
  officialClientApplySyncDocument,
  officialMergeIdSet,
  officialMergeSyncDocuments,
  officialSafeMergeValues,
  officialStripUnderlayEntities,
  officialSyncDocumentFrom,
  officialSyncDocsEqual,
  officialSyncHash,
  type OfficialSyncDocument,
} from "./official-scene-sync";
import {
  getOfficialSyncState,
  markOfficialSyncSaved,
  officialSyncSnapshot,
  publishOfficialSync,
  resetOfficialSceneSyncStoreForTests,
  resolveOfficialSyncOverlap,
  subscribeOfficialSync,
} from "./official-scene-sync-store";
import type { ProjectSceneV2, RoomV2, Storey } from "@luxsim/project-io";

afterEach(() => {
  resetOfficialSceneSyncStoreForTests();
  vi.useRealTimers();
});

function storey(id: string, name = id): Storey {
  return { id, name, elevationM: 0, heightM: 3 };
}

function room(id: string, name = id, polygon = [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 2 }]): RoomV2 {
  return {
    id,
    storeyId: "s1",
    name,
    polygon,
    heightM: 3,
    workplaneHeightM: 0.8,
    reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
    calc: { gridSpacing: 0.5, interreflection: true, bounces: 3, computeUgr: true },
  };
}

function emptyScene(): ProjectSceneV2 {
  return {
    version: 2,
    storeys: [storey("s1")],
    rooms: [room("r1", "Room 1")],
    underlays: [],
    fixtureLibraryIds: ["lum-a"],
    instances: [],
    windows: [],
    skylights: [],
    doors: [],
    ui: {
      activeStoreyId: "s1",
      activeRoomId: "r1",
      viewMode: "top",
      tool: "select",
    },
  };
}

function doc(partial: Partial<OfficialSyncDocument> = {}): OfficialSyncDocument {
  return officialSyncDocumentFrom({
    name: "Lobby",
    scene: emptyScene(),
    results: { version: 2, byRoomId: {} },
    assets: [],
    ...partial,
  });
}

function withRooms(source: OfficialSyncDocument, rooms: RoomV2[]): OfficialSyncDocument {
  return { ...source, rooms };
}

describe("official sync document", () => {
  it("strips dense CAD linework and ephemeral view state from the wire document", () => {
    const scene = emptyScene();
    scene.underlays = [
      {
        id: "u1",
        storeyId: "s1",
        assetId: "a1",
        kind: "dxf",
        opacity: 1,
        metersPerUnit: 1,
        offsetX: 0,
        offsetY: 0,
        rotationDeg: 0,
        dxfEntities: [
          { type: "line", points: [{ x: 0, y: 0 }, { x: 10, y: 10 }] },
        ],
      },
    ];
    scene.ui.viewMode = "persp3d";
    scene.ui.tool = "drawRoom";
    scene.ui.camera3d = { position: [1, 2, 3], target: [0, 0, 0] };
    scene.ui.lightingStandard = "en-12464-1-2021";
    const wire = officialSyncDocumentFrom({
      name: "Lobby",
      scene,
      results: { version: 2, byRoomId: {} },
    });
    expect(wire.underlays[0]).not.toHaveProperty("dxfEntities");
    expect(officialStripUnderlayEntities(scene.underlays[0]!).dxfEntities).toBeUndefined();
    expect(persistableScene(scene).ui.tool).toBe("select");
    expect(wire.uiPersist.lightingStandard).toBe("en-12464-1-2021");

    const applied = officialApplySyncDocumentToScene(
      { ...scene, ui: { ...scene.ui, activeRoomId: "r1", tool: "select", viewMode: "top" } },
      wire
    );
    expect(applied.ui.activeRoomId).toBe("r1");
    expect(applied.ui.viewMode).toBe("top");
    expect(applied.ui.tool).toBe("select");
    expect(applied.underlays[0]?.dxfEntities?.length).toBe(1);
    expect(applied.ui.lightingStandard).toBe("en-12464-1-2021");
  });
});

describe("3-way official merge", () => {
  it("applies a change from only one editor", () => {
    const base = doc();
    const incoming = withRooms(base, [room("r1", "Office")]);
    const merged = officialMergeSyncDocuments({
      base,
      current: base,
      incoming,
      incomingUserId: "u2",
      incomingLabel: "Alex",
    });
    expect(merged.doc.rooms[0]?.name).toBe("Office");
    expect(merged.overlaps).toHaveLength(0);
  });

  it("keeps both sides when two editors change the same room, without picking a winner", () => {
    const base = doc();
    const current = withRooms(base, [room("r1", "Office")]);
    const incoming = withRooms(base, [room("r1", "Lobby room")]);
    const merged = officialMergeSyncDocuments({
      base,
      current,
      incoming,
      incomingUserId: "u2",
      incomingLabel: "Alex",
    });
    expect(merged.doc.rooms[0]?.name).toBe("Office");
    expect(merged.overlaps).toHaveLength(1);
    expect(merged.overlaps[0]).toMatchObject({
      collection: "rooms",
      id: "r1",
      incomingUserId: "u2",
    });
    expect((merged.overlaps[0]?.incoming as RoomV2).name).toBe("Lobby room");
    expect((merged.overlaps[0]?.current as RoomV2).name).toBe("Office");
  });

  it("unions rooms added by each editor and does not drop a deletion-vs-edit", () => {
    const base = doc();
    const current = withRooms(base, [room("r1", "Room 1"), room("r2", "New current")]);
    const incoming = withRooms(base, [room("r1", "Room 1"), room("r3", "New incoming")]);
    const added = officialMergeSyncDocuments({
      base,
      current,
      incoming,
      incomingUserId: "u2",
      incomingLabel: "Alex",
    });
    expect(added.doc.rooms.map((r) => r.id).sort()).toEqual(["r1", "r2", "r3"]);
    expect(added.overlaps).toHaveLength(0);

    const edited = officialMergeSyncDocuments({
      base,
      current: withRooms(base, [room("r1", "Edited")]),
      incoming: withRooms(base, []),
      incomingUserId: "u2",
      incomingLabel: "Alex",
    });
    expect(edited.doc.rooms).toHaveLength(1);
    expect(edited.doc.rooms[0]?.name).toBe("Edited");
    expect(edited.overlaps).toHaveLength(1);
    expect(edited.overlaps[0]?.incoming).toEqual({ __deleted: true });
  });

  it("keeps fixture library ids rather than dropping them when both lists change", () => {
    expect(officialMergeIdSet(["a"], ["b"], ["c"]).sort()).toEqual(["b", "c"]);
    expect(officialMergeIdSet(["a"], ["a"], ["a", "b"])).toEqual(["a", "b"]);
    expect(officialMergeIdSet(["a"], [], ["a"])).toEqual([]);
  });

  it("keeps local unsaved work when applying a remote session document", () => {
    const base = doc();
    const local = withRooms(base, [room("r1", "Mine")]);
    const remote = withRooms(base, [room("r1", "Theirs"), room("r2", "Added")]);
    const applied = officialClientApplySyncDocument({
      base,
      local,
      remote,
      remoteUserId: "u2",
      remoteLabel: "Alex",
    });
    expect(applied.doc.rooms.find((r) => r.id === "r1")?.name).toBe("Mine");
    expect(applied.doc.rooms.find((r) => r.id === "r2")?.name).toBe("Added");
    expect(applied.overlaps.some((row) => row.id === "r1")).toBe(true);
  });
});

describe("sync store", () => {
  it("accepts a fast-forward publish and merges a divergent publish without dropping either room edit", () => {
    const base = doc();
    const first = publishOfficialSync({
      projectId: "p1",
      baseRev: 0,
      doc: base,
      sessionId: "s1",
      userId: "u1",
      label: "You",
    });
    expect(first.rev).toBe(1);
    const second = publishOfficialSync({
      projectId: "p1",
      baseRev: 1,
      doc: withRooms(base, [room("r1", "Office")]),
      sessionId: "s1",
      userId: "u1",
      label: "You",
    });
    expect(second.doc.rooms[0]?.name).toBe("Office");
    const third = publishOfficialSync({
      projectId: "p1",
      baseRev: 1,
      doc: withRooms(base, [room("r1", "Lobby room")]),
      sessionId: "s2",
      userId: "u2",
      label: "Alex",
    });
    expect(third.doc.rooms[0]?.name).toBe("Office");
    expect(third.overlaps).toHaveLength(1);
    expect(third.overlaps[0]?.base).toEqual(base.rooms[0]);
    expect(third.unsavedVersusFile).toBe(true);
    expect(getOfficialSyncState("p1")?.rev).toBeGreaterThan(1);
  });

  it("does not let a stale join overwrite a live session", () => {
    const live = withRooms(doc(), [room("r1", "Live")]);
    publishOfficialSync({
      projectId: "p1",
      baseRev: 0,
      doc: live,
      sessionId: "s1",
      userId: "u1",
      label: "You",
    });
    const stale = publishOfficialSync({
      projectId: "p1",
      baseRev: 0,
      doc: doc(),
      sessionId: "s2",
      userId: "u2",
      label: "Alex",
    });
    expect(stale.doc.rooms[0]?.name).toBe("Live");
  });

  it("notifies subscribers and can snapshot the session", () => {
    const seen: number[] = [];
    const stop = subscribeOfficialSync("p1", (payload) => seen.push(payload.rev));
    publishOfficialSync({
      projectId: "p1",
      baseRev: 0,
      doc: doc(),
      sessionId: "s1",
      userId: "u1",
      label: "You",
    });
    expect(officialSyncSnapshot("p1")?.rev).toBe(1);
    expect(seen).toEqual([1]);
    stop();
  });

  it("hashes equal documents the same way", () => {
    const a = doc();
    const b = doc();
    expect(officialSyncHash(a)).toBe(officialSyncHash(b));
    expect(officialSyncDocsEqual(a, withRooms(b, [room("r1", "Other")]))).toBe(false);
  });
});

describe("official overlap resolve", () => {
  it("merges complementary field edits and refuses a same-field clash or delete-versus-edit", () => {
    const base = { name: "Room 1", heightM: 3, workplaneHeightM: 0.8 };
    const current = { name: "Office", heightM: 3, workplaneHeightM: 0.8 };
    const incoming = { name: "Room 1", heightM: 2.7, workplaneHeightM: 0.8 };
    const merged = officialSafeMergeValues(base, current, incoming);
    expect(merged).toEqual({ ok: true, value: { name: "Office", heightM: 2.7, workplaneHeightM: 0.8 } });
    expect(officialSafeMergeValues(base, { ...base, name: "Office" }, { ...base, name: "Lobby" }).ok).toBe(false);
    expect(officialSafeMergeValues(base, { __deleted: true }, incoming).ok).toBe(false);
    const polyA = [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 2 }];
    const polyB = [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 3 }];
    const polyC = [{ x: 1, y: 1 }, { x: 4, y: 1 }, { x: 4, y: 4 }];
    expect(officialSafeMergeValues(polyA, polyB, polyA)).toEqual({ ok: true, value: polyB });
    expect(officialSafeMergeValues(polyA, polyB, polyC).ok).toBe(false);
  });

  it("applies a chosen side, then a safe merge, and clears each resolved overlap", () => {
    const base = doc();
    publishOfficialSync({
      projectId: "p1",
      baseRev: 0,
      doc: base,
      sessionId: "s1",
      userId: "u1",
      label: "You",
    });
    publishOfficialSync({
      projectId: "p1",
      baseRev: 1,
      doc: withRooms(base, [room("r1", "Office")]),
      sessionId: "s1",
      userId: "u1",
      label: "You",
    });
    const clash = publishOfficialSync({
      projectId: "p1",
      baseRev: 1,
      doc: withRooms(base, [room("r1", "Lobby room")]),
      sessionId: "s2",
      userId: "u2",
      label: "Alex",
    });
    expect(clash.overlaps).toHaveLength(1);
    const unsafe = resolveOfficialSyncOverlap({
      projectId: "p1",
      collection: "rooms",
      id: "r1",
      choice: "merge",
      sessionId: "s1",
      userId: "u1",
      label: "You",
    });
    expect("error" in unsafe && unsafe.error).toBe("MERGE_UNSAFE");
    const chosen = resolveOfficialSyncOverlap({
      projectId: "p1",
      collection: "rooms",
      id: "r1",
      choice: "incoming",
      sessionId: "s1",
      userId: "u1",
      label: "You",
    });
    expect("error" in chosen).toBe(false);
    if ("error" in chosen) throw new Error("expected resolution");
    expect(chosen.doc.rooms[0]?.name).toBe("Lobby room");
    expect(chosen.overlaps).toHaveLength(0);
    expect(officialSyncSnapshot("p1")?.overlaps).toHaveLength(0);
  });

  it("merges a room when only complementary fields changed", () => {
    const base = doc();
    publishOfficialSync({
      projectId: "p1",
      baseRev: 0,
      doc: base,
      sessionId: "s1",
      userId: "u1",
      label: "You",
    });
    const renamed = withRooms(base, [room("r1", "Office")]);
    publishOfficialSync({
      projectId: "p1",
      baseRev: 1,
      doc: renamed,
      sessionId: "s1",
      userId: "u1",
      label: "You",
    });
    const taller = room("r1", "Room 1");
    taller.heightM = 2.7;
    const clash = publishOfficialSync({
      projectId: "p1",
      baseRev: 1,
      doc: withRooms(base, [taller]),
      sessionId: "s2",
      userId: "u2",
      label: "Alex",
    });
    expect(clash.overlaps).toHaveLength(1);
    const merged = resolveOfficialSyncOverlap({
      projectId: "p1",
      collection: "rooms",
      id: "r1",
      choice: "merge",
      sessionId: "s1",
      userId: "u1",
      label: "You",
    });
    expect("error" in merged).toBe(false);
    if ("error" in merged) throw new Error("expected merge");
    expect(merged.doc.rooms[0]?.name).toBe("Office");
    expect(merged.doc.rooms[0]?.heightM).toBe(2.7);
    expect(merged.overlaps).toHaveLength(0);
  });

  it("marks the live session saved after an official file save, then unsaved after a later edit", () => {
    const first = publishOfficialSync({
      projectId: "p1",
      baseRev: 0,
      doc: doc(),
      sessionId: "s1",
      userId: "u1",
      label: "You",
    });
    expect(first.unsavedVersusFile).toBe(true);
    const saved = markOfficialSyncSaved("p1");
    expect(saved?.unsavedVersusFile).toBe(false);
    const later = publishOfficialSync({
      projectId: "p1",
      baseRev: first.rev,
      doc: withRooms(doc(), [room("r1", "Office")]),
      sessionId: "s1",
      userId: "u1",
      label: "You",
    });
    expect(later.unsavedVersusFile).toBe(true);
  });

  it("does not let a stale join overwrite a live session after a resolve", () => {
    const live = withRooms(doc(), [room("r1", "Live")]);
    publishOfficialSync({
      projectId: "p1",
      baseRev: 0,
      doc: live,
      sessionId: "s1",
      userId: "u1",
      label: "You",
    });
    const stale = publishOfficialSync({
      projectId: "p1",
      baseRev: 0,
      doc: doc(),
      sessionId: "s2",
      userId: "u2",
      label: "Alex",
    });
    expect(stale.doc.rooms[0]?.name).toBe("Live");
    if (stale.overlaps.length) {
      const resolved = resolveOfficialSyncOverlap({
        projectId: "p1",
        collection: stale.overlaps[0]!.collection,
        id: stale.overlaps[0]!.id,
        choice: "current",
        sessionId: "s1",
        userId: "u1",
        label: "You",
      });
      expect("error" in resolved).toBe(false);
    }
    const staleAgain = publishOfficialSync({
      projectId: "p1",
      baseRev: 0,
      doc: doc(),
      sessionId: "s3",
      userId: "u3",
      label: "Sam",
    });
    expect(staleAgain.doc.rooms[0]?.name).toBe("Live");
  });
});
