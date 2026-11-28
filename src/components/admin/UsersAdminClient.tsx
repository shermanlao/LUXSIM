"use client";

import { useCallback, useEffect, useState } from "react";
import { OneTimeSecretDialog } from "@/components/admin/OneTimeSecretDialog";
import { useLocalizedText } from "@/components/AppLangProvider";
import {
  officialAdminDateTime,
  officialAdminRolePair,
  officialAdminStatusPair,
  officialAdminYesNoPair,
  pairOfficialAdminStatus,
} from "@/lib/official-admin-lang";

type Workspace = { orgId: string; name: string; role: string };
type UserRow = {
  id: string;
  email: string;
  name: string | null;
  isSiteAdmin: boolean;
  disabled: boolean;
  createdAt: string;
  workspaces: Workspace[];
};
type OrgOption = { id: string; name: string };

async function readError(res: Response, fallback: string) {
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  return data.error || fallback;
}

export function UsersAdminClient() {
  const { lang, tx } = useLocalizedText();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [orgs, setOrgs] = useState<OrgOption[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [secret, setSecret] = useState<{ title: string; message: string; value: string } | null>(null);

  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [orgChoice, setOrgChoice] = useState("");
  const [newOrgName, setNewOrgName] = useState("");
  const [role, setRole] = useState<"owner" | "member">("member");
  const [makeAdmin, setMakeAdmin] = useState(false);
  const [creating, setCreating] = useState(false);

  const refresh = useCallback(async () => {
    setError(null);
    const [usersRes, orgsRes] = await Promise.all([
      fetch("/api/admin/users"),
      fetch("/api/admin/workspaces"),
    ]);
    if (!usersRes.ok) {
      setError(await readError(usersRes, "Failed to load users"));
      setLoading(false);
      return;
    }
    setUsers((await usersRes.json()) as UserRow[]);
    if (orgsRes.ok) {
      const raw = (await orgsRes.json()) as OrgOption[];
      setOrgs(raw.map((o) => ({ id: o.id, name: o.name })));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function createUser(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setError(null);
    const body: Record<string, unknown> = {
      email,
      name: name || undefined,
      isSiteAdmin: makeAdmin,
    };
    if (orgChoice) {
      body.orgId = orgChoice;
      body.role = role;
    } else if (newOrgName.trim()) {
      body.orgName = newOrgName.trim();
    }
    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setCreating(false);
    if (!res.ok) {
      setError(await readError(res, "Failed to create user"));
      return;
    }
    const created = (await res.json()) as UserRow & { temporaryPassword?: string };
    setEmail("");
    setName("");
    setNewOrgName("");
    setMakeAdmin(false);
    await refresh();
    if (created.temporaryPassword) {
      setSecret({
        title: tx("User created / 已建立使用者"),
        message: tx(`Temporary password for ${created.email}: / 給 ${created.email} 的臨時密碼：`),
        value: created.temporaryPassword,
      });
    }
  }

  async function patchUser(id: string, data: Record<string, unknown>, fail: string) {
    setError(null);
    const res = await fetch(`/api/admin/users/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      setError(await readError(res, fail));
      return;
    }
    await refresh();
  }

  async function resetPassword(user: UserRow) {
    if (!window.confirm(tx(`Generate a new temporary password for ${user.email}? / 要為 ${user.email} 產生新的臨時密碼嗎？`))) return;
    setError(null);
    const res = await fetch(`/api/admin/users/${user.id}/reset-password`, { method: "POST" });
    if (!res.ok) {
      setError(await readError(res, "Failed to reset password"));
      return;
    }
    const data = (await res.json()) as { temporaryPassword?: string };
    if (data.temporaryPassword) {
      setSecret({
        title: tx("Password reset / 已重設密碼"),
        message: tx(`Temporary password for ${user.email}: / 給 ${user.email} 的臨時密碼：`),
        value: data.temporaryPassword,
      });
    }
  }

  return (
    <div>
      <h1 className="display text-4xl mb-2">{tx("Users / 使用者")}</h1>
      <p className="text-[var(--muted)] mb-6">
        {tx("Create accounts, set site administrators, disable sign-in, and place people in workspaces. / 建立帳戶、設定網站管理員、停用登入，以及將人員放入工作區。")}
      </p>
      {error && <p className="text-sm text-red-700 mb-4">{tx(pairOfficialAdminStatus(error))}</p>}

      <form onSubmit={(e) => void createUser(e)} className="panel p-5 mb-8 grid gap-3 sm:grid-cols-2">
        <h2 className="display text-2xl sm:col-span-2">{tx("Create user / 建立使用者")}</h2>
        <div>
          <label className="label" htmlFor="new-user-email">
            {tx("Email / 電子郵件")}
          </label>
          <input
            id="new-user-email"
            className="input"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div>
          <label className="label" htmlFor="new-user-name">
            {tx("Name / 名稱")}
          </label>
          <input id="new-user-name" className="input" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="new-user-org">
            {tx("Workspace / 工作區")}
          </label>
          <select
            id="new-user-org"
            className="select"
            value={orgChoice}
            onChange={(e) => setOrgChoice(e.target.value)}
          >
            <option value="">{tx("New workspace / 新工作區")}</option>
            {orgs.map((org) => (
              <option key={org.id} value={org.id}>
                {org.name}
              </option>
            ))}
          </select>
        </div>
        {orgChoice ? (
          <div>
            <label className="label" htmlFor="new-user-role">
              {tx("Role / 角色")}
            </label>
            <select
              id="new-user-role"
              className="select"
              value={role}
              onChange={(e) => setRole(e.target.value as "owner" | "member")}
            >
              <option value="member">{tx("Member / 成員")}</option>
              <option value="owner">{tx("Owner / 擁有人")}</option>
            </select>
          </div>
        ) : (
          <div>
            <label className="label" htmlFor="new-user-orgname">
              {tx("New workspace name / 新工作區名稱")}
            </label>
            <input
              id="new-user-orgname"
              className="input"
              placeholder={tx("Optional — defaults to the user's workspace / 選填 — 預設為該使用者的工作區")}
              value={newOrgName}
              onChange={(e) => setNewOrgName(e.target.value)}
            />
          </div>
        )}
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" checked={makeAdmin} onChange={(e) => setMakeAdmin(e.target.checked)} />
          {tx("Site administrator / 網站管理員")}
        </label>
        <div className="sm:col-span-2">
          <button className="btn btn-accent" disabled={creating}>
            {creating ? tx("Creating… / 建立中…") : tx("Create user / 建立使用者")}
          </button>
        </div>
      </form>

      {loading ? (
        <p className="text-[var(--muted)]">{tx("Loading… / 載入中…")}</p>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>{tx("Email / 電子郵件")}</th>
                <th>{tx("Name / 名稱")}</th>
                <th>{tx("Site admin / 網站管理員")}</th>
                <th>{tx("Status / 狀態")}</th>
                <th>{tx("Workspace / 工作區")}</th>
                <th>{tx("Created / 建立時間")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>{user.email}</td>
                  <td>{user.name ?? "—"}</td>
                  <td>{tx(officialAdminYesNoPair(user.isSiteAdmin))}</td>
                  <td>{tx(officialAdminStatusPair(user.disabled))}</td>
                  <td>
                    {user.workspaces.length === 0
                      ? "—"
                      : user.workspaces.map((w) => `${w.name} (${tx(officialAdminRolePair(w.role))})`).join(", ")}
                    <div className="mt-2 flex flex-wrap gap-1 items-center">
                      <select
                        className="select !w-auto !py-1 !text-xs"
                        defaultValue=""
                        aria-label={tx(`Place ${user.email} in a workspace / 將 ${user.email} 放入工作區`)}
                        onChange={(e) => {
                          const orgId = e.target.value;
                          if (!orgId) return;
                          void patchUser(
                            user.id,
                            { membership: { orgId, role: "member" } },
                            "Failed to place user"
                          );
                          e.target.value = "";
                        }}
                      >
                        <option value="">{tx("Add to workspace… / 加入工作區…")}</option>
                        {orgs
                          .filter((o) => !user.workspaces.some((w) => w.orgId === o.id))
                          .map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.name}
                            </option>
                          ))}
                      </select>
                      {user.workspaces.map((w) => (
                        <select
                          key={w.orgId}
                          className="select !w-auto !py-1 !text-xs"
                          value={w.role}
                          aria-label={tx(`Role for ${user.email} in ${w.name} / ${user.email} 在 ${w.name} 的角色`)}
                          onChange={(e) =>
                            void patchUser(
                              user.id,
                              { membership: { orgId: w.orgId, role: e.target.value } },
                              "Failed to change role"
                            )
                          }
                        >
                          <option value="owner">{tx("Owner / 擁有人")}</option>
                          <option value="member">{tx("Member / 成員")}</option>
                        </select>
                      ))}
                    </div>
                  </td>
                  <td>{officialAdminDateTime(user.createdAt, lang)}</td>
                  <td className="admin-table__actions">
                    <button
                      type="button"
                      className="btn btn-secondary !py-1 !px-2 !text-xs"
                      onClick={() =>
                        void patchUser(
                          user.id,
                          { isSiteAdmin: !user.isSiteAdmin },
                          "Failed to update site admin"
                        )
                      }
                    >
                      {user.isSiteAdmin ? tx("Remove admin / 取消管理員") : tx("Make admin / 設為管理員")}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary !py-1 !px-2 !text-xs"
                      onClick={() =>
                        void patchUser(user.id, { disabled: !user.disabled }, "Failed to update status")
                      }
                    >
                      {user.disabled ? tx("Enable / 啟用") : tx("Disable / 停用")}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary !py-1 !px-2 !text-xs"
                      onClick={() => void resetPassword(user)}
                    >
                      {tx("Reset password / 重設密碼")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {secret && (
        <OneTimeSecretDialog
          title={secret.title}
          message={secret.message}
          secret={secret.value}
          onClose={() => setSecret(null)}
        />
      )}
    </div>
  );
}
