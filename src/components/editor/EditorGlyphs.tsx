/** LUXSIM-branded toolbar glyphs (not third-party CAD icons). */

export function IconSelect({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M4 4l7 16 2-7 7-2L4 4z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconDrawRoom({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="5" y="7" width="14" height="12" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="5" cy="7" r="1.5" fill="currentColor" />
      <circle cx="19" cy="7" r="1.5" fill="currentColor" />
      <circle cx="19" cy="19" r="1.5" fill="currentColor" />
    </svg>
  );
}

export function IconCalibrate({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M4 12h16M12 4v16" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="7" cy="12" r="2" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="17" cy="12" r="2" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

export function IconRect({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="6" y="8" width="12" height="10" stroke="currentColor" strokeWidth="1.6" strokeDasharray="3 2" />
    </svg>
  );
}

export function IconViewTop({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="5" y="5" width="14" height="14" stroke="currentColor" strokeWidth="1.6" />
      <path d="M5 12h14M12 5v14" stroke="currentColor" strokeWidth="0.8" opacity="0.5" />
    </svg>
  );
}

export function IconView3d({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M12 4L20 9v6l-8 5-8-5V9l8-5z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconViewElevation({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M6 18V8l6-4 6 4v10" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M9 18v-5h6v5" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

export function IconModeConstruction({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M4 18V9l8-5 8 5v9H4z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M9 18v-4h6v4" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

export function IconModeLight({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M12 4v3M8 5l2 2M16 5l-2 2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M8 14h8l-1 6H9l-1-6z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M7 14c0-2.8 2.2-5 5-5s5 2.2 5 5" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

export function IconModeCalculation({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="5" y="4" width="14" height="16" rx="1" stroke="currentColor" strokeWidth="1.6" />
      <path d="M8 8h8M8 12h3M13 12h3M8 16h8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function IconModeExport({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M12 4v10M8 10l4 4 4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5 18h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function IconAddWindow({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="5" y="4" width="14" height="16" stroke="currentColor" strokeWidth="1.6" />
      <path d="M5 12h14M12 4v16" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

export function IconAddDoor({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="6" y="3" width="12" height="18" stroke="currentColor" strokeWidth="1.6" />
      <path d="M18 21c0-6.6-5.4-12-12-12" stroke="currentColor" strokeWidth="1.4" />
      <line x1="18" y1="21" x2="8" y2="11" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

export function IconAddSkylight({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="4" y="4" width="16" height="16" stroke="currentColor" strokeWidth="1.6" />
      <rect x="8" y="8" width="8" height="8" stroke="currentColor" strokeWidth="1.4" />
      <path d="M8 12h8M12 8v8" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}
export function IconAddFurniture({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="4" y="10" width="16" height="8" stroke="currentColor" strokeWidth="1.6" />
      <path d="M6 10V7h12v3M7 18v2M17 18v2" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

export function IconDrawOutdoorArea({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M4 9h10l6 4v5H4V9z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeDasharray="4 2"
      />
      <path d="M7 6h8M9 4v4M13 4v4" stroke="currentColor" strokeWidth="1.3" />
      <circle cx="4" cy="9" r="1.15" fill="currentColor" />
      <circle cx="14" cy="9" r="1.15" fill="currentColor" />
      <circle cx="20" cy="13" r="1.15" fill="currentColor" />
      <circle cx="20" cy="18" r="1.15" fill="currentColor" />
      <circle cx="4" cy="18" r="1.15" fill="currentColor" />
    </svg>
  );
}

export function IconDrawRoad({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M6 3 L9 21 M18 3 L15 21 M12 5 L12 8 M12 11 L12 14 M12 17 L12 20"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <path
        d="M4 4 L8 4 M16 4 L20 4 M5 20 L9 20 M15 20 L19 20"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.7"
      />
    </svg>
  );
}

export function IconDrawEscapeRoute({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M4 18 L8 10 L12 14 L16 6 L20 12"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="20" cy="12" r="1.5" fill="currentColor" />
    </svg>
  );
}

export function IconDrawAntiPanicArea({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M5 6h14v12H5V6z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeDasharray="3 2"
      />
      <path d="M9 12h6M12 9v6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function IconDrawTaskArea({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M5 7h9l5 5v5H5V7z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeDasharray="3 2"
      />
      <circle cx="5" cy="7" r="1.2" fill="currentColor" />
      <circle cx="14" cy="7" r="1.2" fill="currentColor" />
      <circle cx="19" cy="12" r="1.2" fill="currentColor" />
      <circle cx="19" cy="17" r="1.2" fill="currentColor" />
      <circle cx="5" cy="17" r="1.2" fill="currentColor" />
    </svg>
  );
}

export function IconDrawCalcSurface({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M4 8h11l5 4v5H4V8z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeDasharray="2 2"
      />
      <path d="M7 5h8" stroke="currentColor" strokeWidth="1.4" />
      <path d="M9 3v4M13 3v4" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}


export function IconDrawVerticalCalcSurface({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M7 4v16M17 4v16"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M7 6h10v12H7z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeDasharray="2 2"
      />
      <path d="M4 20h16" stroke="currentColor" strokeWidth="1.3" opacity="0.7" />
    </svg>
  );
}

export function IconDrawTiltedCalcSurface({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M3 18L10 6h11v12H3z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeDasharray="2 2"
      />
      <path d="M10 6l7 12" stroke="currentColor" strokeWidth="1.4" opacity="0.85" />
      <path d="M5 16h6" stroke="currentColor" strokeWidth="1.3" opacity="0.7" />
    </svg>
  );
}

export function IconPlaceUgrObserver({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="14" r="3.2" stroke="currentColor" strokeWidth="1.6" />
      <path d="M12 4v6.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M9 7.5h6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity="0.85" />
      <path d="M7 19.5h10" stroke="currentColor" strokeWidth="1.3" opacity="0.65" />
    </svg>
  );
}

