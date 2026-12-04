"use client";

import type { OfficialEditorAssetRow } from "@/lib/official-project-editor-state";
import { officialPresenceLabel } from "@/lib/official-presence";
import { normalizePresenceSessionId } from "@/lib/official-presence";
import {
  officialApplySyncDocumentToScene,
  officialClientApplySyncDocument,
  officialMergeOverlapLists,
  officialPruneResolvedOverlaps,
  officialSyncDocumentFrom,
  officialSyncHash,
  OFFICIAL_SYNC_THROTTLE_MS,
  type OfficialSyncDocument,
  type OfficialSyncOverlap,
  type OfficialSyncResolveChoice,
} from "@/lib/official-scene-sync";
import type { ProjectSceneV2, ResultsV2 } from "@luxsim/project-io";
import { useCallback, useEffect, useRef, useState } from "react";

export type OfficialSceneSyncLatest = {
  name: string;
  scene: ProjectSceneV2;
  results: ResultsV2;
  assets: OfficialEditorAssetRow[];
};

export type OfficialSceneSyncApply = {
  name: string;
  scene: ProjectSceneV2;
  results: ResultsV2;
  assets: OfficialEditorAssetRow[];
  overlaps: OfficialSyncOverlap[];
  fromOthers: boolean;
};

type Payload = {
  rev: number;
  doc: OfficialSyncDocument | null;
  overlaps: OfficialSyncOverlap[];
  fromSessionId?: string;
  fromUserId?: string;
  fromLabel?: string;
  subscriberCount?: number;
  unsavedVersusFile?: boolean;
};

function newSessionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID().replace(/-/g, "");
  }
  return `s${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
}

export function useOfficialSceneSync(opts: {
  projectId: string;
  enabled: boolean;
  getLatest: () => OfficialSceneSyncLatest;
  apply: (next: OfficialSceneSyncApply) => void;
}): {
  overlaps: OfficialSyncOverlap[];
  flush: () => Promise<OfficialSyncOverlap[]>;
  resolve: (overlap: OfficialSyncOverlap, choice: OfficialSyncResolveChoice) => Promise<boolean>;
  markSaved: () => Promise<void>;
  lastEditorLiveUnsaved: boolean;
} {
  const { projectId, enabled, getLatest, apply } = opts;
  const [overlaps, setOverlaps] = useState<OfficialSyncOverlap[]>([]);
  const [subscriberCount, setSubscriberCount] = useState(0);
  const [unsavedVersusFile, setUnsavedVersusFile] = useState(false);
  const overlapsRef = useRef<OfficialSyncOverlap[]>([]);
  const sessionIdRef = useRef("");
  if (!sessionIdRef.current) sessionIdRef.current = newSessionId();
  const baseRevRef = useRef(0);
  const baseDocRef = useRef<OfficialSyncDocument | null>(null);
  const baselineHashRef = useRef<string>("");
  const readyRef = useRef(false);
  const flushRef = useRef<() => Promise<OfficialSyncOverlap[]>>(async () => []);
  const applyRef = useRef(apply);
  const getLatestRef = useRef(getLatest);
  applyRef.current = apply;
  getLatestRef.current = getLatest;

  const setOpenOverlaps = useCallback((next: OfficialSyncOverlap[]) => {
    overlapsRef.current = next;
    setOverlaps(next);
  }, []);

  const applyMeta = useCallback((payload: Payload) => {
    if (typeof payload.subscriberCount === "number") setSubscriberCount(payload.subscriberCount);
    if (typeof payload.unsavedVersusFile === "boolean") setUnsavedVersusFile(payload.unsavedVersusFile);
  }, []);

  const localDoc = useCallback((): OfficialSyncDocument => {
    const latest = getLatestRef.current();
    return officialSyncDocumentFrom(latest);
  }, []);

  const adopt = useCallback(
    (payload: Payload, fromOthers: boolean) => {
      applyMeta(payload);
      if (!payload.doc) {
        baseRevRef.current = payload.rev;
        if (payload.overlaps) setOpenOverlaps(payload.overlaps);
        return;
      }
      const latest = getLatestRef.current();
      const local = officialSyncDocumentFrom(latest);
      const base = baseDocRef.current ?? local;
      const result = officialClientApplySyncDocument({
        base,
        local,
        remote: payload.doc,
        remoteUserId: payload.fromUserId ?? "",
        remoteLabel: payload.fromLabel ?? "",
      });
      const mergedOverlaps = officialPruneResolvedOverlaps(
        result.doc,
        officialMergeOverlapLists(payload.overlaps ?? [], result.overlaps)
      );
      baseRevRef.current = payload.rev;
      if (!result.changed) {
        baseDocRef.current = payload.doc;
        baselineHashRef.current = officialSyncHash(local);
        setOpenOverlaps(mergedOverlaps);
        return;
      }
      const scene = officialApplySyncDocumentToScene(latest.scene, result.doc);
      applyRef.current({
        name: result.doc.name,
        scene,
        results: result.doc.results,
        assets: result.doc.assets,
        overlaps: mergedOverlaps,
        fromOthers,
      });
      baseDocRef.current = result.doc;
      baselineHashRef.current = officialSyncHash(result.doc);
      setOpenOverlaps(mergedOverlaps);
    },
    [applyMeta, setOpenOverlaps]
  );

  const publish = useCallback(async () => {
    if (!readyRef.current) return overlapsRef.current;
    const doc = localDoc();
    const hash = officialSyncHash(doc);
    if (hash === baselineHashRef.current) return overlapsRef.current;
    const sessionId = normalizePresenceSessionId(sessionIdRef.current) ?? sessionIdRef.current;
    const res = await fetch(`/api/projects/${projectId}/sync`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId, baseRev: baseRevRef.current, doc }),
    });
    if (!res.ok) return overlapsRef.current;
    const payload = (await res.json()) as Payload;
    if (!payload.doc) return overlapsRef.current;
    const same = officialSyncHash(payload.doc) === hash && (payload.overlaps?.length ?? 0) === 0;
    if (same) {
      baseRevRef.current = payload.rev;
      baseDocRef.current = payload.doc;
      baselineHashRef.current = hash;
      applyMeta(payload);
      setOpenOverlaps(payload.overlaps ?? []);
      return overlapsRef.current;
    }
    adopt({ ...payload, fromLabel: payload.fromLabel ?? officialPresenceLabel({ name: "", email: "" }).label }, false);
    return overlapsRef.current;
  }, [adopt, applyMeta, localDoc, projectId]);

  flushRef.current = publish;

  useEffect(() => {
    if (!enabled) {
      readyRef.current = false;
      setOpenOverlaps([]);
      setSubscriberCount(0);
      setUnsavedVersusFile(false);
      return;
    }
    const sessionId = sessionIdRef.current;
    let cancelled = false;
    let source: EventSource | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    async function join() {
      try {
        const res = await fetch(`/api/projects/${projectId}/sync`);
        if (!res.ok || cancelled) return;
        const payload = (await res.json()) as Payload;
        if (cancelled) return;
        applyMeta(payload);
        if (payload.doc) {
          adopt(payload, true);
        } else {
          const doc = localDoc();
          baseRevRef.current = 0;
          baseDocRef.current = doc;
          baselineHashRef.current = officialSyncHash(doc);
        }
        readyRef.current = true;
      } catch {
        if (!cancelled) readyRef.current = true;
      }
    }

    void join();

    try {
      source = new EventSource(
        `/api/projects/${projectId}/sync/stream?sessionId=${encodeURIComponent(sessionId)}`
      );
      source.onmessage = (event) => {
        if (cancelled) return;
        try {
          const payload = JSON.parse(event.data) as Payload;
          if (payload.fromSessionId === sessionId) return;
          if (!payload.doc) {
            applyMeta(payload);
            return;
          }
          adopt(payload, true);
        } catch {
          /* ignore a malformed frame */
        }
      };
    } catch {
      source = null;
    }

    return () => {
      cancelled = true;
      readyRef.current = false;
      if (timer) clearTimeout(timer);
      source?.close();
    };
  }, [adopt, applyMeta, enabled, localDoc, projectId, setOpenOverlaps]);

  useEffect(() => {
    if (!enabled) return;
    const doc = localDoc();
    const hash = officialSyncHash(doc);
    if (!readyRef.current || hash === baselineHashRef.current) return;
    const timer = setTimeout(() => {
      void flushRef.current();
    }, OFFICIAL_SYNC_THROTTLE_MS);
    return () => clearTimeout(timer);
  });

  const flush = useCallback(async () => {
    return flushRef.current();
  }, []);

  const resolve = useCallback(
    async (overlap: OfficialSyncOverlap, choice: OfficialSyncResolveChoice) => {
      const sessionId = normalizePresenceSessionId(sessionIdRef.current) ?? sessionIdRef.current;
      const res = await fetch(`/api/projects/${projectId}/sync/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          collection: overlap.collection,
          id: overlap.id,
          choice,
        }),
      });
      if (!res.ok) return false;
      const payload = (await res.json()) as Payload;
      if (!payload.doc) return false;
      adopt(payload, false);
      return true;
    },
    [adopt, projectId]
  );

  const markSaved = useCallback(async () => {
    const res = await fetch(`/api/projects/${projectId}/sync/saved`, { method: "POST" });
    if (!res.ok) return;
    const payload = (await res.json()) as { unsavedVersusFile?: boolean; subscriberCount?: number };
    if (typeof payload.subscriberCount === "number") setSubscriberCount(payload.subscriberCount);
    if (typeof payload.unsavedVersusFile === "boolean") setUnsavedVersusFile(payload.unsavedVersusFile);
  }, [projectId]);

  return {
    overlaps,
    flush,
    resolve,
    markSaved,
    lastEditorLiveUnsaved: Boolean(enabled && unsavedVersusFile && subscriberCount === 1),
  };
}
