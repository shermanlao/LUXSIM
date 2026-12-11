import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import {
  officialFrameHeadersForPath,
  officialIsEmbedPath,
  officialXFrameOptions,
  projectEmbedPath,
  projectEmbedUrl,
  VIEW_EMBED_PATH,
  officialEmbedTokenFromParam,
  officialEmbedIframeSnippet,
  officialEmbedIframeTitle,
  officialEmbedSrcForCopy,
  officialEmbedSizeById,
  officialEmbedSizeCaption,
  officialEmbedShowsClickToPlayCover,
  officialEscapeHtmlAttr,
  officialHostnameIsRawIp,
  officialIsFramedWindow,
  officialShareTokenFromViewUrl,
  OFFICIAL_EMBED_DEFAULT_SIZE,
  OFFICIAL_EMBED_SIZES,
  OFFICIAL_EMBED_UNAVAILABLE_BODY_EN,
  OFFICIAL_EMBED_UNAVAILABLE_BODY_ZH,
} from "./official-embed";
import { VIEW_SHARE_PATH } from "./project-share";

const root = process.cwd();
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");

describe("official embed path", () => {
  it("is a dedicated /embed route derived from the share token", () => {
    expect(VIEW_EMBED_PATH).toBe("/embed");
    expect(projectEmbedPath("abc_Token-1")).toBe("/embed/abc_Token-1");
    expect(projectEmbedUrl("https://luxsim.example", "abc")).toBe(
      "https://luxsim.example/embed/abc"
    );
    expect(officialEmbedTokenFromParam("  ")).toBeNull();
    expect(officialEmbedTokenFromParam(" tok ")).toBe("tok");
  });

  it("does not treat the ordinary view-only link as the embed route", () => {
    expect(officialIsEmbedPath(`${VIEW_SHARE_PATH}/abc`)).toBe(false);
    expect(officialIsEmbedPath("/embed")).toBe(true);
    expect(officialIsEmbedPath("/embed/abc")).toBe(true);
    expect(officialIsEmbedPath("/embed/abc/")).toBe(true);
    expect(officialIsEmbedPath("/embedded")).toBe(false);
    expect(officialIsEmbedPath("/projects")).toBe(false);
    expect(officialIsEmbedPath("/admin")).toBe(false);
    expect(officialIsEmbedPath("/login")).toBe(false);
  });
});

describe("official frame headers", () => {
  it("allows framing only on the official embed path", () => {
    expect(officialFrameHeadersForPath("/embed/abc")).toEqual({
      "Content-Security-Policy": "frame-ancestors *",
    });
    expect(officialXFrameOptions("/embed/abc")).toBeNull();
  });

  it("does not open the rest of the app to iframe embedding", () => {
    for (const p of ["/", "/projects", "/projects/p1", "/view/abc", "/admin", "/login", "/account", "/docs/guide", "/api/projects/p1"]) {
      const headers = officialFrameHeadersForPath(p);
      expect(headers["Content-Security-Policy"]).toBe("frame-ancestors 'self'");
      expect(headers["X-Frame-Options"]).toBe("SAMEORIGIN");
    }
  });

  it("is applied by official middleware", () => {
    const mw = read("src/middleware.ts");
    expect(mw).toContain("officialFrameHeadersForPath");
    expect(mw).toContain("middleware");
  });
});

