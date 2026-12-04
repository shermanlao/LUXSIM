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
  flush: () => Promise<void>;
} {
  const { projectId, enabled, getLatest, apply } = opts;
  const [overlaps, setOverlaps] = useState<OfficialSyncOverlap[]>([]);
  const sessionIdRef = useRef("");
  if (!sessionIdRef.current) sessionIdRef.current = newSessionId();
  const baseRevRef = useRef(0);
  const baseDocRef = useRef<OfficialSyncDocument | null>(null);
  const baselineHashRef = useRef<string>("");
  const readyRef = useRef(false);
  const flushRef = useRef<() => Promise<void>>(async () => undefined);
  const applyRef = useRef(apply);
  const getLatestRef = useRef(getLatest);
  applyRef.current = apply;
  getLatestRef.current = getLatest;

  const localDoc = useCallback((): OfficialSyncDocument => {
    const latest = getLatestRef.current();
    return officialSyncDocumentFrom(latest);
  }, []);

  const adopt = useCallback(
    (payload: Payload, fromOthers: boolean) => {
      if (!payload.doc) {
        baseRevRef.current = payload.rev;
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
        setOverlaps(mergedOverlaps);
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
      setOverlaps(mergedOverlaps);
    },
    []
  );

  const publish = useCallback(async () => {
    if (!readyRef.current) return;
    const doc = localDoc();
    const hash = officialSyncHash(doc);
    if (hash === baselineHashRef.current) return;
    const sessionId = normalizePresenceSessionId(sessionIdRef.current) ?? sessionIdRef.current;
    const res = await fetch(`/api/projects/${projectId}/sync`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId, baseRev: baseRevRef.current, doc }),
    });
    if (!res.ok) return;
    const payload = (await res.json()) as Payload;
    if (!payload.doc) return;
    const same = officialSyncHash(payload.doc) === hash && (payload.overlaps?.length ?? 0) === 0;
    if (same) {
      baseRevRef.current = payload.rev;
      baseDocRef.current = payload.doc;
      baselineHashRef.current = hash;
      setOverlaps(payload.overlaps ?? []);
      return;
    }
    adopt({ ...payload, fromLabel: payload.fromLabel ?? officialPresenceLabel({ name: "", email: "" }).label }, false);
  }, [adopt, localDoc, projectId]);

  flushRef.current = publish;

  useEffect(() => {
    if (!enabled) {
      readyRef.current = false;
      setOverlaps([]);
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
          if (!payload.doc) return;
          if (payload.fromSessionId === sessionId) return;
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
  }, [adopt, enabled, localDoc, projectId]);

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
    await flushRef.current();
  }, []);

  return { overlaps, flush };
}
