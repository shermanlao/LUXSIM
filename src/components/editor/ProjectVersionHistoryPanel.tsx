"use client";

import { OfficialOverlay } from "@/components/OfficialOverlay";
import { useLocalizedText, useAppLang } from "@/components/AppLangProvider";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  officialFormatVersionCompareDeltaLux,
  officialFormatVersionCompareDeltaUo,
  officialFormatVersionCompareLux,
  officialFormatVersionCompareUo,
  officialFormatVersionSavedAt,
  officialVersionCompareOptionLabel,
  type OfficialVersionComparison,
  type OfficialVersionListItem,
  type OfficialVersionSnapshot,
} from "@/lib/official-project-version";

type Props = {
  projectId: string;
  onRestore: (snapshot: OfficialVersionSnapshot) => void;
};

type CompareState = {
  left: OfficialVersionListItem;
  right: OfficialVersionListItem;
  comparison: OfficialVersionComparison;
};

function fixtureFieldLabel(
  field: OfficialVersionComparison["fixtures"]["changed"][number]["fields"][number],
  tx: (s: string) => string
): string {
  switch (field) {
    case "luminaireId":
      return tx("Luminaire / 燈具型號");
    case "name":
      return tx("Name / 名稱");
    case "roomId":
      return tx("Room / 房間");
    case "storeyId":
      return tx("Storey / 樓層");
    case "position":
      return tx("Position / 位置");
    case "rotationDeg":
      return tx("Rotation / 旋轉");
    default:
      return field;
  }
}

