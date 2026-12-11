/** Official login / password-reset English copy paired with Traditional Chinese for display. */

function hasCjk(text: string): boolean {
  return /[\u3400-\u9fff]/.test(text);
}

function isCompleteBilingualPair(text: string): boolean {
  const split = text.lastIndexOf(" / ");
  if (split <= 0) return false;
  const en = text.slice(0, split);
  const zh = text.slice(split + 3);
  return Boolean(en && zh && hasCjk(en) !== hasCjk(zh));
}

const OFFICIAL_LOGIN_STATUS_ZH: Record<string, string> = {
  "Invalid or expired code.": "驗證碼無效或已過期。",
  "Could not send a reset code just now. Please try again later.": "暫時無法傳送驗證碼，請稍後再試。",
  "Please wait before requesting another code.": "請稍候再索取驗證碼。",
  "If that email is registered, a reset code has been sent. Enter the code on the login or reset screen. It expires in 10 minutes.":
    "若該電郵已登記，驗證碼已送出。請在登入或重設畫面輸入，有效期為 10 分鐘。",
  "Your password has been changed. Sign in with your new password.": "密碼已更改。請用新密碼登入。",
  "Invalid input": "輸入無效",
  "Email already registered": "此電子郵件已註冊",
  "Registration failed": "註冊失敗",
};

export function pairOfficialLoginStatus(status: string): string {
  if (!status) return status;
  if (isCompleteBilingualPair(status)) return status;
  const zh = OFFICIAL_LOGIN_STATUS_ZH[status];
  if (zh) return `${status} / ${zh}`;
  return status;
}
