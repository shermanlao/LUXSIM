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

export const POLYGON_ARRAY_ROTATION_REASON =
  "Rotation is the fixture orientation, as in Line and Circle modes. Fixtures are not aimed along the tangent or inward. / 旋轉是燈具朝向，與直線和圓形模式相同。燈具不會沿切線或朝內對準。";

export { POLYGON_ARRAY_PICK_HINT as POLYGON_ARRAY_HINT } from "./polygon-array-pick";
