import type {
  OfficialEditorAssetRow,
  OfficialProjectEditorPayload,
} from "@/lib/official-project-editor-state";
import { officialProjectRevisionMatches } from "@/lib/official-project-editor-state";
import type { ProjectSceneV2, ResultsV2 } from "@luxsim/project-io";

/** Keep a small set of recently focused projects, not the whole job list. */
export const OFFICIAL_PROJECT_OPEN_CACHE_MAX = 6;

const DB_NAME = "luxsim-official-project-open";
const DB_VERSION = 2;
const STORE = "snapshots";
const FILE_STORE = "files";

export type OfficialCachedAssetKind = "file" | "cad-source-entities";

export type OfficialCachedProjectOpen = OfficialProjectEditorPayload & {
  userId: string;
  projectId: string;
  accessedAt: number;
};

export type OfficialOpenCacheSnapshotRow = OfficialCachedProjectOpen & { cacheKey: string };

export type OfficialOpenCacheFileRow = {
  cacheKey: string;
  userId: string;
  projectId: string;
  assetId: string;
  kind: OfficialCachedAssetKind;
  blob?: Blob;
  entities?: unknown;
  contentType?: string;
  accessedAt: number;
};

export type OfficialOpenCacheMutation = {
  deleteSnapshotKeys: string[];
  deleteFileKeys: string[];
  putSnapshots: OfficialOpenCacheSnapshotRow[];
  putFiles: OfficialOpenCacheFileRow[];
};

type StoredRow = OfficialOpenCacheSnapshotRow;
type StoredFileRow = OfficialOpenCacheFileRow;

export function officialProjectOpenCacheKey(userId: string, projectId: string): string {
  return `${userId}\t${projectId}`;
}

export function officialProjectOpenFileCacheKey(
  userId: string,
  projectId: string,
  assetId: string,
  kind: OfficialCachedAssetKind
): string {
  return `${userId}\t${projectId}\t${assetId}\t${kind}`;
}

export function officialCachedOpenKeepAssetIds(
  assets: { id: string }[],
  scene?: { underlays?: Array<{ assetId?: string; pageRasterAssetId?: string | null }> }
): string[] {
  const ids = new Set<string>();
  for (const asset of assets) {
    if (asset.id) ids.add(asset.id);
  }
  for (const underlay of scene?.underlays ?? []) {
    if (underlay.assetId) ids.add(underlay.assetId);
    if (underlay.pageRasterAssetId) ids.add(underlay.pageRasterAssetId);
  }
  return [...ids];
}

function uniqueKeys(keys: string[]): string[] {
  return [...new Set(keys)];
}

function evictOldestProjectKeys(
  snapshots: OfficialOpenCacheSnapshotRow[],
  keepKey: string | null,
  count: number
): string[] {
  if (count <= 0) return [];
  return snapshots
    .filter((row) => row.cacheKey !== keepKey)
    .slice()
    .sort((a, b) => (a.accessedAt || 0) - (b.accessedAt || 0))
    .slice(0, count)
    .map((row) => row.cacheKey);
}

function overflowProjectKeys(
  snapshots: OfficialOpenCacheSnapshotRow[],
  keepKey: string
): string[] {
  const others = snapshots.filter((row) => row.cacheKey !== keepKey);
  const overflow = others.length + 1 - OFFICIAL_PROJECT_OPEN_CACHE_MAX;
  return evictOldestProjectKeys(snapshots, keepKey, overflow);
}

function fileKeysForProjectKeys(
  files: OfficialOpenCacheFileRow[],
  projectKeys: string[]
): string[] {
  const set = new Set(projectKeys);
  return files
    .filter((file) => set.has(officialProjectOpenCacheKey(file.userId, file.projectId)))
    .map((file) => file.cacheKey);
}

