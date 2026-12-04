"use client";

import { useLocalizedText } from "@/components/AppLangProvider";
import { pairOfficialLoginStatus } from "@/lib/official-login-lang";

import { registerHrefWithReturn, safeAppReturnPath } from "@/lib/safe-app-return-path";

import Link from "next/link";
import { signIn } from "next-auth/react";
import { FormEvent, useEffect, useState } from "react";

function returnPathFromWindow(): string | null {
  if (typeof window === "undefined") return null;
  return safeAppReturnPath(new URLSearchParams(window.location.search).get("next"));
}

type Mode = "signin" | "forgot-request" | "forgot-verify" | "forgot-done";

export default function LoginPage() {
  const { tx } = useLocalizedText();
  const [mode, setMode] = useState<Mode>("signin");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [returnPath, setReturnPath] = useState<string | null>(null);

  useEffect(() => {
    setReturnPath(returnPathFromWindow());
  }, []);

  function go(next: Mode) {
    setError(null);
    setNotice(null);
    setMode(next);
  }

  async function onSignIn(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    const res = await signIn("credentials", {
      email: String(form.get("email")),
      password: String(form.get("password")),
      redirect: false,
    });
    setLoading(false);
    if (res?.error) {
      setError("Invalid email or password / 電郵或密碼不正確");
      return;
    }
    window.location.href = returnPathFromWindow() ?? "/projects";
  }

  async function onRequestCode(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email")).trim();
    const res = await fetch("/api/auth/password-reset/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const data = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
    setLoading(false);
    if (!res.ok) {
      setError(data.error || "Could not send a reset code just now. Please try again later. / 暫時無法傳送驗證碼，請稍後再試。");
      return;
    }
    setResetEmail(email);
    setNotice(
      data.message ||
        "If that email is registered, a reset code has been sent. Enter the code on this screen. It expires in 10 minutes. / 若該電郵已登記，驗證碼已送出。請在此畫面輸入，有效期為 10 分鐘。"
    );
    setMode("forgot-verify");
  }

  async function onVerify(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email")).trim();
    const otp = String(form.get("otp")).trim();
    const password = String(form.get("password"));
    const confirm = String(form.get("confirmPassword"));
    if (password !== confirm) {
      setLoading(false);
      setError("Passwords do not match / 密碼不一致");
      return;
    }
    const res = await fetch("/api/auth/password-reset/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, otp, password }),
    });
    const data = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
    setLoading(false);
    if (!res.ok) {
      setError(data.error || "Invalid or expired code.");
      return;
    }
    setNotice(data.message || "Your password has been changed. Sign in with your new password. / 密碼已更改。請用新密碼登入。");
    setMode("forgot-done");
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      {mode === "signin" && (
        <>
          <h1 className="display text-4xl mb-2">{tx("Sign in / 登入")}</h1>
          <p className="text-[var(--muted)] mb-8">{tx("Access your LUXSIM workspace / 進入你的 LUXSIM 工作區")}</p>
          <form onSubmit={onSignIn} className="panel p-6 space-y-4">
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
            <button className="btn w-full" disabled={loading}>
              {loading ? tx("Signing in… / 正在登入…") : tx("Sign in / 登入")}
            </button>
            <p className="text-sm text-[var(--muted)]">
              <button
                type="button"
                className="text-[var(--accent-2)] underline"
                onClick={() => go("forgot-request")}
              >
                {tx("Forgot password? / 忘記密碼？")}
              </button>
            </p>
          </form>
          <p className="mt-4 text-sm text-[var(--muted)]">
            {tx("No account? / 還沒有帳戶？")}{" "}
            <Link href={registerHrefWithReturn(returnPath)} className="text-[var(--accent-2)] underline">
              {tx("Register / 註冊")}
            </Link>
          </p>
        </>
      )}

      {mode === "forgot-request" && (
        <>
          <h1 className="display text-4xl mb-2">{tx("Reset password / 重設密碼")}</h1>
          <p className="text-[var(--muted)] mb-8">
            {tx("Enter your registered email. If it has an account, we will send a 6-digit code there — not a link. / 輸入已登記的電郵。若已有帳戶，我們會寄出 6 位驗證碼（不是連結）。")}
          </p>
          <form onSubmit={onRequestCode} className="panel p-6 space-y-4">
            <div>
              <label className="label" htmlFor="reset-email">
                {tx("Email / 電郵")}
              </label>
              <input
                className="input"
                id="reset-email"
                name="email"
                type="email"
                defaultValue={resetEmail}
                required
              />
            </div>
            {error && <p className="text-sm text-red-700">{tx(pairOfficialLoginStatus(error))}</p>}
            <button className="btn w-full" disabled={loading}>
              {loading ? tx("Sending… / 正在傳送…") : tx("Send code / 傳送驗證碼")}
            </button>
          </form>
          <p className="mt-4 text-sm text-[var(--muted)]">
            <button type="button" className="text-[var(--accent-2)] underline" onClick={() => go("signin")}>
              {tx("Back to sign in / 返回登入")}
            </button>
          </p>
        </>
      )}

      {mode === "forgot-verify" && (
        <>
          <h1 className="display text-4xl mb-2">{tx("Enter your code / 輸入驗證碼")}</h1>
          <p className="text-[var(--muted)] mb-8">
            {tx(
              pairOfficialLoginStatus(
                notice ||
                  "If that email is registered, a reset code has been sent. Enter the code below. It expires in 10 minutes. / 若該電郵已登記，驗證碼已送出。請在下方輸入，有效期為 10 分鐘。"
              )
            )}
          </p>
          <form onSubmit={onVerify} className="panel p-6 space-y-4">
            <div>
              <label className="label" htmlFor="verify-email">
                {tx("Email / 電郵")}
              </label>
              <input
                className="input"
                id="verify-email"
                name="email"
                type="email"
                value={resetEmail}
                onChange={(ev) => setResetEmail(ev.target.value)}
                required
              />
            </div>
            <div>
              <label className="label" htmlFor="otp">
                {tx("6-digit code / 6 位驗證碼")}
              </label>
              <input
                className="input"
                id="otp"
                name="otp"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                required
              />
            </div>
            <div>
              <label className="label" htmlFor="new-password">
                {tx("New password / 新密碼")}
              </label>
              <input
                className="input"
                id="new-password"
                name="password"
                type="password"
                minLength={6}
                autoComplete="new-password"
                required
              />
            </div>
            <div>
              <label className="label" htmlFor="confirm-password">
                {tx("Confirm password / 確認密碼")}
              </label>
              <input
                className="input"
                id="confirm-password"
                name="confirmPassword"
                type="password"
                minLength={6}
                autoComplete="new-password"
                required
              />
            </div>
            {error && <p className="text-sm text-red-700">{tx(pairOfficialLoginStatus(error))}</p>}
            <button className="btn w-full" disabled={loading}>
              {loading ? tx("Resetting… / 正在重設…") : tx("Reset password / 重設密碼")}
            </button>
          </form>
          <p className="mt-4 text-sm text-[var(--muted)] space-x-3">
            <button
              type="button"
              className="text-[var(--accent-2)] underline"
              onClick={() => go("forgot-request")}
            >
              {tx("Request a new code / 重新索取驗證碼")}
            </button>
            <button type="button" className="text-[var(--accent-2)] underline" onClick={() => go("signin")}>
              {tx("Back to sign in / 返回登入")}
            </button>
          </p>
        </>
      )}

      {mode === "forgot-done" && (
        <>
          <h1 className="display text-4xl mb-2">{tx("Password changed / 密碼已更改")}</h1>
          <p className="text-[var(--muted)] mb-8">
            {tx(pairOfficialLoginStatus(notice || "Your password has been changed. Sign in with your new password. / 密碼已更改。請用新密碼登入。"))}
          </p>
          <div className="panel p-6 space-y-4">
            <button className="btn w-full" type="button" onClick={() => go("signin")}>
              {tx("Sign in / 登入")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
