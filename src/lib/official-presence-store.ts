import {
  isPresenceSessionStale,
  PRESENCE_SSE_GRACE_MS,
  summarizePresencePeople,
  type PresencePerson,
  type PresenceSession,
} from "@/lib/official-presence";

type Listener = (people: PresencePerson[]) => void;

const EXPLICIT_LEAVE_BLOCK_MS = 30_000;

type PresenceStoreState = {
  sessions: Map<string, Map<string, PresenceSession>>;
  listeners: Map<string, Set<Listener>>;
  pendingLeaves: Map<string, ReturnType<typeof setTimeout>>;
  explicitLeaves: Map<string, number>;
};

const globalKey = "__luxsimOfficialPresenceStore";

function state(): PresenceStoreState {
  const g = globalThis as typeof globalThis & { [globalKey]?: PresenceStoreState };
  if (!g[globalKey]) {
    g[globalKey] = {
      sessions: new Map(),
      listeners: new Map(),
      pendingLeaves: new Map(),
      explicitLeaves: new Map(),
    };
  }
  return g[globalKey];
}

function projectSessions(projectId: string): Map<string, PresenceSession> {
  const store = state();
  let map = store.sessions.get(projectId);
  if (!map) {
    map = new Map();
    store.sessions.set(projectId, map);
  }
  return map;
}

function pruneProject(projectId: string, now = Date.now()): boolean {
  const map = state().sessions.get(projectId);
  if (!map) return false;
  let changed = false;
  for (const [sessionId, session] of map) {
    if (isPresenceSessionStale(session.lastSeenAt, now)) {
      map.delete(sessionId);
      changed = true;
    }
  }
  if (map.size === 0) state().sessions.delete(projectId);
  return changed;
}

function emit(projectId: string): PresencePerson[] {
  const people = listProjectPresence(projectId);
  const listeners = state().listeners.get(projectId);
  if (listeners) {
    for (const listener of listeners) listener(people);
  }
  return people;
}

export function listProjectPresence(projectId: string, now = Date.now()): PresencePerson[] {
  pruneProject(projectId, now);
  const map = state().sessions.get(projectId);
  return summarizePresencePeople(map ? map.values() : [], now);
}

export function touchProjectPresence(session: Omit<PresenceSession, "lastSeenAt"> & { lastSeenAt?: number }): PresencePerson[] {
  const now = session.lastSeenAt ?? Date.now();
  const leaveKey = `${session.projectId}:${session.sessionId}`;
  const blockedUntil = state().explicitLeaves.get(leaveKey);
  if (blockedUntil && now - blockedUntil < EXPLICIT_LEAVE_BLOCK_MS) {
    return listProjectPresence(session.projectId, now);
  }
  state().explicitLeaves.delete(leaveKey);
  const pending = state().pendingLeaves.get(leaveKey);
  if (pending) {
    clearTimeout(pending);
    state().pendingLeaves.delete(leaveKey);
  }
  const map = projectSessions(session.projectId);
  map.set(session.sessionId, {
    sessionId: session.sessionId,
    projectId: session.projectId,
    userId: session.userId,
    name: session.name,
    email: session.email,
    lastSeenAt: now,
  });
  pruneProject(session.projectId, now);
  return emit(session.projectId);
}

export function leaveProjectPresence(projectId: string, sessionId: string, explicit = false): PresencePerson[] {
  const leaveKey = `${projectId}:${sessionId}`;
  const pending = state().pendingLeaves.get(leaveKey);
  if (pending) {
    clearTimeout(pending);
    state().pendingLeaves.delete(leaveKey);
  }
  if (explicit) state().explicitLeaves.set(leaveKey, Date.now());
  const map = state().sessions.get(projectId);
  if (map?.delete(sessionId)) {
    if (map.size === 0) state().sessions.delete(projectId);
    return emit(projectId);
  }
  return listProjectPresence(projectId);
}

/** SSE drop: keep the tab present briefly so a refresh can reconnect. */
export function scheduleProjectPresenceLeave(projectId: string, sessionId: string, graceMs = PRESENCE_SSE_GRACE_MS): void {
  const leaveKey = `${projectId}:${sessionId}`;
  const existing = state().pendingLeaves.get(leaveKey);
  if (existing) clearTimeout(existing);
  const timer = setTimeout(() => {
    state().pendingLeaves.delete(leaveKey);
    leaveProjectPresence(projectId, sessionId);
  }, graceMs);
  state().pendingLeaves.set(leaveKey, timer);
}

export function subscribeProjectPresence(projectId: string, listener: Listener): () => void {
  const store = state();
  let set = store.listeners.get(projectId);
  if (!set) {
    set = new Set();
    store.listeners.set(projectId, set);
  }
  set.add(listener);
  return () => {
    set!.delete(listener);
    if (set!.size === 0) store.listeners.delete(projectId);
  };
}

/** Test helper: clear in-memory presence. Not used by the app routes. */
export function resetOfficialPresenceStoreForTests(): void {
  const store = state();
  for (const timer of store.pendingLeaves.values()) clearTimeout(timer);
  store.sessions.clear();
  store.listeners.clear();
  store.pendingLeaves.clear();
  store.explicitLeaves.clear();
}

