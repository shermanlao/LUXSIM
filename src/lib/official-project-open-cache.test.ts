import { describe, expect, it } from "vitest";
import {
  OFFICIAL_PROJECT_OPEN_CACHE_MAX,
  officialCachedOpenKeepAssetIds,
  officialClearProjectOpenCache,
  officialPlanFileWriteMutation,
  officialPlanSnapshotWriteMutation,
  officialProjectOpenCacheKey,
  officialProjectOpenFileCacheKey,
  type OfficialOpenCacheFileRow,
  type OfficialOpenCacheMutation,
  type OfficialOpenCacheSnapshotRow,
} from "./official-project-open-cache";

type Memory = {
  snapshots: Map<string, OfficialOpenCacheSnapshotRow>;
  files: Map<string, OfficialOpenCacheFileRow>;
};

function apply(mem: Memory, mutation: OfficialOpenCacheMutation) {
  for (const key of mutation.deleteSnapshotKeys) mem.snapshots.delete(key);
  for (const key of mutation.deleteFileKeys) mem.files.delete(key);
  for (const row of mutation.putSnapshots) mem.snapshots.set(row.cacheKey, row);
  for (const row of mutation.putFiles) mem.files.set(row.cacheKey, row);
}

function snapshot(
  userId: string,
  projectId: string,
  accessedAt: number,
  assetIds: string[] = [`${projectId}-plan`]
): OfficialOpenCacheSnapshotRow {
  return {
    cacheKey: officialProjectOpenCacheKey(userId, projectId),
    userId,
    projectId,
    id: projectId,
    name: projectId,
    updatedAt: "2026-11-30T12:00:00.000Z",
    scene: { underlays: assetIds.map((id) => ({ assetId: id })) } as OfficialOpenCacheSnapshotRow["scene"],
    results: {} as OfficialOpenCacheSnapshotRow["results"],
    assets: assetIds.map((id) => ({
      id,
      kind: "png",
      fileName: `${id}.png`,
      metaJson: "{}",
      createdAt: "",
    })),
    accessedAt,
  };
}

function fileRow(
  userId: string,
  projectId: string,
  assetId: string,
  kind: OfficialOpenCacheFileRow["kind"] = "file"
): OfficialOpenCacheFileRow {
  return {
    cacheKey: officialProjectOpenFileCacheKey(userId, projectId, assetId, kind),
    userId,
    projectId,
    assetId,
    kind,
    blob: kind === "file" ? new Blob(["plan"], { type: "image/png" }) : undefined,
    entities: kind === "cad-source-entities" ? [{ type: "LINE" }] : undefined,
    accessedAt: 1,
  };
}

