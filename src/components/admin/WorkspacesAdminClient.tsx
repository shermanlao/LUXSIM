"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AdminSortButton, adminSortAria } from "@/components/admin/AdminSortButton";
import { useLocalizedText } from "@/components/AppLangProvider";
import {
  officialAdminDateTime,
  officialAdminRolePair,
  officialAdminStatusPair,
  officialWorkspaceSummary,
  pairOfficialAdminStatus,
} from "@/lib/official-admin-lang";
import {
  type AdminMemberSortKey,
  type AdminProjectSortKey,
  type AdminSortState,
  type AdminWorkspaceMember,
  type AdminWorkspaceProject,
  type AdminWorkspaceRow,
  type AdminWorkspaceSortKey,
  DEFAULT_MEMBER_SORT,
  DEFAULT_PROJECT_SORT,
  DEFAULT_WORKSPACE_SORT,
  defaultDirForMemberKey,
  defaultDirForProjectKey,
  defaultDirForWorkspaceKey,
  lastProjectUpdateMs,
  nextAdminSortState,
  sortAdminMembers,
  sortAdminProjects,
  sortAdminWorkspaces,
} from "@/lib/admin-workspaces-sort";

type Member = AdminWorkspaceMember;
type Project = AdminWorkspaceProject;
type Workspace = AdminWorkspaceRow;

const WORKSPACE_SORT_OPTIONS: { key: AdminWorkspaceSortKey; label: string }[] = [
  { key: "name", label: "Name / 名稱" },
  { key: "createdAt", label: "Created / 建立時間" },
  { key: "members", label: "Members / 成員" },
  { key: "projects", label: "Projects / 專案" },
  { key: "luminaires", label: "Luminaires / 燈具" },
  { key: "lastProjectUpdate", label: "Last project update / 最近專案更新" },
];

async function readError(res: Response, fallback: string) {
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  return data.error || fallback;
}

