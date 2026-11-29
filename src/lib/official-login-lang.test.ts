import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  GENERIC_REQUEST_MESSAGE,
  INVALID_CODE_MESSAGE,
  RATE_LIMIT_MESSAGE,
  SMTP_UNAVAILABLE_MESSAGE,
} from "@/lib/password-reset";
import { pairOfficialLoginStatus } from "./official-login-lang";

function read(rel: string): string {
  return readFileSync(path.join(process.cwd(), rel), "utf8");
}

describe("official login language", () => {
  it("pairs known official login and reset status and leaves unknown wording unchanged", () => {
    expect(INVALID_CODE_MESSAGE).toBe("Invalid or expired code.");
    expect(pairOfficialLoginStatus(INVALID_CODE_MESSAGE)).toBe(
      "Invalid or expired code. / 驗證碼無效或已過期。"
    );
    expect(pairOfficialLoginStatus(SMTP_UNAVAILABLE_MESSAGE)).toBe(
      "Could not send a reset code just now. Please try again later. / 暫時無法傳送驗證碼，請稍後再試。"
    );
    expect(pairOfficialLoginStatus(RATE_LIMIT_MESSAGE)).toBe(
      "Please wait before requesting another code. / 請稍候再索取驗證碼。"
    );
    expect(pairOfficialLoginStatus(GENERIC_REQUEST_MESSAGE)).toBe(
      "If that email is registered, a reset code has been sent. Enter the code on the login or reset screen. It expires in 10 minutes. / 若該電郵已登記，驗證碼已送出。請在登入或重設畫面輸入，有效期為 10 分鐘。"
    );
    expect(
      pairOfficialLoginStatus("Your password has been changed. Sign in with your new password.")
    ).toBe("Your password has been changed. Sign in with your new password. / 密碼已更改。請用新密碼登入。");
    expect(
      pairOfficialLoginStatus("Invalid or expired code. / 驗證碼無效或已過期。")
    ).toBe("Invalid or expired code. / 驗證碼無效或已過期。");
    expect(pairOfficialLoginStatus("Email already registered")).toBe(
      "Email already registered / 此電子郵件已註冊"
    );
    expect(pairOfficialLoginStatus("Registration failed")).toBe("Registration failed / 註冊失敗");
    expect(pairOfficialLoginStatus("Some unexpected backend failure xyz")).toBe(
      "Some unexpected backend failure xyz"
    );
  });

  it("pairs official login status at display without rewriting package constants", () => {
    const login = read("src/app/login/page.tsx");
    const reset = read("src/lib/password-reset.ts");
    expect(reset).toContain('export const INVALID_CODE_MESSAGE = "Invalid or expired code.";');
    expect(login).toContain("tx(pairOfficialLoginStatus(error))");
    expect(login).toContain('data.error || "Invalid or expired code."');
    const register = read("src/app/register/page.tsx");
    expect(register).toContain("tx(pairOfficialLoginStatus(error))");
    expect(register).toContain('data.error || "Registration failed / 註冊失敗"');
    expect(login).not.toMatch(/DIALux/i);
    expect(register).not.toMatch(/DIALux/i);
  });
});
