import { STOREY_METRICS_EXPLANATION } from "@luxsim/project-io";
import { localizeBilingualText, type AppLang } from "@/lib/app-lang";
import { LINE_ARRAY_PICK_HINT, LINE_ARRAY_ROTATION_REASON, LINE_ARRAY_SPACING_Y_REASON } from "@/lib/line-array-pick";
import {
  ARRAY_PATH_ALIGNMENT_INWARD,
  ARRAY_PATH_ALIGNMENT_LABEL,
  ARRAY_PATH_ALIGNMENT_OFF,
  ARRAY_PATH_ALIGNMENT_TANGENT,
} from "@/lib/array-path-alignment";
import {
  CIRCLE_ARRAY_PICK_HINT,
  CIRCLE_ARRAY_ROTATION_REASON,
  CIRCLE_ARRAY_UNUSED_FIELDS_REASON,
} from "@/lib/circle-array-pick";
import {
  POLYGON_ARRAY_ALIGNMENT_INWARD,
  POLYGON_ARRAY_ALIGNMENT_LABEL,
  POLYGON_ARRAY_ALIGNMENT_OFF,
  POLYGON_ARRAY_ALIGNMENT_TANGENT,
  POLYGON_ARRAY_HINT,
  POLYGON_ARRAY_INWARD_OPEN_STATUS,
  POLYGON_ARRAY_ROTATION_REASON,
  POLYGON_ARRAY_UNUSED_FIELDS_REASON,
} from "@/lib/polygon-array";
import { AUTOMATIC_PLACEMENT_HINT } from "@/lib/automatic-placement";
import { PLAN_ISOLUX_HINT } from "@/lib/plan-isolux-display";

export type UiTipSeed = {
  helpKey: string;
  title: string;
  titleZh: string;
  body: string;
  /** When omitted, Traditional Chinese is taken from a bilingual body pair. */
  bodyZh?: string;
};

export type OfficialTipCopy = {
  helpKey: string;
  title: string;
  body: string;
};

export type OfficialTipOverride = {
  title: string;
  body: string;
  titleZh?: string;
  bodyZh?: string;
};

/**
 * Resolve official help-tip copy for the selected app language.
 * Custom admin overrides (title/body different from the seed English) are shown
 * as stored, unless they also include titleZh/bodyZh.
 */
export function resolveOfficialTip(
  helpKey: string,
  lang: AppLang,
  override?: OfficialTipOverride | null
): OfficialTipCopy | null {
  const seed = UI_TIPS.find((tip) => tip.helpKey === helpKey);
  if (!seed) return null;
  const customized =
    override != null && (override.title !== seed.title || override.body !== seed.body);
  if (customized && override) {
    if (lang === "zh" && override.titleZh && override.bodyZh) {
      return { helpKey, title: override.titleZh, body: override.bodyZh };
    }
    return { helpKey, title: override.title, body: override.body };
  }
  if (lang === "zh") {
    return {
      helpKey,
      title: seed.titleZh,
      body: seed.bodyZh ?? localizeBilingualText("zh", seed.body),
    };
  }
  return {
    helpKey,
    title: seed.title,
    // When bodyZh is provided, body may contain mid-string bilingual labels;
    // do not split it. Otherwise body is a single official EN/ZH pair.
    body: seed.bodyZh ? seed.body : localizeBilingualText("en", seed.body),
  };
}

