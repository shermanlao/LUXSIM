/**
 * Official path-array Alignment labels shared by Line, Circle, and Polygon.
 * EN/ZH via tx() / localizeBilingualText.
 */

/** Fixture heading relative to the path. Default / omitted is off. */
export type ArrayPathAlignment = "off" | "tangent" | "inward";

export const ARRAY_PATH_ALIGNMENT_LABEL = "Alignment / 對齊";

export const ARRAY_PATH_ALIGNMENT_OFF = "Absolute rotation / 絕對旋轉";

export const ARRAY_PATH_ALIGNMENT_TANGENT = "Align to path / 沿路徑切線";

export const ARRAY_PATH_ALIGNMENT_INWARD = "Aim inward / 朝內";

/**
 * Shown when Aim inward is selected on an open Line (or open Polygon path):
 * there is no defined interior, so official placement uses the path tangent.
 */
export const ARRAY_PATH_INWARD_OPEN_STATUS =
  "Aim inward needs a closed path. This open path uses Align to path (tangent) instead. / 朝內需要封閉路徑。此開放路徑改用沿路徑切線。";
