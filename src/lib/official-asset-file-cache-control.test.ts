import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { OFFICIAL_ASSET_FILE_CACHE_CONTROL } from "./official-content-disposition";

const root = path.resolve(__dirname, "../..");
function read(rel: string) {
  return readFileSync(path.join(root, rel), "utf8");
}

describe("official asset file HTTP cache", () => {
  it("is private and long-lived for same-origin file fetches, not publicly shared", () => {
    expect(OFFICIAL_ASSET_FILE_CACHE_CONTROL).toBe("private, max-age=31536000, immutable");
    expect(OFFICIAL_ASSET_FILE_CACHE_CONTROL).toMatch(/^private/);
    expect(OFFICIAL_ASSET_FILE_CACHE_CONTROL).not.toMatch(/\bpublic\b/);
    expect(OFFICIAL_ASSET_FILE_CACHE_CONTROL).not.toMatch(/no-store/);
  });

  it("is set on project and share plan file routes, and on CAD source entities", () => {
    const projectFile = read("src/app/api/projects/[id]/assets/[assetId]/file/route.ts");
    const shareFile = read("src/app/api/share/[token]/assets/[assetId]/file/route.ts");
    const cad = read("src/app/api/projects/[id]/assets/[assetId]/cad-source-entities/route.ts");
    for (const src of [projectFile, shareFile, cad]) {
      expect(src).toContain("OFFICIAL_ASSET_FILE_CACHE_CONTROL");
      expect(src).toContain("Cache-Control");
    }
    expect(read("src/components/useOfficialCachedAssetObjectUrl.ts")).toContain(
      "officialReadCachedAssetFile"
    );
    expect(read("src/components/useOfficialCachedAssetObjectUrl.ts")).toContain(
      "officialWriteCachedAssetFile"
    );
  });
});
