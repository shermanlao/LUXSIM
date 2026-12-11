import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function readSrc(rel: string): string {
  return fs.readFileSync(path.join(process.cwd(), rel), "utf8");
}

describe("official CAD display linework wiring", () => {
  it("backfill returns density-limited display entities and Apply uses the server route", () => {
    const layers = readSrc(
      "src/app/api/projects/[id]/assets/[assetId]/cad-layers/route.ts"
    );
    const visible = readSrc(
      "src/app/api/projects/[id]/assets/[assetId]/cad-visible-entities/route.ts"
    );
    const editor = readSrc("src/components/editor/BuildingEditor.tsx");
    const convert = readSrc("src/lib/official-dwg-convert.ts");
    expect(layers).toContain("officialCadDisplayEntities");
    expect(layers).toContain("officialCadDefaultHiddenLayerNames");
    expect(layers).toContain("displayOnlyEntities");
    expect(visible).toContain("officialCadDisplayEntities");
    expect(editor).toContain("cad-visible-entities");
    expect(editor).toContain("displayOnlyEntities");
    expect(convert).toContain("officialRobustDxfBounds");
  });
});
