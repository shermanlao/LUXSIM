"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { qrMatrixForUrl } from "@luxsim/project-io";
import { useLocalizedText } from "@/components/AppLangProvider";
import { officialEmbedIframeSnippet, officialEmbedSrcForCopy } from "@/lib/official-embed";

type ShareState = {
  enabled: boolean;
  accountEnabled: boolean;
  canChange?: boolean;
  public: boolean;
  url: string | null;
};

type CopiedKind = "code" | "link" | null;

async function copyOfficialText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to a selection-based copy, which can still work off HTTPS */
  }
  try {
    const el = document.createElement("textarea");
    el.value = text;
    el.setAttribute("readonly", "");
    el.style.position = "fixed";
    el.style.left = "-9999px";
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function ProjectSharePanel({ projectId }: { projectId: string }) {
  const { tx } = useLocalizedText();
  const [state, setState] = useState<ShareState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [siteOrigin, setSiteOrigin] = useState<string | null>(null);
  const [copied, setCopied] = useState<CopiedKind>(null);
  const [copyFailed, setCopyFailed] = useState(false);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const embedCodeRef = useRef<HTMLTextAreaElement | null>(null);
  const embedLinkRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSiteOrigin(window.location.origin);
  }, []);

  useEffect(() => {
    return () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    };
  }, []);

  const refresh = useCallback(async () => {
    const res = await fetch(`/api/projects/${projectId}/share`);
    if (!res.ok) {
      setError("Could not load the view-only link. / 無法載入唯讀連結。");
      return;
    }
    setError(null);
    setState((await res.json()) as ShareState);
  }, [projectId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function onToggle(enabled: boolean) {
    const res = await fetch(`/api/projects/${projectId}/share`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled }),
    });
    if (!res.ok) {
      setError("Could not update the view-only link. / 無法更新唯讀連結。");
      return;
    }
    setError(null);
    setState((await res.json()) as ShareState);
  }

  const matrix = useMemo(() => (state?.url ? qrMatrixForUrl(state.url) : null), [state?.url]);
  const embedSrc = useMemo(
    () => (state?.url ? officialEmbedSrcForCopy(state.url, siteOrigin) : null),
    [state?.url, siteOrigin]
  );
  const embedSnippet = useMemo(() => (embedSrc ? officialEmbedIframeSnippet(embedSrc) : null), [embedSrc]);

  async function onCopy(kind: "code" | "link") {
    const text = kind === "code" ? embedSnippet : embedSrc;
    if (!text) return;
    const ok = await copyOfficialText(text);
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
    if (ok) {
      setCopyFailed(false);
      setCopied(kind);
      copiedTimer.current = setTimeout(() => setCopied(null), 2000);
      return;
    }
    setCopied(null);
    setCopyFailed(true);
    const field = kind === "code" ? embedCodeRef.current : embedLinkRef.current;
    field?.focus();
    field?.select();
  }

  return (
    <div className="share-link-box border-t border-[#3d5563] pt-2 space-y-2">
      <p className="cad-section-title">{tx("View-only link / 唯讀連結")}</p>
      <label className="flex items-start gap-2 text-xs">
        <input
          type="checkbox"
          checked={state?.enabled ?? true}
          disabled={!state || state.canChange === false}
          onChange={(e) => void onToggle(e.target.checked)}
        />
        <span>{tx("Allow visitors to browse this project / 允許訪客瀏覽此專案")}</span>
      </label>
      {state && !state.accountEnabled && (
        <p className="text-[10px] text-[var(--muted)]">
          {tx("View-only links are turned off in Account settings. Turn them on there to share this project. / 帳戶設定中已關閉唯讀連結。請在該處開啟後才能分享此專案。")}
        </p>
      )}
      {state?.public && state.url && (
        <>
          <input type="text" readOnly value={state.url} aria-label={tx("View-only project link / 唯讀專案連結")} onFocus={(e) => e.currentTarget.select()} />
          {matrix && (
            <svg className="share-qr" viewBox={`0 0 ${matrix.length} ${matrix.length}`} aria-label={tx("QR code for the view-only link / 唯讀連結的 QR 碼")}>
              <rect width={matrix.length} height={matrix.length} fill="white" />
              {matrix.map((row, y) =>
                row.map((on, x) => (on ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="#12202a" /> : null))
              )}
            </svg>
          )}
          <p className="text-[10px] text-[var(--muted)]">
            {tx("Anyone with the link or QR code can browse this project, but they cannot edit it. / 持有連結或 QR 碼的人可以瀏覽此專案，但不能編輯。")}
          </p>
          {embedSrc && embedSnippet && (
            <>
              <p className="cad-section-title">{tx("Embed / 嵌入")}</p>
              <input
                ref={embedLinkRef}
                type="text"
                readOnly
                value={embedSrc}
                aria-label={tx("Embed view link / 嵌入檢視連結")}
                onFocus={(e) => e.currentTarget.select()}
              />
              <textarea
                ref={embedCodeRef}
                readOnly
                rows={5}
                value={embedSnippet}
                aria-label={tx("Embed code / 嵌入程式碼")}
                onFocus={(e) => e.currentTarget.select()}
              />
              <button type="button" className="btn btn-secondary w-full" onClick={() => void onCopy("code")}>
                {copied === "code" ? tx("Copied / 已複製") : tx("Copy embed code / 複製嵌入程式碼")}
              </button>
              <button type="button" className="btn btn-secondary w-full" onClick={() => void onCopy("link")}>
                {copied === "link" ? tx("Copied / 已複製") : tx("Copy embed link / 複製嵌入連結")}
              </button>
              <p className="text-[10px] text-[var(--muted)]" aria-live="polite">
                {copyFailed
                  ? tx("Could not copy automatically. Select the code and copy it. / 無法自動複製。請選取程式碼後自行複製。")
                  : tx("Paste this iframe on your site to show the official read-only embed view. The address uses this site’s current origin, or a site-relative path. Prefer HTTPS before placing the embed on other public sites. / 把此 iframe 貼到你的網站即可顯示官方唯讀嵌入檢視。位址使用目前網站來源，或站內相對路徑。放到其他公開網站之前，建議先使用 HTTPS。")}
              </p>
            </>
          )}
        </>
      )}
      {error && <p className="text-[10px] text-red-400">{tx(error)}</p>}
    </div>
  );
}
