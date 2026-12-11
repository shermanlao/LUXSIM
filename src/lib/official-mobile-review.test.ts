import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import type { CalcResults } from "@luxsim/solver";
import { rectPolygon, type ResultsV2, type RoomV2, type Storey } from "@luxsim/project-io";
import {
  MOBILE_REVIEW_LANDSCAPE_MAX_HEIGHT_PX,
  MOBILE_REVIEW_MAX_WIDTH_PX,
  MOBILE_REVIEW_MEDIA_QUERY,
  isMobileReviewViewport,
} from "./mobile-review-layout";
import {
  buildMobileReviewResultsList,
  findMobileReviewRow,
  formatReviewEm,
  formatReviewUgr,
  formatReviewUo,
  isMobileReviewRowSelected,
  projectHasCalcResults,
  resolveMobileReviewSelection,
  uiAfterMobileReviewSelection,
} from "./mobile-review-results";

const root = process.cwd();
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");

describe("mobile review viewport", () => {
  it("treats phone-width and landscape-phone viewports as the review path", () => {
    expect(MOBILE_REVIEW_MAX_WIDTH_PX).toBe(767);
    expect(MOBILE_REVIEW_LANDSCAPE_MAX_HEIGHT_PX).toBe(500);
    expect(MOBILE_REVIEW_MEDIA_QUERY).toContain("max-width: 767px");
    expect(MOBILE_REVIEW_MEDIA_QUERY).toContain("max-height: 500px");
    expect(MOBILE_REVIEW_MEDIA_QUERY).toContain("pointer: coarse");
    expect(isMobileReviewViewport({ width: 390, height: 844 })).toBe(true);
    expect(isMobileReviewViewport({ width: 430, height: 932 })).toBe(true);
    expect(isMobileReviewViewport({ width: 844, height: 390, pointerCoarse: true })).toBe(true);
    expect(isMobileReviewViewport({ width: 1280, height: 800 })).toBe(false);
    expect(isMobileReviewViewport({ width: 1280, height: 390 })).toBe(false);
    expect(isMobileReviewViewport({ width: 0, height: 400 })).toBe(false);
  });
});

describe("view-only phone review chrome", () => {
  it("switches BuildingEditor to review chrome on a narrow view-only viewport", () => {
    const src = read("src/components/editor/BuildingEditor.tsx");
    expect(src).toContain('from "@/lib/mobile-review-layout"');
    expect(src).toContain("useMobileReviewLayout");
    expect(src).toContain("const mobileReview = readOnly && mobileReviewViewport");
    expect(src).toContain('cad-editor--view-only');
    expect(src).toContain("cad-editor--review");
    expect(src).toContain("showResultsStrip = workflow === \"calculation\" || mobileReview");
    expect(src).toContain("showFixturesTable = workflow === \"light\" && !mobileReview");
    expect(src).toContain("showLeftRail && showReviewRails");
    expect(src).toContain("showRightRail && showReviewRails");
    expect(src).toContain("{!mobileReview && (");
    expect(src).toContain('className="cad-ribbon"');
    expect(src).toContain("cad-file-bar__view-only");
    expect(src).toContain('tx("View only / 唯讀")');
    expect(src).toContain("No calculation results in this project / 此專案尚未有計算結果");
    expect(src).toContain("readOnly && !mobileReview");
  });

  it("keeps official read-only write guards and does not add edit actions on the review path", () => {
    const src = read("src/components/editor/BuildingEditor.tsx");
    expect(src).toContain("if (readOnly && !opts?.viewOnlySafe) return;");
    expect(src).toContain("{!readOnly && (");
    expect(src).toContain("canUndo = !readOnly &&");
    expect(src).toContain("canRedo = !readOnly &&");
    expect(src).toContain("{readOnly ? (");
    expect(src).toContain('tx("View only / 唯讀")');
  });

  it("hides editor rails in CSS at the same phone breakpoint as the hook", () => {
    const css = read("src/app/globals.css");
    expect(css).toContain("@media (max-width: 767px), (max-height: 500px) and (pointer: coarse)");
    expect(css).toContain(".cad-editor--view-only .cad-ribbon");
    expect(css).toContain(".cad-editor--view-only .cad-left");
    expect(css).toContain(".cad-editor--view-only .cad-right");
    expect(css).toContain("env(safe-area-inset-bottom)");
    expect(css).toContain("touch-action: none");
    const layout = read("src/app/layout.tsx");
    expect(layout).toContain("viewportFit: \"cover\"");
  });
});