export function officialPlanSnapshotWriteMutation(
  existingSnapshots: OfficialOpenCacheSnapshotRow[],
  existingFiles: OfficialOpenCacheFileRow[],
  row: OfficialOpenCacheSnapshotRow,
  evictHalf: boolean,
  keepAssetIds: Iterable<string>
): OfficialOpenCacheMutation {
  const evict: string[] = [];
  if (evictHalf && existingSnapshots.length > 0) {
    evict.push(
      ...evictOldestProjectKeys(
        existingSnapshots,
        row.cacheKey,
        Math.max(1, Math.ceil(existingSnapshots.length / 2))
      )
    );
  }
  evict.push(...overflowProjectKeys(existingSnapshots, row.cacheKey));
  const deleteSnapshotKeys = uniqueKeys(evict).filter((key) => key !== row.cacheKey);
  const keep = new Set(keepAssetIds);
  const deleteFileKeys = uniqueKeys(
    existingFiles
      .filter(
        (file) =>
          deleteSnapshotKeys.includes(officialProjectOpenCacheKey(file.userId, file.projectId)) ||
          (file.userId === row.userId && file.projectId === row.projectId && !keep.has(file.assetId))
      )
      .map((file) => file.cacheKey)
  );
  return {
    deleteSnapshotKeys,
    deleteFileKeys,
    putSnapshots: [row],
    putFiles: [],
  };
}

export function officialPlanFileWriteMutation(
  existingSnapshots: OfficialOpenCacheSnapshotRow[],
  existingFiles: OfficialOpenCacheFileRow[],
  fileRow: OfficialOpenCacheFileRow,
  evictHalf: boolean
): OfficialOpenCacheMutation {
  const keepKey = officialProjectOpenCacheKey(fileRow.userId, fileRow.projectId);
  const deleteSnapshotKeys =
    evictHalf && existingSnapshots.length > 0
      ? evictOldestProjectKeys(
          existingSnapshots,
          keepKey,
          Math.max(1, Math.ceil(existingSnapshots.length / 2))
        )
      : [];
  return {
    deleteSnapshotKeys,
    deleteFileKeys: fileKeysForProjectKeys(existingFiles, deleteSnapshotKeys),
    putSnapshots: [],
    putFiles: [fileRow],
  };
}

function cacheKey(userId: string, projectId: string): string {
  return officialProjectOpenCacheKey(userId, projectId);
}

function canUseIndexedDb(): boolean {
  return typeof indexedDB !== "undefined";
}

function openCacheDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "cacheKey" });
      }
      if (!db.objectStoreNames.contains(FILE_STORE)) {
        db.createObjectStore(FILE_STORE, { keyPath: "cacheKey" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Could not open project cache"));
  });
}

function requestToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Project cache request failed"));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Project cache transaction failed"));
    tx.onabort = () => reject(tx.error ?? new Error("Project cache transaction aborted"));
  });
}

async function withDb<T>(fn: (db: IDBDatabase) => Promise<T>): Promise<T> {
  const db = await openCacheDb();
  try {
    return await fn(db);
  } finally {
    db.close();
  }
}

function officialIsoFromInput(value: string): string {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : value;
}

function isQuotaError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const rec = error as { name?: string; code?: number };
  return rec.name === "QuotaExceededError" || rec.code === 22;
}

function asCached(row: StoredRow | undefined | null): OfficialCachedProjectOpen | null {
  if (!row || typeof row !== "object") return null;
  if (typeof row.userId !== "string" || typeof row.projectId !== "string") return null;
  if (typeof row.updatedAt !== "string" || !row.scene || !row.results) return null;
  if (!Array.isArray(row.assets)) return null;
  return {
    userId: row.userId,
    projectId: row.projectId,
    id: row.id || row.projectId,
    name: typeof row.name === "string" ? row.name : "",
    updatedAt: row.updatedAt,
    scene: row.scene,
    results: row.results,
    assets: row.assets as OfficialEditorAssetRow[],
    accessedAt: typeof row.accessedAt === "number" ? row.accessedAt : 0,
  };
}

function asCachedFile(row: StoredFileRow | undefined | null): OfficialOpenCacheFileRow | null {
  if (!row || typeof row !== "object") return null;
  if (typeof row.userId !== "string" || typeof row.projectId !== "string") return null;
  if (typeof row.assetId !== "string" || (row.kind !== "file" && row.kind !== "cad-source-entities")) {
    return null;
  }
  return row;
}

