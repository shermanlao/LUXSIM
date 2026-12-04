import { auth } from "@/lib/auth";
import {
  AUTH_FORBIDDEN,
  AUTH_NOT_FOUND,
  AUTH_NO_ORG,
  AUTH_UNAUTHORIZED,
  assertSiteAdmin,
  canAdministerProject,
  canManageProjectInvites,
  canManageWorkspaceMembers,
  canOpenProject,
  type WorkspaceRole,
} from "@/lib/access-control";
import { prisma } from "@/lib/prisma";

export type AuthedUser = {
  id: string;
  email: string;
  name: string | null;
  isSiteAdmin: boolean;
};

export async function requireUser(): Promise<AuthedUser> {
  const session = await auth();
  if (!session?.user?.id) {
    throw new Error(AUTH_UNAUTHORIZED);
  }
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, email: true, name: true, isSiteAdmin: true, disabled: true },
  });
  if (!user || user.disabled) {
    throw new Error(AUTH_UNAUTHORIZED);
  }
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    isSiteAdmin: user.isSiteAdmin,
  };
}

export async function requireSiteAdmin(): Promise<AuthedUser> {
  const user = await requireUser();
  assertSiteAdmin({ id: user.id, isSiteAdmin: user.isSiteAdmin, disabled: false });
  return user;
}

/**
 * First membership by createdAt. A user may belong to several workspaces;
 * listing and access checks use every membership, not only this default.
 */
export async function getUserOrgId(userId: string): Promise<string | null> {
  const membership = await prisma.orgMember.findFirst({
    where: { userId },
    orderBy: { createdAt: "asc" },
  });
  return membership?.orgId ?? null;
}

export async function getUserOrgIds(userId: string): Promise<string[]> {
  const memberships = await prisma.orgMember.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: { orgId: true },
  });
  return memberships.map((m) => m.orgId);
}

export async function getUserMemberships(userId: string) {
  return prisma.orgMember.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    include: { org: { select: { id: true, name: true } } },
  });
}

export async function getOrgMembership(orgId: string, userId: string) {
  return prisma.orgMember.findUnique({
    where: { orgId_userId: { orgId, userId } },
  });
}

export async function getProjectCollaborator(projectId: string, userId: string) {
  return prisma.projectCollaborator.findUnique({
    where: { projectId_userId: { projectId, userId } },
  });
}

export async function userIsProjectCollaborator(projectId: string, userId: string): Promise<boolean> {
  const row = await getProjectCollaborator(projectId, userId);
  return Boolean(row);
}

/** Orgs whose luminaires a collaborator may read while editing an invited project. */
export async function getCollaboratorOrgIds(userId: string): Promise<string[]> {
  const rows = await prisma.projectCollaborator.findMany({
    where: { userId },
    select: { project: { select: { orgId: true } } },
  });
  return [...new Set(rows.map((row) => row.project.orgId))];
}

export async function userCollaboratesInOrg(orgId: string, userId: string): Promise<boolean> {
  const row = await prisma.projectCollaborator.findFirst({
    where: { userId, project: { orgId } },
    select: { id: true },
  });
  return Boolean(row);
}

export type ProjectAccessVia = "member" | "collaborator" | "admin";

async function resolveProjectAccess(args: {
  userId: string;
  isSiteAdmin: boolean;
  projectId: string;
  orgId: string;
}): Promise<{
  membership: Awaited<ReturnType<typeof getOrgMembership>>;
  isWorkspaceMember: boolean;
  isProjectCollaborator: boolean;
  via: ProjectAccessVia;
} | null> {
  const membership = await getOrgMembership(args.orgId, args.userId);
  const isWorkspaceMember = Boolean(membership);
  const isProjectCollaborator = isWorkspaceMember
    ? false
    : await userIsProjectCollaborator(args.projectId, args.userId);
  if (!canOpenProject(isWorkspaceMember, args.isSiteAdmin, isProjectCollaborator)) {
    return null;
  }
  const via: ProjectAccessVia = isWorkspaceMember
    ? "member"
    : isProjectCollaborator
      ? "collaborator"
      : "admin";
  return { membership, isWorkspaceMember, isProjectCollaborator, via };
}

/** Default org is the first membership. Pass orgId to use a specific workspace the user belongs to. */
export async function requireOrgContext(orgId?: string) {
  const user = await requireUser();
  if (orgId) {
    const membership = await getOrgMembership(orgId, user.id);
    if (!membership) throw new Error(AUTH_FORBIDDEN);
    return { user, orgId, role: membership.role as WorkspaceRole };
  }
  const membership = await prisma.orgMember.findFirst({
    where: { userId: user.id },
    orderBy: { createdAt: "asc" },
  });
  if (!membership) throw new Error(AUTH_NO_ORG);
  return { user, orgId: membership.orgId, role: membership.role as WorkspaceRole };
}

/**
 * Open a project: any member of its workspace, a project collaborator, or a site admin.
 * People without access get NOT_FOUND so project ids are not leaked.
 */
