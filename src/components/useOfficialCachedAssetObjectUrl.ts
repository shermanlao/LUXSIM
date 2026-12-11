"use client";

import { useEffect, useState } from "react";
import {
  officialReadCachedAssetFile,
  officialWriteCachedAssetFile,
} from "@/lib/official-project-open-cache";

/**
 * Resolve a plan/underlay file to a blob URL from the official project-open
 * cache when present, otherwise fetch once, cache the blob, and use that.
 */
export function useOfficialCachedAssetObjectUrl(opts: {
  scopeUserId: string | null;
  projectId: string;
  assetId: string | null;
  networkUrl: string | null;
}): string | null {
  const { scopeUserId, projectId, assetId, networkUrl } = opts;
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;

    async function run() {
      if (!networkUrl || !assetId) {
        setUrl(null);
        return;
      }
      if (scopeUserId) {
        const cached = await officialReadCachedAssetFile(scopeUserId, projectId, assetId);
        if (cancelled) return;
        if (cached) {
          objectUrl = URL.createObjectURL(cached);
          setUrl(objectUrl);
          return;
        }
      }
      try {
        const res = await fetch(networkUrl);
        if (!res.ok) {
          if (!cancelled) setUrl(networkUrl);
          return;
        }
        const blob = await res.blob();
        if (scopeUserId) {
          void officialWriteCachedAssetFile({
            userId: scopeUserId,
            projectId,
            assetId,
            blob,
            contentType: blob.type,
          });
        }
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      } catch {
        if (!cancelled) setUrl(networkUrl);
      }
    }

    void run();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [scopeUserId, projectId, assetId, networkUrl]);

  return url;
}
