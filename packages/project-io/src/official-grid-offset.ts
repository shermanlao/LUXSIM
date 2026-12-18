import type { RoomV2 } from "./types";

/**
 * Workplane grid shift for a real room. Calculation objects that reuse a room's
 * settings through synthetic rooms (ids containing "__", such as task areas,
 * calculation surfaces, and anti-panic areas) keep their own default grid.
 */
export function roomWorkplaneGridOffsets(
  room: Pick<RoomV2, "id" | "calc">
): { offsetXM?: number; offsetYM?: number } | null {
  if (typeof room.id === "string" && room.id.includes("__")) return null;
  const x = room.calc?.gridOffsetXM;
  const y = room.calc?.gridOffsetYM;
  const out: { offsetXM?: number; offsetYM?: number } = {};
  if (typeof x === "number" && Number.isFinite(x) && x !== 0) out.offsetXM = x;
  if (typeof y === "number" && Number.isFinite(y) && y !== 0) out.offsetYM = y;
  return out.offsetXM !== undefined || out.offsetYM !== undefined ? out : null;
}
