import {
  officialApplyOverlapResolution,
  officialMergeOverlapLists,
  officialMergeSyncDocuments,
  officialPruneResolvedOverlaps,
  officialResolvedOverlapValue,
  officialSyncDocsEqual,
  officialSyncHash,
  OFFICIAL_SYNC_SSE_GRACE_MS,
  type OfficialSyncCollection,
  type OfficialSyncDocument,
  type OfficialSyncOverlap,
  type OfficialSyncResolveChoice,
} from "@/lib/official-scene-sync";

export type OfficialSyncState = {
  projectId: string;
  rev: number;
  doc: OfficialSyncDocument;
  overlaps: OfficialSyncOverlap[];
  history: Map<number, OfficialSyncDocument>;
  updatedAt: number;
  /** Hash of the session document last written to the project file. Null until an official Save. */
  savedHash: string | null;
};

export type OfficialSyncBroadcast = {
  kind?: "doc";
  projectId: string;
  rev: number;
  doc: OfficialSyncDocument;
  overlaps: OfficialSyncOverlap[];
  fromSessionId: string;
  fromUserId: string;
  fromLabel: string;
  subscriberCount: number;
  unsavedVersusFile: boolean;
};

export type OfficialSyncResolveResult =
  | OfficialSyncBroadcast
  | { error: "NO_SESSION" | "NO_OVERLAP" | "MERGE_UNSAFE" };

export type OfficialSyncMetaEvent = {
  kind: "meta";
  projectId: string;
  subscriberCount: number;
  unsavedVersusFile: boolean;
  fromSessionId: "";
};

export type OfficialSyncLiveEvent = OfficialSyncBroadcast | OfficialSyncMetaEvent;

type Listener = (payload: OfficialSyncLiveEvent) => void;

type Store = {
  sessions: Map<string, OfficialSyncState>;
  listeners: Map<string, Set<Listener>>;
  pendingEnds: Map<string, ReturnType<typeof setTimeout>>;
  subscriberCounts: Map<string, number>;
};

const globalKey = "__luxsimOfficialSceneSyncStore";
const HISTORY_LIMIT = 50;

function store(): Store {
  const g = globalThis as typeof globalThis & { [globalKey]?: Store };
  if (!g[globalKey]) {
    g[globalKey] = {
      sessions: new Map(),
      listeners: new Map(),
      pendingEnds: new Map(),
      subscriberCounts: new Map(),
    };
  }
  return g[globalKey];
}

function emit(projectId: string, payload: OfficialSyncLiveEvent): void {
  const listeners = store().listeners.get(projectId);
  if (!listeners) return;
  for (const listener of listeners) listener(payload);
}

function metaFrom(projectId: string, state: OfficialSyncState | null = getOfficialSyncState(projectId)): OfficialSyncMetaEvent {
  return {
    kind: "meta",
    projectId,
    subscriberCount: officialSyncSubscriberCount(projectId),
    unsavedVersusFile: state ? officialSyncUnsavedVersusFile(state) : false,
    fromSessionId: "",
  };
}

export function officialSyncSubscriberCount(projectId: string): number {
  return store().subscriberCounts.get(projectId) ?? 0;
}

export function officialSyncUnsavedVersusFile(state: OfficialSyncState): boolean {
  if (state.savedHash == null) return true;
  return officialSyncHash(state.doc) !== state.savedHash;
}

function broadcastFrom(
  state: OfficialSyncState,
  from: { sessionId: string; userId: string; label: string } = { sessionId: "", userId: "", label: "" }
): OfficialSyncBroadcast {
  return {
    projectId: state.projectId,
    rev: state.rev,
    doc: state.doc,
    overlaps: state.overlaps,
    fromSessionId: from.sessionId,
    fromUserId: from.userId,
    fromLabel: from.label,
    subscriberCount: officialSyncSubscriberCount(state.projectId),
    unsavedVersusFile: officialSyncUnsavedVersusFile(state),
  };
}

function rememberRevision(state: OfficialSyncState, rev: number, doc: OfficialSyncDocument): void {
  state.history.set(rev, doc);
  if (state.history.size > HISTORY_LIMIT) {
    const oldest = Math.min(...state.history.keys());
    state.history.delete(oldest);
  }
}

function emitSessionMeta(projectId: string): void {
  const state = getOfficialSyncState(projectId);
  if (!state) return;
  emit(projectId, metaFrom(projectId, state));
}

export function getOfficialSyncState(projectId: string): OfficialSyncState | null {
  return store().sessions.get(projectId) ?? null;
}

export function officialSyncSnapshot(projectId: string): OfficialSyncBroadcast | null {
  const state = getOfficialSyncState(projectId);
  if (!state) return null;
  return broadcastFrom(state);
}

