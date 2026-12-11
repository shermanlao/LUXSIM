import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "fs";
import path from "path";
import { readdirSync } from "fs";
import manifest, { WEB_APP_THEME_COLOR, isPathInWebAppScope } from "@/app/manifest";

const root = process.cwd();
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");

function pngSize(rel: string): { width: number; height: number } {
  const buf = readFileSync(path.join(root, rel));
  expect(buf[0]).toBe(0x89);
  expect(buf.subarray(1, 4).toString("latin1")).toBe("PNG");
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

describe("official web app manifest", () => {
  it("declares LUXSIM as a standalone app whose scope includes view-only share URLs", () => {
    const webApp = manifest();
    expect(webApp.name).toBe("LUXSIM");
    expect(webApp.short_name).toBe("LUXSIM");
    expect(webApp.display).toBe("standalone");
    expect(webApp.start_url).toBe("/");
    expect(webApp.scope).toBe("/");
    expect(webApp.id).toBe("/");
    expect(webApp.theme_color).toBe(WEB_APP_THEME_COLOR);
    expect(webApp.background_color).toBe("#141e26");
    expect(isPathInWebAppScope("/view/share-example", webApp.scope)).toBe(true);
    expect(isPathInWebAppScope("/view/abc", "/")).toBe(true);
    expect(isPathInWebAppScope("/projects", "/")).toBe(true);
    expect(isPathInWebAppScope("/view/abc", "/projects")).toBe(false);

    const icons = webApp.icons ?? [];
    expect(icons.some((icon) => icon.src === "/icons/icon-192.png" && icon.sizes === "192x192" && icon.purpose === "any")).toBe(true);
    expect(icons.some((icon) => icon.src === "/icons/icon-512.png" && icon.sizes === "512x512" && icon.purpose === "any")).toBe(true);
    expect(icons.some((icon) => icon.src === "/icons/icon-192-maskable.png" && icon.purpose === "maskable")).toBe(true);
    expect(icons.some((icon) => icon.src === "/icons/icon-512-maskable.png" && icon.purpose === "maskable")).toBe(true);
  });

  it("ships official PNG icons at the required sizes and Apple Home Screen icon", () => {
    expect(pngSize("public/icons/icon-192.png")).toEqual({ width: 192, height: 192 });
    expect(pngSize("public/icons/icon-512.png")).toEqual({ width: 512, height: 512 });
    expect(pngSize("public/icons/icon-192-maskable.png")).toEqual({ width: 192, height: 192 });
    expect(pngSize("public/icons/icon-512-maskable.png")).toEqual({ width: 512, height: 512 });
    expect(pngSize("public/apple-touch-icon.png")).toEqual({ width: 180, height: 180 });
    expect(existsSync(path.join(root, "src/app/favicon.ico"))).toBe(true);
  });
});

describe("official Home Screen metadata", () => {
  it("keeps viewport-fit cover and wires Apple web-app tags without a service worker or install banner", () => {
    const layout = read("src/app/layout.tsx");
    expect(layout).toContain('applicationName: "LUXSIM"');
    expect(layout).toContain("appleWebApp:");
    expect(layout).toContain("capable: true");
    expect(layout).toContain('title: "LUXSIM"');
    expect(layout).toContain('statusBarStyle: "black-translucent"');
    expect(layout).toContain('url: "/apple-touch-icon.png"');
    expect(layout).toContain('url: "/icons/icon-192.png"');
    expect(layout).toContain('url: "/icons/icon-512.png"');
    expect(layout).toContain("viewportFit: \"cover\"");
    expect(layout).toContain('themeColor: "#141e26"');
    expect(layout).not.toMatch(/serviceWorker/);
    expect(layout).not.toMatch(/beforeinstallprompt/);

    const srcRoot = path.join(root, "src");
    const haystacks: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const rel = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === "luxsim-pdf-improve" || entry.name === "node_modules") continue;
          walk(rel);
          continue;
        }
        if (/\.test\.(ts|tsx|js|jsx)$/.test(entry.name)) continue;
        if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) haystacks.push(readFileSync(rel, "utf8"));
      }
    };
    walk(srcRoot);
    const joined = haystacks.join("\n");
    expect(joined).not.toMatch(/navigator\.serviceWorker\.register/);
    expect(joined).not.toMatch(/beforeinstallprompt/);
    expect(existsSync(path.join(root, "public/sw.js"))).toBe(false);
    expect(existsSync(path.join(root, "public/service-worker.js"))).toBe(false);
  });
});

describe("user guide Home Screen install", () => {
  it("explains Add to Home Screen and that a public installed app usually needs HTTPS, without claiming HTTPS is set up", () => {
    const guide = read("docs/USER_GUIDE.md");
    expect(guide).toContain("加入主畫面");
    expect(guide).toContain("Add to Home Screen");
    expect(guide).toContain("這不是離線編輯器");
    expect(guide).toContain("This is not an offline editor");
    expect(guide).toContain("只讀分享連結仍然可以開啟");
    expect(guide).toContain("View-only share links still open after this");
    expect(guide).toContain("通常需要 HTTPS");
    expect(guide).toContain("a proper installed app usually needs HTTPS");
    expect(guide).toContain("目前尚未設定 HTTPS");
    expect(guide).toContain("HTTPS has not been set up yet");
    expect(guide).not.toMatch(/187\.7\.21\.12/);
    expect(guide).not.toMatch(/http:\/\/\d+\.\d+\.\d+\.\d+/);
  });
});