describe("view-only touch plan navigation", () => {
  it("enables touch pan and pinch on view-only top and elevation views, not mouse left-click pan", () => {
    const top = read("src/components/editor/TopView2D.tsx");
    const elev = read("src/components/editor/ElevationView2D.tsx");
    const nav = read("src/components/editor/usePlanPointerNav.ts");
    expect(top).toContain("touchNav: readOnly");
    expect(elev).toContain("touchNav: readOnly");
    expect(top).toContain('touchAction: "none"');
    expect(elev).toContain('touchAction: "none"');
    expect(nav).toContain("touchNav");
    expect(nav).toContain("isPlanTouchPanPointer");
    expect(nav).toContain("pinchZoomFactor");
    expect(nav).toContain("PLAN_TOUCH_PAN_SLOP_PX");
    expect(nav).toContain("PLAN_PAN_BUTTON");
    expect(nav).not.toMatch(/e\.button\s*===\s*0/);
    expect(nav).toContain("pointerType !== \"mouse\"");
  });
});

describe("user guide phone review path", () => {
  it("describes the phone review layout in Chinese and English", () => {
    const guide = read("docs/USER_GUIDE.md");
    expect(guide).toContain("## 手機檢視只讀連結 / Phone review of a view-only link");
    expect(guide).toContain("用手機打開只讀分享連結");
    expect(guide).toContain("When you open a view-only share link on a phone");
    expect(guide).toContain("單指平移、雙指捏合縮放");
    expect(guide).toContain("Drag with one finger to pan the plan, and pinch to zoom");
    expect(guide).toContain("在 3D 視圖可用單指旋轉檢視、雙指捏合縮放");
    expect(guide).toContain("In the 3D view, drag with one finger to orbit and pinch to zoom");
    expect(guide).toContain("Construction, Light, Calculation, and Documentation");
    expect(guide).toContain("read-only editor chrome");
    expect(guide).toContain("專用的結果與房間列表");
    expect(guide).toContain("dedicated results and room list");
    expect(guide).toContain("選取後會與平面圖同步");
    expect(guide).toContain("The list and the plan stay in sync");
    expect(guide).toContain("Ēm");
    expect(guide).toContain("可按「完整 PDF 報告」匯出官方完整 PDF");
    expect(guide).toContain("tap **Full PDF report** to export the official Full PDF");
    expect(guide).toMatch(/finished PDF still downloads/);
    expect(guide).toMatch(/save-path dialog opens when the browser supports it/);
    expect(guide).toContain("儲存 .lxm、核對包，以及分享連結與 QR 碼的管理，仍只供可編輯的專案使用");
    expect(guide).toContain("**Save .lxm**, the verification pack, and share-link / QR management stay available only on an editable project");
  });
});

describe("phone review Full PDF export", () => {
  it("exposes official Full PDF on the phone review path and on desktop view-only Documentation, but keeps .lxm, verification, and share owner-only", () => {
    const src = read("src/components/editor/BuildingEditor.tsx");
    expect(src).toContain("review-export");
    expect(src).toContain("review-export__pdf");
    expect(src).toContain("{mobileReview && (");
    expect(src).toContain("onClick={() => void exportFullPdf()}");
    expect(src).toContain("officialWait.waiting");
    expect(src).toContain("officialWait.run(OFFICIAL_WAIT_COPY.exportingPdf");
    expect(src).toContain("{officialWait.dialog}");

    const start = src.indexOf('data-documentation-export=""');
    const end = src.indexOf("{showLeftBuilding && (", start);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const documentation = src.slice(start, end);
    expect(documentation).toContain("exportFullPdf()");
    expect(documentation).toContain('tx("Full PDF report / 完整 PDF 報告")');
    const gatedStart = documentation.lastIndexOf("{!readOnly && (");
    expect(gatedStart).toBeGreaterThan(-1);
    const gated = documentation.slice(gatedStart);
    expect(gated).toContain("saveOfficialLuxFile");
    expect(gated).toContain("onExportDialuxVerification");
    expect(gated).not.toContain("exportFullPdf");
    expect(gated).not.toContain("ProjectSharePanel");
    const shareGate = documentation.slice(
      documentation.indexOf("{!readOnly && ("),
      documentation.indexOf("exportFullPdf()")
    );
    expect(shareGate).toContain("ProjectSharePanel");

    const css = read("src/app/globals.css");
    expect(css).toContain(".review-export__pdf");
    expect(css).toContain("min-height: 2.75rem");
  });
});

