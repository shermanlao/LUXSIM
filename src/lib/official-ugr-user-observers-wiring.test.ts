import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

function read(rel: string): string {
  return readFileSync(rel, "utf8");
}

describe("official user-placed UGR observers wiring", () => {
  it("arms place tool, Top markers, and Calculation properties", () => {
    const editor = read("src/components/editor/BuildingEditor.tsx");
    expect(editor).toContain("placeUgrObserver");
    expect(editor).toContain("Place UGR observer / 放置 UGR 觀測點");
    expect(editor).toContain("placeUgrUserObserverAt");
    expect(editor).toContain("data-official-ugr-user-observers");
    expect(editor).toContain("onPlaceUgrUserObserverAt={placeUgrUserObserverAt}");

    const top = read("src/components/editor/TopView2D.tsx");
    expect(top).toContain("placeUgrObserver");
    expect(top).toContain("storeyUgrUserObservers");
    expect(top).toContain("onPlaceUgrUserObserverAt");

    const tips = read("src/lib/ui-tips.ts");
    expect(tips).toContain('helpKey: "tool.placeUgrObserver"');

    const guide = read("docs/USER_GUIDE.md");
    expect(guide).toContain("Place UGR observer");
    expect(guide).toContain("放置 UGR 觀測點");
    expect(guide).toContain("maximum of the default six and every user-placed observer");
    expect(guide).toContain("place-ugr-observer.svg");

    const strip = read("src/components/editor/EditorResultsStrip.tsx");
    expect(strip).toContain('o.kind === "user"');
    expect(strip).toContain("max of defaults + placed");

    const report = read("packages/project-io/src/report.ts");
    expect(report).toContain("ugrUserObservers");
    expect(report).toContain('o.kind === "user"');
  });
});
