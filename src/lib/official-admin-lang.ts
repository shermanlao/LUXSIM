/** Official admin-page English copy paired with Traditional Chinese for display. */
import type { AppLang } from "./app-lang";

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

const OFFICIAL_ADMIN_STATUS_ZH: Record<string, string> = {
  "Failed to load settings": "無法載入設定",
  "Failed to save settings": "無法儲存設定",
  "Failed to save tip": "無法儲存提示",
  "Site settings saved.": "已儲存網站設定。",
  "Failed to load traffic": "無法載入流量",
  "Failed to load users": "無法載入使用者",
  "Failed to create user": "無法建立使用者",
  "Failed to reset password": "無法重設密碼",
  "Failed to update site admin": "無法更新網站管理員",
  "Failed to update status": "無法更新狀態",
  "Failed to place user": "無法放入使用者",
  "Failed to change role": "無法變更角色",
  "Failed to load workspaces": "無法載入工作區",
  "Failed to add member": "無法加入成員",
  "Failed to remove member": "無法移除成員",
  "Failed to delete workspace": "無法刪除工作區",
  "Workspace was not deleted — the name did not match.": "工作區未刪除 — 名稱不符。",
  "Tip not found": "找不到此提示",
  "Invalid public registration value": "公開註冊設定無效",
  "Invalid save reminder interval": "儲存提醒間隔無效",
  "Invalid report website. Use an http(s) URL or a host[:port].": "照明報告網站無效。請使用 http(s) 網址或主機[:連接埠]。",
  "Invalid room-analysis AI enabled value": "房間辨認 AI 啟用值無效",
  "Invalid room-analysis AI provider": "房間辨認 AI 供應商無效",
  "Invalid room-analysis AI model": "房間辨認 AI 模型無效",
  "Invalid room-analysis AI key": "房間辨認 AI 金鑰無效",
  "The server must have AUTH_SECRET set before an API key can be saved.": "必須先設定伺服器的 AUTH_SECRET，才能儲存 API 金鑰。",
  "Invalid input": "輸入無效",
  "Email already registered": "此電子郵件已註冊",
  "Workspace not found": "找不到工作區",
  "Not found": "找不到",
  "Invalid role": "角色無效",
  "No account with that email": "沒有使用該電子郵件的帳戶",
  "User is already a member of this workspace": "此使用者已是此工作區的成員",
  "Failed to load members": "無法載入成員",
  "Failed to rename workspace": "無法重新命名工作區",
  "Forbidden": "沒有權限",
  "Workspace name is required": "必須填寫工作區名稱",
  "Workspace name cannot be empty": "工作區名稱不能空白",
};

export function pairOfficialAdminStatus(status: string): string {
  if (!status) return status;
  if (isCompleteBilingualPair(status)) return status;
  const savedTip = status.match(/^Saved tip [“"](.+)[”"]\.$/);
  if (savedTip) return `Saved tip “${savedTip[1]}”. / 已儲存提示「${savedTip[1]}」。`;
  const tooLong = status.match(/^Workspace name cannot be longer than (\d+) characters$/);
  if (tooLong) {
    return `Workspace name cannot be longer than ${tooLong[1]} characters / 工作區名稱不可超過 ${tooLong[1]} 個字元`;
  }
  const zh = OFFICIAL_ADMIN_STATUS_ZH[status];
  if (zh) return `${status} / ${zh}`;
  return status;
}

export function officialAutosaveIntervalPair(ms: number): string {
  if (ms === 0) return "Off / 關閉";
  if (ms === 60_000) return "1 minute / 1 分鐘";
  if (ms === 300_000) return "5 minutes / 5 分鐘";
  if (ms === 900_000) return "15 minutes / 15 分鐘";
  return String(ms);
}

export function officialAdminRolePair(role: string): string {
  if (role === "owner") return "Owner / 擁有人";
  if (role === "member") return "Member / 成員";
  return role;
}

export function officialAdminYesNoPair(value: boolean): string {
  return value ? "Yes / 是" : "No / 否";
}

export function officialAdminStatusPair(disabled: boolean): string {
  return disabled ? "Disabled / 已停用" : "Active / 使用中";
}

export function officialAdminDateTime(value: string | null | undefined, lang: AppLang): string {
  if (!value) return "—";
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return "—";
  return new Date(ms).toLocaleString(lang === "zh" ? "zh-Hant-HK" : "en-HK");
}

export function officialAdminDayLabel(dateKey: string, lang: AppLang): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Intl.DateTimeFormat(lang === "zh" ? "zh-Hant-HK" : "en-HK", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(year!, month! - 1, day));
}

export function officialWorkspaceSummary(
  lang: AppLang,
  members: number,
  projects: number,
  luminaires: number
): string {
  if (lang === "zh") return `${members} 位成員 · ${projects} 個專案 · ${luminaires} 盞燈具`;
  const memberWord = members === 1 ? "member" : "members";
  const projectWord = projects === 1 ? "project" : "projects";
  const luminaireWord = luminaires === 1 ? "luminaire" : "luminaires";
  return `${members} ${memberWord} · ${projects} ${projectWord} · ${luminaires} ${luminaireWord}`;
}

export function officialAdminSortAria(lang: AppLang, label: string, active: boolean, dir?: "asc" | "desc"): string {
  if (!active || !dir) {
    return lang === "zh" ? `依${label}排序` : `Sort by ${label}`;
  }
  if (lang === "zh") return `依${label}排序，目前為${dir === "asc" ? "升序" : "降序"}`;
  return `Sort by ${label}, currently ${dir === "asc" ? "ascending" : "descending"}`;
}