async function loadStores(db: IDBDatabase): Promise<{
  snapshots: OfficialOpenCacheSnapshotRow[];
  files: OfficialOpenCacheFileRow[];
}> {
  const names = [STORE, FILE_STORE].filter((name) => db.objectStoreNames.contains(name));
  const tx = db.transaction(names, "readonly");
  const snapshots = await requestToPromise<OfficialOpenCacheSnapshotRow[]>(
    tx.objectStore(STORE).getAll()
  );
  const files = names.includes(FILE_STORE)
    ? await requestToPromise<OfficialOpenCacheFileRow[]>(tx.objectStore(FILE_STORE).getAll())
    : [];
  await transactionDone(tx);
  return { snapshots: snapshots ?? [], files: files ?? [] };
}

async function applyMutation(db: IDBDatabase, mutation: OfficialOpenCacheMutation): Promise<void> {
  const names = [STORE, FILE_STORE].filter((name) => db.objectStoreNames.contains(name));
  const tx = db.transaction(names, "readwrite");
  const snapshots = tx.objectStore(STORE);
  const files = names.includes(FILE_STORE) ? tx.objectStore(FILE_STORE) : null;
  for (const key of mutation.deleteSnapshotKeys) snapshots.delete(key);
  if (files) {
    for (const key of mutation.deleteFileKeys) files.delete(key);
    for (const row of mutation.putFiles) files.put(row);
  }
  for (const row of mutation.putSnapshots) snapshots.put(row);
  await transactionDone(tx);
}

export async function officialReadCachedProjectOpen(
  userId: string,
  projectId: string
): Promise<OfficialCachedProjectOpen | null> {
  if (!canUseIndexedDb() || !userId || !projectId) return null;
  try {
    return await withDb(async (db) => {
      const tx = db.transaction(STORE, "readonly");
      const row = await requestToPromise<StoredRow | undefined>(
        tx.objectStore(STORE).get(cacheKey(userId, projectId))
      );
      await transactionDone(tx);
      return asCached(row ?? null);
    });
  } catch {
    return null;
  }
}

async function writeSnapshotWithEvict(
  input: {
    userId: string;
    projectId: string;
    name: string;
    updatedAt: string;
    scene: ProjectSceneV2;
    results: ResultsV2;
    assets: OfficialEditorAssetRow[];
  },
  evictHalf: boolean
): Promise<void> {
  const row: StoredRow = {
    cacheKey: cacheKey(input.userId, input.projectId),
    userId: input.userId,
    projectId: input.projectId,
    id: input.projectId,
    name: input.name,
    updatedAt: officialIsoFromInput(input.updatedAt),
    scene: input.scene,
    results: input.results,
    assets: input.assets,
    accessedAt: Date.now(),
  };
  await withDb(async (db) => {
    const stores = await loadStores(db);
    const mutation = officialPlanSnapshotWriteMutation(
      stores.snapshots,
      stores.files,
      row,
      evictHalf,
      officialCachedOpenKeepAssetIds(input.assets, input.scene)
    );
    await applyMutation(db, mutation);
  });
}

export async function officialWriteCachedProjectOpen(input: {
  userId: string;
  projectId: string;
  name: string;
  updatedAt: string;
  scene: ProjectSceneV2;
  results: ResultsV2;
  assets: OfficialEditorAssetRow[];
}): Promise<void> {
  if (!canUseIndexedDb() || !input.userId || !input.projectId || !input.updatedAt) return;
  try {
    await writeSnapshotWithEvict(input, false);
  } catch (error) {
    if (!isQuotaError(error)) return;
    try {
      await writeSnapshotWithEvict(input, true);
    } catch {
      /* cache is optional — opening still works without it */
    }
  }
}

export async function officialTouchCachedProjectOpen(
  userId: string,
  projectId: string
): Promise<void> {
  if (!canUseIndexedDb() || !userId || !projectId) return;
  try {
    await withDb((db) => {
      const tx = db.transaction(STORE, "readwrite");
      const store = tx.objectStore(STORE);
      const req = store.get(cacheKey(userId, projectId));
      req.onsuccess = () => {
        const existing = req.result as StoredRow | undefined;
        if (!existing) return;
        existing.accessedAt = Date.now();
        store.put(existing);
      };
      return transactionDone(tx);
    });
  } catch {
    /* ignore */
  }
}

export async function officialClearProjectOpenCache(): Promise<void> {
  if (!canUseIndexedDb()) return;
  try {
    await withDb(async (db) => {
      const names = [STORE, FILE_STORE].filter((name) => db.objectStoreNames.contains(name));
      const tx = db.transaction(names, "readwrite");
      tx.objectStore(STORE).clear();
      if (names.includes(FILE_STORE)) tx.objectStore(FILE_STORE).clear();
      await transactionDone(tx);
    });
  } catch {
    /* ignore */
  }
}

