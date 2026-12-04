"use client";

/** Official branded cover used on the framed click-to-play and in the share preview. */
export function OfficialEmbedCover({
  projectName,
  playLabel,
  onPlay,
  decorative = false,
  showChrome = false,
  viewOnlyLabel,
}: {
  projectName?: string | null;
  playLabel: string;
  onPlay?: () => void;
  /** Preview only: not a real control, and does not load the editor. */
  decorative?: boolean;
  /** Include compact LUXSIM header chrome (for the share-panel preview). */
  showChrome?: boolean;
  viewOnlyLabel?: string;
}) {
  const name = (projectName ?? "").trim();
  const heading = name || "LUXSIM";
  const play = (
    <span className="official-embed-cover__play" aria-hidden={decorative}>
      <svg viewBox="0 0 24 24" width="28" height="28" focusable="false">
        <path d="M8 5.5v13l11-6.5z" fill="currentColor" />
      </svg>
    </span>
  );

  return (
    <div className={`official-embed-cover${showChrome ? " official-embed-cover--window" : ""}`}>
      {showChrome && (
        <div className="official-embed-cover__chrome">
          <span className="official-embed-cover__wordmark display">
            LUX<span>SIM</span>
          </span>
          {viewOnlyLabel ? (
            <span className="official-embed-cover__view-only">{viewOnlyLabel}</span>
          ) : null}
        </div>
      )}
      <div className="official-embed-cover__body">
        <p className="official-embed-cover__name display">{heading}</p>
        {decorative ? (
          <div className="official-embed-cover__play-wrap">
            {play}
            <span className="official-embed-cover__play-label">{playLabel}</span>
          </div>
        ) : (
          <button
            type="button"
            className="official-embed-cover__play-wrap official-embed-cover__play-wrap--button"
            onClick={onPlay}
            aria-label={playLabel}
          >
            {play}
            <span className="official-embed-cover__play-label">{playLabel}</span>
          </button>
        )}
      </div>
    </div>
  );
}
