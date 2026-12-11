import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getUserMemberships } from "@/lib/session";
import { ProjectsListActions } from "@/components/CreateProjectButton";
import { ProjectInvitesInbox } from "@/components/ProjectInvitesInbox";
import { ProjectListCard } from "@/components/ProjectListCard";
import { Tx } from "@/components/Tx";

export default async function ProjectsPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  const memberships = await getUserMemberships(session.user.id);
  const orgIds = memberships.map((m) => m.orgId);

  const projects = orgIds.length
    ? await prisma.project.findMany({
        where: { orgId: { in: orgIds } },
        orderBy: { updatedAt: "desc" },
      })
    : [];
  const memberIds = new Set(projects.map((p) => p.id));
  const sharedRows = await prisma.projectCollaborator.findMany({
    where: memberIds.size
      ? { userId: session.user.id, projectId: { notIn: [...memberIds] } }
      : { userId: session.user.id },
    include: { project: true },
  });
  const sharedProjects = sharedRows
    .map((row) => row.project)
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());

  const workspaces = memberships.map((m) => ({
    id: m.org.id,
    name: m.org.name,
    projects: projects.filter((p) => p.orgId === m.orgId),
  }));

  return (
    <div className="projects-list-shell mx-auto max-w-7xl px-4 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
        <div>
          <h1 className="display text-4xl mb-2"><Tx text="Projects / 專案" /></h1>
          <p className="text-[var(--muted)]"><Tx text="Single-room lighting designs with client-side calculation / 單房間燈光設計，於瀏覽器端計算" /></p>
        </div>
        {workspaces.length > 0 && <ProjectsListActions workspaces={workspaces.map((w) => ({ id: w.id, name: w.name }))} />}
      </div>

      <ProjectInvitesInbox />

      {workspaces.length === 0 && sharedProjects.length === 0 && (
        <div className="panel p-8 text-[var(--muted)]">
          <Tx text="You are not in a workspace yet. Ask a workspace owner or a site administrator to add you, or open a project invite sent to your account email. / 你尚未加入工作區。請工作區擁有者或網站管理員把你加入，或開啟寄到你帳戶電郵的專案邀請。" />
        </div>
      )}

      {sharedProjects.length > 0 && (
        <section className={workspaces.length > 0 ? "mb-10" : undefined}>
          <h2 className="display text-2xl mb-4"><Tx text="Shared with me / 與我共享" /></h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {sharedProjects.map((p) => (
              <ProjectListCard
                key={p.id}
                href={`/projects/${p.id}`}
                name={p.name}
                updatedLabel={new Date(p.updatedAt).toLocaleString()}
                hasResults={Boolean(p.resultsJson)}
                sharedWithMe
              />
            ))}
          </div>
        </section>
      )}

      {workspaces.map((ws) => (
        <section key={ws.id} className={workspaces.length > 1 || sharedProjects.length > 0 ? "mb-10" : undefined}>
          {(workspaces.length > 1 || sharedProjects.length > 0) && (
            <h2 className="display text-2xl mb-4">{ws.name}</h2>
          )}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {ws.projects.map((p) => (
              <ProjectListCard
                key={p.id}
                href={`/projects/${p.id}`}
                name={p.name}
                updatedLabel={new Date(p.updatedAt).toLocaleString()}
                hasResults={Boolean(p.resultsJson)}
              />
            ))}
            {ws.projects.length === 0 && (
              <div className="panel p-8 text-[var(--muted)] col-span-full">
                <Tx text="No projects yet. Create one to start placing luminaires. / 尚未有專案。建立一個即可開始佈燈。" />
              </div>
            )}
          </div>
        </section>
      ))}
    </div>
  );
}
