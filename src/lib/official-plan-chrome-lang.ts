/** Official plan/elevation chrome tool id → bilingual pair for tx(). */
export function officialPlanToolPair(
  tool:
    | "select"
    | "drawRoom"
    | "drawStoreyContour"
    | "calibrate"
    | "addWindow"
    | "addDoor"
    | "addSkylight"
    | "addFurniture"
    | string,
): string {
  switch (tool) {
    case "select":
      return "select / 選取";
    case "drawRoom":
      return "draw room / 畫房";
    case "drawStoreyContour":
      return "draw storey contour / 樓層輪廓";
    case "calibrate":
      return "calibrate / 校正比例";
    case "addWindow":
      return "add window / 加窗";
    case "addDoor":
      return "add door / 加門";
    case "addSkylight":
      return "add skylight / 加天窗";
    case "addFurniture":
      return "add furniture / 加家具";
    default:
      return tool;
  }
}
