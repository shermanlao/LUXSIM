/**
 * Official Polygon-array copy. This mode places fixtures equally along the
 * selected room's closed outline, or along an optional custom path picked on
 * the plan.
 */

/**
 * Spacing X, Spacing Y, and wall offset stay disabled in Polygon mode: the
 * official polygon places fixtures equally on the room outline or a custom
 * path. An inset, wall offset, or a second ring would be a different layout
 * model, not this Polygon array.
 */
export const POLYGON_ARRAY_UNUSED_FIELDS_REASON =
  "Spacing X, Spacing Y and wall offset are used by Rectangular arrays. Polygon mode places fixtures equally on the room outline or a custom path, so those fields stay disabled. / 間距 X、間距 Y 與離牆用於矩形排列。多邊形模式把燈具等距放在房間輪廓或自訂路徑上，因此這些欄位會停用。";

/**
 * Rotation stays editable in Polygon mode. With Alignment off (default), it is
 * the absolute fixture heading, as in Line and Circle modes. With Align to path
 * or Aim inward, it is an added offset in degrees on top of the path heading.
 */
export const POLYGON_ARRAY_ROTATION_REASON =
  "Rotation is the absolute fixture heading when Alignment is off (default), as in Line and Circle modes. When Alignment is Align to path or Aim inward, Rotation is an added offset in degrees on that heading. / 對齊關閉（預設）時，旋轉是燈具的絕對朝向，與直線和圓形模式相同。選擇沿路徑切線或朝內時，旋轉是加在該朝向上的角度偏移。";

/** Official Alignment control labels (EN/ZH via tx). */
export const POLYGON_ARRAY_ALIGNMENT_LABEL =
  "Alignment / 對齊";

export const POLYGON_ARRAY_ALIGNMENT_OFF =
  "Absolute rotation / 絕對旋轉";

export const POLYGON_ARRAY_ALIGNMENT_TANGENT =
  "Align to path / 沿路徑切線";

export const POLYGON_ARRAY_ALIGNMENT_INWARD =
  "Aim inward / 朝內";

/**
 * Shown when Aim inward is selected on an open custom path: there is no
 * defined interior, so official placement uses the path tangent instead of
 * inventing an inward heading.
 */
export const POLYGON_ARRAY_INWARD_OPEN_STATUS =
  "Aim inward needs a closed path. This open path uses Align to path (tangent) instead. / 朝內需要封閉路徑。此開放路徑改用沿路徑切線。";

export { POLYGON_ARRAY_PICK_HINT as POLYGON_ARRAY_HINT } from "./polygon-array-pick";
