import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  officialAdminRolePair,
  officialAdminSortAria,
  officialAdminStatusPair,
  officialAutosaveIntervalPair,
  officialWorkspaceSummary,
  pairOfficialAdminStatus,
} from "./official-admin-lang";

function read(rel: string): string {
  return readFileSync(path.join(process.cwd(), rel), "utf8");
}

describe("official admin language", () => {
  it("pairs known official admin status and leaves unknown wording unchanged", () => {
    expect(pairOfficialAdminStatus("Failed to load users")).toBe("Failed to load users / 無法載入使用者");
    expect(pairOfficialAdminStatus("Site settings saved.")).toBe("Site settings saved. / 已儲存網站設定。");
    expect(pairOfficialAdminStatus('Saved tip “draw-room”.')).toBe('Saved tip “draw-room”. / 已儲存提示「draw-room」。');
    expect(pairOfficialAdminStatus("Email already registered")).toBe("Email already registered / 此電子郵件已註冊");
    expect(pairOfficialAdminStatus("Failed to load users / 無法載入使用者")).toBe(
      "Failed to load users / 無法載入使用者"
    );
    expect(pairOfficialAdminStatus("Some unexpected backend failure xyz")).toBe(
      "Some unexpected backend failure xyz"
    );
    expect(pairOfficialAdminStatus("Failed to load members")).toBe("Failed to load members / 無法載入成員");
    expect(pairOfficialAdminStatus("Failed to rename workspace")).toBe(
      "Failed to rename workspace / 無法重新命名工作區"
    );
    expect(pairOfficialAdminStatus("Workspace name is required")).toBe(
      "Workspace name is required / 必須填寫工作區名稱"
    );
    expect(pairOfficialAdminStatus("Workspace name cannot be empty")).toBe(
      "Workspace name cannot be empty / 工作區名稱不能空白"
    );
    expect(pairOfficialAdminStatus("Workspace name cannot be longer than 100 characters")).toBe(
      "Workspace name cannot be longer than 100 characters / 工作區名稱不可超過 100 個字元"
    );
    expect(pairOfficialAdminStatus("Forbidden")).toBe("Forbidden / 沒有權限");
    expect(officialAdminRolePair("owner")).toBe("Owner / 擁有人");
    expect(officialAdminStatusPair(true)).toBe("Disabled / 已停用");
    expect(officialAutosaveIntervalPair(0)).toBe("Off / 關閉");
    expect(officialWorkspaceSummary("en", 1, 2, 3)).toBe("1 member · 2 projects · 3 luminaires");
    expect(officialWorkspaceSummary("zh", 1, 2, 3)).toBe("1 位成員 · 2 個專案 · 3 盞燈具");
    expect(officialAdminSortAria("en", "Name", false)).toBe("Sort by Name");
    expect(officialAdminSortAria("zh", "名稱", true, "asc")).toBe("依名稱排序，目前為升序");
  });

  it("switches official admin chrome with the app language helper", () => {
    const nav = read("src/components/admin/AdminNav.tsx");
    const settings = read("src/components/admin/SettingsAdminClient.tsx");
    const traffic = read("src/components/admin/TrafficAdminClient.tsx");
    const users = read("src/components/admin/UsersAdminClient.tsx");
    const workspaces = read("src/components/admin/WorkspacesAdminClient.tsx");
    const secret = read("src/components/admin/OneTimeSecretDialog.tsx");
    const sortBtn = read("src/components/admin/AdminSortButton.tsx");
    const guide = read("docs/USER_GUIDE.md");

    expect(nav).toContain('tx("Admin / 管理")');
    expect(nav).toContain("Site settings / 網站設定");
    expect(settings).toContain('tx("Site settings / 網站設定")');
    expect(settings).toContain("tx(pairOfficialAdminStatus(error))");
    expect(settings).toContain("officialAutosaveIntervalPair");
    expect(traffic).toContain('tx("Traffic / 流量")');
    expect(traffic).toContain('tx("Visitors / 訪客")');
    expect(users).toContain('tx("Users / 使用者")');
    expect(users).toContain('tx("Create user / 建立使用者")');
    expect(workspaces).toContain('tx("Workspaces / 工作區")');
    expect(workspaces).toContain('tx("No workspaces yet. / 尚未有工作區。")');
    expect(secret).toContain("此內容只顯示一次");
    expect(sortBtn).toContain("officialAdminSortAria");
    expect(guide).toMatch(/網站管理員頁面（使用者、工作區、流量與網站設定）/);
    expect(guide).toMatch(/site-admin pages \(Users, Workspaces, Traffic, and Site settings\)/);
  });
});