export async function officialReadCachedAssetFile(
  userId: string,
  projectId: string,
  assetId: string
): Promise<Blob | null> {
  if (!canUseIndexedDb() || !userId || !projectId || !assetId) return null;
  try {
    return await withDb(async (db) => {
      if (!db.objectStoreNames.contains(FILE_STORE)) return null;
      const tx = db.transaction(FILE_STORE, "readonly");
      const row = await requestToPromise<StoredFileRow | undefined>(
        tx.objectStore(FILE_STORE).get(
          officialProjectOpenFileCacheKey(userId, projectId, assetId, "file")
        )
      );
      await transactionDone(tx);
      const cached = asCachedFile(row ?? null);
      return cached?.kind === "file" && cached.blob instanceof Blob ? cached.blob : null;
    });
  } catch {
    return null;
  }
}

async function writeFileRow(fileRow: OfficialOpenCacheFileRow, evictHalf: boolean): Promise<void> {
  await withDb(async (db) => {
    const stores = await loadStores(db);
    const mutation = officialPlanFileWriteMutation(
      stores.snapshots,
      stores.files,
      fileRow,
      evictHalf
    );
    await applyMutation(db, mutation);
  });
}

export async function officialWriteCachedAssetFile(input: {
  userId: string;
  projectId: string;
  assetId: string;
  blob: Blob;
  contentType?: string;
}): Promise<void> {
  if (!canUseIndexedDb() || !input.userId || !input.projectId || !input.assetId || !input.blob) {
    return;
  }
  const fileRow: OfficialOpenCacheFileRow = {
    cacheKey: officialProjectOpenFileCacheKey(input.userId, input.projectId, input.assetId, "file"),
    userId: input.userId,
    projectId: input.projectId,
    assetId: input.assetId,
    kind: "file",
    blob: input.blob,
    contentType: input.contentType || input.blob.type || undefined,
    accessedAt: Date.now(),
  };
  try {
    await writeFileRow(fileRow, false);
  } catch (error) {
    if (!isQuotaError(error)) return;
    try {
      await writeFileRow(fileRow, true);
    } catch {
      /* file cache is optional — opening still works without it */
    }
  }
}

export async function officialReadCachedCadSourceEntities(
  userId: string,
  projectId: string,
  assetId: string
): Promise<unknown[] | null> {
  if (!canUseIndexedDb() || !userId || !projectId || !assetId) return null;
  try {
    return await withDb(async (db) => {
      if (!db.objectStoreNames.contains(FILE_STORE)) return null;
      const tx = db.transaction(FILE_STORE, "readonly");
      const row = await requestToPromise<StoredFileRow | undefined>(
        tx.objectStore(FILE_STORE).get(
          officialProjectOpenFileCacheKey(userId, projectId, assetId, "cad-source-entities")
        )
      );
      await transactionDone(tx);
      const cached = asCachedFile(row ?? null);
      return cached?.kind === "cad-source-entities" && Array.isArray(cached.entities)
        ? cached.entities
        : null;
    });
  } catch {
    return null;
  }
}

export async function officialWriteCachedCadSourceEntities(input: {
  userId: string;
  projectId: string;
  assetId: string;
  entities: unknown[];
}): Promise<void> {
  if (!canUseIndexedDb() || !input.userId || !input.projectId || !input.assetId) return;
  if (!Array.isArray(input.entities) || !input.entities.length) return;
  const fileRow: OfficialOpenCacheFileRow = {
    cacheKey: officialProjectOpenFileCacheKey(
      input.userId,
      input.projectId,
      input.assetId,
      "cad-source-entities"
    ),
    userId: input.userId,
    projectId: input.projectId,
    assetId: input.assetId,
    kind: "cad-source-entities",
    entities: input.entities,
    accessedAt: Date.now(),
  };
  try {
    await writeFileRow(fileRow, false);
  } catch (error) {
    if (!isQuotaError(error)) return;
    try {
      await writeFileRow(fileRow, true);
    } catch {
      /* file cache is optional — opening still works without it */
    }
  }
}

export { officialProjectRevisionMatches };
