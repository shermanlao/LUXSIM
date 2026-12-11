import type { Vec2 } from "@luxsim/project-io";

/** Official Circle-array click-to-pick state on the Top plan. */
export type CirclePickState = {
  centre: Vec2 | null;
};

export const EMPTY_CIRCLE_PICK: CirclePickState = { centre: null };

/**
 * Spacing X, Spacing Y, and wall offset stay disabled in Circle mode: the
 * official circle places fixtures equally on one ring. A second ring or a
 * radial pitch would be a different layout model, not this Circle array.
 */
export const CIRCLE_ARRAY_UNUSED_FIELDS_REASON =
  "Spacing X, Spacing Y and wall offset are used by Rectangular arrays. Circle mode places fixtures equally on one circle, so those fields stay disabled. / 間距 X、間距 Y 與離牆用於矩形排列。圓形模式把燈具等距放在一個圓上，因此這些欄位會停用。";

export const CIRCLE_ARRAY_ROTATION_REASON =
  "Rotation is always the start angle of the first point (0° is +X) and does not move when only Alignment changes. With Absolute rotation (default), it is also the fixture heading; fixtures are not aimed at the centre or along the tangent. Align to path aims along the circle tangent; Aim inward aims toward the centre. When alignment is on, Rotation is not reused as a heading offset. / 旋轉一律是第一點的起始角（0° 為 +X），只改對齊不會移動位置。絕對旋轉（預設）時，它同時是燈具朝向；燈具不會朝圓心或沿切線對準。沿路徑切線會沿圓切線對準；朝內會指向圓心。對齊開啟時，旋轉不會再當作朝向偏移。";

export const CIRCLE_ARRAY_PICK_HINT =
  "Click once on the Top plan to set the circle centre. A later click replaces the centre. Esc cancels an unwanted centre pick without leaving fullscreen and returns to the room-centre fallback. If you do not pick a centre, Count, Radius and Rotation still place the circle on the room centre. Radius is the value shown in the Radius field. / 在俯視圖上點一下設定圓心。之後再點會取代圓心。Esc 可取消不想要的圓心點選，而不會離開全螢幕，並回到房間中心後備。若沒有點選圓心，盞數、半徑與旋轉仍會以房間中心放置圓形。半徑以半徑欄顯示的數值為準。";

/** True once a centre has been picked. */
export function isCircleCentrePicked(
  state: CirclePickState
): state is { centre: Vec2 } {
  return state.centre != null;
}

/**
 * CAD rule: one click sets the centre. A later click replaces it.
 * There is no two-click radius pick.
 */
export function applyCircleCentrePick(_state: CirclePickState, click: Vec2): CirclePickState {
  return { centre: { x: click.x, y: click.y } };
}

export function cancelCirclePick(): CirclePickState {
  return EMPTY_CIRCLE_PICK;
}

/**
 * Esc while Circle pick is available: clear a picked (unwanted) centre and
 * return to the room-centre fallback. When no centre is picked, let a
 * fullscreen handler see the key.
 */
export function circlePickEscapeAction(state: CirclePickState): "cancel-pick" | "pass" {
  return isCircleCentrePicked(state) ? "cancel-pick" : "pass";
}
