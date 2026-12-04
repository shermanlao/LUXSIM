"use client";

import { useLocalizedText } from "@/components/AppLangProvider";
import { pairOfficialLoginStatus } from "@/lib/official-login-lang";

import { loginHrefWithReturn, safeAppReturnPath } from "@/lib/safe-app-return-path";

import Link from "next/link";
import { signIn } from "next-auth/react";
import { FormEvent, useEffect, useState } from "react";

function returnPathFromWindow(): string | null {
  if (typeof window === "undefined") return null;
  return safeAppReturnPath(new URLSearchParams(window.location.search).get("next"));
}

export default function RegisterPage() {
  const { tx } = useLocalizedText();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [registrationOpen, setRegistrationOpen] = useState<boolean | null>(null);
  const [returnPath, setReturnPath] = useState<string | null>(null);

  useEffect(() => {
    setReturnPath(returnPathFromWindow());
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const res = await fetch("/api/auth/register");
      const data = (await res.json().catch(() => ({}))) as { open?: boolean };
      if (!cancelled) setRegistrationOpen(data.open !== false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    const payload = {
      email: String(form.get("email")),
      password: String(form.get("password")),
      name: String(form.get("name") || ""),
      orgName: String(form.get("orgName") || ""),
    };
    const res = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setLoading(false);
      if (res.status === 403) setRegistrationOpen(false);
      setError(data.error || "Registration failed / 註冊失敗");
      return;
    }
    const sign = await signIn("credentials", {
      email: payload.email,
      password: payload.password,
      redirect: false,
    });
    setLoading(false);
    if (sign?.error) {
      setError("Account created — please sign in / 帳戶已建立 — 請登入");
      window.location.href = loginHrefWithReturn(returnPath);
      return;
    }
    window.location.href = returnPathFromWindow() ?? "/projects";
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="display text-4xl mb-2">{tx("Create workspace / 建立工作區")}</h1>
      <p className="text-[var(--muted)] mb-8">{tx("Start importing IES/LDT and designing rooms / 開始匯入 IES/LDT 並設計房間")}</p>
      {registrationOpen === false ? (
        <div className="panel p-6 space-y-4">
          <p>{tx("Public registration is closed. Ask a site administrator to create your account. / 公開註冊已關閉。請網站管理員為你開戶。")}</p>
          <p className="text-sm text-[var(--muted)]">
            {tx("Already registered? / 已經註冊？")}{" "}
            <Link href={loginHrefWithReturn(returnPath)} className="text-[var(--accent-2)] underline">
              {tx("Sign in / 登入")}
            </Link>
          </p>
        </div>
      ) : (
        <>
          <form onSubmit={onSubmit} className="panel p-6 space-y-4">
            <div>
              <label className="label" htmlFor="name">
                {tx("Your name / 姓名")}
              </label>
              <input className="input" id="name" name="name" />
            </div>
            <div>
              <label className="label" htmlFor="orgName">
                {tx("Organization / 機構")}
              </label>
              <input className="input" id="orgName" name="orgName" placeholder={tx("My studio / 我的工作室")} />
            </div>
            <div>
              <label className="label" htmlFor="email">
                {tx("Email / 電郵")}
              </label>
              <input className="input" id="email" name="email" type="email" required />
            </div>
            <div>
              <label className="label" htmlFor="password">
                {tx("Password / 密碼")}
              </label>
              <input
                className="input"
                id="password"
                name="password"
                type="password"
                minLength={6}
                required
              />
            </div>
            {error && <p className="text-sm text-red-700">{tx(pairOfficialLoginStatus(error))}</p>}
            <button className="btn btn-accent w-full" disabled={loading || registrationOpen === null}>
              {loading ? tx("Creating… / 正在建立…") : tx("Create account / 建立帳戶")}
            </button>
          </form>
          <p className="mt-4 text-sm text-[var(--muted)]">
            {tx("Already registered? / 已經註冊？")}{" "}
            <Link href={loginHrefWithReturn(returnPath)} className="text-[var(--accent-2)] underline">
              {tx("Sign in / 登入")}
            </Link>
          </p>
        </>
      )}
    </div>
  );
}