export function publishOfficialSync(args: {
  projectId: string;
  baseRev: number;
  doc: OfficialSyncDocument;
  sessionId: string;
  userId: string;
  label: string;
}): OfficialSyncBroadcast {
  const existing = getOfficialSyncState(args.projectId);
  if (!existing) {
    const state: OfficialSyncState = {
      projectId: args.projectId,
      rev: 1,
      doc: args.doc,
      overlaps: [],
      history: new Map([[1, args.doc]]),
      updatedAt: Date.now(),
      savedHash: null,
    };
    store().sessions.set(args.projectId, state);
    const payload = broadcastFrom(state, {
      sessionId: args.sessionId,
      userId: args.userId,
      label: args.label,
    });
    emit(args.projectId, payload);
    return payload;
  }

  if (args.baseRev === existing.rev && officialSyncDocsEqual(args.doc, existing.doc)) {
    return broadcastFrom(existing, {
      sessionId: args.sessionId,
      userId: args.userId,
      label: args.label,
    });
  }

  let nextDoc = args.doc;
  let newOverlaps: OfficialSyncOverlap[] = [];
  if (args.baseRev !== existing.rev) {
    const base = existing.history.get(args.baseRev) ?? args.doc;
    const merged = officialMergeSyncDocuments({
      base,
      current: existing.doc,
      incoming: args.doc,
      incomingUserId: args.userId,
      incomingLabel: args.label,
    });
    nextDoc = merged.doc;
    newOverlaps = merged.overlaps;
  }

  const overlaps = officialPruneResolvedOverlaps(
    nextDoc,
    officialMergeOverlapLists(existing.overlaps, newOverlaps)
  );
  const rev =
    officialSyncDocsEqual(nextDoc, existing.doc) && overlaps.length === existing.overlaps.length
      ? existing.rev
      : existing.rev + 1;
  if (rev !== existing.rev) rememberRevision(existing, rev, nextDoc);
  existing.rev = rev;
  existing.doc = nextDoc;
  existing.overlaps = overlaps;
  existing.updatedAt = Date.now();
  const payload = broadcastFrom(existing, {
    sessionId: args.sessionId,
    userId: args.userId,
    label: args.label,
  });
  emit(args.projectId, payload);
  return payload;
}

export function resolveOfficialSyncOverlap(args: {
  projectId: string;
  collection: OfficialSyncCollection;
  id: string;
  choice: OfficialSyncResolveChoice;
  sessionId: string;
  userId: string;
  label: string;
}): OfficialSyncResolveResult {
  const existing = getOfficialSyncState(args.projectId);
  if (!existing) return { error: "NO_SESSION" };
  const overlap = existing.overlaps.find((row) => row.collection === args.collection && row.id === args.id);
  if (!overlap) return { error: "NO_OVERLAP" };
  const resolved = officialResolvedOverlapValue(overlap, args.choice);
  if (!resolved.ok) return { error: "MERGE_UNSAFE" };
  const applied = officialApplyOverlapResolution(existing.doc, existing.overlaps, overlap, resolved.value);
  const rev = existing.rev + 1;
  rememberRevision(existing, rev, applied.doc);
  existing.rev = rev;
  existing.doc = applied.doc;
  existing.overlaps = applied.overlaps;
  existing.updatedAt = Date.now();
  const payload = broadcastFrom(existing, {
    sessionId: args.sessionId,
    userId: args.userId,
    label: args.label,
  });
  emit(args.projectId, payload);
  return payload;
}

export function markOfficialSyncSaved(projectId: string): OfficialSyncBroadcast | null {
  const state = getOfficialSyncState(projectId);
  if (!state) return null;
  state.savedHash = officialSyncHash(state.doc);
  state.updatedAt = Date.now();
  const payload = broadcastFrom(state);
  emit(projectId, metaFrom(projectId, state));
  return payload;
}

export function subscribeOfficialSync(projectId: string, listener: Listener): () => void {
  const st = store();
  let set = st.listeners.get(projectId);
  if (!set) {
    set = new Set();
    st.listeners.set(projectId, set);
  }
  set.add(listener);
  st.subscriberCounts.set(projectId, (st.subscriberCounts.get(projectId) ?? 0) + 1);
  const endKey = `end:${projectId}`;
  const pending = st.pendingEnds.get(endKey);
  if (pending) {
    clearTimeout(pending);
    st.pendingEnds.delete(endKey);
  }
  emitSessionMeta(projectId);
  return () => {
    set!.delete(listener);
    if (set!.size === 0) st.listeners.delete(projectId);
    const next = (st.subscriberCounts.get(projectId) ?? 1) - 1;
    st.subscriberCounts.set(projectId, Math.max(0, next));
    emitSessionMeta(projectId);
    if (next > 0) return;
    const timer = setTimeout(() => {
      st.pendingEnds.delete(endKey);
      if ((st.subscriberCounts.get(projectId) ?? 0) > 0) return;
      st.sessions.delete(projectId);
      st.subscriberCounts.delete(projectId);
    }, OFFICIAL_SYNC_SSE_GRACE_MS);
    st.pendingEnds.set(endKey, timer);
  };
}

export function resetOfficialSceneSyncStoreForTests(): void {
  const st = store();
  for (const timer of st.pendingEnds.values()) clearTimeout(timer);
  st.sessions.clear();
  st.listeners.clear();
  st.pendingEnds.clear();
  st.subscriberCounts.clear();
}