export async function requireProjectAccess(projectId: string) {
  const user = await requireUser();
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) throw new Error(AUTH_NOT_FOUND);
  const access = await resolveProjectAccess({
    userId: user.id,
    isSiteAdmin: user.isSiteAdmin,
    projectId: project.id,
    orgId: project.orgId,
  });
  if (!access) throw new Error(AUTH_NOT_FOUND);
  return {
    user,
    project,
    orgId: project.orgId,
    role: (access.membership?.role as WorkspaceRole | undefined) ?? null,
    isWorkspaceMember: access.isWorkspaceMember,
    isProjectCollaborator: access.isProjectCollaborator,
    via: access.via,
    viaSiteAdmin: access.via === "admin",
  };
}

/** Invite and revoke project editors: workspace owners or a site admin. */
export async function requireProjectInviteManager(projectId: string) {
  const access = await requireProjectAccess(projectId);
  if (!canManageProjectInvites(access.role, access.user.isSiteAdmin)) {
    throw new Error(AUTH_FORBIDDEN);
  }
  return access;
}

/** Delete the project or change its view-only share setting. */
export async function requireProjectAdministration(projectId: string) {
  const access = await requireProjectAccess(projectId);
  if (!canAdministerProject(access.isWorkspaceMember, access.user.isSiteAdmin)) {
    throw new Error(AUTH_FORBIDDEN);
  }
  return access;
}

export async function requireLuminaireAccess(
  luminaireId: string,
  mode: "read" | "write" = "write"
) {
  const user = await requireUser();
  const luminaire = await prisma.luminaire.findUnique({ where: { id: luminaireId } });
  if (!luminaire) throw new Error(AUTH_NOT_FOUND);
  const membership = await getOrgMembership(luminaire.orgId, user.id);
  if (membership) {
    return { user, luminaire, orgId: luminaire.orgId, role: membership.role as WorkspaceRole };
  }
  if (mode === "read" && (await userCollaboratesInOrg(luminaire.orgId, user.id))) {
    return { user, luminaire, orgId: luminaire.orgId, role: null };
  }
  throw new Error(AUTH_NOT_FOUND);
}

/** Owners of this workspace, or a site admin. */
export async function requireWorkspaceManager(orgId: string) {
  const user = await requireUser();
  const org = await prisma.org.findUnique({ where: { id: orgId } });
  if (!org) throw new Error(AUTH_NOT_FOUND);
  const membership = await getOrgMembership(orgId, user.id);
  if (!canManageWorkspaceMembers(membership?.role ?? null, user.isSiteAdmin)) {
    throw new Error(AUTH_FORBIDDEN);
  }
  return {
    user,
    org,
    orgId,
    role: (membership?.role as WorkspaceRole | undefined) ?? null,
    viaSiteAdmin: !membership && user.isSiteAdmin,
  };
}

export async function countActiveSiteAdmins(): Promise<number> {
  return prisma.user.count({ where: { isSiteAdmin: true, disabled: false } });
}

export async function countOrgOwners(orgId: string): Promise<number> {
  return prisma.orgMember.count({ where: { orgId, role: "owner" } });
}

const PROJECT_ACCESS_META_SELECT = {
  id: true,
  name: true,
  orgId: true,
  createdAt: true,
  updatedAt: true,
} as const;

/**
 * Open a project without reading sceneJson or assets. Used by the revision
 * endpoint and the editor page shell so a repeat open does not touch the
 * large payload until the client cache has been checked.
 */
export async function requireProjectAccessMeta(projectId: string) {
  const user = await requireUser();
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: PROJECT_ACCESS_META_SELECT,
  });
  if (!project) throw new Error(AUTH_NOT_FOUND);
  const access = await resolveProjectAccess({
    userId: user.id,
    isSiteAdmin: user.isSiteAdmin,
    projectId: project.id,
    orgId: project.orgId,
  });
  if (!access) throw new Error(AUTH_NOT_FOUND);
  return {
    user,
    project,
    orgId: project.orgId,
    role: (access.membership?.role as WorkspaceRole | undefined) ?? null,
    isWorkspaceMember: access.isWorkspaceMember,
    isProjectCollaborator: access.isProjectCollaborator,
    via: access.via,
    viaSiteAdmin: access.via === "admin",
  };
}

async function userCanAccessLoadedProject(
  userId: string,
  project: { id: string; orgId: string }
): Promise<boolean> {
  const membership = await getOrgMembership(project.orgId, userId);
  if (membership) return true;
  if (await userIsProjectCollaborator(project.id, userId)) return true;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { isSiteAdmin: true, disabled: true },
  });
  return Boolean(user?.isSiteAdmin && !user.disabled);
}

/** Editor page shell: confirm the project exists and is accessible, no payload. */
export async function loadAccessibleProjectMeta(userId: string, projectId: string) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, orgId: true, name: true, updatedAt: true },
  });
  if (!project) return null;
  if (!(await userCanAccessLoadedProject(userId, project))) return null;
  return project;
}

/** Editor and project pages: membership, project collaborator, or site-admin support access. */
export async function loadAccessibleProject(userId: string, projectId: string) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: { assets: true },
  });
  if (!project) return null;
  if (!(await userCanAccessLoadedProject(userId, project))) return null;
  return project;
}
