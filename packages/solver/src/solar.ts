/**
 * Design-assist solar geometry (no weather file).
 * Civil local time is interpreted in the given IANA zone offset as a fixed
 * UTC offset for Asia/Hong_Kong (UTC+8 year-round; no DST).
 */

export const DEFAULT_SITE_LATITUDE_DEG = 22.3193;
export const DEFAULT_SITE_LONGITUDE_DEG = 114.1694;
/** Scene +Y points to geographic north when this is 0. Positive = north clockwise from +Y. */
export const DEFAULT_NORTH_DEG_CW_FROM_POS_Y = 0;
export const DEFAULT_DAYLIGHT_TIME_ZONE = "Asia/Hong_Kong";
/** Design midday default (civil local Asia/Hong_Kong). */
export const DEFAULT_DAYLIGHT_DATE_LOCAL = "2026-06-21";
export const DEFAULT_DAYLIGHT_TIME_LOCAL = "12:00";

export type SolarPosition = {
  /** Elevation above horizon (rad). Negative when below horizon. */
  elevationRad: number;
  /** Geographic azimuth from north, clockwise (rad), [0, 2π). */
  azimuthRadFromNorthCw: number;
  elevationDeg: number;
  azimuthDegFromNorthCw: number;
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/** Julian day for civil calendar date at 0h UT. */
function julianDayUt(year: number, month: number, day: number, hourUt: number): number {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  const dayFrac = day + hourUt / 24;
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + dayFrac + B - 1524.5;
}

/**
 * Solar position at a site for civil local date/time.
 * For Asia/Hong_Kong, civil local = UTC+8 (no daylight-saving).
 */
export function solarPosition(args: {
  latitudeDeg: number;
  longitudeDeg: number;
  /** YYYY-MM-DD civil local */
  dateLocal: string;
  /** HH:mm or HH:mm:ss civil local */
  timeLocal: string;
  /** Fixed offset hours east of UTC. Default +8 for Asia/Hong_Kong. */
  utcOffsetHours?: number;
}): SolarPosition {
  const lat = clamp(args.latitudeDeg, -90, 90) * (Math.PI / 180);
  const lon = clamp(args.longitudeDeg, -180, 180);
  const utcOff = Number.isFinite(args.utcOffsetHours) ? args.utcOffsetHours! : 8;
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(args.dateLocal.trim());
  const tm = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(args.timeLocal.trim());
  const year = dm ? Number(dm[1]) : 2026;
  const month = dm ? Number(dm[2]) : 6;
  const day = dm ? Number(dm[3]) : 21;
  const hourL = tm ? Number(tm[1]) : 12;
  const minL = tm ? Number(tm[2]) : 0;
  const secL = tm && tm[3] ? Number(tm[3]) : 0;
  const hourUt = hourL + minL / 60 + secL / 3600 - utcOff;

  const jd = julianDayUt(year, month, day, hourUt);
  const n = jd - 2451545.0;
  // Mean longitude / anomaly (deg)
  const L = (280.46 + 0.9856474 * n) % 360;
  const g = ((357.528 + 0.9856003 * n) % 360) * (Math.PI / 180);
  const lambda =
    (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * (Math.PI / 180);
  const epsilon = (23.439 - 0.0000004 * n) * (Math.PI / 180);
  const alpha = Math.atan2(Math.cos(epsilon) * Math.sin(lambda), Math.cos(lambda));
  const delta = Math.asin(Math.sin(epsilon) * Math.sin(lambda));
  const gmst = (18.697374558 + 24.06570982441908 * n) % 24;
  const lstHours = (gmst + lon / 15 + 24) % 24;
  const lst = lstHours * (Math.PI / 12);
  const H = lst - alpha;

  const elev = Math.asin(
    Math.sin(lat) * Math.sin(delta) + Math.cos(lat) * Math.cos(delta) * Math.cos(H)
  );
  const az = Math.atan2(
    -Math.cos(delta) * Math.sin(H),
    Math.cos(lat) * Math.sin(delta) - Math.sin(lat) * Math.cos(delta) * Math.cos(H)
  );
  const azCw = (az + 2 * Math.PI) % (2 * Math.PI);

  return {
    elevationRad: elev,
    azimuthRadFromNorthCw: azCw,
    elevationDeg: (elev * 180) / Math.PI,
    azimuthDegFromNorthCw: (azCw * 180) / Math.PI,
  };
}

/**
 * Unit vector in scene coordinates pointing toward the sun.
 * Scene: +X right, +Y plan-forward, +Z up.
 * northDegCwFromPosY: geographic north measured clockwise from scene +Y.
 */
export function sunDirectionScene(
  solar: SolarPosition,
  northDegCwFromPosY: number
): { x: number; y: number; z: number } | null {
  if (!(solar.elevationRad > 0)) return null;
  const north = (northDegCwFromPosY * Math.PI) / 180;
  // Geographic azimuth CW from north → scene azimuth CW from +Y
  const azScene = solar.azimuthRadFromNorthCw - north;
  const ce = Math.cos(solar.elevationRad);
  return {
    x: Math.sin(azScene) * ce,
    y: Math.cos(azScene) * ce,
    z: Math.sin(solar.elevationRad),
  };
}
