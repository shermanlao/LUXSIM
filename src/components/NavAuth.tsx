"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { signOut, useSession } from "next-auth/react";
import { AUTOSAVE_INTERVALS } from "@/lib/account-settings";
import { useAccountSettings } from "@/components/AccountSettingsProvider";
import { officialClearProjectOpenCache } from "@/lib/official-project-open-cache";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useLocalizedText } from "@/components/AppLangProvider";

async function officialSignOut() {
  await officialClearProjectOpenCache();
  await signOut({ callbackUrl: "/" });
}

function intervalLabel(ms: number): string {
  if (ms === 0) return "Off / 關閉";
  if (ms === 60_000) return "1 minute / 1 分鐘";
  if (ms === 300_000) return "5 minutes / 5 分鐘";
  return "15 minutes / 15 分鐘";
}

export function NavAuth() {
  const { data: session, status } = useSession();
  const account = useAccountSettings();
  const { tx } = useLocalizedText();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (status === "loading") {
    return <span className="text-sm text-[var(--muted)]">…</span>;
  }

  if (!session) {
    return (
      <>
        <Link href="/login" className="hover:text-[var(--accent-2)]">
          {tx("Sign in / 登入")}
        </Link>
        <Link href="/register" className="btn btn-accent !py-1.5 !px-3 !text-xs">
          {tx("Get started / 開始使用")}
        </Link>
      </>
    );
  }

  const email = session.user.email ?? tx("Account / 帳戶");
  const autosaveMs = account.autosaveMs;
  const shareLinksEnabled = account.shareLinksEnabled;
  const minutes = autosaveMs / 60_000;

  return (
    <>
      <Link href="/projects" className="hover:text-[var(--accent-2)]">
        {tx("Projects / 專案")}
      </Link>
      <Link href="/library" className="hover:text-[var(--accent-2)]">
        {tx("Library / 燈具庫")}
      </Link>
      {session.user.isWorkspaceOwner && (
        <Link href="/workspace/members" className="hover:text-[var(--accent-2)]">
          {tx("Members / 成員")}
        </Link>
      )}
      {session.user.isSiteAdmin && (
        <Link href="/admin/users" className="hover:text-[var(--accent-2)]">
          {tx("Admin / 管理")}
        </Link>
      )}
      <Link href="/docs/guide" className="hover:text-[var(--accent-2)]">
        {tx("User guide / 使用手冊")}
      </Link>
      <div className="relative" ref={rootRef}>
        <button
          type="button"
          className="nav-account-btn hidden sm:inline-flex"
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => setOpen((v) => !v)}
        >
          {email}
        </button>
        <button
          type="button"
          className="nav-account-btn sm:hidden"
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => setOpen((v) => !v)}
        >
          {tx("Account / 帳戶")}
        </button>
        {open && (
          <div className="account-popover" role="dialog" aria-label={tx("Account settings / 帳戶設定")}>
            <p className="account-popover__title">{tx("Account settings / 帳戶設定")}</p>
            <p className="account-popover__email">{email}</p>
            <LanguageSwitcher id="account-language" />
            <label className="account-popover__label" htmlFor="save-reminder-interval">
              {tx("Save reminder / 儲存提醒")}
            </label>
            <select
              id="save-reminder-interval"
              className="account-popover__select"
              value={autosaveMs}
              onChange={(e) => {
                void account.saveAutosaveMs(Number(e.target.value));
              }}
            >
              {AUTOSAVE_INTERVALS.map((opt) => (
                <option key={opt.ms} value={opt.ms}>
                  {tx(intervalLabel(opt.ms))}
                </option>
              ))}
            </select>
            <p className="account-popover__hint">
              {autosaveMs === 0
                ? tx("No reminder. You can still click Save in the editor. / 不會提醒。仍可在編輯器按儲存。")
                : tx(
                    `Reminds you to save every ${minutes} min when there are unsaved changes. / 有未儲存變更時，每 ${minutes} 分鐘提醒你儲存。`
                  )}
            </p>
            <label className="account-popover__label account-popover__check" htmlFor="share-links-enabled">
              <input
                id="share-links-enabled"
                type="checkbox"
                checked={shareLinksEnabled}
                onChange={(e) => {
                  void account.saveShareLinksEnabled(e.target.checked);
                }}
              />
              {tx("View-only project links / 只讀專案連結")}
            </label>
            <p className="account-popover__hint">
              {tx(
                "When on, each project can have a link and QR code that lets visitors browse but not edit. You can still turn a single project off in Documentation. / 開啟後，每個專案可產生讓訪客瀏覽但不能編輯的連結與 QR 碼。仍可在文件模式單獨關閉某個專案的分享。"
              )}
            </p>
            <button
              type="button"
              className="btn nav-signout w-full !py-1.5 !px-3 !text-xs"
              onClick={() => void officialSignOut()}
            >
              {tx("Sign out / 登出")}
            </button>
          </div>
        )}
      </div>
      <button
        type="button"
        className="btn nav-signout !py-1.5 !px-3 !text-xs"
        onClick={() => void officialSignOut()}
      >
        {tx("Sign out / 登出")}
      </button>
    </>
  );
}