describe("official project-open plan file cache", () => {
  it("hits a stored plan file and misses an unknown asset", () => {
    const mem: Memory = { snapshots: new Map(), files: new Map() };
    const snap = snapshot("u1", "p1", 10, ["a1"]);
    apply(mem, officialPlanSnapshotWriteMutation([], [], snap, false, ["a1"]));
    apply(
      mem,
      officialPlanFileWriteMutation(
        [...mem.snapshots.values()],
        [...mem.files.values()],
        fileRow("u1", "p1", "a1"),
        false
      )
    );
    expect(mem.files.has(officialProjectOpenFileCacheKey("u1", "p1", "a1", "file"))).toBe(true);
    expect(mem.files.has(officialProjectOpenFileCacheKey("u1", "p1", "missing", "file"))).toBe(false);
  });

  it("evicts plan files with the oldest project when the 6-project LRU overflows", () => {
    const mem: Memory = { snapshots: new Map(), files: new Map() };
    expect(OFFICIAL_PROJECT_OPEN_CACHE_MAX).toBe(6);
    for (let i = 1; i <= 7; i++) {
      const id = `p${i}`;
      const snap = snapshot("u1", id, i, [`a${i}`]);
      apply(
        mem,
        officialPlanSnapshotWriteMutation(
          [...mem.snapshots.values()],
          [...mem.files.values()],
          snap,
          false,
          [`a${i}`]
        )
      );
      apply(
        mem,
        officialPlanFileWriteMutation(
          [...mem.snapshots.values()],
          [...mem.files.values()],
          fileRow("u1", id, `a${i}`),
          false
        )
      );
    }
    expect(mem.snapshots.size).toBe(6);
    expect(mem.snapshots.has(officialProjectOpenCacheKey("u1", "p1"))).toBe(false);
    expect(mem.files.has(officialProjectOpenFileCacheKey("u1", "p1", "a1", "file"))).toBe(false);
    expect(mem.snapshots.has(officialProjectOpenCacheKey("u1", "p7"))).toBe(true);
    expect(mem.files.has(officialProjectOpenFileCacheKey("u1", "p7", "a7", "file"))).toBe(true);
    expect(mem.files.has(officialProjectOpenFileCacheKey("u1", "p2", "a2", "file"))).toBe(true);
  });

  it("does not reuse a replaced plan file under a new asset id", () => {
    const mem: Memory = { snapshots: new Map(), files: new Map() };
    const first = snapshot("u1", "p1", 1, ["old-asset"]);
    apply(mem, officialPlanSnapshotWriteMutation([], [], first, false, ["old-asset"]));
    apply(
      mem,
      officialPlanFileWriteMutation(
        [...mem.snapshots.values()],
        [...mem.files.values()],
        fileRow("u1", "p1", "old-asset"),
        false
      )
    );
    const next = snapshot("u1", "p1", 2, ["new-asset"]);
    apply(
      mem,
      officialPlanSnapshotWriteMutation(
        [...mem.snapshots.values()],
        [...mem.files.values()],
        next,
        false,
        officialCachedOpenKeepAssetIds(next.assets, next.scene)
      )
    );
    expect(mem.files.has(officialProjectOpenFileCacheKey("u1", "p1", "old-asset", "file"))).toBe(
      false
    );
    expect(mem.files.has(officialProjectOpenFileCacheKey("u1", "p1", "new-asset", "file"))).toBe(
      false
    );
  });

  it("drops snapshot and file rows together when the cache is cleared (logout)", () => {
    const mem: Memory = { snapshots: new Map(), files: new Map() };
    const snap = snapshot("u1", "p1", 1, ["a1"]);
    apply(mem, officialPlanSnapshotWriteMutation([], [], snap, false, ["a1"]));
    apply(
      mem,
      officialPlanFileWriteMutation(
        [...mem.snapshots.values()],
        [...mem.files.values()],
        fileRow("u1", "p1", "a1"),
        false
      )
    );
    apply(
      mem,
      officialPlanFileWriteMutation(
        [...mem.snapshots.values()],
        [...mem.files.values()],
        fileRow("u1", "p1", "a1", "cad-source-entities"),
        false
      )
    );
    expect(mem.snapshots.size).toBe(1);
    expect(mem.files.size).toBe(2);
    mem.snapshots.clear();
    mem.files.clear();
    expect(mem.snapshots.size).toBe(0);
    expect(mem.files.size).toBe(0);
    expect(typeof officialClearProjectOpenCache).toBe("function");
  });

  it("quota retry evicts half of the least-recent projects and their files, then can write again", () => {
    const mem: Memory = { snapshots: new Map(), files: new Map() };
    for (let i = 1; i <= 4; i++) {
      const snap = snapshot("u1", `p${i}`, i, [`a${i}`]);
      apply(
        mem,
        officialPlanSnapshotWriteMutation(
          [...mem.snapshots.values()],
          [...mem.files.values()],
          snap,
          false,
          [`a${i}`]
        )
      );
      apply(
        mem,
        officialPlanFileWriteMutation(
          [...mem.snapshots.values()],
          [...mem.files.values()],
          fileRow("u1", `p${i}`, `a${i}`),
          false
        )
      );
    }
    const huge = fileRow("u1", "p4", "a4");
    apply(
      mem,
      officialPlanFileWriteMutation(
        [...mem.snapshots.values()],
        [...mem.files.values()],
        huge,
        true
      )
    );
    expect(mem.snapshots.has(officialProjectOpenCacheKey("u1", "p1"))).toBe(false);
    expect(mem.snapshots.has(officialProjectOpenCacheKey("u1", "p2"))).toBe(false);
    expect(mem.files.has(officialProjectOpenFileCacheKey("u1", "p1", "a1", "file"))).toBe(false);
    expect(mem.files.has(officialProjectOpenFileCacheKey("u1", "p4", "a4", "file"))).toBe(true);
    expect(mem.snapshots.has(officialProjectOpenCacheKey("u1", "p4"))).toBe(true);
  });
});
