import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import {
  MOBILE_REVIEW_LANDSCAPE_MAX_HEIGHT_PX,
  MOBILE_REVIEW_MAX_WIDTH_PX,
  MOBILE_REVIEW_MEDIA_QUERY,
  isMobileReviewViewport,
} from "./mobile-review-layout";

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
    expect(guide).toContain("Construction, Light, Calculation, and Documentation");
    expect(guide).toContain("read-only editor chrome");
  });
});