export const UI_TIPS: UiTipSeed[] = [
  {
    helpKey: "tool.drawRoom",
    title: "Draw room (CAD)",
    titleZh: "畫房（CAD）",
    body: "Left-click each corner. Type a length in mm to lock the next point onto a circle around the last corner. After the first corner, a Curve radius (mm) field appears: enter a radius to draw the next wall as a circular arc (empty keeps a straight wall). When a radius is entered, choose Bulge left or Bulge right under the field (relative to the direction from the previous point to the next point; default left). This is not Fillet corner. Shift constrains to 90°. Click near the first point (or press Enter when the pointer is within the close snap) to close the room. Closing uses the exact start point. Esc cancels; Backspace clears the typed length in one press, then removes the last corner. With a DXF underlay, or a converted DWG underlay, official Top picks snap to endpoints, midpoints, intersections of displayed segments, and the nearest point on a segment within 8 CSS pixels, except when the pointer is within the close snap of the first vertex.",
    bodyZh: "逐點左鍵點選房間角點。輸入毫米長度，可把下一點鎖在上一角點的圓周上。有上一個角點後會出現曲線半徑（毫米）欄：輸入半徑可把下一邊畫成圓弧（空白則為直線）。輸入半徑後，可在欄位下選「向左凸」或「向右凸」（以由上一點指向下一點的方向為準；預設向左凸）。這不是圓角工具。按住 Shift 可限制為 90°。點近第一點（或指標在閉合吸附範圍內時按 Enter）即可閉合房間。閉合會使用精確起點。Esc 取消；Backspace 第一次清除已輸入的長度，再按則刪除上一角點。有 DXF 底圖，或已轉換的 DWG 底圖時，官方俯視點選會吸附端點、中點、顯示描線的交點，以及 8 個 CSS 像素內線段上的最近点；但指標已在第一頂點閉合吸附範圍內時除外。",
  },
  {
    helpKey: "tool.drawStoreyContour",
    title: "Draw storey contour",
    titleZh: "樓層輪廓",
    body: "Draw the floor-plate outline of the current storey by clicking corners, the same way as Draw room: type a length in mm to lock the next point, use Curve radius for an arc wall and choose Bulge left or Bulge right under it, Shift constrains to 90°, click near the first point (or press Enter when the pointer is within the close snap) to close, Esc cancels, and Backspace clears a typed length then the last corner. Closing a valid outline creates or replaces the storey contour as one step; it is not a room, so it does not appear in the room list, luminaire schedule, or calculation. Invalid outlines (fewer than 3 unique corners, self-crossing, or area below 0.01 m²) are refused. You can still draw rooms directly without a contour. Undo and Redo include contour edits.",
    bodyZh: "以與畫房相同的方式，點選角點、輸入曲線半徑並在其下選「向左凸」或「向右凸」畫弧牆，繪製目前樓層的樓板外輪廓：輸入毫米長度鎖定下一點，Shift 限制為 90°，點近第一點（或在閉合吸附範圍內按 Enter）閉合，Esc 取消，Backspace 先清除已輸入長度再刪除上一角點。閉合有效輪廓時，會以一個步驟建立或取代樓層輪廓；它不是房間，不會出現在房間列表、燈具表或計算中。無效輪廓（少於 3 個不重複角點、自交，或面積小於 0.01 m²）會被拒絕。沒有輪廓仍可直接畫房。復原與重做包含輪廓編輯。",
  },
  {
    helpKey: "tool.drawOutdoorArea",
    title: "Draw outdoor area",
    titleZh: "畫室外區域",
    body: "On the Calculation tab, click corners on the Top plan to draw an outdoor calculation area on the active storey. Type a length in mm to lock the next point; Shift constrains to 90°. Click near the first point (or Enter within the close snap) to close. Esc cancels an unfinished pick without exiting fullscreen. The area is not a room: no walls or ceiling. Self-crossing, empty, or below 0.01 m² areas are refused. In the Outdoor areas panel, select an area to rename it, set calc height / grid spacing / maintenance factor, or delete it. Changing height, grid, or MF clears that storey’s outdoor results until you Calc again. Calc storey / Calc all calculate each outdoor area with direct horizontal illuminance only (no enclosure interreflection), clipped to the polygon. Results appear on the Calculation results strip. View-only and embed can see outdoor areas and results but cannot draw or edit them.",
    bodyZh: "在 Calculation 分頁，於俯視圖點選角點，在目前樓層畫室外計算區域。輸入毫米長度可鎖定下一點；Shift 限制為 90°。點近第一點（或在閉合吸附範圍內按 Enter）閉合。Esc 取消未完成點選，不會退出全螢幕。室外區域不是房間：無牆無天花。自交、空白或低於 0.01 m² 會被拒絕。可在「室外區域」面板選取區域以重新命名、設定計算高度／網格間距／維護係數，或刪除。改高度、網格或維護係數會清除該樓層室外結果，需再計算。Calc storey／Calc all 只以直接水平照度計算各室外區域（無圍護互反射），並裁切到多邊形內。結果顯示在計算結果列。唯讀／嵌入可看見室外區域與結果，但不能繪製或編輯。",
  },
  {
    helpKey: "tool.placeObtrusiveObserver",
    title: "Place obtrusive observer",
    titleZh: "放置溢光觀測點",
    body: "On the Calculation tab, open Outdoor areas and click Place obtrusive observer. Click once on Top to place a facade/neighbour check point. Height is in millimetres (default 1500). Calc storey/all compute vertical Ev with an assist 25 lx check (design assist only — not CIE 150 / EN certification). Set floodlight Aim tilt on the Light tab.",
    bodyZh: "在 Calculation 分頁開啟「室外區域」，按「放置溢光觀測點」。於俯視圖點一下放置立面／鄰舍檢查點。高度為毫米（預設 1500）。Calc storey／all 計算垂直 Ev，並有 25 lx 輔助檢查（僅設計輔助，非 CIE 150／EN 認證）。投光瞄準傾角在 Light 分頁設定。",
  },
  {
    helpKey: "tool.drawRoad",
    title: "Draw road",
    titleZh: "畫道路",
    body: "On the Calculation tab, open Road and click Draw road. On the Top plan click the start and end of the centre line. Set carriageway width in millimetres (default 7000 = 7 m). Esc cancels an unfinished pick. Roads are not rooms; this slice calculates direct horizontal illuminance on the carriageway only. Select a road to rename it, change width, set calc height / grid spacing / MF / q0 (simplified Lavg≈q0·Ēm), or delete it. Changing those clears that storey’s road results until you Calc again (not road observer luminance / EN 13201).",
    bodyZh: "在 Calculation 分頁開啟「道路」，按「畫道路」。於俯視圖點選中心線起點與終點。以毫米設定車道寬度（預設 7000 = 7 米）。Esc 取消未完成點選。道路不是房間；本段只計算車道上的直接水平照度。選取道路可重新命名、改寬度、設定計算高度／網格間距／維護係數／q0（簡化 Lavg≈q0·Ēm）或刪除；改這些會清除該樓層道路結果，需再計算（非道路觀測點亮度／EN 13201）。",
  },
  {
    helpKey: "tool.drawEscapeRoute",
    title: "Draw escape route",
    titleZh: "畫逃生路線",
    body: "On the Calculation tab, open Emergency. Select a room, then Draw escape route. Click centre-line points on Top inside the room; Enter finishes; Esc cancels. Set route width in millimetres (default 2000). Mark fixtures as Emergency only or Both before calculating.",
    bodyZh: "在 Calculation 分頁開啟「緊急照明」。先選房間，再按「畫逃生路線」。於俯視圖房間內點選中心線點；Enter 完成；Esc 取消。以毫米設定路線寬度（預設 2000）。計算前請將燈具標為「只作緊急」或「正常與緊急」。",
  },
  {
    helpKey: "tool.drawAntiPanicArea",
    title: "Draw anti-panic area",
    titleZh: "畫防恐慌區域",
    body: "On the Calculation tab, open Emergency. Select a room, then Draw anti-panic area. Click corners on Top inside the room and close on the start. Esc cancels. Select an area to rename it, set grid spacing, or delete it; changing grid spacing clears that storey’s anti-panic results until you Calc again. Calc storey / all compute direct floor illuminance from emergency fixtures with an assist 0.5 lx check (design assist only — not certification).",
    bodyZh: "在 Calculation 分頁開啟「緊急照明」。先選房間，再按「畫防恐慌區域」。於俯視圖房間內點選角點並閉合起點。Esc 取消。選取區域可重新命名、設定網格間距或刪除；改網格間距會清除該樓層防恐慌結果，需再計算。Calc storey／all 以緊急燈具計算地面直接照度，並有 0.5 lx 輔助檢查（僅設計輔助，非認證）。",
  },
  {
    helpKey: "tool.drawTaskArea",
    title: "Draw task area",
    titleZh: "畫作業區",
    body: "With a room selected, click corners on the Top plan to draw a task area on that room’s workplane. Type a length in mm to lock the next point; Shift constrains to 90°. Click near the first point (or Enter within the close snap) to close. Esc cancels an unfinished pick without exiting fullscreen. The polygon must stay inside the room (edge counts as inside). Self-crossing, empty, or too-small areas are refused. Rename or delete a selected task area in Calculation properties. Calc room / storey / all calculate each task area with the same grid and inset as the workplane, clipped to the polygon. Results appear on the Calculation results strip beside the room workplane figures.",
    bodyZh: "先選取房間，再於俯視圖點選角點，在該房工作面上畫作業區。輸入毫米長度可鎖定下一點；Shift 限制為 90°。點近第一點（或在閉合吸附範圍內按 Enter）閉合。Esc 取消未完成的點選，不會退出全螢幕。多邊形須落在房間內（邊線視為在內）。自交、空白或過小的區域會被拒絕。可在計算屬性中重新命名或刪除已選作業區。Calc room／storey／all 會以與工作面相同的網格與內縮計算各作業區，並裁切到多邊形內。結果會顯示在計算結果列，與房間工作面數值並列。",
  },
  {
    helpKey: "tool.drawCalcSurface",
    title: "Draw calculation surface",
    titleZh: "畫計算面",
    body: "With a room selected, click corners on the Top plan to draw a horizontal calculation surface at a typed height (millimetres; stored in metres). Type a length in mm to lock the next point; Shift constrains to 90°. Click near the first point to close. Esc cancels an unfinished pick without exiting fullscreen. Height is clamped from 0 through the room height. Distinct from task areas (workplane-only) and from the automatic ceiling grid. Normals face upward into the useful lit volume.",
    bodyZh: "先選取房間，再於俯視圖點選角點，以毫米輸入高度（內部以米儲存）畫水平計算面。輸入毫米長度可鎖定下一點；Shift 限制為 90°。點近第一點閉合。Esc 取消未完成點選且不退出全螢幕。高度限制在 0 至房間高度。與作業區（僅工作面）及自動天花網格不同。法線向上，朝向有用受光空間。",
  },
  {
    helpKey: "tool.drawTiltedCalcSurface",
    title: "Draw tilted calculation surface",
    titleZh: "繪製傾斜計算面",
    body: "With a room selected, click corners on the Top plan to draw a tilted calculation surface (simple polygon). Type a millimetre length to lock the next point; Shift constrains to 90°. Click near the first point to close. Esc cancels an unfinished pick without exiting fullscreen. Set reference height (mm), tilt from horizontal (0–89°), and plan heading of the slope (0° = +Y, clockwise) in Calculation properties. Normals are perpendicular to the plane and face into the useful lit volume (upward-biased). Distinct from horizontal and vertical calculation surfaces.",
    bodyZh: "先選取房間，再於俯視圖點選角點畫傾斜計算面（簡單多邊形）。輸入毫米長度可鎖定下一點；Shift 限制為 90°。點近第一點閉合。Esc 取消未完成點選且不退出全螢幕。在計算屬性設定參考高度（毫米）、相對水平傾角（0–89°）與平面坡向（0° = +Y，順時針）。法線垂直於平面，朝向有用受光空間（偏向上）。與水平及垂直計算面不同。",
  },
  {
    helpKey: "tool.drawVerticalCalcSurface",
    title: "Draw vertical calculation surface",
    titleZh: "繪製垂直計算面",
    body: "With a room selected, draw an open plan line or polyline on the Top plan. Click points; type a millimetre length to lock the next point; Shift constrains to 90°. Enter or double-click finishes (minimum two points). Esc cancels an unfinished pick without exiting fullscreen. Bottom and top heights (mm; stored in metres) default from 0 to the room height and clamp to that range with bottom ≤ top. Normals are horizontal and face into the lit room. Additional to automatic wall surfaces.",
    bodyZh: "先選取房間，再於俯視圖畫開放平面線或折線。點選頂點；輸入毫米長度鎖定下一點；Shift 正交。Enter 或雙擊完成（至少兩點）。Esc 取消未完成點選且不退出全螢幕。底／頂高度（毫米；內部以米儲存）預設為 0 至房間高度，並限制在該範圍且底 ≤ 頂。法線水平，朝向室內受光空間。與自動牆面計算面分開，即使重合也會另計。",
  },
  {
    helpKey: "tool.addWindow",
    title: "Add window",
    titleZh: "加窗",
    body: "Click a wall in Top view to place a window. The opening sits on the room wall you click, or on the official storey contour if that is the closer wall. It is an opening in the wall, not a hole in the room polygon. Set width, height, and sill height in millimetres before placing, or edit them in Properties afterwards (bare numbers are millimetres). Drag the window along the wall to move it. Delete or Backspace removes the selected window. If two rooms share a wall, only the wall you clicked gets the opening. A window cannot overlap another window or a door on the same wall.",
    bodyZh: "在俯視圖的牆上點一下以放置窗戶。開孔會落在你點選的房間牆上；若較接近的是官方樓層輪廓，則落在該輪廓牆上。這是牆上的開孔，不是在房間多邊形上挖洞。放置前可先設定寬度、高度與窗台高度（毫米；純數字即為毫米），也可在放置後於屬性中修改。沿牆拖曳可移動窗戶。Delete 或 Backspace 會刪除已選窗戶。兩房共用牆時，只會在你點選的那一面牆上開孔。窗戶不可與同一面牆上的另一個窗戶或門重疊。",
  },
  {
    helpKey: "tool.addSkylight",
    title: "Add skylight",
    titleZh: "加天窗",
    body: "Click inside a room in Top view to place a skylight on that room’s ceiling. It is a glazed ceiling opening, not a hole in the room polygon. Set width (X) and depth (Y) in millimetres before placing, or edit them in Properties afterwards (bare numbers are millimetres). Visible light transmittance τ defaults to 0.75. Drag the skylight in plan to move it. Delete or Backspace removes the selected skylight. A skylight cannot overlap another skylight in the same room. Official doors and storey-contour openings are not daylight sources; skylights and room-wall windows are.",
    bodyZh: "在俯視圖的房間內點一下，即可在該房間天花放置天窗。這是天花上的玻璃開孔，不是在房間多邊形上挖洞。放置前可先設定寬度（X）與進深（Y）（毫米；純數字即為毫米），也可在放置後於屬性中修改。可見光穿透率 τ 預設 0.75。在平面上拖曳可移動天窗。Delete 或 Backspace 會刪除已選天窗。天窗不可與同一房間內的另一個天窗重疊。官方門與樓層輪廓開孔不是採光口；天窗與房間牆上的窗戶才是。",
  },
  {
    helpKey: "tool.addFurniture",
    title: "Add furniture",
    titleZh: "加家具",
    body: "Click inside a room in Top view to place a simple furniture box (table, chair, cabinet, or generic box). Choose the kind and size in millimetres before placing, or edit width, depth, height, rotation, name, and reflectance ρ afterwards in Properties. Drag the object in plan to move it. Delete or Backspace removes the selected object. During Calculate the box blocks direct light; with Interreflection on, the top face also uses its reflectance ρ. Older projects without furniture load unchanged.",
    bodyZh: "在俯視圖的房間內點一下，即可放置簡單家具方塊（桌子、椅子、櫃或通用方塊）。放置前可先選種類並以毫米設定尺寸，也可在屬性中修改寬度、進深、高度、旋轉、名稱與反射率 ρ。在平面上拖曳可移動物件。Delete 或 Backspace 會刪除已選物件。計算時方塊會擋直接光；開啟互反射時頂面會用其反射率 ρ。沒有家具的舊專案載入後維持不變。 計算時方塊會擋直接光；開啟互反射時頂面會用其反射率 ρ。",
  },
  {
    helpKey: "tool.addDoor",
    title: "Add door",
    titleZh: "加門",
    body: "Click a wall in Top view to place a door. The opening sits on the room wall you click, or on the official storey contour if that is the closer wall. It is an opening in the wall, not a hole in the room polygon. Set width, height, and threshold height in millimetres before placing, or edit them in Properties afterwards (bare numbers are millimetres). The default threshold is 0 mm, flush with the finished floor (the same height field as a window sill). Drag the door along the wall to move it. Delete or Backspace removes the selected door. If two rooms share a wall, only the wall you clicked gets the opening. A door cannot overlap another door or a window on the same wall.",
    bodyZh: "在俯視圖的牆上點一下以放置門。開孔會落在你點選的房間牆上；若較接近的是官方樓層輪廓，則落在該輪廓牆上。這是牆上的開孔，不是在房間多邊形上挖洞。放置前可先設定寬度、高度與門檻高度（毫米；純數字即為毫米），也可在放置後於屬性中修改。門檻預設為 0 mm，與完成地面齊平（與窗台使用同一高度欄位）。沿牆拖曳可移動門。Delete 或 Backspace 會刪除已選門。兩房共用牆時，只會在你點選的那一面牆上開孔。門不可與同一面牆上的另一道門或窗戶重疊。",
  },
  {
    helpKey: "tool.drawRect",
    title: "Rectangle L×W",
    titleZh: "矩形長×寬",
    body: "Enter length and width in millimetres (or with m / cm suffix) and create a rectangle at the storey origin (0, 0). Height comes from the standalone Room height field. After creation, select the room and drag a corner handle to stretch that vertex, or a mid-edge handle to insert a corner. Rooms and storeys are not translated by dragging the fill. Use Select / move to drag fixtures on their own. For irregular rooms, use Draw room instead.",
    bodyZh: "輸入毫米為單位的長度與寬度（也可用 m / cm 後綴），在樓層原點 (0, 0) 建立矩形。高度取自獨立的「房間高度」欄。建立後，選取房間並拖動角點控制柄可拉伸該頂點，或拖動邊中點控制柄插入角點。房間與樓層不會因拖曳填色而平移。請用「選取／移動」單獨拖動燈具。不規則房間請改用畫房。",
  },
  {
    helpKey: "tool.createRoomsFromDxf",
    title: "Create rooms from DXF",
    titleZh: "從 DXF 建立房間",
    body: "With a DXF underlay, or a converted DWG underlay that has linework, on the current storey, this first builds the storey contour from the outer boundary of the main visible linework cluster (it does not overwrite an existing contour), then looks for a room or architectural layout — not a lighting or ceiling grid — skipping door swings, ceiling-grid cells, and wall-finish boundaries — and creates rooms of at least 1 m² from closed polylines, simple closed loops, or wall-network faces on layout layers, or from room-sized closed shapes that are not a uniform small grid. A large regular grid of similar small rectangles is skipped. Official rooms are simple polygons without holes: if one room lies fully inside another with no connecting wall, only the inner room is kept. CIRCLE, ARC, ELLIPSE, SPLINE (including a spline that has only fit points), old POLYLINE, and LWPOLYLINE bulges are also traced (curves as polygons). A non-mesh 3D POLYLINE is traced in plan (Z is ignored). Paperspace entities (group 67 = 1) are not displayed, snapped, bounded, or used to create rooms. Polygon-mesh and polyface-mesh POLYLINE entities are also traced in plan (Z is ignored). A 3D extrusion (groups 210/220/230) on CIRCLE, ARC, ELLIPSE, LWPOLYLINE, and 2D POLYLINE is applied when tracing in plan. LINE, SPLINE, 3D POLYLINE, and mesh vertices stay in world coordinates; Z is still ignored after the transform. New rooms use the official defaults (maintenance factor 0.80, no EN template) and the Building Room height. Scale follows the current Calibrate scale. Existing rooms are left unchanged. If no room layout is found, the app tries AI analysis when a site administrator has enabled Room-analysis AI and saved an API key in Admin → Settings. If AI is not configured, the contour is kept and no junk rooms are added. The contour and any new rooms are one undo step.",
    bodyZh: "目前樓層若有 DXF 底圖，或已轉換並含線稿的 DWG 底圖，此指令會先依主要可見線稿叢集的外邊界建立樓層輪廓（不會覆寫既有輪廓），再尋找房間或建築佈局——不是燈光或天花網格——並從佈局圖層上的封閉多段線、簡單封閉迴路或牆網面，或不是均勻小格網的房間大小封閉形狀，建立面積至少 1 m² 的房間。大型規則的相似小矩形網格會被略過。官方房間是沒有洞的簡單多邊形：若一間房完全落在另一間內且沒有連接牆，只保留內房。CIRCLE、ARC、ELLIPSE、SPLINE（只含擬合點的樣條亦同）、舊式 POLYLINE，以及 LWPOLYLINE 凸度也會描成多邊形。非網格的 3D POLYLINE 會以平面描繪（忽略 Z）。圖紙空間實體（組碼 67 = 1）不會顯示、吸附、取界或用來建房。多邊形網與多面網 POLYLINE 也會以平面描繪（忽略 Z）。CIRCLE、ARC、ELLIPSE、LWPOLYLINE 與 2D POLYLINE 的 3D 擠出（組碼 210/220/230）在平面描繪時會套用。LINE、SPLINE、3D POLYLINE 與網格頂點維持世界座標；變換後仍忽略 Z。新房間使用官方預設（維護係數 0.80、無 EN 範本）以及「房間高度」。比例跟隨目前的校正比例。既有房間不會被改動。若找不到房間佈局，而網站管理員已在管理設定啟用房間辨認 AI 並儲存 API 金鑰，應用程式會嘗試 AI 分析。若尚未設定 AI，會保留輪廓且不會加入雜亂房間。輪廓與任何新房間為一個復原步驟。",
  },
  {
    helpKey: "tool.createStoreyContourFromPlan",
    title: "Create from plan",
    titleZh: "從圖則建立",
    body: "When the current storey’s underlay is an imported PDF or image plan (with no CAD linework), use this after Calibrate scale to build the official storey contour and official rooms from the calibrated plan. The command does not guess a scale: if the plan is not calibrated, the status bar asks you to calibrate first. An explicit run replaces a previous official contour and does not change rooms already on the storey. If no valid outer outline can be found, the status bar says so, and any existing contour and rooms are left unchanged — no rooms are invented. If the contour is found but no valid rooms are found, the contour is kept or written and the status bar says that no rooms were found; no fake rooms are added. Auto-created rooms must be at least 1 m², and official rooms stay simple polygons without holes. If some rooms are found locally, leftover space inside the storey contour may still be sent to Room-analysis AI when a site administrator has enabled it; if no layout is found, the same AI is tried for the whole contour. The wait dialog shows Creating storey and rooms from plan… / 正在從圖則建立樓層與房間…, then Analysing rooms… / 正在辨認房間… when AI runs. Hidden on a DXF or converted DWG underlay, where Create rooms from DXF stays the official path.",
    bodyZh: "若目前樓層的底圖是已匯入的 PDF 或圖像圖則（沒有 CAD 描線），請先用「校正比例」設定實際距離，再使用此指令從已校正的圖則建立官方樓層輪廓與官方房間。指令不會自行猜測比例：尚未校正時，狀態列會提示先校正。明確再執行會取代先前的官方輪廓，但不會改寫該層既有房間。若找不到有效外廓，狀態列會說明，既有輪廓與房間維持不變，也不會發明房間。若已找到輪廓但找不到有效房間，會保留或寫入輪廓，並在狀態列說明沒有找到房間，不會新增無效房間。自動建立的房間面積須至少 1 m²，官方房間仍是無洞的簡單多邊形。若已從圖則找到部分房間，且網站管理員已啟用房間辨認 AI，仍可再辨認樓層輪廓內尚未覆蓋的空間；若找不到佈局，也會在已啟用 AI 時交由 AI 辨認整段輪廓。等待對話框會顯示「Creating storey and rooms from plan…／正在從圖則建立樓層與房間…」，若再進行 AI 辨認則顯示「Analysing rooms…／正在辨認房間…」。在 DXF 或已轉換的 DWG 底圖上不會顯示此指令，仍請使用「從 DXF 建立房間」。",
  },
  {
    helpKey: "tool.unionRooms",
    title: "Union rooms",
    titleZh: "聯集房間",
    body: "With Select idle, click Union rooms, then choose two rooms on the current storey. If a room is already selected, it is the first (surviving) room and you only pick the second. The first room keeps its name, maintenance factor, EN template, height, and other properties; the second is removed after a successful union. Rooms may overlap in area or share an edge. The command is refused when the rooms are on different storeys, are missing, only touch at a point or not at all, or the union would contain a hole or would not be a single simple room. Esc cancels the pick. Alignment is not included.",
    bodyZh: "在選取閒置時按「聯集房間」，再於目前樓層選兩間房。若已選一間，它會作為第一間（保留的）房間，只需再選第二間。第一間保留名稱、維護係數、EN 範本、高度與其他屬性；聯集成功後第二間會被移除。兩房可重疊或共用一邊。若房間不在同一樓層、缺失、只在一點相觸或完全不相接，或聯集結果會出現洞或不是單一簡單房間，指令會被拒絕。Esc 取消點選。此指令不含對齊。",
  },
  {
    helpKey: "tool.subtractRooms",
    title: "Subtract rooms",
    titleZh: "減去房間",
    body: "With Select idle, click Subtract rooms, then choose two rooms on the current storey. If a room is already selected, it is the first (kept) room and you only pick the cutter. The first room keeps its name, maintenance factor, EN template, height, and other properties; its outline becomes first minus second as a single simple ring. The cutter stays in place and is not deleted. The command is refused when the rooms are on different storeys, are missing, are the same room, do not overlap in area (edge-touch or disjoint is not a cut), or the result would be empty, would split into two or more pieces, would contain a hole, would cross itself, would have fewer than 3 unique vertices, or would have area below 0.01 m². Fixtures of the kept room whose XY no longer lie in the cut outline are unassigned; cutter fixtures are unchanged. Luminaires are not deleted. Esc cancels the pick. Alignment is not included.",
    bodyZh: "在選取閒置時按「減去房間」，再於目前樓層選兩間房。若已選一間，它會作為第一間（保留的）房間，只需再選切割房。第一間保留名稱、維護係數、EN 範本、高度與其他屬性；輪廓變成「第一間減第二間」的單一簡單環。切割房留在原處，不會被刪除。若房間不在同一樓層、缺失、是同一間、面積沒有重疊（只貼邊或分離不算切割），或結果為空、裂成多塊、含洞、自交、少於 3 個不重複頂點，或面積小於 0.01 m²，指令會被拒絕。保留房內 XY 已不在切割後輪廓內的燈具會取消房間歸屬；切割房燈具不變。燈具本身不會被刪除。Esc 取消點選。此指令不含對齊。",
  },
  {
    helpKey: "tool.intersectRooms",
    title: "Intersect rooms",
    titleZh: "相交房間",
    body: "With Select idle, click Intersect rooms, then choose two rooms on the current storey. If a room is already selected, it is the first (kept) room and you only pick the second. The first room keeps its name, maintenance factor, EN template, height, and other properties; its outline becomes the overlapping area as a single simple ring. The second room is removed after a successful intersect. The command is refused when the rooms are on different storeys, are missing, are the same room, do not overlap in area (edge-touch or disjoint is not an intersection), or the result would be empty, would split into two or more pieces, would contain a hole, would cross itself, would have fewer than 3 unique vertices, or would have area below 0.01 m². Fixtures of either room that still lie in the intersection are assigned to the surviving room; fixtures that fall outside stay on the storey with their room assignment cleared. Luminaires are not deleted. Esc cancels the pick. Alignment is not included.",
    bodyZh: "在選取閒置時按「相交房間」，再於目前樓層選兩間房。若已選一間，它會作為第一間（保留的）房間，只需再選第二間。第一間保留名稱、維護係數、EN 範本、高度與其他屬性；輪廓變成重疊區域的單一簡單環。相交成功後第二間會被移除。若房間不在同一樓層、缺失、是同一間、面積沒有重疊（只貼邊或分離不算相交），或結果為空、裂成多塊、含洞、自交、少於 3 個不重複頂點，或面積小於 0.01 m²，指令會被拒絕。仍位於相交區域內的任一房燈具會歸給保留房；落在外面的燈具留在該樓層並清除房間歸屬。燈具本身不會被刪除。Esc 取消點選。此指令不含對齊。",
  },
  {
    helpKey: "tool.xorRooms",
    title: "XOR rooms",
    titleZh: "互斥房間",
    body: "With Select idle, click XOR rooms, then choose two rooms on the current storey. If a room is already selected, it is the first (kept) room and you only pick the second. The first room keeps its name, maintenance factor, EN template, height, and other properties; its outline becomes the symmetric difference (first XOR second) as a single simple ring. The second room is removed after a successful XOR. The command is refused when the rooms are on different storeys, are missing, are the same room, do not overlap in area (edge-touch or disjoint is not an XOR), or the result would be empty, would split into two or more pieces (typical when both rooms have a remainder), would contain a hole (including a room strictly inside the other), would cross itself, would have fewer than 3 unique vertices, or would have area below 0.01 m². A bite that shares the outer boundary can succeed as a single ring. Fixtures of either room that still lie in the XOR outline are assigned to the surviving room; fixtures that fall outside stay on the storey with their room assignment cleared. Luminaires are not deleted. Esc cancels the pick. Alignment is not included.",
    bodyZh: "在選取閒置時按「互斥房間」，再於目前樓層選兩間房。若已選一間，它會作為第一間（保留的）房間，只需再選第二間。第一間保留名稱、維護係數、EN 範本、高度與其他屬性；輪廓變成對稱差（第一間 XOR 第二間）的單一簡單環。成功後第二間會被移除。若房間不在同一樓層、缺失、是同一間、面積沒有重疊（只貼邊或分離不算 XOR），或結果為空、裂成多塊（兩房都有剩餘時很常見）、含洞（包括一房完全在另一房內）、自交、少於 3 個不重複頂點，或面積小於 0.01 m²，指令會被拒絕。沿著外邊界咬去一塊、仍是單一環時可以成功。仍位於 XOR 輪廓內的燈具會歸給保留房；外面的燈具留在該樓層並清除房間歸屬。燈具本身不會被刪除。Esc 取消點選。此指令不含對齊。",
  },
  {
    helpKey: "tool.alignRooms",
    title: "Align rooms",
    titleZh: "對齊房間",
    body: "With Select idle, click Align rooms, then choose two rooms on the current storey. First pick an alignment: Left, Right, Top, Bottom, H centre, or V centre (Left is the default). If a room is already selected, it is the reference and stays put; you only pick the room to move. The second room is translated so the matching edge or centre of its bounding box lines up with the reference; its shape does not change. Both rooms are kept. Fixtures assigned to the moved room follow the same translation. Luminaires are not deleted. The command is refused when the rooms are on different storeys, are missing, are the same room, the room is already aligned, or the move would cross itself, would have fewer than 3 unique vertices, or would have area below 0.01 m². Esc cancels the pick. Even spacing / distribute is not included.",
    bodyZh: "在選取閒置時按「對齊房間」，再於目前樓層選兩間房。先選對齊方式：左、右、上、下、水平中心或垂直中心（預設為左）。若已選一間，它是參考房且不會移動，只需再選要移動的房間。第二間會平移，使其外接矩形的對應邊或中心與參考房對齊；形狀不變。兩房都會保留。已歸屬於被移動房間的燈具會跟隨同一平移。燈具本身不會被刪除。若房間不在同一樓層、缺失、是同一間、已經對齊，或移動後會自交、少於 3 個不重複頂點，或面積小於 0.01 m²，指令會被拒絕。Esc 取消點選。此指令不含均勻分布。",
  },
  {
    helpKey: "tool.distributeRooms",
    title: "Distribute rooms",
    titleZh: "均勻分布房間",
    body: "With Select idle, click Distribute rooms, then click at least three rooms on the current storey and press Enter. First pick an axis: Horizontal or Vertical (Horizontal is the default). If a room is already selected, it is the first room in the set. Rooms are ordered by the leading edge of the bounding box (min X or min Y). The first and last rooms in that order stay put; interior rooms translate so the gaps between consecutive bounding boxes are equal. Shapes do not change. Fixtures assigned to a moved room follow the same translation. Luminaires are not deleted. The command is refused when the rooms are on different storeys, a room is missing, fewer than three rooms are selected, the rooms are already evenly spaced, or a move would cross itself, would have fewer than 3 unique vertices, or would have area below 0.01 m². Esc cancels the pick. Clicking the button again cancels.",
    bodyZh: "在選取閒置時按「均勻分布房間」，再於目前樓層至少點選三間房並按 Enter。先選軸向：水平或垂直（預設為水平）。若已選一間，它會作為集合中的第一間。房間依外接矩形的領先邊（最小 X 或最小 Y）排序。該順序的第一間與最後一間不動；中間的房間平移，使相鄰外接矩形之間的空隙相等。形狀不變。已歸屬於被移動房間的燈具會跟隨同一平移。燈具本身不會被刪除。若房間不在同一樓層、有房間缺失、選取少於三間、已經等距，或移動後會自交、少於 3 個不重複頂點，或面積小於 0.01 m²，指令會被拒絕。Esc 取消點選。再按一次按鈕也會取消。",
  },
  {
    helpKey: "tool.filletCorner",
    title: "Fillet corner",
    titleZh: "圓角",
    body: "With Select idle, click Fillet corner, enter a radius in millimetres, and click a corner handle of a room on the current storey. If a room is already selected, you only pick the corner; otherwise pick the room first, then the corner. A mid-edge insert handle is not a fillet target. The sharp vertex is replaced by a tessellated circular arc. A straight wall can be filleted against an existing arc; official rooms stay plain polygons with no stored bulge. The command is refused when the radius is 0 or negative, the room or corner is missing, the room is on another storey, the corner is already straight, the radius is too large for the adjacent edges or arcs, or the result would cross itself, would have fewer than 3 unique vertices, would have area below 0.01 m², or would not be a single simple room. Fixtures assigned to the room whose XY no longer lie in the filleted outline have their room assignment cleared; fixtures still inside keep their assignment and are not moved. Luminaires are not deleted. Esc cancels the pick. Clicking the button again cancels. Use Fillet all corners to fillet every remaining sharp corner of one room in one command.",
    bodyZh: "在選取閒置時按「圓角」，輸入毫米半徑，再點目前樓層某房間的角點控制柄。若已選房間，只需再選角點；否則先選房間再選角點。邊中點的插入控制柄不是圓角目標。尖角會被換成以多邊形逼近的圓弧。直線牆可對既有圓弧做圓角；官方房間仍是普通多邊形，不儲存凸度。若半徑為 0 或負值、房間或角點缺失、房間在其他樓層、該角已是直線、半徑對相鄰邊或弧太大，或結果會自交、少於 3 個不重複頂點、面積小於 0.01 m²，或不是單一簡單房間，指令會被拒絕。XY 已不在圓角後輪廓內的燈具會取消房間歸屬；仍在內部的燈具保留歸屬且不會被移動。燈具本身不會被刪除。Esc 取消點選。再按一次按鈕也會取消。若要一次處理房間剩餘的全部尖角，請用「全部圓角」。",
  },
  {
    helpKey: "tool.filletAllCorners",
    title: "Fillet all corners",
    titleZh: "全部圓角",
    body: "With Select idle, click Fillet all corners and enter a radius in millimetres (or with an m / cm suffix; a bare number is millimetres) in the same radius field used by Fillet corner. If a room on the current storey is already selected, the command applies immediately; you do not pick a corner handle. If no room is selected, click a room on the current storey to apply. Mid-edge insert handles are not targets. Already-straight or already-filleted corners are skipped; remaining sharp corners, including line–arc and arc–arc junctions, are filleted in one result polygon, computed against the original outline. The room stays a simple polygon. The command is all-or-nothing: it is refused, with no partial fillet, when the radius is 0 or negative, the room is missing, the room is on another storey, every remaining corner is already straight (no sharp corner to fillet), the radius is too large for the adjacent edges or arcs (including when two fillets would overlap on the same edge or arc), or the result would cross itself, would have fewer than 3 unique vertices, would have area below 0.01 m², or would not be a single simple room. Fixtures assigned to the room whose XY no longer lie in the filleted outline have their room assignment cleared; fixtures still inside keep their assignment and are not moved. Luminaires are not deleted. Esc, or clicking the button again, cancels the pick.",
    bodyZh: "在選取閒置時按「全部圓角」，並在與「圓角」相同的半徑欄輸入毫米半徑（也可用 m / cm 後綴；純數字視為毫米）。若已選目前樓層的房間，指令會立即套用，不必再點角點控制柄。若尚未選房間，請在目前樓層點選一間房。邊中點插入控制柄不是目標。已是直線或已做圓角的角會略過；剩餘尖角（包括線–弧與弧–弧交接）會依原始輪廓一次算成一個結果多邊形。房間仍是簡單多邊形。此指令採全部成功或全部拒絕：若半徑為 0 或負值、房間缺失、房間在其他樓層、剩餘角都已是直線（沒有可做的尖角）、半徑對相鄰邊或弧太大（包括同一邊或弧上兩段圓角會重疊），或結果會自交、少於 3 個不重複頂點、面積小於 0.01 m²，或不是單一簡單房間，則不會做部分圓角。XY 已不在圓角後輪廓內的燈具會取消房間歸屬；仍在內部的燈具保留歸屬且不會被移動。燈具本身不會被刪除。Esc，或再按一次按鈕，會取消點選。",
  },
  {
    helpKey: "tool.roomHeight",
    title: "Room height",
    titleZh: "房間高度",
    body: "Standalone ceiling height in millimetres, under Building (default 2800). Visible before a room exists, and used for the next room you draw or create. If a room is selected, changing it also updates that room’s ceiling. Other rooms stay as they are.",
    bodyZh: "獨立的樓底高度，單位毫米，位於「建築」之下（預設 2800）。在尚未有房間時即可看到，並用於你接下來繪製或建立的房間。若已選一間房，更改此值也會更新該房樓底。其他房間維持原樣。",
  },
  {
    helpKey: "tool.copyStorey",
    title: "Copy storey",
    titleZh: "複製樓層",
    body: "Copies the current storey into a new storey in the same building. The source storey is left unchanged. The copy is named Copy of {name} (or Copy of {name} 2, 3, … if that name is taken) and is placed immediately above the source at source elevation + source storey height, so the new floor does not overlap the source slab. If another storey already occupies that elevation, the copy steps up by the source storey height until a free slot is found. Rooms are copied with the same plan polygons, heights, materials, maintenance factor, EN targets, and other official properties, but with new ids. Luminaires on the source storey are copied with the same plan position, mounting height, rotation, and photometry reference; room assignments are remapped to the new rooms. Underlays and calculation results are not copied — run Calculate on the new storey. After a successful copy, the new storey is selected. Ctrl+Z undoes the copy as one step.",
    bodyZh: "把目前樓層複製為同一建築中的新樓層。來源樓層維持不變。複本命名為「Copy of {名稱}」（若已占用則為 Copy of {名稱} 2、3，…），並放在來源樓層正上方，標高為來源標高加來源樓層高度，因此新樓板不會與來源樓板重疊。若該標高已被其他樓層占用，會再依來源樓層高度往上找空位。房間會複製相同平面多邊形、高度、物料、維護係數、EN 目標與其他官方屬性，但使用新識別碼。來源樓層上的燈具會複製相同平面位置、安裝高度、旋轉與配光參照；房間歸屬會對應到新房間。底圖與計算結果不會複製——請在新樓層再按計算。複製成功後會選取新樓層。Ctrl+Z 可把整個複製作為一步復原。",
  },
  {
    helpKey: "tool.storeyHeight",
    title: "Storey elevation and height",
    titleZh: "樓層標高與高度",
    body: STOREY_METRICS_EXPLANATION,
    bodyZh: "樓層標高是此樓層的樓面高度。樓層高度是樓面至上一樓面的間距（預設 3.0 m）。新增樓層會把下一層放在此樓層標高加樓層高度之處。房間高度是房間內部的樓底高度（預設 2800 mm）。相差的 0.2 m 留給樓板／結構——不會自動建模。更改這些數值不會移動其他樓層或既有房間。",
  },
  {
    helpKey: "tool.lineArray",
    title: "Line array",
    titleZh: "直線排列",
    body: `${localizeBilingualText("en", LINE_ARRAY_PICK_HINT)} ${localizeBilingualText("en", LINE_ARRAY_ROTATION_REASON)} ${localizeBilingualText("en", ARRAY_PATH_ALIGNMENT_LABEL)}: ${localizeBilingualText("en", ARRAY_PATH_ALIGNMENT_OFF)}; ${localizeBilingualText("en", ARRAY_PATH_ALIGNMENT_TANGENT)}. ${localizeBilingualText("en", LINE_ARRAY_SPACING_Y_REASON)}`,
    bodyZh: `${localizeBilingualText("zh", LINE_ARRAY_PICK_HINT)} ${localizeBilingualText("zh", LINE_ARRAY_ROTATION_REASON)} ${localizeBilingualText("zh", ARRAY_PATH_ALIGNMENT_LABEL)}：${localizeBilingualText("zh", ARRAY_PATH_ALIGNMENT_OFF)}；${localizeBilingualText("zh", ARRAY_PATH_ALIGNMENT_TANGENT)}。${localizeBilingualText("zh", LINE_ARRAY_SPACING_Y_REASON)}`,
  },
  {
    helpKey: "tool.circleArray",
    title: "Circular array",
    titleZh: "圓形排列",
    body: `${localizeBilingualText("en", CIRCLE_ARRAY_PICK_HINT)} ${localizeBilingualText("en", CIRCLE_ARRAY_ROTATION_REASON)} ${localizeBilingualText("en", ARRAY_PATH_ALIGNMENT_LABEL)}: ${localizeBilingualText("en", ARRAY_PATH_ALIGNMENT_OFF)}; ${localizeBilingualText("en", ARRAY_PATH_ALIGNMENT_TANGENT)}; ${localizeBilingualText("en", ARRAY_PATH_ALIGNMENT_INWARD)}. ${localizeBilingualText("en", CIRCLE_ARRAY_UNUSED_FIELDS_REASON)}`,
    bodyZh: `${localizeBilingualText("zh", CIRCLE_ARRAY_PICK_HINT)} ${localizeBilingualText("zh", CIRCLE_ARRAY_ROTATION_REASON)} ${localizeBilingualText("zh", ARRAY_PATH_ALIGNMENT_LABEL)}：${localizeBilingualText("zh", ARRAY_PATH_ALIGNMENT_OFF)}；${localizeBilingualText("zh", ARRAY_PATH_ALIGNMENT_TANGENT)}；${localizeBilingualText("zh", ARRAY_PATH_ALIGNMENT_INWARD)}。${localizeBilingualText("zh", CIRCLE_ARRAY_UNUSED_FIELDS_REASON)}`,
  },
  {
    helpKey: "tool.polygonArray",
    title: "Polygon array",
    titleZh: "多邊形排列",
    body: `${localizeBilingualText("en", POLYGON_ARRAY_HINT)} ${localizeBilingualText("en", POLYGON_ARRAY_ROTATION_REASON)} ${localizeBilingualText("en", POLYGON_ARRAY_ALIGNMENT_LABEL)}: ${localizeBilingualText("en", POLYGON_ARRAY_ALIGNMENT_OFF)}; ${localizeBilingualText("en", POLYGON_ARRAY_ALIGNMENT_TANGENT)}; ${localizeBilingualText("en", POLYGON_ARRAY_ALIGNMENT_INWARD)}. ${localizeBilingualText("en", POLYGON_ARRAY_INWARD_OPEN_STATUS)} ${localizeBilingualText("en", POLYGON_ARRAY_UNUSED_FIELDS_REASON)}`,
    bodyZh: `${localizeBilingualText("zh", POLYGON_ARRAY_HINT)} ${localizeBilingualText("zh", POLYGON_ARRAY_ROTATION_REASON)} ${localizeBilingualText("zh", POLYGON_ARRAY_ALIGNMENT_LABEL)}：${localizeBilingualText("zh", POLYGON_ARRAY_ALIGNMENT_OFF)}；${localizeBilingualText("zh", POLYGON_ARRAY_ALIGNMENT_TANGENT)}；${localizeBilingualText("zh", POLYGON_ARRAY_ALIGNMENT_INWARD)}。${localizeBilingualText("zh", POLYGON_ARRAY_INWARD_OPEN_STATUS)} ${localizeBilingualText("zh", POLYGON_ARRAY_UNUSED_FIELDS_REASON)}`,
  },
  {
    helpKey: "tool.automaticPlacement",
    title: "Automatic placement",
    titleZh: "自動佈燈",
    body: AUTOMATIC_PLACEMENT_HINT,
  },
  {
    helpKey: "view.planIsolux",
    title: "Isolines and value labels",
    titleZh: "等照度線與數值標籤",
    body: PLAN_ISOLUX_HINT,
    bodyZh: "在俯視圖上，可對目前樓層已有計算結果的房間，分別開關偽彩、等照度線與數值標籤，不必先選房間。等照度線與數值標籤可疊在偽彩上。在 3D 視圖中，灰階與偽彩是唯一互斥的顯示模式，並共用同一條可互動的照度比例尺；等照度線與數值標籤使用相同按鈕樣式，可疊在兩種模式上，繪於該房工作面高度（同一等照度模型），若隱藏工作面則繪於樓面。工作面會立即跟隨「工作面（米）」，顯示或隱藏時不會隱藏樓面、牆或燈具，也不會隱藏灰階、偽彩、等照度線或數值標籤。偽彩、等照度線與數值標籤留在俯視與 3D 的疊圖上。等照度線數值在計算分頁右側屬性欄（整個專案共用；預設收合，點開後才展開），可維持自動（依結果範圍分階）或改為自訂勒克斯值。預設包括內建 100 / 200 / 300 / 500 與 300 / 500 / 750；可套用預設，也可儲存、重新命名或刪除專案中自訂的命名預設。內建預設不會被覆寫。空白或無效的自訂列表會被拒絕，並保留上一次有效設定。唯讀專案仍會顯示已儲存的自動或自訂等照度線；編輯數值或預設會隱藏。俯視、3D、既有完整 PDF 的 2D 等照度圖，以及完整 PDF 的 3D 等照度線章節使用同一組數值。照度比例尺不變。提交變更時可能顯示「正在更新等照度線…」；平移、縮放與編輯中輸入不會重建等照度模型。沒有結果的房間不會虛構數值。完整 PDF 報告會在工作面等照度圖上包含等照度線與數值標籤，並另有 3D 等照度線章節，以相同官方視點提供專案總覽與各房間靜幀；既有 2D 等照度快照與 3D 灰階／偽彩章節會保留。",
  },
  {
    helpKey: "room.ugrViewing",
    title: "UGR viewing",
    titleZh: "UGR 視向",
    body: "Sets the simplified CIE 117 assist viewing direction for this room’s default six observers (seated eye height 1.2 m). Toward room centre keeps the legacy look. Plan heading aims every default observer along one plan direction: 0° = plan +Y (Top north), clockwise, same sense as site north. You may also place extra observers on the Top plan; each can optionally override heading. Summary UGR is the maximum of the default six and every placed observer. Assist estimate only — not certified UGR. Hidden editing on a view-only project.",
    bodyZh: "設定此房預設六個觀測點（坐姿眼高 1.2 m）的簡化 CIE 117 輔助視向。「望向房間中心」維持既有行為。「平面方位」令每個預設觀測點沿同一平面方向望：0°＝平面 +Y（俯視北方），順時針，與場地北向相同。亦可在俯視圖額外放置觀測點，並可選覆寫方位。結果 UGR 取預設六點與所有放置點的最大值。僅為輔助估計 — 非認證 UGR。唯讀專案不可編輯。",
  },
  {
    helpKey: "tool.placeUgrObserver",
    title: "Place UGR observer",
    titleZh: "放置 UGR 觀測點",
    body: "On Calculation, with a room selected, click the Top plan inside the room to place an extra UGR assist observer. Eye height defaults to 1.2 m (edit in millimetres). Viewing follows the room’s UGR mode unless you set a per-observer heading (0° = plan +Y, clockwise). Select, drag, rename, or delete in Calculation properties. Discard clears UGR numbers but keeps positions. Assist only — not certified UGR. Hidden on a view-only project.",
    bodyZh: "在 Calculation、已選房間時，於俯視圖房間內點一下即可放置額外的 UGR 輔助觀測點。眼高預設 1.2 m（以毫米編輯）。視向跟隨房間 UGR 模式，亦可為此點設定方位（0°＝平面 +Y，順時針）。可在計算屬性中選取、拖移、重新命名或刪除。捨棄結果會清掉 UGR 數字但保留位置。僅為輔助 — 非認證 UGR。唯讀專案會隱藏。",
  },
  {
    helpKey: "room.maintenanceFactor",
    title: "Maintenance factor (CIE 97)",
    titleZh: "維護係數（CIE 97）",
    body: "LLMF × LSF × LMF × RSMF (each 0.5–1), product clamped 0.5–1. Default product ≈ 0.80. Applies to maintained lighting-standard assist checks only — the lux solver uses initial lamp output.",
    bodyZh: "LLMF × LSF × LMF × RSMF（各為 0.5–1），乘積限制在 0.5–1。預設乘積約 0.80。只用於維持照度的照明標準輔助檢查——照度求解器使用初始光源輸出。",
  },
  {
    helpKey: "room.en12464",
    title: "Lighting standard assist",
    titleZh: "照明標準輔助",
    body: "Optional maintained illuminance / uniformity / UGR targets from this project's lighting standard, for pass-fail hints after Calculate. The account Default lighting standard is applied when a new project is created. Design assist only — not certification.",
    bodyZh: "可選的維持照度／均勻度／UGR 目標，取自本專案的照明標準，供計算後顯示通過或未通過提示。帳戶的預設照明標準會在建立新專案時套用。僅供設計輔助，並非認證。",
  },
  {
    helpKey: "light.placeFromPlanCodes",
    title: "Place from plan codes",
    titleZh: "按圖則燈碼佈燈",
    body: "In Light mode, Place from plan codes reads lighting-code text (TEXT / MTEXT, including text exploded from INSERT blocks) from the imported DXF or converted DWG on the current storey and matches it with the project code map. Hidden layers are skipped. Accepted but unmapped or ambiguous rows block commit; the app does not guess. Points outside every room on this storey are skipped and are not placed in empty space. Rooms are not changed. Optional Replace prior plan-code fixtures (off by default) only replaces fixtures previously placed by this command on this storey; fixtures you placed by hand are kept. This does not replace Detect from plan (raster OCR) or Import schedule (CSV).",
    bodyZh: "在燈光模式，「按圖則燈碼佈燈」會從目前樓層已匯入的 DXF 或已轉換 DWG 讀取燈碼文字（TEXT / MTEXT，包括從 INSERT 圖塊炸開的文字），並以專案代碼對應表匹配。隱藏圖層會略過。已接受但未對應或有多項匹配的列會阻止提交；應用程式不會猜測。位於本層所有房間之外的點會略過，不會放在空白處。房間不會被改動。可選的「取代先前按燈碼佈置的燈具」（預設關閉）只取代本層先前由此指令放置的燈具；人手放置的燈具會保留。此指令不會取代「從圖則偵測」（光柵 OCR）或「匯入 schedule」（CSV）。",
  },
  {
    helpKey: "calc.storey",
    title: "Calc storey",
    titleZh: "計算樓層",
    body: "Calculates every room on the active storey with the same official client solver as Calc room and Calc all, including wall surfaces. Rooms on other storeys are not recalculated; their existing results are kept. Rooms with no fixtures or missing photometry are skipped and explained in the status, while calculable rooms on this storey still receive results. If the storey has no rooms, or nothing left that can be calculated, the command refuses with a bilingual status and writes nothing new. Hidden on a view-only project.",
    bodyZh: "以與「計算房間」和「計算全部」相同的官方客戶端求解器，計算作用中樓層的每一間房，包括牆面。其他樓層的房間不會重算，既有結果會保留。沒有燈具或缺少配光的房間會被略過，並在狀態列說明；本層仍可計算的房間會得到結果。若該樓層沒有房間，或已沒有可計算的房間，指令會以雙語狀態拒絕，且不會寫入新結果。唯讀專案中會隱藏。",
  },
  {
    helpKey: "calc.currentView",
    title: "Calc current view",
    titleZh: "計算目前視圖",
    body: "Calculates every room whose geometry intersects the visible region of the current editor viewport (Top / Bottom plan rectangle, Front / Side elevation range, or 3D camera frustum). Partial visibility counts. Only rooms displayed in that view are considered — typically the active storey, or the isolated room in 3D when a room is selected. Existing results for rooms outside the view are kept. Empty rooms and missing photometry are skipped like Calc storey / Calc all. Hidden on a view-only project.",
    bodyZh: "計算與目前編輯器視圖可見範圍相交的每一個房間（俯視／底視平面矩形、正視／側視立面範圍，或 3D 相機視錐）。部分可見也算。只考慮該視圖實際顯示的房間——通常是目前樓層；在 3D 若已選房間則只考慮該房。視圖外房間的既有結果會保留。沒有燈具或缺少配光的房間會像計算樓層／計算全部一樣略過。唯讀專案中會隱藏。",
  },
  {
    helpKey: "calc.discardResults",
    title: "Discard results",
    titleZh: "捨棄結果",
    body: "Clears calculation results for the current room or for the whole project, after confirmation. False colour, isolines, value labels, and the results strip are cleared until you calculate again. Rooms, fixtures, and geometry are not deleted. If there are no results to discard, the command refuses with a bilingual status and does not open an empty confirm. Hidden on a view-only project.",
    bodyZh: "確認後，清除目前房間或整個專案的計算結果。偽彩、等照度線、數值標籤與結果列會被清除，直到再計算。房間、燈具與幾何不會被刪除。若沒有可捨棄的結果，指令會以雙語狀態拒絕，且不會打開空白確認框。唯讀專案中會隱藏。",
  },
  {
    helpKey: "export.dialuxVerification",
    title: "Verification pack",
    titleZh: "核對包",
    body: "Downloads rooms.json (height, ρ, MF 0.80 default), schedule.csv with rotation_deg, IES/LDT, geometry.dxf, and results CSV for an independent cross-check. Use closed rooms, normal luminaires, and match MF. Read README.txt inside the zip.",
    bodyZh: "下載 rooms.json（高度、ρ、預設 MF 0.80）、含 rotation_deg 的 schedule.csv、IES/LDT、geometry.dxf，以及結果 CSV，供獨立核對。請使用封閉房間與正常燈具，並核對 MF。請閱讀壓縮檔內的 README.txt。",
  },
];
