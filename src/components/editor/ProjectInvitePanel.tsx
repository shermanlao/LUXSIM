"use client";

import { useLocalizedText } from "@/components/AppLangProvider";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";

type EditorPerson = {
  kind: "workspace" | "collaborator";
  userId: string;
  email: string;
  name: string | null;
  disabled: boolean;
  role: string;
};

type PendingInvite = {
  id: string;
  email: string;
  createdAt: string;
  expiresAt: string;
  url: string;
  hasAccount: boolean;
};

type Board = {
  canManage: boolean;
  projectName: string;
  editors: EditorPerson[];
  pending: PendingInvite[];
};

async function copyOfficialText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through */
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

function personLabel(person: EditorPerson, tx: (s: string) => string): string {
  const who = person.name ? `${person.name} (${person.email})` : person.email;
  if (person.kind === "workspace") {
    const role =
      person.role === "owner"
        ? tx("Workspace owner / 工作區擁有者")
        : tx("Workspace member / 工作區成員");
    return `${who} · ${role}`;
  }
  return `${who} · ${tx("Invited editor / 獲邀編輯者")}`;
}

export function ProjectInvitePanel({ projectId }: { projectId: string }) {
  const { tx } = useLocalizedText();
  const [board, setBoard] = useState<Board | null>(null);
  const [hidden, setHidden] = useState(false);
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    };
  }, []);

  const refresh = useCallback(async () => {
    const res = await fetch(`/api/projects/${projectId}/invites`);
    if (res.status === 403) {
      setHidden(true);
      return;
    }
    if (!res.ok) {
      setError("Could not load project editors. / 無法載入專案編輯者。");
      return;
    }
    setError(null);
    setHidden(false);
    setBoard((await res.json()) as Board);
  }, [projectId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function onInvite(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/projects/${projectId}/invites`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      emailed?: boolean;
      invite?: { url?: string };
    };
    setBusy(false);
    if (!res.ok) {
      setError(data.error || "Could not send the invite. / 無法送出邀請。");
      return;
    }
    setEmail("");
    setNotice(
      data.emailed
        ? "Invite sent. They can open the link after signing in with that email. / 邀請已寄出。對方用該電郵登入後即可開啟連結。"
        : "Invite created. Copy the link and send it to them. Mail is not configured on this site. / 邀請已建立。請複製連結寄給對方。本網站尚未設定郵件傳送。"
    );
    await refresh();
  }

  async function onCopy(url: string, id: string) {
    const ok = await copyOfficialText(url);
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
    if (ok) {
      setCopiedId(id);
      copiedTimer.current = setTimeout(() => setCopiedId(null), 2000);
      return;
    }
    setError("Could not copy automatically. Select the link and copy it. / 無法自動複製。請選取連結後自行複製。");
  }

  async function onRevokeInvite(inviteId: string) {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/projects/${projectId}/invites/${inviteId}`, { method: "DELETE" });
    setBusy(false);
    if (!res.ok) {
      setError("Could not withdraw the invite. / 無法撤回邀請。");
      return;
    }
    setNotice("Invite withdrawn. / 邀請已撤回。");
    await refresh();
  }

  async function onRemoveCollaborator(userId: string) {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/projects/${projectId}/collaborators/${userId}`, { method: "DELETE" });
    setBusy(false);
    if (!res.ok) {
      setError("Could not remove this editor. / 無法移除此編輯者。");
      return;
    }
    setNotice("Editor access removed. / 已移除編輯權限。");
    await refresh();
  }

  if (hidden) return null;

  return (
    <div className="share-link-box border-t border-[#3d5563] pt-2 space-y-2">
      <p className="cad-section-title">{tx("Invite to edit / 邀請共同編輯")}</p>
      <p className="text-[10px] text-[var(--muted)]">
        {tx(
          "Invite someone by their LUXSIM account email to edit this project. This is not a view-only or embed link, and it does not add them to the whole workspace. / 用對方的 LUXSIM 帳戶電郵邀請他們編輯此專案。這不是唯讀或嵌入連結，也不會把對方加入整個工作區。"
        )}
      </p>
      <form className="space-y-2" onSubmit={(e) => void onInvite(e)}>
        <label className="block text-[10px]" htmlFor={`project-invite-email-${projectId}`}>
          {tx("Email / 電郵")}
        </label>
        <input
          id={`project-invite-email-${projectId}`}
          type="email"
          value={email}
          onChange={(ev) => setEmail(ev.target.value)}
          placeholder={tx("name@example.com")}
          required
        />
        <button type="submit" className="btn btn-secondary w-full" disabled={busy}>
          {busy ? tx("Sending… / 正在送出…") : tx("Invite to edit / 邀請編輯")}
        </button>
      </form>
      {board && (
        <>
          <p className="cad-section-title">{tx("People with edit access / 可編輯此專案的人")}</p>
          <ul className="space-y-2">
            {board.editors.map((person) => (
              <li key={`${person.kind}-${person.userId}`} className="space-y-1">
                <p className="text-[11px] leading-snug">
                  {personLabel(person, tx)}
                  {person.disabled ? ` · ${tx("Account disabled / 帳戶已停用")}` : ""}
                </p>
                {person.kind === "collaborator" && (
                  <button
                    type="button"
                    className="btn btn-secondary w-full"
                    disabled={busy}
                    onClick={() => void onRemoveCollaborator(person.userId)}
                  >
                    {tx("Remove edit access / 移除編輯權限")}
                  </button>
                )}
              </li>
            ))}
          </ul>
          <p className="text-[10px] text-[var(--muted)]">
            {tx(
              "Workspace members can already edit every project in the workspace. To change workspace membership, use Workspace members. / 工作區成員已可編輯該工作區內的所有專案。若要更改工作區成員，請到工作區成員頁。"
            )}
          </p>
          {board.pending.length > 0 && (
            <>
              <p className="cad-section-title">{tx("Pending invites / 待接受邀請")}</p>
              <ul className="space-y-2">
                {board.pending.map((invite) => (
                  <li key={invite.id} className="space-y-1">
                    <p className="text-[11px] leading-snug">{invite.email}</p>
                    <p className="text-[10px] text-[var(--muted)]">
                      {invite.hasAccount
                        ? tx("Has a LUXSIM account / 已有 LUXSIM 帳戶")
                        : tx("No account yet. They can register, then open this invite. / 尚未有帳戶。對方可先註冊，再開啟此邀請。")}
                      {" · "}
                      {tx("Expires / 到期")} {new Date(invite.expiresAt).toLocaleString()}
                    </p>
                    <input
                      type="text"
                      readOnly
                      value={invite.url}
                      aria-label={tx("Invite link / 邀請連結")}
                      onFocus={(e) => e.currentTarget.select()}
                    />
                    <button
                      type="button"
                      className="btn btn-secondary w-full"
                      onClick={() => void onCopy(invite.url, invite.id)}
                    >
                      {copiedId === invite.id ? tx("Copied / 已複製") : tx("Copy invite link / 複製邀請連結")}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary w-full"
                      disabled={busy}
                      onClick={() => void onRevokeInvite(invite.id)}
                    >
                      {tx("Withdraw invite / 撤回邀請")}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
      {notice && <p className="text-[10px] text-[var(--muted)]">{tx(notice)}</p>}
      {error && <p className="text-[10px] text-red-400">{tx(error)}</p>}
    </div>
  );
}