describe("official embed view", () => {
  it("loads a view-only share and cannot save", () => {
    const page = read("src/app/embed/[token]/page.tsx");
    expect(page).toContain("loadPublicShareByToken");
    expect(page).toContain("ViewOnlyProject");
    expect(page).toContain("embed");
    expect(page).toContain("OfficialEmbedUnavailable");
    const view = read("src/components/editor/ViewOnlyProject.tsx");
    expect(view).toContain("readOnly");
    expect(view).toMatch(/embed\s*=\{/);
    const editor = read("src/components/editor/BuildingEditor.tsx");
    expect(editor).toContain("if (readOnly || holdServerPersist) return false;");
    expect(editor).toContain("cad-editor--embed");
  });

  it("shows a bilingual failure when the share is missing or invalid", () => {
    const unavailable = read("src/components/embed/OfficialEmbedUnavailable.tsx");
    expect(unavailable).toContain("OFFICIAL_EMBED_UNAVAILABLE_BODY_EN");
    expect(unavailable).toContain("OFFICIAL_EMBED_UNAVAILABLE_BODY_ZH");
    expect(unavailable).toContain("OFFICIAL_EMBED_UNAVAILABLE_TITLE_EN");
    expect(unavailable).toContain("OFFICIAL_EMBED_UNAVAILABLE_TITLE_ZH");
    expect(OFFICIAL_EMBED_UNAVAILABLE_BODY_EN).toMatch(/missing, has been turned off, or is not valid/i);
    expect(OFFICIAL_EMBED_UNAVAILABLE_BODY_ZH).toMatch(/不存在、已關閉，或已失效/);
  });
});

describe("official embed snippet", () => {
  it("builds a responsive 16:9 iframe from the current hostname origin and the /embed path", () => {
    const src = officialEmbedSrcForCopy("https://luxsim.example/view/abc_Token-1");
    expect(src).toBe("https://luxsim.example/embed/abc_Token-1");
    const snippet = officialEmbedIframeSnippet(src!);
    expect(snippet).toContain("<iframe");
    expect(snippet).toContain('src="https://luxsim.example/embed/abc_Token-1"');
    expect(snippet).toContain('title="LUXSIM"');
    expect(snippet).toContain("aspect-ratio:16/9");
    expect(snippet).toContain('loading="lazy"');
    expect(snippet).toContain("allowfullscreen");
    expect(snippet).toMatch(/<div style="position:relative;width:100%;aspect-ratio:16\/9;">/);
    expect(snippet).not.toContain('height="600"');
    expect(snippet).not.toMatch(/\d+\.\d+\.\d+\.\d+/);
  });

  it("uses official fixed 16:9 presets with width and height on the iframe", () => {
    expect(OFFICIAL_EMBED_DEFAULT_SIZE).toBe("responsive");
    expect(OFFICIAL_EMBED_SIZES.map((s) => s.id)).toEqual([
      "responsive",
      "560x315",
      "640x360",
      "853x480",
      "1280x720",
    ]);
    const src = "/embed/abc";
    const fixed = officialEmbedIframeSnippet(src, { size: "640x360", projectName: "Lobby" });
    expect(fixed).toBe(
      '<iframe src="/embed/abc" title="Lobby — LUXSIM" width="640" height="360" style="border:0;" loading="lazy" allowfullscreen></iframe>'
    );
    expect(fixed).not.toContain("aspect-ratio");
    expect(officialEmbedIframeSnippet(src, { size: "560x315" })).toContain('width="560" height="315"');
    expect(officialEmbedIframeSnippet(src, { size: "853x480" })).toContain('width="853" height="480"');
    expect(officialEmbedIframeSnippet(src, { size: "1280x720" })).toContain('width="1280" height="720"');
    expect(officialEmbedSizeById("unknown").id).toBe("responsive");
    expect(officialEmbedSizeCaption("responsive")).toEqual({
      en: "Responsive (16:9)",
      zh: "自適應（16:9）",
    });
  });

  it("escapes the iframe title and src attributes", () => {
    expect(officialEmbedIframeTitle(null)).toBe("LUXSIM");
    expect(officialEmbedIframeTitle("  ")).toBe("LUXSIM");
    expect(officialEmbedIframeTitle("Lobby")).toBe("Lobby — LUXSIM");
    const rawName = 'Hall & "Atrium" <1>';
    expect(officialEscapeHtmlAttr(officialEmbedIframeTitle(rawName))).toBe(
      "Hall &amp; &quot;Atrium&quot; &lt;1&gt; — LUXSIM"
    );
    const snippet = officialEmbedIframeSnippet('/embed/a&b"c', {
      size: "560x315",
      projectName: rawName,
    });
    expect(snippet).toContain('src="/embed/a&amp;b&quot;c"');
    expect(snippet).toContain('title="Hall &amp; &quot;Atrium&quot; &lt;1&gt; — LUXSIM"');
    expect(snippet).not.toContain('title="Hall & "');
  });

  it("uses a site-relative path when the origin is a raw IP, and never writes that address", () => {
    expect(officialHostnameIsRawIp("187.7.21.12")).toBe(true);
    expect(officialHostnameIsRawIp("2001:db8::1")).toBe(true);
    expect(officialHostnameIsRawIp("luxsim.example")).toBe(false);
    const ipv4 = officialEmbedSrcForCopy("http://187.7.21.12:8088/view/abc");
    expect(ipv4).toBe("/embed/abc");
    const snippet = officialEmbedIframeSnippet(ipv4!);
    expect(snippet).toContain('src="/embed/abc"');
    expect(snippet).not.toContain("187.7.21.12");
    expect(snippet).not.toMatch(/\d+\.\d+\.\d+\.\d+/);
    const ipv6 = officialEmbedSrcForCopy("http://[2001:db8::1]:8088/view/abc");
    expect(ipv6).toBe("/embed/abc");
    expect(officialEmbedIframeSnippet(ipv6!)).not.toContain("2001:db8::1");
  });

  it("does not invent a hostname when only a site-relative share path is known", () => {
    expect(officialShareTokenFromViewUrl("/view/abc")).toBe("abc");
    const src = officialEmbedSrcForCopy("/view/abc");
    expect(src).toBe("/embed/abc");
    expect(officialEmbedIframeSnippet(src!)).not.toContain("://");
    expect(officialEmbedSrcForCopy("https://luxsim.example/view/abc", "http://127.0.0.1:3005")).toBe(
      "/embed/abc"
    );
  });
});

describe("official embed copy control", () => {
  it("is available in Documentation project share chrome when a share is public", () => {
    const panel = read("src/components/editor/ProjectSharePanel.tsx");
    expect(panel).toContain("officialEmbedIframeSnippet");
    expect(panel).toContain("officialEmbedSrcForCopy");
    expect(panel).toContain("OFFICIAL_EMBED_SIZES");
    expect(panel).toContain('tx("Embed size / 嵌入尺寸")');
    expect(panel).toContain("official-embed-preview");
    expect(panel).toContain("OfficialEmbedCover");
    expect(panel).toContain('tx("Copy embed code / 複製嵌入程式碼")');
    expect(panel).toContain('tx("Copy embed link / 複製嵌入連結")');
    expect(panel).toContain('tx("Copied / 已複製")');
    expect(panel).toContain("state?.public && state.url");
    expect(panel).not.toMatch(/DIALux|Relux/);
    const editor = read("src/components/editor/BuildingEditor.tsx");
    expect(editor).toContain("{!readOnly && (");
    expect(editor).toContain("<ProjectSharePanel projectId={projectId} projectName={name} />");
  });
});

describe("official embed click-to-play", () => {
  it("shows the official cover only while the embed is framed and has not been played", () => {
    expect(officialIsFramedWindow({ self: "frame", top: "page" })).toBe(true);
    expect(officialIsFramedWindow({ self: "page", top: "page" })).toBe(false);
    expect(officialIsFramedWindow(null)).toBe(false);
    expect(officialEmbedShowsClickToPlayCover(true, false)).toBe(true);
    expect(officialEmbedShowsClickToPlayCover(true, true)).toBe(false);
    expect(officialEmbedShowsClickToPlayCover(false, false)).toBe(false);
    const page = read("src/app/embed/[token]/page.tsx");
    expect(page).toContain("OfficialEmbedClickToPlay");
    expect(page).toMatch(/if \(!token\) return <OfficialEmbedUnavailable/);
    expect(page).toMatch(/if \(!project\) return <OfficialEmbedUnavailable/);
    expect(page).toMatch(/<OfficialEmbedClickToPlay projectName=\{project\.name\}>/);
    const player = read("src/components/embed/OfficialEmbedClickToPlay.tsx");
    expect(player).toContain("officialIsFramedWindow");
    expect(player).toContain('tx("Play / 播放")');
    expect(player).not.toMatch(/scrub|timeline|dimming|lighting-show/i);
    expect(player).not.toMatch(/DIALux|Relux/);
    const cover = read("src/components/embed/OfficialEmbedCover.tsx");
    expect(cover).toContain("official-embed-cover");
    expect(cover).not.toMatch(/DIALux|Relux/);
  });
});

describe("user guide embed view", () => {
  it("explains official 16:9 sizes, preview, copy code, and click-to-play", () => {
    const guide = read("docs/USER_GUIDE.md");
    expect(guide).toMatch(/## 嵌入檢視 \/ Embed view/);
    expect(guide).toContain("把路徑中的 `/view/` 改成 `/embed/`");
    expect(guide).toContain("replace `/view/` with `/embed/`");
    expect(guide).toContain("Use a path relative to the current site");
    expect(guide).toContain("請使用相對於目前網站的路徑，不要自行發明網域名稱");
    expect(guide).toContain("copy the official iframe embed code in one click next to the view-only link");
    expect(guide).toContain("一鍵複製官方 iframe 嵌入程式碼");
    expect(guide).toContain("560×315");
    expect(guide).toContain("640×360");
    expect(guide).toContain("853×480");
    expect(guide).toContain("1280×720");
    expect(guide).toContain("Responsive");
    expect(guide).toContain("自適應");
    expect(guide).toContain("16:9");
    expect(guide).toContain("縮放的官方外框，不會再開一個編輯器");
    expect(guide).toContain("a scaled official frame, not a second editor");
    expect(guide).toContain("**Play**／**播放**");
    expect(guide).toContain("**Play** / **播放**");
    expect(guide).toContain("會直接開啟既有唯讀嵌入檢視，不必先按播放");
    expect(guide).toContain("opens directly, without a Play cover");
    expect(guide).toContain("![官方 16:9 嵌入視窗 / Official 16:9 embed window](/docs/guide/youtube-style-embed.svg)");
    expect(guide).not.toContain("Official copy-and-paste embed code will come in a later step");
    expect(guide).not.toContain("複製可貼上的嵌入程式碼稍後才會提供");
    expect(guide).toContain("Prefer HTTPS before placing the embed view on other public sites");
    expect(guide).not.toMatch(/DIALux|Relux/);
    expect(guide).not.toMatch(/\d+\.\d+\.\d+\.\d+/);
    const figure = read("public/docs/guide/youtube-style-embed.svg");
    expect(figure).toContain("Responsive (16:9)");
    expect(figure).toContain("Play / 播放");
    expect(figure).not.toMatch(/DIALux|Relux/);
    expect(figure).not.toMatch(/\d+\.\d+\.\d+\.\d+/);
  });
});
