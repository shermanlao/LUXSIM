import type { OfficialWindowHostKind } from "./types";

/** Span of a window or door along a host wall. */
export type OfficialOpeningSpan = {
  hostKind: OfficialWindowHostKind;
  hostId: string;
  wallIndex: number;
  offsetM: number;
  widthM: number;
};

export const OFFICIAL_OPENING_OVERLAP_EPS_M = 1e-4;

function interval(opening: Pick<OfficialOpeningSpan, "offsetM" | "widthM">): { lo: number; hi: number } {
  const half = opening.widthM / 2;
  return { lo: opening.offsetM - half, hi: opening.offsetM + half };
}

/** True when two openings share a host wall and their widths overlap. */
export function officialOpeningsOverlap(a: OfficialOpeningSpan, b: OfficialOpeningSpan): boolean {
  if (a.hostKind !== b.hostKind || a.hostId !== b.hostId || a.wallIndex !== b.wallIndex) return false;
  const A = interval(a);
  const B = interval(b);
  return A.lo < B.hi - OFFICIAL_OPENING_OVERLAP_EPS_M && B.lo < A.hi - OFFICIAL_OPENING_OVERLAP_EPS_M;
}