export function ProjectVersionHistoryPanel({ projectId, onRestore }: Props) {
  const { tx } = useLocalizedText();
  const { lang } = useAppLang();
  const [versions, setVersions] = useState<OfficialVersionListItem[]>([]);
  const [listLoaded, setListLoaded] = useState(false);
  const [listLoading, setListLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [labelDraft, setLabelDraft] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [leftId, setLeftId] = useState("");
  const [rightId, setRightId] = useState("");
  const [compareBusy, setCompareBusy] = useState(false);
  const [compare, setCompare] = useState<CompareState | null>(null);

  const refresh = useCallback(async () => {
    setListLoading(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/versions`);
      if (!res.ok) {
        setError(tx("Could not load version history. / 無法載入版本歷史。"));
        setListLoaded(true);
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
      setLeftId((current) => {
        if (current && data.versions.some((row) => row.id === current)) return current;
        return data.versions[1]?.id ?? data.versions[0]?.id ?? "";
      });
      setRightId((current) => {
        if (current && data.versions.some((row) => row.id === current)) return current;
        return data.versions[0]?.id ?? "";
      });
      setListLoaded(true);
    } finally {
      setListLoading(false);
    }
  }, [projectId, tx]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const canCompare = useMemo(
    () => Boolean(leftId && rightId && leftId !== rightId && versions.length >= 2),
    [leftId, rightId, versions.length]
  );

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

  async function runCompare() {
    if (!canCompare) return;
    setCompareBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/versions/compare`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leftVersionId: leftId, rightVersionId: rightId }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(
          data?.error ||
            tx("Could not compare those versions. / 無法比較這些版本。")
        );
        setCompare(null);
        return;
      }
      const data = (await res.json()) as CompareState;
      setCompare(data);
    } finally {
      setCompareBusy(false);
    }
  }

  const pending = versions.find((row) => row.id === confirmId) ?? null;
  const comparison = compare?.comparison ?? null;

  return (
    <div className="cad-version-history border-t border-[#3d5563] pt-2 space-y-2" data-official-version-history="">
      <p className="cad-section-title">{tx("Version history / 版本歷史")}</p>
      <p className="text-[10px] text-[var(--muted)]">
        {tx(
          "Each official Save that changes the project keeps a version. Live sync does not. Restore loads a snapshot into the editor; Save writes it as the current file and keeps a new history entry. Compare two versions to see fixture and illuminance changes. / 每次官方儲存且專案有變更時會保留一個版本；即時同步不會。還原會把快照載入編輯器；再按儲存才會寫入目前專案檔，並新增一筆歷史。可比較兩個版本，查看燈具與照度變更。"
        )}
      </p>
      {error && <p className="text-[10px] text-[#e8a0a0]">{error}</p>}
      {notice && <p className="text-[10px] text-[#8fbf7a]">{notice}</p>}
      {!listLoaded || listLoading ? (
        <p className="text-[10px] text-[var(--muted)]" data-official-version-history-loading="">
          {tx("Loading version history… / 正在載入版本歷史…")}
        </p>
      ) : versions.length === 0 ? (
        <p className="text-[10px] text-[var(--muted)]" data-official-version-history-empty="">
          {tx("No saved versions yet. Click Save after you change the project. / 尚未有已儲存版本。變更專案後按「儲存」即可。")}
        </p>
      ) : (
        <>
          {versions.length >= 2 && (
            <div className="cad-version-compare" data-official-version-compare="">
              <p className="cad-section-title">{tx("Compare versions / 比較版本")}</p>
              <label className="cad-version-compare__pick">
                <span>{tx("From / 由")}</span>
                <select
                  value={leftId}
                  aria-label={tx("Compare from version / 比較起始版本")}
                  onChange={(event) => {
                    setLeftId(event.target.value);
                    setCompare(null);
                  }}
                >
                  {versions.map((row) => (
                    <option key={`left-${row.id}`} value={row.id}>
                      {officialVersionCompareOptionLabel(row)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="cad-version-compare__pick">
                <span>{tx("To / 至")}</span>
                <select
                  value={rightId}
                  aria-label={tx("Compare to version / 比較目標版本")}
                  onChange={(event) => {
                    setRightId(event.target.value);
                    setCompare(null);
                  }}
                >
                  {versions.map((row) => (
                    <option key={`right-${row.id}`} value={row.id}>
                      {officialVersionCompareOptionLabel(row)}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="btn btn-accent w-full"
                disabled={!canCompare || compareBusy}
                onClick={() => void runCompare()}
              >
                {compareBusy
                  ? tx("Comparing… / 正在比較…")
                  : tx("Compare / 比較")}
              </button>
              {!canCompare && (
                <p className="text-[10px] text-[var(--muted)]">
                  {tx("Choose two different saved versions. / 請選擇兩個不同的已儲存版本。")}
                </p>
              )}
              {comparison && compare && (
                <div className="cad-version-compare__result">
                  <p className="text-[10px] text-[var(--muted)]">
                    {officialVersionCompareOptionLabel(compare.left)}
                    {" → "}
                    {officialVersionCompareOptionLabel(compare.right)}
                  </p>
                  {comparison.projectName.changed && (
                    <p className="text-[10px]">
                      {tx("Project name / 專案名稱")}: {comparison.projectName.left}
                      {" → "}
                      {comparison.projectName.right}
                    </p>
                  )}

                  <p className="cad-version-compare__sub">{tx("Fixtures / 燈具")}</p>
                  <p className="text-[10px] text-[var(--muted)]">
                    {tx("Added / 新增")} {comparison.fixtures.added.length}
                    {" · "}
                    {tx("Removed / 移除")} {comparison.fixtures.removed.length}
                    {" · "}
                    {tx("Changed / 變更")} {comparison.fixtures.changed.length}
                    {" · "}
                    {tx("Unchanged / 未變")} {comparison.fixtures.unchangedCount}
                  </p>
                  {comparison.fixtures.added.length === 0 &&
                  comparison.fixtures.removed.length === 0 &&
                  comparison.fixtures.changed.length === 0 ? (
                    <p className="text-[10px] text-[var(--muted)]">
                      {tx("No fixture changes between these versions. / 這兩個版本之間沒有燈具變更。")}
                    </p>
                  ) : (
                    <ul className="cad-version-compare__list">
                      {comparison.fixtures.added.map((fixture) => (
                        <li key={`add-${fixture.instanceId}`}>
                          <span className="cad-version-compare__tag cad-version-compare__tag--add">
                            {tx("Added / 新增")}
                          </span>{" "}
                          {fixture.name || fixture.instanceId}
                        </li>
                      ))}
                      {comparison.fixtures.removed.map((fixture) => (
                        <li key={`rem-${fixture.instanceId}`}>
                          <span className="cad-version-compare__tag cad-version-compare__tag--rem">
                            {tx("Removed / 移除")}
                          </span>{" "}
                          {fixture.name || fixture.instanceId}
                        </li>
                      ))}
                      {comparison.fixtures.changed.map((row) => (
                        <li key={`chg-${row.instanceId}`}>
                          <span className="cad-version-compare__tag cad-version-compare__tag--chg">
                            {tx("Changed / 變更")}
                          </span>{" "}
                          {row.right.name || row.left.name || row.instanceId}
                          <span className="text-[10px] text-[var(--muted)]">
                            {" · "}
                            {row.fields.map((field) => fixtureFieldLabel(field, tx)).join(", ")}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}

                  <p className="cad-version-compare__sub">{tx("Illuminance / 照度")}</p>
                  {comparison.illuminance.availability === "neither" && (
                    <p className="text-[10px] text-[var(--muted)]">
                      {tx(
                        "Neither version has official calculation results. / 這兩個版本都沒有官方計算結果。"
                      )}
                    </p>
                  )}
                  {comparison.illuminance.availability === "left_only" && (
                    <p className="text-[10px] text-[var(--muted)]">
                      {tx(
                        "Only the From version has official calculation results. The To version has none — no invented numbers. / 只有「由」版本有官方計算結果；「至」版本沒有，不會編造數值。"
                      )}
                    </p>
                  )}
                  {comparison.illuminance.availability === "right_only" && (
                    <p className="text-[10px] text-[var(--muted)]">
                      {tx(
                        "Only the To version has official calculation results. The From version has none — no invented numbers. / 只有「至」版本有官方計算結果；「由」版本沒有，不會編造數值。"
                      )}
                    </p>
                  )}
                  {comparison.illuminance.rooms.length > 0 && (
                    <div className="cad-version-compare__table-wrap">
                      <table className="cad-version-compare__table">
                        <thead>
                          <tr>
                            <th>{tx("Room / 房間")}</th>
                            <th>Ēm</th>
                            <th>Emin</th>
                            <th>Emax</th>
                            <th>Uo</th>
                          </tr>
                        </thead>
                        <tbody>
                          {comparison.illuminance.rooms.map((row) => {
                            const showDelta = row.status === "both_changed" && row.deltas;
                            return (
                              <tr key={row.roomId}>
                                <td>
                                  {row.roomName}
                                  {row.status === "left_only" && (
                                    <span className="text-[10px] text-[var(--muted)]">
                                      {" "}
                                      ({tx("From only / 僅由")})
                                    </span>
                                  )}
                                  {row.status === "right_only" && (
                                    <span className="text-[10px] text-[var(--muted)]">
                                      {" "}
                                      ({tx("To only / 僅至")})
                                    </span>
                                  )}
                                  {row.status === "both_unchanged" && (
                                    <span className="text-[10px] text-[var(--muted)]">
                                      {" "}
                                      ({tx("Unchanged / 未變")})
                                    </span>
                                  )}
                                </td>
                                <td>
                                  {officialFormatVersionCompareLux(row.left?.eave)}
                                  {" → "}
                                  {officialFormatVersionCompareLux(row.right?.eave)}
                                  {showDelta ? (
                                    <div className="text-[10px] text-[var(--muted)]">
                                      {officialFormatVersionCompareDeltaLux(row.deltas!.eave)}
                                    </div>
                                  ) : null}
                                </td>
                                <td>
                                  {officialFormatVersionCompareLux(row.left?.emin)}
                                  {" → "}
                                  {officialFormatVersionCompareLux(row.right?.emin)}
                                  {showDelta ? (
                                    <div className="text-[10px] text-[var(--muted)]">
                                      {officialFormatVersionCompareDeltaLux(row.deltas!.emin)}
                                    </div>
                                  ) : null}
                                </td>
                                <td>
                                  {officialFormatVersionCompareLux(row.left?.emax)}
                                  {" → "}
                                  {officialFormatVersionCompareLux(row.right?.emax)}
                                  {showDelta ? (
                                    <div className="text-[10px] text-[var(--muted)]">
                                      {officialFormatVersionCompareDeltaLux(row.deltas!.emax)}
                                    </div>
                                  ) : null}
                                </td>
                                <td>
                                  {officialFormatVersionCompareUo(row.left?.uo)}
                                  {" → "}
                                  {officialFormatVersionCompareUo(row.right?.uo)}
                                  {showDelta ? (
                                    <div className="text-[10px] text-[var(--muted)]">
                                      {officialFormatVersionCompareDeltaUo(row.deltas!.uo)}
                                    </div>
                                  ) : null}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {comparison.illuminance.availability === "both" &&
                    comparison.illuminance.rooms.every((row) => row.status === "both_unchanged") && (
                      <p className="text-[10px] text-[var(--muted)]">
                        {tx(
                          "Room Eavg / Emin / Emax / Uo are unchanged between these versions. / 這些版本之間的房間 Ēm／Emin／Emax／Uo 沒有變更。"
                        )}
                      </p>
                    )}
                </div>
              )}
            </div>
          )}

          <ul className="cad-version-history__list">
            {versions.map((row) => {
              const when = officialFormatVersionSavedAt(row.createdAt, lang);
              const who = row.savedBy.label || tx("Unknown / 未知");
              const title = officialVersionCompareOptionLabel(row);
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
        </>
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
                  {officialVersionCompareOptionLabel(pending)}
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
