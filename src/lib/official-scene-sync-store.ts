import {
  officialMergeOverlapLists,
  officialMergeSyncDocuments,
  officialPruneResolvedOverlaps,
  officialSyncDocsEqual,
  OFFICIAL_SYNC_SSE_GRACE_MS,
  type OfficialSyncDocument,
  type OfficialSyncOverlap,
} from "@/lib/official-scene-sync";

export type OfficialSyncState = {
  projectId: string;
  rev: number;
  doc: OfficialSyncDocument;
  overlaps: OfficialSyncOverlap[];
  history: Map<number, OfficialSyncDocument>;
  updatedAt: number;
};

export type OfficialSyncBroadcast = {
  projectId: string;
  rev: number;
  doc: OfficialSyncDocument;
  overlaps: OfficialSyncOverlap[];
  fromSessionId: string;
  fromUserId: string;
  fromLabel: string;
};

type Listener = (payload: OfficialSyncBroadcast) => void;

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

function emit(projectId: string, payload: OfficialSyncBroadcast): void {
  const listeners = store().listeners.get(projectId);
  if (!listeners) return;
  for (const listener of listeners) listener(payload);
}

export function getOfficialSyncState(projectId: string): OfficialSyncState | null {
  return store().sessions.get(projectId) ?? null;
}

export function officialSyncSnapshot(projectId: string): OfficialSyncBroadcast | null {
  const state = getOfficialSyncState(projectId);
  if (!state) return null;
  return {
    projectId,
    rev: state.rev,
    doc: state.doc,
    overlaps: state.overlaps,
    fromSessionId: "",
    fromUserId: "",
    fromLabel: "",
  };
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
    };
    store().sessions.set(args.projectId, state);
    const payload: OfficialSyncBroadcast = {
      projectId: args.projectId,
      rev: 1,
      doc: args.doc,
      overlaps: [],
      fromSessionId: args.sessionId,
      fromUserId: args.userId,
      fromLabel: args.label,
    };
    emit(args.projectId, payload);
    return payload;
  }

  if (args.baseRev === existing.rev && officialSyncDocsEqual(args.doc, existing.doc)) {
    return {
      projectId: args.projectId,
      rev: existing.rev,
      doc: existing.doc,
      overlaps: existing.overlaps,
      fromSessionId: args.sessionId,
      fromUserId: args.userId,
      fromLabel: args.label,
    };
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
  const rev = officialSyncDocsEqual(nextDoc, existing.doc) && overlaps.length === existing.overlaps.length
    ? existing.rev
    : existing.rev + 1;
  if (rev !== existing.rev) {
    existing.history.set(rev, nextDoc);
    if (existing.history.size > HISTORY_LIMIT) {
      const oldest = Math.min(...existing.history.keys());
      existing.history.delete(oldest);
    }
  }
  existing.rev = rev;
  existing.doc = nextDoc;
  existing.overlaps = overlaps;
  existing.updatedAt = Date.now();
  const payload: OfficialSyncBroadcast = {
    projectId: args.projectId,
    rev,
    doc: nextDoc,
    overlaps,
    fromSessionId: args.sessionId,
    fromUserId: args.userId,
    fromLabel: args.label,
  };
  emit(args.projectId, payload);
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
  return () => {
    set!.delete(listener);
    if (set!.size === 0) st.listeners.delete(projectId);
    const next = (st.subscriberCounts.get(projectId) ?? 1) - 1;
    st.subscriberCounts.set(projectId, Math.max(0, next));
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

