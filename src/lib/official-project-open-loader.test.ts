import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "../..");
function read(rel: string) {
  return readFileSync(path.join(root, rel), "utf8");
}

describe("official project open loader is cache-first", () => {
  it("paints from the cache before the revision request finishes", () => {
    const loader = read("src/components/OfficialProjectEditorLoader.tsx");
    expect(loader).toContain("officialReadCachedProjectOpen");
    expect(loader).toContain("officialCanPaintCachedProjectOpen");
    expect(loader).toContain("officialProjectOpenAfterRevision");
    expect(loader).toContain("officialHoldServerPersist");
    expect(loader).toContain("holdServerPersist");
    expect(loader).toContain("status: \"refreshing\"");
    expect(loader).not.toMatch(/const \[cached, revision\] = await Promise\.all\(/);
    const loadBody = loader.slice(loader.indexOf("async function load()"));
    const cacheIdx = loadBody.indexOf("officialReadCachedProjectOpen");
    const paintIdx = loadBody.indexOf("officialCanPaintCachedProjectOpen");
    const revisionIdx = loadBody.indexOf("fetchProjectRevision");
    expect(cacheIdx).toBeGreaterThan(0);
    expect(paintIdx).toBeGreaterThan(cacheIdx);
    expect(revisionIdx).toBeGreaterThan(paintIdx);
    expect(loader).toContain("ProjectEditorLoadGate");
    expect(loader).toContain("BuildingEditor");
  });

  it("holds server persist on a cache-first paint and remounts after a stale refresh", () => {
    const loader = read("src/components/OfficialProjectEditorLoader.tsx");
    expect(loader).toContain("holdServerPersist={state.holdServerPersist}");
    expect(loader).toContain("key={state.editorGeneration}");
    expect(loader).toContain('status === "refreshing"');
    expect(loader).toContain("If-None-Match");
    const editor = read("src/components/editor/BuildingEditor.tsx");
    expect(editor).toContain("holdServerPersist");
    expect(editor).toContain("if (readOnly || holdServerPersist) return;");
    expect(editor).toContain("useOfficialCachedAssetObjectUrl");
    expect(editor).toContain("officialReadCachedCadSourceEntities");
    expect(editor).toContain("officialWriteCachedCadSourceEntities");
  });

  it("clears project snapshots and plan files together on logout", () => {
    const nav = read("src/components/NavAuth.tsx");
    expect(nav).toContain("officialClearProjectOpenCache");
    const cache = read("src/lib/official-project-open-cache.ts");
    expect(cache).toContain('const FILE_STORE = "files"');
    expect(cache).toContain("tx.objectStore(FILE_STORE).clear()");
    expect(cache).toContain("officialClearProjectOpenCache");
  });

  it("documents faster reopen of recent projects and plan files in both languages", () => {
    const guide = read("docs/USER_GUIDE.md");
    expect(guide).toMatch(/最多 6 個最近開啟的專案/);
    expect(guide).toMatch(/立刻從本機緩存帶出專案資料和圖則/);
    expect(guide).toMatch(/不必先等伺服器回應/);
    expect(guide).toMatch(/保留到隔夜，登出時會清除/);
    expect(guide).toMatch(/另一個瀏覽器或另一部電腦不會有這份緩存/);
    expect(guide).toMatch(/up to 6 recently opened projects/);
    expect(guide).toMatch(/project data and plan file/);
    expect(guide).toMatch(/without waiting for the server first/);
    expect(guide).toMatch(/stays overnight and is cleared when you sign out/);
    expect(guide).toMatch(/Another browser or computer will not have this cache/);
    expect(guide).not.toMatch(/DIALux/i);
    expect(guide).not.toMatch(/187\.7\.21\.12/);
  });
});
