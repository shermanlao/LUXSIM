"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useLocalizedText } from "@/components/AppLangProvider";
import { OfficialEmbedCover } from "@/components/embed/OfficialEmbedCover";
import {
  officialEmbedShowsClickToPlayCover,
  officialIsFramedWindow,
} from "@/lib/official-embed";

/**
 * When /embed/ is shown inside an iframe, visitors see an official cover
 * first and the read-only editor loads only after they click Play.
 * A top-level /embed/ tab opens the existing view directly.
 */
export function OfficialEmbedClickToPlay({
  projectName,
  children,
}: {
  projectName: string;
  children: ReactNode;
}) {
  const { tx } = useLocalizedText();
  const [framed, setFramed] = useState(true);
  const [played, setPlayed] = useState(false);

  useEffect(() => {
    setFramed(officialIsFramedWindow(window));
  }, []);

  if (officialEmbedShowsClickToPlayCover(framed, played)) {
    return (
      <OfficialEmbedCover
        projectName={projectName}
        playLabel={tx("Play / 播放")}
        onPlay={() => setPlayed(true)}
      />
    );
  }

  return <>{children}</>;
}
