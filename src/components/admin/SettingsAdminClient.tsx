"use client";

import { useCallback, useEffect, useState } from "react";
import { AUTOSAVE_INTERVALS } from "@/lib/account-settings";
import { useLocalizedText } from "@/components/AppLangProvider";
import { officialAutosaveIntervalPair, pairOfficialAdminStatus } from "@/lib/official-admin-lang";

type Settings = {
  publicRegistration: boolean;
  defaultAutosaveMs: number;
  reportWebsite: string;
  roomAnalysisAiEnabled: boolean;
  roomAnalysisAiProvider: "xai" | "openai";
  roomAnalysisAiModel: string;
  roomAnalysisAiKeyConfigured: boolean;
  roomAnalysisAiKeyMasked: string;
};
type Tip = { helpKey: string; title: string; body: string; updatedAt: string | null };

async function readError(res: Response, fallback: string) {
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  return data.error || fallback;
}

export function SettingsAdminClient() {
  const { tx } = useLocalizedText();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [websiteDraft, setWebsiteDraft] = useState("");
  const [aiEnabled, setAiEnabled] = useState(false);
  const [aiProvider, setAiProvider] = useState<"xai" | "openai">("xai");
  const [aiModel, setAiModel] = useState("");
  const [aiKeyDraft, setAiKeyDraft] = useState("");
  const [tips, setTips] = useState<Tip[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setError(null);
    const [settingsRes, tipsRes] = await Promise.all([
      fetch("/api/admin/settings"),
      fetch("/api/admin/tips"),
    ]);
    if (!settingsRes.ok) {
      setError(await readError(settingsRes, "Failed to load settings"));
      setLoading(false);
      return;
    }
    const next = (await settingsRes.json()) as Settings;
    setSettings(next);
    setWebsiteDraft(next.reportWebsite ?? "");
    setAiEnabled(Boolean(next.roomAnalysisAiEnabled));
    setAiProvider(next.roomAnalysisAiProvider === "openai" ? "openai" : "xai");
    setAiModel(next.roomAnalysisAiModel ?? "");
    setAiKeyDraft("");
    if (tipsRes.ok) setTips((await tipsRes.json()) as Tip[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function saveSettings(
    patch: Partial<Settings> & { roomAnalysisAiKey?: string; clearRoomAnalysisAiKey?: boolean }
  ) {
    setError(null);
    setSaved(null);
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      setError(await readError(res, "Failed to save settings"));
      return;
    }
    const next = (await res.json()) as Settings;
    setSettings(next);
    if (patch.reportWebsite !== undefined) setWebsiteDraft(next.reportWebsite ?? "");
    setAiEnabled(Boolean(next.roomAnalysisAiEnabled));
    setAiProvider(next.roomAnalysisAiProvider === "openai" ? "openai" : "xai");
    setAiModel(next.roomAnalysisAiModel ?? "");
    if ("roomAnalysisAiKey" in patch || "clearRoomAnalysisAiKey" in patch) setAiKeyDraft("");
    setSaved("Site settings saved.");
  }

  async function saveTip(tip: Tip) {
    setError(null);
    setSaved(null);
    const res = await fetch(`/api/admin/tips/${encodeURIComponent(tip.helpKey)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: tip.title, body: tip.body }),
    });
    if (!res.ok) {
      setError(await readError(res, "Failed to save tip"));
      return;
    }
    setSaved(`Saved tip “${tip.helpKey}”.`);
    await refresh();
  }

  if (loading || !settings) {
    return <p className="text-[var(--muted)]">{tx("Loading… / 載入中…")}</p>;
  }

  return (
    <div>
      <h1 className="display text-4xl mb-2">{tx("Site settings / 網站設定")}</h1>
      <p className="text-[var(--muted)] mb-6">
        {tx("Public registration, the default save reminder for new accounts, the website shown on lighting report PDFs, room-analysis AI, and in-app help tips. / 公開註冊、新帳戶的預設儲存提醒、照明報告 PDF 上顯示的網站、房間辨認 AI，以及應用程式內說明提示。")}
      </p>
      {error && <p className="text-sm text-red-700 mb-4">{tx(pairOfficialAdminStatus(error))}</p>}
      {saved && <p className="text-sm text-[var(--ok)] mb-4">{tx(pairOfficialAdminStatus(saved))}</p>}

      <section className="panel p-5 mb-6 space-y-4">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={settings.publicRegistration}
            onChange={(e) => void saveSettings({ publicRegistration: e.target.checked })}
          />
          {tx("Public registration is open / 開放公開註冊")}
        </label>
        <p className="text-sm text-[var(--muted)]">
          {tx("When closed, new accounts can still be created from the Users page. Existing sign-in is unchanged. / 關閉後，仍可從「使用者」頁面建立新帳戶。現有登入方式不變。")}
        </p>
        <div className="max-w-xs">
          <label className="label" htmlFor="default-save-reminder">
            {tx("Default save reminder for new users / 新使用者的預設儲存提醒")}
          </label>
          <select
            id="default-save-reminder"
            className="select"
            value={settings.defaultAutosaveMs}
            onChange={(e) => void saveSettings({ defaultAutosaveMs: Number(e.target.value) })}
          >
            {AUTOSAVE_INTERVALS.map((opt) => (
              <option key={opt.ms} value={opt.ms}>
                {tx(officialAutosaveIntervalPair(opt.ms))}
              </option>
            ))}
          </select>
        </div>
        <form
          className="max-w-md space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void saveSettings({ reportWebsite: websiteDraft });
          }}
        >
          <label className="label" htmlFor="report-website">
            {tx("Lighting report website / 照明報告網站")}
          </label>
          <input
            id="report-website"
            className="input"
            type="text"
            inputMode="url"
            autoComplete="off"
            placeholder="http://187.7.21.12:8088"
            value={websiteDraft}
            onChange={(e) => setWebsiteDraft(e.target.value)}
          />
          <p className="text-sm text-[var(--muted)]">
            {tx("Printed as plain text in the footer of lighting report PDFs. Use an http(s) URL or a host[:port]. Leave blank to hide it. When this has never been set, the server address (AUTH_URL) is used. / 以純文字印在照明報告 PDF 頁腳。請使用 http(s) 網址或主機[:連接埠]。留空則不顯示。若從未設定，則使用伺服器位址（AUTH_URL）。")}
          </p>
          <button className="btn btn-accent !py-1.5 !px-3 !text-xs">{tx("Save website / 儲存網站")}</button>
        </form>
      </section>

      <section className="panel p-5 mb-6 space-y-4">
        <h2 className="text-lg font-semibold">{tx("Room-analysis AI / 房間辨認 AI")}</h2>
        <p className="text-sm text-[var(--muted)]">
          {tx("When Create rooms from DXF or Create from plan cannot find a room layout in the drawing, the editor can send a compact plan image to this service to identify rooms. Only site administrators can see or change this setting. Regular project users never see the key. The saved key is never shown again. / 當「從 DXF 建立房間」或「從圖則建立」無法在圖則中找到房間佈局時，編輯器可把精簡的圖則影像送到此服務以辨認房間。只有網站管理員可以查看或更改此設定。一般專案使用者看不到金鑰。已儲存的金鑰不會再次顯示。")}
        </p>
        <form
          className="max-w-md space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const patch: Partial<Settings> & { roomAnalysisAiKey?: string } = {
              roomAnalysisAiEnabled: aiEnabled,
              roomAnalysisAiProvider: aiProvider,
              roomAnalysisAiModel: aiModel,
            };
            if (aiKeyDraft.trim()) patch.roomAnalysisAiKey = aiKeyDraft.trim();
            void saveSettings(patch);
          }}
        >
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={aiEnabled}
              onChange={(e) => setAiEnabled(e.target.checked)}
            />
            {tx("Enable room-analysis AI / 啟用房間辨認 AI")}
          </label>
          <div>
            <label className="label" htmlFor="room-analysis-ai-provider">
              {tx("Provider / 供應商")}
            </label>
            <select
              id="room-analysis-ai-provider"
              className="select"
              value={aiProvider}
              onChange={(e) => {
                const next = e.target.value === "openai" ? "openai" : "xai";
                setAiProvider(next);
                if (
                  aiModel === "grok-4.7" ||
                  aiModel === "grok-2-vision-latest" ||
                  aiModel === "gpt-4o" ||
                  aiModel.trim() === ""
                ) {
                  setAiModel(next === "openai" ? "gpt-4o" : "grok-4.7");
                }
              }}
            >
              <option value="xai">xAI</option>
              <option value="openai">OpenAI</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="room-analysis-ai-model">
              {tx("Model / 模型")}
            </label>
            <input
              id="room-analysis-ai-model"
              className="input"
              type="text"
              autoComplete="off"
              spellCheck={false}
              value={aiModel}
              onChange={(e) => setAiModel(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="room-analysis-ai-key">
              {tx("API key / API 金鑰")}
            </label>
            <input
              id="room-analysis-ai-key"
              className="input"
              type="password"
              autoComplete="new-password"
              spellCheck={false}
              placeholder={
                settings.roomAnalysisAiKeyConfigured
                  ? settings.roomAnalysisAiKeyMasked || "••••"
                  : tx("Not set / 尚未設定")
              }
              value={aiKeyDraft}
              onChange={(e) => setAiKeyDraft(e.target.value)}
            />
            <p className="text-sm text-[var(--muted)] mt-1">
              {settings.roomAnalysisAiKeyConfigured
                ? tx(`A key is saved (${settings.roomAnalysisAiKeyMasked || "••••"}). Leave this field blank to keep it, or enter a new key to replace it. / 已儲存金鑰（${settings.roomAnalysisAiKeyMasked || "••••"}）。此欄留空則保留，或輸入新金鑰以取代。`)
                : tx("No key is saved yet. Paste a key here to store it. / 尚未儲存金鑰。請在此貼上金鑰以儲存。")}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-accent !py-1.5 !px-3 !text-xs" type="submit">
              {tx("Save AI settings / 儲存 AI 設定")}
            </button>
            {settings.roomAnalysisAiKeyConfigured && (
              <button
                type="button"
                className="btn !py-1.5 !px-3 !text-xs"
                onClick={() => void saveSettings({ clearRoomAnalysisAiKey: true })}
              >
                {tx("Remove key / 移除金鑰")}
              </button>
            )}
          </div>
        </form>
      </section>

      <h2 className="display text-2xl mb-3">{tx("Help tips / 說明提示")}</h2>
      <div className="space-y-4">
        {tips.map((tip, index) => (
          <form
            key={tip.helpKey}
            className="panel p-5 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void saveTip(tips[index]!);
            }}
          >
            <p className="text-xs uppercase tracking-wide text-[var(--muted)]">{tip.helpKey}</p>
            <div>
              <label className="label" htmlFor={`tip-title-${tip.helpKey}`}>
                {tx("Title / 標題")}
              </label>
              <input
                id={`tip-title-${tip.helpKey}`}
                className="input"
                value={tip.title}
                onChange={(e) =>
                  setTips((all) => all.map((t, i) => (i === index ? { ...t, title: e.target.value } : t)))
                }
              />
            </div>
            <div>
              <label className="label" htmlFor={`tip-body-${tip.helpKey}`}>
                {tx("Body / 正文")}
              </label>
              <textarea
                id={`tip-body-${tip.helpKey}`}
                className="input min-h-28"
                value={tip.body}
                onChange={(e) =>
                  setTips((all) => all.map((t, i) => (i === index ? { ...t, body: e.target.value } : t)))
                }
              />
            </div>
            <button className="btn btn-accent !py-1.5 !px-3 !text-xs">{tx("Save tip / 儲存提示")}</button>
          </form>
        ))}
      </div>
    </div>
  );
}