describe("phone review results list and room picker", () => {
  const storeys: Storey[] = [
    { id: "s1", name: "Ground", elevationM: 0, heightM: 3.2 },
    { id: "s2", name: "First", elevationM: 3.2, heightM: 3.0 },
  ];

  function room(id: string, name: string, storeyId: string, width: number, depth: number, mf = 0.8): RoomV2 {
    return {
      id,
      storeyId,
      name,
      polygon: rectPolygon(0, 0, width, depth),
      heightM: 2.8,
      workplaneHeightM: 0.75,
      reflectance: { floor: 0.2, ceiling: 0.7, walls: 0.5 },
      calc: {
        gridSpacing: 0.5,
        interreflection: true,
        bounces: 2,
        computeUgr: true,
        maintenanceFactor: mf,
      },
    };
  }

  function calc(eave: number, emin: number, areaM2: number, watts: number, ugr: number | null): CalcResults {
    return {
      version: 1,
      grid: { originX: 0, originY: 0, spacing: 0.5, nx: 1, ny: 1, z: 0.75, lux: [eave] },
      summary: {
        eave,
        emin,
        emax: eave + 100,
        uo: eave > 0 ? emin / eave : 0,
        ugr,
        lpd: watts > 0 && areaM2 > 0 ? watts / areaM2 : null,
        totalWatts: watts,
        areaM2,
      },
      meta: { interreflection: true, bounces: 2, calculatedAt: "2026-11-29T00:00:00.000Z", disclaimer: "test" },
    };
  }

  const office = room("r-office", "Open Office", "s1", 10, 8);
  const meeting = room("r-meet", "Meeting", "s1", 5, 4);
  const other = room("r-other", "Other", "s2", 6, 6);
  const rooms = [office, meeting, other];
  const results: ResultsV2 = {
    version: 2,
    byRoomId: {
      "r-office": calc(500, 400, 80, 400, 18),
      "r-meet": calc(300, 210, 20, 80, 22),
    },
  };

  it("lists storey totals and room figures, and keeps an explicit storey selection", () => {
    const groups = buildMobileReviewResultsList(storeys, rooms, results);
    expect(groups).toHaveLength(2);
    expect(groups[0].storey.name).toBe("Ground");
    expect(groups[0].storey.hasResults).toBe(true);
    expect(groups[0].storey.eave).toBeCloseTo(460);
    expect(groups[0].storey.emin).toBe(210);
    expect(groups[0].storey.ugr).toBe(22);
    expect(groups[0].rooms.map((row) => row.name)).toEqual(["Open Office", "Meeting"]);
    expect(groups[0].rooms[0].eave).toBe(500);
    expect(groups[0].rooms[0].mf).toBe(0.8);
    expect(groups[0].rooms[0].maintainedEave).toBeCloseTo(400);
    expect(groups[1].storey.hasResults).toBe(false);
    expect(groups[1].rooms[0].hasResults).toBe(false);
    expect(projectHasCalcResults(results)).toBe(true);
    expect(projectHasCalcResults({ version: 2, byRoomId: {} })).toBe(false);
    expect(formatReviewEm(460)).toBe("460 lx");
    expect(formatReviewUo(210 / 460)).toBe((210 / 460).toFixed(2));
    expect(formatReviewUgr(22)).toBe("22.0");
    expect(formatReviewEm(null)).toBe("—");

    const storeySel = resolveMobileReviewSelection({
      activeRoomId: null,
      activeStoreyId: "s1",
      rooms,
      storeys,
      results,
    });
    expect(storeySel).toEqual({ scope: "storey", id: "s1" });
    expect(isMobileReviewRowSelected(groups[0].storey, storeySel)).toBe(true);
    expect(isMobileReviewRowSelected(groups[0].rooms[0], storeySel)).toBe(false);
    expect(findMobileReviewRow(groups, storeySel)?.scope).toBe("storey");

    const roomSel = resolveMobileReviewSelection({
      activeRoomId: "r-meet",
      activeStoreyId: "s1",
      rooms,
      storeys,
      results,
    });
    expect(roomSel).toEqual({ scope: "room", id: "r-meet" });

    const fallback = resolveMobileReviewSelection({
      activeRoomId: null,
      activeStoreyId: null,
      rooms,
      storeys,
      results,
    });
    expect(fallback).toEqual({ scope: "room", id: "r-office" });
  });

  it("patches scene UI so a list pick and a plan tap stay in sync", () => {
    const fromListRoom = uiAfterMobileReviewSelection(
      { activeRoomId: null, activeStoreyId: "s2" },
      rooms,
      "room",
      "r-meet"
    );
    expect(fromListRoom).toEqual({ activeRoomId: "r-meet", activeStoreyId: "s1" });
    const fromListStorey = uiAfterMobileReviewSelection(fromListRoom, rooms, "storey", "s2");
    expect(fromListStorey).toEqual({ activeRoomId: null, activeStoreyId: "s2" });
  });

  it("wires the phone review panel in BuildingEditor without changing desktop strip behaviour", () => {
    const src = read("src/components/editor/BuildingEditor.tsx");
    const panel = read("src/components/editor/MobileReviewResultsPanel.tsx");
    expect(src).toContain("MobileReviewResultsPanel");
    expect(src).toContain("buildMobileReviewResultsList");
    expect(src).toContain("resolveMobileReviewSelection");
    expect(src).toContain("uiAfterMobileReviewSelection");
    expect(src).toContain("selectMobileReviewTarget");
    expect(src).toContain('uiAfterMobileReviewSelection(s.ui, s.rooms, "room", roomId)');
    expect(src).toContain("{!mobileReview && (");
    expect(src).toContain("<EditorResultsStrip");
    expect(src).toContain("cad-results-chrome--review");
    expect(panel).toContain('role="listbox"');
    expect(panel).toContain('tx("Storey / 樓層")');
    expect(panel).toContain('tx("Room / 房間")');
    expect(panel).toContain("Ēm");
    expect(panel).toContain(">Uo<");
    expect(panel).toContain(">UGR<");
    expect(panel).toContain("EditorResultsStrip");
    expect(panel).not.toMatch(/Calc room|Save \/|Undo \//);
    const css = read("src/app/globals.css");
    expect(css).toContain(".review-results__list");
    expect(css).toContain(".review-results__option");
    expect(css).toContain("min-height: 2.75rem");
  });
});

describe("phone review 3D touch navigation", () => {
  it("orbits with one finger and pinch-zooms without changing desktop mouse pan rules", () => {
    const src = read("src/components/editor/BuildingScene3D.tsx");
    const bridge = read("src/components/editor/OrbitViewBridge.tsx");
    const css = read("src/app/globals.css");
    expect(src).toContain("enableRotate");
    expect(src).toContain("enableZoom");
    expect(src).toContain("enablePan");
    expect(src).toMatch(/LEFT:\s*THREE\.MOUSE\.ROTATE/);
    expect(src).toMatch(/MIDDLE:\s*THREE\.MOUSE\.PAN/);
    expect(src).not.toMatch(/LEFT:\s*THREE\.MOUSE\.PAN/);
    expect(src).toMatch(/ONE:\s*THREE\.TOUCH\.ROTATE/);
    expect(src).toMatch(/TWO:\s*THREE\.TOUCH\.DOLLY_PAN/);
    expect(src).toContain('touchAction: "none"');
    expect(src).toContain("cad-scene-3d");
    expect(bridge).toContain('el.style.touchAction = "none"');
    expect(bridge).toContain('e.pointerType !== "mouse"');
    expect(bridge).toContain("passive: false");
    expect(bridge).toContain("e.button === 1");
    expect(bridge).toContain("preventDefault");
    expect(css).toContain(".cad-scene-3d");
    expect(css).toContain("touch-action: none");
  });
});
