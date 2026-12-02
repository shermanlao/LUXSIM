"use client";

import { useLocalizedText } from "@/components/AppLangProvider";
import {
  OFFICIAL_EMBED_UNAVAILABLE_BODY_EN,
  OFFICIAL_EMBED_UNAVAILABLE_BODY_ZH,
  OFFICIAL_EMBED_UNAVAILABLE_TITLE_EN,
  OFFICIAL_EMBED_UNAVAILABLE_TITLE_ZH,
} from "@/lib/official-embed";

export function OfficialEmbedUnavailable() {
  const { tx } = useLocalizedText();
  return (
    <div className="official-embed-unavailable flex flex-1 items-center justify-center px-6 py-12">
      <div className="max-w-lg text-center space-y-3">
        <h1 className="display text-2xl tracking-tight">
          {tx(`${OFFICIAL_EMBED_UNAVAILABLE_TITLE_EN} / ${OFFICIAL_EMBED_UNAVAILABLE_TITLE_ZH}`)}
        </h1>
        <p className="text-sm text-[var(--muted)]">
          {tx(`${OFFICIAL_EMBED_UNAVAILABLE_BODY_EN} / ${OFFICIAL_EMBED_UNAVAILABLE_BODY_ZH}`)}
        </p>
      </div>
    </div>
  );
}
