"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { qrMatrixForUrl } from "@luxsim/project-io";
import { useLocalizedText } from "@/components/AppLangProvider";

type ShareState = {
  enabled: boolean;
  accountEnabled: boolean;
  public: boolean;
  url: string | null;
};

export function ProjectSharePanel({ projectId }: { projectId: string }) {
  const { tx } = useLocalizedText();
  const [state, setState] = useState<ShareState | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  return (
    <div className="share-link-box border-t border-[#3d5563] pt-2 space-y-2">
      <p className="cad-section-title">{tx("View-only link / 唯讀連結")}</p>
      <label className="flex items-start gap-2 text-xs">
        <input
          type="checkbox"
          checked={state?.enabled ?? true}
          disabled={!state}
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
        </>
      )}
      {error && <p className="text-[10px] text-red-400">{tx(error)}</p>}
    </div>
  );
}
