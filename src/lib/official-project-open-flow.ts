import { officialProjectRevisionMatches } from "@/lib/official-project-editor-state";

export type OfficialOpenRevisionResult =
  | { kind: "ok"; updatedAt: string }
  | { kind: "missing" }
  | { kind: "unauthorized" }
  | { kind: "error"; message: string };

export type OfficialOpenAfterRevision =
  | { action: "keep" }
  | { action: "refresh" }
  | { action: "fetch" }
  | { action: "unauthorized" }
  | { action: "missing" }
  | { action: "error"; message: string };

export function officialCanPaintCachedProjectOpen(
  cached: { updatedAt?: string; scene?: unknown; results?: unknown; assets?: unknown } | null
): boolean {
  return Boolean(
    cached &&
      typeof cached.updatedAt === "string" &&
      cached.updatedAt &&
      cached.scene &&
      cached.results &&
      Array.isArray(cached.assets)
  );
}

/**
 * After a cache-first paint (or a cache miss), decide what the revision
 * response means. "refresh" means the server copy is newer or different:
 * fetch it and do not save the stale cached editor over the server.
 */
export function officialProjectOpenAfterRevision(
  cachedUpdatedAt: string | null,
  revision: OfficialOpenRevisionResult
): OfficialOpenAfterRevision {
  if (revision.kind === "unauthorized") return { action: "unauthorized" };
  if (revision.kind === "missing") return { action: "missing" };
  if (revision.kind === "error") return { action: "error", message: revision.message };
  if (cachedUpdatedAt && officialProjectRevisionMatches(cachedUpdatedAt, revision.updatedAt)) {
    return { action: "keep" };
  }
  if (cachedUpdatedAt) return { action: "refresh" };
  return { action: "fetch" };
}

/** Block PATCH/save while a cache-first editor is still verifying, or refreshing. */
export function officialHoldServerPersist(state: {
  paintedFromCache: boolean;
  revisionMatched: boolean;
  refreshing: boolean;
}): boolean {
  if (state.refreshing) return true;
  return state.paintedFromCache && !state.revisionMatched;
}

export function officialAssetCacheScope(opts: {
  cacheUserId?: string | null;
  shareBasePath?: string | null;
}): string | null {
  if (opts.cacheUserId) return opts.cacheUserId;
  const path = opts.shareBasePath ?? "";
  const match = path.match(/\/share\/([^/?#]+)/);
  return match ? `share:${match[1]}` : null;
}
