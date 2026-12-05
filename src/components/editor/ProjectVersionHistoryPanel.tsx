"use client";

import { OfficialOverlay } from "@/components/OfficialOverlay";
import { useLocalizedText, useAppLang } from "@/components/AppLangProvider";
import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  officialFormatVersionSavedAt,
  type OfficialVersionListItem,
  type OfficialVersionSnapshot,
} from "@/lib/official-project-version";

type Props = {
  projectId: string;
  onRestore: (snapshot: OfficialVersionSnapshot) => void;
};

export function ProjectVersionHistoryPanel({ projectId, onRestore }: Props) {
  const { tx } = useLocalizedText();
  const { lang } = useAppLang();
  const [versions, setVersions] = useState<OfficialVersionListItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [labelDraft, setLabelDraft] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const res = await fetch(`/api/projects/${projectId}/versions`);
    if (!res.ok) {
      setError(tx("Could not load version history. / 無法載入版本歷史。"));
      return;
    }
    setError(null);
    const data = (await res.json()) as { versions: OfficialVersionListItem[] };
    setVersions(data.versions);
    const drafts: Record<string, string> = {};
    for (const row of data.versions) {
      drafts[row.id] = row.label ?? "";
    }
    setLabelDraft(drafts);
  }, [projectId, tx]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function loadForRestore(versionId: string) {
    setBusyId(versionId);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/versions/${versionId}`);
      if (!res.ok) {
        setError(tx("Could not load that version. / 無法載入該版本。"));
        return;
      }
      const data = (await res.json()) as { version: OfficialVersionSnapshot };
      onRestore(data.version);
      setConfirmId(null);
      setNotice(
        tx(
          "Version loaded into the editor. Click Save to make it the current project file; that Save keeps a new history entry. / 已將版本載入編輯器。按「儲存」才會寫入目前專案檔；該次儲存會再新增一筆歷史。"
        )
      );
    } finally {
      setBusyId(null);
    }
  }

  async function saveLabel(versionId: string, event: FormEvent) {
    event.preventDefault();
    setBusyId(versionId);
    setError(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/versions/${versionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: labelDraft[versionId] ?? "",
        }),
      });
      if (!res.ok) {
        setError(tx("Could not update the label. / 無法更新標籤。"));
        return;
      }
      const data = (await res.json()) as { version: OfficialVersionListItem };
      setVersions((rows) => rows.map((row) => (row.id === versionId ? data.version : row)));
      setLabelDraft((drafts) => ({ ...drafts, [versionId]: data.version.label ?? "" }));
    } finally {
      setBusyId(null);
    }
  }

  const pending = versions.find((row) => row.id === confirmId) ?? null;

  return (
    <div className="cad-version-history border-t border-[#3d5563] pt-2 space-y-2" data-official-version-history="">
      <p className="cad-section-title">{tx("Version history / 版本歷史")}</p>
      <p className="text-[10px] text-[var(--muted)]">
        {tx(
          "Each official Save that changes the project keeps a version. Live sync does not. Restore loads a snapshot into the editor; Save writes it as the current file and keeps a new history entry. / 每次官方儲存且專案有變更時會保留一個版本；即時同步不會。還原會把快照載入編輯器；再按儲存才會寫入目前專案檔，並新增一筆歷史。"
        )}
      </p>
      {error && <p className="text-[10px] text-[#e8a0a0]">{error}</p>}
      {notice && <p className="text-[10px] text-[#8fbf7a]">{notice}</p>}
      {versions.length === 0 ? (
        <p className="text-[10px] text-[var(--muted)]">
          {tx("No saved versions yet. Click Save after you change the project. / 尚未有已儲存版本。變更專案後按「儲存」即可。")}
        </p>
      ) : (
        <ul className="cad-version-history__list">
          {versions.map((row) => {
            const when = officialFormatVersionSavedAt(row.createdAt, lang);
            const who = row.savedBy.label || tx("Unknown / 未知");
            const title = row.label
              ? `v${row.versionNumber} · ${row.label}`
              : `v${row.versionNumber}`;
            return (
              <li key={row.id} className="cad-version-history__item">
                <div className="cad-version-history__meta">
                  <p className="cad-version-history__title">{title}</p>
                  <p className="text-[10px] text-[var(--muted)]">
                    {when}
                    {when ? " · " : ""}
                    {who}
                  </p>
                </div>
                <form
                  className="cad-version-history__label"
                  onSubmit={(event) => void saveLabel(row.id, event)}
                >
                  <input
                    type="text"
                    maxLength={80}
                    value={labelDraft[row.id] ?? ""}
                    aria-label={tx("Version label / 版本標籤")}
                    placeholder={tx("Optional label / 選用標籤")}
                    onChange={(event) =>
                      setLabelDraft((drafts) => ({ ...drafts, [row.id]: event.target.value }))
                    }
                  />
                  <button
                    type="submit"
                    className="btn btn-secondary"
                    disabled={busyId === row.id}
                  >
                    {tx("Label / 標籤")}
                  </button>
                </form>
                <button
                  type="button"
                  className="btn btn-accent w-full"
                  disabled={busyId === row.id}
                  onClick={() => setConfirmId(row.id)}
                >
                  {tx("Restore / 還原")}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <button type="button" className="btn btn-secondary w-full" onClick={() => void refresh()}>
        {tx("Refresh list / 重新整理列表")}
      </button>

      {pending && (
        <OfficialOverlay>
        <div
          className="save-reminder-backdrop cad-version-restore-backdrop"
          role="presentation"
          onClick={() => setConfirmId(null)}
        >
          <div
            className="save-reminder-dialog cad-version-restore-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="version-restore-title"
            aria-describedby="version-restore-message"
            data-official-version-restore-dialog=""
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="version-restore-title" className="display">
              {tx("Restore this version? / 還原此版本？")}
            </h2>
            <div id="version-restore-message">
              <p>
                {tx(
                  "Restore loads this snapshot into the editor. It does not write the project file until you click Save. That Save then keeps a new history entry. / 還原會把此快照載入編輯器，在按「儲存」之前不會寫入專案檔。該次儲存會再新增一筆歷史。"
                )}
              </p>
              <p className="text-[10px] text-[var(--muted)]">
                {pending.label
                  ? `v${pending.versionNumber} · ${pending.label}`
                  : `v${pending.versionNumber}`}
                {" · "}
                {officialFormatVersionSavedAt(pending.createdAt, lang)}
                {" · "}
                {pending.savedBy.label || tx("Unknown / 未知")}
              </p>
            </div>
            <div className="save-reminder-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setConfirmId(null)}
                disabled={busyId === pending.id}
              >
                {tx("Cancel / 取消")}
              </button>
              <button
                type="button"
                className="btn btn-accent"
                disabled={busyId === pending.id}
                onClick={() => void loadForRestore(pending.id)}
              >
                {busyId === pending.id
                  ? tx("Loading… / 正在載入…")
                  : tx("Restore into editor / 載入編輯器")}
              </button>
            </div>
          </div>
        </div>
        </OfficialOverlay>
      )}
    </div>
  );
}