export function WorkspacesAdminClient() {
  const { lang, tx } = useLocalizedText();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [addEmail, setAddEmail] = useState<Record<string, string>>({});
  const [addRole, setAddRole] = useState<Record<string, "owner" | "member">>({});
  const [workspaceSort, setWorkspaceSort] =
    useState<AdminSortState<AdminWorkspaceSortKey>>(DEFAULT_WORKSPACE_SORT);
  const [memberSort, setMemberSort] = useState<Record<string, AdminSortState<AdminMemberSortKey>>>({});
  const [projectSort, setProjectSort] = useState<Record<string, AdminSortState<AdminProjectSortKey>>>({});

  const refresh = useCallback(async () => {
    setError(null);
    const res = await fetch("/api/admin/workspaces");
    if (!res.ok) {
      setError(await readError(res, "Failed to load workspaces"));
      setLoading(false);
      return;
    }
    setWorkspaces((await res.json()) as Workspace[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const sortedWorkspaces = useMemo(
    () => sortAdminWorkspaces(workspaces, workspaceSort),
    [workspaces, workspaceSort]
  );

  function memberSortFor(orgId: string): AdminSortState<AdminMemberSortKey> {
    return memberSort[orgId] ?? DEFAULT_MEMBER_SORT;
  }

  function projectSortFor(orgId: string): AdminSortState<AdminProjectSortKey> {
    return projectSort[orgId] ?? DEFAULT_PROJECT_SORT;
  }

  function onWorkspaceSort(key: AdminWorkspaceSortKey) {
    setWorkspaceSort((current) => nextAdminSortState(current, key, defaultDirForWorkspaceKey(key)));
  }

  function onMemberSort(orgId: string, key: AdminMemberSortKey) {
    setMemberSort((current) => {
      const previous = current[orgId] ?? DEFAULT_MEMBER_SORT;
      return { ...current, [orgId]: nextAdminSortState(previous, key, defaultDirForMemberKey(key)) };
    });
  }

  function onProjectSort(orgId: string, key: AdminProjectSortKey) {
    setProjectSort((current) => {
      const previous = current[orgId] ?? DEFAULT_PROJECT_SORT;
      return { ...current, [orgId]: nextAdminSortState(previous, key, defaultDirForProjectKey(key)) };
    });
  }

  async function addMember(orgId: string) {
    const email = (addEmail[orgId] ?? "").trim();
    if (!email) return;
    setError(null);
    const res = await fetch(`/api/admin/workspaces/${orgId}/members`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, role: addRole[orgId] ?? "member" }),
    });
    if (!res.ok) {
      setError(await readError(res, "Failed to add member"));
      return;
    }
    setAddEmail((s) => ({ ...s, [orgId]: "" }));
    await refresh();
  }

  async function setRole(orgId: string, userId: string, role: string) {
    setError(null);
    const res = await fetch(`/api/admin/workspaces/${orgId}/members/${userId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
    });
    if (!res.ok) {
      setError(await readError(res, "Failed to change role"));
      return;
    }
    await refresh();
  }

  async function removeMember(orgId: string, member: Member) {
    if (!window.confirm(tx(`Remove ${member.email} from this workspace? The account itself will not be deleted. / 要將 ${member.email} 移出此工作區嗎？帳戶本身不會被刪除。`))) {
      return;
    }
    setError(null);
    const res = await fetch(`/api/admin/workspaces/${orgId}/members/${member.userId}`, { method: "DELETE" });
    if (!res.ok) {
      setError(await readError(res, "Failed to remove member"));
      return;
    }
    await refresh();
  }

  async function deleteWorkspace(ws: Workspace) {
    const ok = window.confirm(
      tx(`Delete workspace “${ws.name}” and all of its projects? This cannot be undone. Users will not be deleted. / 要刪除工作區「${ws.name}」及其所有專案嗎？此操作無法還原。使用者不會被刪除。`)
    );
    if (!ok) return;
    const typed = window.prompt(tx(`Type the workspace name to confirm: ${ws.name} / 請輸入工作區名稱以確認：${ws.name}`));
    if (typed !== ws.name) {
      setError("Workspace was not deleted — the name did not match.");
      return;
    }
    setError(null);
    const res = await fetch(`/api/admin/workspaces/${ws.id}`, { method: "DELETE" });
    if (!res.ok) {
      setError(await readError(res, "Failed to delete workspace"));
      return;
    }
    await refresh();
  }

  return (
    <div>
      <h1 className="display text-4xl mb-2">{tx("Workspaces / 工作區")}</h1>
      <p className="text-[var(--muted)] mb-6">
        {tx("Members, projects, and membership changes for each organisation. Opening a project uses the editor. Click a heading to sort the workspace list, or a workspace’s members and projects. Click the same heading again to switch ascending and descending. / 各機構的成員、專案與成員變更。開啟專案會進入編輯器。按標題可排序工作區列表，或某個工作區的成員與專案。再按同一標題可在升序與降序之間切換。")}
      </p>
      {error && <p className="text-sm text-red-700 mb-4">{tx(pairOfficialAdminStatus(error))}</p>}
      {loading ? (
        <p className="text-[var(--muted)]">{tx("Loading… / 載入中…")}</p>
      ) : workspaces.length === 0 ? (
        <div className="panel p-6 text-[var(--muted)]">{tx("No workspaces yet. / 尚未有工作區。")}</div>
      ) : (
        <div className="space-y-5">
          <div className="admin-sort-bar" role="group" aria-label={tx("Sort workspaces / 排序工作區")}>
            <span className="admin-sort-bar__label">{tx("Sort workspaces / 排序工作區")}</span>
            {WORKSPACE_SORT_OPTIONS.map((option) => (
              <AdminSortButton
                key={option.key}
                label={tx(option.label)}
                sortKey={option.key}
                current={workspaceSort}
                onClick={onWorkspaceSort}
              />
            ))}
          </div>
          {sortedWorkspaces.map((ws) => {
            const membersOrder = memberSortFor(ws.id);
            const projectsOrder = projectSortFor(ws.id);
            const members = sortAdminMembers(ws.members, membersOrder);
            const projects = sortAdminProjects(ws.projects, projectsOrder);
            const lastUpdateMs = lastProjectUpdateMs(ws);
            return (
              <section key={ws.id} className="panel p-5">
                <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                  <div>
                    <h2 className="display text-2xl">{ws.name}</h2>
                    <p className="text-sm text-[var(--muted)]">
                      {officialWorkspaceSummary(lang, ws.members.length, ws.projects.length, ws.luminaireCount)}
                    </p>
                    <p className="text-sm text-[var(--muted)]">
                      {tx("Created / 建立於")} {officialAdminDateTime(ws.createdAt, lang)} · {tx("Last project update / 最近專案更新")}{" "}
                      {lastUpdateMs == null ? "—" : officialAdminDateTime(new Date(lastUpdateMs).toISOString(), lang)}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary !py-1.5 !px-3 !text-xs"
                    onClick={() => void deleteWorkspace(ws)}
                  >
                    {tx("Delete workspace / 刪除工作區")}
                  </button>
                </div>

                <h3 className="label">{tx("Members / 成員")}</h3>
                <div className="admin-table-wrap mb-4">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th aria-sort={adminSortAria(membersOrder.key === "email", membersOrder.dir)}>
                          <AdminSortButton
                            label={tx("Email / 電子郵件")}
                            sortKey="email"
                            current={membersOrder}
                            onClick={(key) => onMemberSort(ws.id, key)}
                          />
                        </th>
                        <th aria-sort={adminSortAria(membersOrder.key === "name", membersOrder.dir)}>
                          <AdminSortButton
                            label={tx("Name / 名稱")}
                            sortKey="name"
                            current={membersOrder}
                            onClick={(key) => onMemberSort(ws.id, key)}
                          />
                        </th>
                        <th aria-sort={adminSortAria(membersOrder.key === "role", membersOrder.dir)}>
                          <AdminSortButton
                            label={tx("Role / 角色")}
                            sortKey="role"
                            current={membersOrder}
                            onClick={(key) => onMemberSort(ws.id, key)}
                          />
                        </th>
                        <th aria-sort={adminSortAria(membersOrder.key === "status", membersOrder.dir)}>
                          <AdminSortButton
                            label={tx("Status / 狀態")}
                            sortKey="status"
                            current={membersOrder}
                            onClick={(key) => onMemberSort(ws.id, key)}
                          />
                        </th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {members.map((m) => (
                        <tr key={m.userId}>
                          <td>{m.email}</td>
                          <td>{m.name ?? "—"}</td>
                          <td>
                            <select
                              className="select !w-auto !py-1 !text-xs"
                              value={m.role}
                              onChange={(e) => void setRole(ws.id, m.userId, e.target.value)}
                            >
                              <option value="owner">{tx(officialAdminRolePair("owner"))}</option>
                              <option value="member">{tx(officialAdminRolePair("member"))}</option>
                            </select>
                          </td>
                          <td>{tx(officialAdminStatusPair(m.disabled))}</td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-secondary !py-1 !px-2 !text-xs"
                              onClick={() => void removeMember(ws.id, m)}
                            >
                              {tx("Remove / 移除")}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <form
                  className="flex flex-wrap gap-2 items-end mb-5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void addMember(ws.id);
                  }}
                >
                  <div>
                    <label className="label" htmlFor={`add-email-${ws.id}`}>
                      {tx("Add existing account / 加入現有帳戶")}
                    </label>
                    <input
                      id={`add-email-${ws.id}`}
                      className="input"
                      type="email"
                      placeholder="email@example.com"
                      value={addEmail[ws.id] ?? ""}
                      onChange={(e) => setAddEmail((s) => ({ ...s, [ws.id]: e.target.value }))}
                      required
                    />
                  </div>
                  <select
                    className="select !w-auto"
                    value={addRole[ws.id] ?? "member"}
                    onChange={(e) => setAddRole((s) => ({ ...s, [ws.id]: e.target.value as "owner" | "member" }))}
                  >
                    <option value="member">{tx(officialAdminRolePair("member"))}</option>
                    <option value="owner">{tx(officialAdminRolePair("owner"))}</option>
                  </select>
                  <button className="btn btn-accent !py-1.5 !px-3 !text-xs" type="submit">
                    {tx("Add / 加入")}
                  </button>
                </form>

                <h3 className="label">{tx("Projects / 專案")}</h3>
                {ws.projects.length === 0 ? (
                  <p className="text-sm text-[var(--muted)]">{tx("No projects in this workspace. / 此工作區沒有專案。")}</p>
                ) : (
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th aria-sort={adminSortAria(projectsOrder.key === "name", projectsOrder.dir)}>
                            <AdminSortButton
                              label={tx("Name / 名稱")}
                              sortKey="name"
                              current={projectsOrder}
                              onClick={(key) => onProjectSort(ws.id, key)}
                            />
                          </th>
                          <th aria-sort={adminSortAria(projectsOrder.key === "updatedAt", projectsOrder.dir)}>
                            <AdminSortButton
                              label={tx("Updated / 更新時間")}
                              sortKey="updatedAt"
                              current={projectsOrder}
                              onClick={(key) => onProjectSort(ws.id, key)}
                            />
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {projects.map((p: Project) => (
                          <tr key={p.id}>
                            <td>
                              <Link href={`/projects/${p.id}`} className="text-[var(--accent-2)] underline">
                                {p.name}
                              </Link>
                            </td>
                            <td className="text-[var(--muted)]">{officialAdminDateTime(p.updatedAt, lang)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
