import { describe, expect, it } from "vitest";
import {
  officialAssetCacheScope,
  officialCanPaintCachedProjectOpen,
  officialHoldServerPersist,
  officialProjectOpenAfterRevision,
} from "./official-project-open-flow";

const cached = {
  updatedAt: "2026-11-30T12:00:00.000Z",
  scene: { storeys: [] },
  results: {},
  assets: [],
};

describe("official cache-first project open", () => {
  it("paints a valid cache snapshot without waiting for revision", () => {
    expect(officialCanPaintCachedProjectOpen(cached)).toBe(true);
    expect(officialCanPaintCachedProjectOpen(null)).toBe(false);
    expect(officialCanPaintCachedProjectOpen({ ...cached, assets: undefined })).toBe(false);
    expect(
      officialHoldServerPersist({
        paintedFromCache: true,
        revisionMatched: false,
        refreshing: false,
      })
    ).toBe(true);
  });

  it("keeps the cached editor when the in-flight revision matches", () => {
    expect(
      officialProjectOpenAfterRevision(cached.updatedAt, {
        kind: "ok",
        updatedAt: "2026-11-30T12:00:00.000Z",
      })
    ).toEqual({ action: "keep" });
    expect(
      officialHoldServerPersist({
        paintedFromCache: true,
        revisionMatched: true,
        refreshing: false,
      })
    ).toBe(false);
  });

  it("refreshes a stale cache and holds persist so it cannot save over the server", () => {
    expect(
      officialProjectOpenAfterRevision(cached.updatedAt, {
        kind: "ok",
        updatedAt: "2026-12-01T08:00:00.000Z",
      })
    ).toEqual({ action: "refresh" });
    expect(
      officialHoldServerPersist({
        paintedFromCache: true,
        revisionMatched: false,
        refreshing: true,
      })
    ).toBe(true);
  });

  it("fetches the full payload on a cache miss and handles revision errors as today", () => {
    expect(
      officialProjectOpenAfterRevision(null, { kind: "ok", updatedAt: "2026-12-01T08:00:00.000Z" })
    ).toEqual({ action: "fetch" });
    expect(officialProjectOpenAfterRevision(cached.updatedAt, { kind: "unauthorized" })).toEqual({
      action: "unauthorized",
    });
    expect(officialProjectOpenAfterRevision(cached.updatedAt, { kind: "missing" })).toEqual({
      action: "missing",
    });
    expect(
      officialProjectOpenAfterRevision(cached.updatedAt, {
        kind: "error",
        message: "Could not load this project. / 無法載入此專案。",
      })
    ).toEqual({
      action: "error",
      message: "Could not load this project. / 無法載入此專案。",
    });
  });

  it("scopes share-link file cache by token and does not mix it with a signed-in user", () => {
    expect(officialAssetCacheScope({ cacheUserId: "user-1" })).toBe("user-1");
    expect(officialAssetCacheScope({ shareBasePath: "/api/share/abc.token" })).toBe("share:abc.token");
    expect(officialAssetCacheScope({ cacheUserId: "user-1", shareBasePath: "/api/share/other" })).toBe(
      "user-1"
    );
    expect(officialAssetCacheScope({})).toBeNull();
  });
});
