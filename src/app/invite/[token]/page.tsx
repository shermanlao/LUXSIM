"use client";

import { useLocalizedText } from "@/components/AppLangProvider";
import { loginHrefWithReturn, registerHrefWithReturn } from "@/lib/safe-app-return-path";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

type InviteView = {
  projectName: string;
  projectId: string | null;
  invitedEmail: string;
  invitedByName: string | null;
  status: string;
  expiresAt: string;
  expired: boolean;
  signedIn: boolean;
  signedInEmail: string | null;
  emailMatches: boolean;
  alreadyEditor: boolean;
  decision: string;
};

export default function ProjectInvitePage() {
  const { tx } = useLocalizedText();
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const token = typeof params.token === "string" ? params.token : "";
  const [view, setView] = useState<InviteView | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const invitePath = token ? `/invite/${token}` : null;

  const refresh = useCallback(async () => {
    if (!token) {
      setMissing(true);
      return;
    }
    const res = await fetch(`/api/invites/${encodeURIComponent(token)}`);
    if (res.status === 404) {
      setMissing(true);
      setView(null);
      return;
    }
    if (!res.ok) {
      setError("Could not load this invite. / 無法載入此邀請。");
      return;
    }
    setMissing(false);
    setError(null);
    setView((await res.json()) as InviteView);
  }, [token]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function onAccept() {
    if (!token) return;
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/invites/${encodeURIComponent(token)}/accept`, { method: "POST" });
    const data = (await res.json().catch(() => ({}))) as { error?: string; projectId?: string };
    setBusy(false);
    if (!res.ok) {
      setError(data.error || "Could not accept this invite. / 無法接受此邀請。");
      await refresh();
      return;
    }
    if (data.projectId) {
      router.push(`/projects/${data.projectId}`);
    }
  }

  const unavailable =
    missing ||
    (view && (view.decision === "missing" || view.decision === "revoked" || view.expired || view.decision === "expired"));

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="display text-4xl mb-2">{tx("Project invite / 專案邀請")}</h1>
      {unavailable ? (
        <div className="panel p-6 space-y-3">
          <p className="display text-2xl">{tx("This invite is not available / 此邀請無法使用")}</p>
          <p className="text-sm text-[var(--muted)]">
            {tx(
              "This edit invite is missing, has been withdrawn, or has expired. A view-only or embed link is not an edit invite. / 此編輯邀請不存在、已撤回，或已過期。唯讀連結或嵌入連結不是編輯邀請。"
            )}
          </p>
          <Link href="/projects" className="btn w-full">
            {tx("Go to projects / 前往專案")}
          </Link>
        </div>
      ) : !view ? (
        <p className="text-[var(--muted)]">{tx("Loading… / 正在載入…")}</p>
      ) : (
        <div className="panel p-6 space-y-4">
          <div>
            <p className="text-sm text-[var(--muted)]">{tx("Project / 專案")}</p>
            <p className="display text-2xl">{view.projectName}</p>
          </div>
          <p className="text-sm">
            {tx("Invited email / 獲邀請電郵")}：{view.invitedEmail}
          </p>
          <p className="text-xs text-[var(--muted)]">
            {tx("Expires / 到期")} {new Date(view.expiresAt).toLocaleString()}
          </p>
          <p className="text-xs text-[var(--muted)]">
            {tx(
              "After you accept, you can open this project for editing. This does not add you to the whole workspace. A view-only or embed link cannot be used as an edit invite. / 接受後即可開啟並編輯此專案。這不會把你加入整個工作區。唯讀連結或嵌入連結不能當作編輯邀請。"
            )}
          </p>
          {view.alreadyEditor && view.projectId ? (
            <Link href={`/projects/${view.projectId}`} className="btn w-full">
              {tx("Open project / 開啟專案")}
            </Link>
          ) : !view.signedIn ? (
            <>
              <Link href={loginHrefWithReturn(invitePath)} className="btn w-full">
                {tx("Sign in to accept / 登入後接受")}
              </Link>
              <p className="text-sm text-[var(--muted)]">
                {tx("No account yet? / 還沒有帳戶？")}{" "}
                <Link href={registerHrefWithReturn(invitePath)} className="text-[var(--accent-2)] underline">
                  {tx("Register / 註冊")}
                </Link>
              </p>
            </>
          ) : !view.emailMatches ? (
            <p className="text-sm text-red-700">
              {tx(
                `You are signed in as ${view.signedInEmail ?? ""}. Sign in with ${view.invitedEmail} to accept this invite. / 你目前登入的是 ${view.signedInEmail ?? ""}。請改用 ${view.invitedEmail} 登入後接受邀請。`
              )}
            </p>
          ) : (
            <button type="button" className="btn w-full" disabled={busy} onClick={() => void onAccept()}>
              {busy ? tx("Accepting… / 正在接受…") : tx("Accept invite / 接受邀請")}
            </button>
          )}
          {error && <p className="text-sm text-red-700">{tx(error)}</p>}
        </div>
      )}
    </div>
  );
}
