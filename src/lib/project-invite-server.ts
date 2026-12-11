import { alreadyHasProjectEditAccess, inviteIsExpired, inviteExpiryFrom, newInviteToken, officialInviteEmailText, PROJECT_INVITE_ROLE_EDITOR, PROJECT_INVITE_STATUS_ACCEPTED, PROJECT_INVITE_STATUS_PENDING, PROJECT_INVITE_STATUS_REVOKED, projectInviteUrl } from "@/lib/project-invite";
import { isMailConfigured, sendMail } from "@/lib/mailer";
import { prisma } from "@/lib/prisma";
import { requestOriginFromHeaders } from "@/lib/project-share";

export function inviteRequestOrigin(req: Request): string {
  return requestOriginFromHeaders(
    {
      forwardedHost: req.headers.get("x-forwarded-host"),
      forwardedProto: req.headers.get("x-forwarded-proto"),
      forwardedPort: req.headers.get("x-forwarded-port"),
      host: req.headers.get("host"),
    },
    req.url
  );
}

export type ProjectEditorPerson = {
  kind: "workspace" | "collaborator";
  userId: string;
  email: string;
  name: string | null;
  disabled: boolean;
  role: string;
  createdAt: Date;
};

export async function loadProjectInviteBoard(projectId: string, origin: string) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, name: true, orgId: true },
  });
  if (!project) return null;

  const [members, collaborators, pendingRaw] = await Promise.all([
    prisma.orgMember.findMany({
      where: { orgId: project.orgId },
      orderBy: { createdAt: "asc" },
      include: { user: { select: { id: true, email: true, name: true, disabled: true } } },
    }),
    prisma.projectCollaborator.findMany({
      where: { projectId },
      orderBy: { createdAt: "asc" },
      include: { user: { select: { id: true, email: true, name: true, disabled: true } } },
    }),
    prisma.projectInvite.findMany({
      where: { projectId, status: PROJECT_INVITE_STATUS_PENDING },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  const memberUserIds = new Set(members.map((m) => m.user.id));
  const editors: ProjectEditorPerson[] = [
    ...members.map((m) => ({
      kind: "workspace" as const,
      userId: m.user.id,
      email: m.user.email,
      name: m.user.name,
      disabled: m.user.disabled,
      role: m.role,
      createdAt: m.createdAt,
    })),
    ...collaborators
      .filter((c) => !memberUserIds.has(c.user.id))
      .map((c) => ({
        kind: "collaborator" as const,
        userId: c.user.id,
        email: c.user.email,
        name: c.user.name,
        disabled: c.user.disabled,
        role: c.role,
        createdAt: c.createdAt,
      })),
  ];

  const now = new Date();
  const pending = pendingRaw.filter((invite) => !inviteIsExpired(invite.expiresAt, now));
  const emails = [...new Set(pending.map((invite) => invite.email))];
  const accounts = emails.length
    ? await prisma.user.findMany({
        where: { email: { in: emails } },
        select: { email: true },
      })
    : [];
  const accountEmails = new Set(accounts.map((u) => u.email));

  return {
    projectId: project.id,
    projectName: project.name,
    editors,
    pending: pending.map((invite) => ({
      id: invite.id,
      email: invite.email,
      role: invite.role,
      createdAt: invite.createdAt,
      expiresAt: invite.expiresAt,
      url: projectInviteUrl(origin, invite.token),
      hasAccount: accountEmails.has(invite.email),
    })),
  };
}

export async function createOrRefreshProjectInvite(args: {
  projectId: string;
  orgId: string;
  email: string;
  invitedById: string;
  origin: string;
  projectName: string;
}): Promise<
  | { ok: true; emailed: boolean; invite: { id: string; email: string; url: string; expiresAt: Date; createdAt: Date } }
  | { ok: false; status: number; error: string }
> {
  const target = await prisma.user.findUnique({
    where: { email: args.email },
    select: { id: true, disabled: true },
  });
  if (target) {
    const membership = await prisma.orgMember.findUnique({
      where: { orgId_userId: { orgId: args.orgId, userId: target.id } },
    });
    const collaborator = await prisma.projectCollaborator.findUnique({
      where: { projectId_userId: { projectId: args.projectId, userId: target.id } },
    });
    if (
      alreadyHasProjectEditAccess({
        isWorkspaceMember: Boolean(membership),
        isProjectCollaborator: Boolean(collaborator),
      })
    ) {
      return { ok: false, status: 409, error: "This person already has edit access to this project / 此帳戶已可編輯此專案" };
    }
  }

  const expiresAt = inviteExpiryFrom();
  const existing = await prisma.projectInvite.findFirst({
    where: { projectId: args.projectId, email: args.email, status: PROJECT_INVITE_STATUS_PENDING },
    orderBy: { createdAt: "desc" },
  });

  let token = newInviteToken();
  const invite = existing && !inviteIsExpired(existing.expiresAt)
    ? await prisma.projectInvite.update({
        where: { id: existing.id },
        data: { token, expiresAt, invitedById: args.invitedById, role: PROJECT_INVITE_ROLE_EDITOR },
      })
    : await prisma.projectInvite.create({
        data: {
          projectId: args.projectId,
          email: args.email,
          invitedById: args.invitedById,
          token,
          status: PROJECT_INVITE_STATUS_PENDING,
          role: PROJECT_INVITE_ROLE_EDITOR,
          expiresAt,
        },
      });

  const url = projectInviteUrl(args.origin, invite.token);
  let emailed = false;
  if (isMailConfigured()) {
    try {
      const mail = officialInviteEmailText({
        projectName: args.projectName,
        email: args.email,
        url,
        expiresAt: invite.expiresAt,
      });
      await sendMail({ to: args.email, subject: mail.subject, text: mail.text });
      emailed = true;
    } catch (e) {
      console.error("Failed to send project invite email", e);
    }
  }

  return {
    ok: true,
    emailed,
    invite: {
      id: invite.id,
      email: invite.email,
      url,
      expiresAt: invite.expiresAt,
      createdAt: invite.createdAt,
    },
  };
}

export async function acceptProjectInvite(args: {
  token: string;
  userId: string;
  userEmail: string;
}): Promise<{ ok: true; projectId: string } | { ok: false; decision: string }> {
  const invite = await prisma.projectInvite.findUnique({
    where: { token: args.token },
    include: { project: { select: { id: true, orgId: true } } },
  });
  const { inviteAcceptDecision } = await import("@/lib/project-invite");
  const decision = inviteAcceptDecision({
    invite,
    sessionEmail: args.userEmail,
  });
  if (decision === "accepted" && invite) {
    const already = await prisma.projectCollaborator.findUnique({
      where: { projectId_userId: { projectId: invite.projectId, userId: args.userId } },
    });
    const member = await prisma.orgMember.findUnique({
      where: { orgId_userId: { orgId: invite.project.orgId, userId: args.userId } },
    });
    if (already || member) return { ok: true, projectId: invite.projectId };
  }
  if (decision !== "ok" || !invite) return { ok: false, decision };

  await prisma.$transaction(async (tx) => {
    await tx.projectCollaborator.upsert({
      where: { projectId_userId: { projectId: invite.projectId, userId: args.userId } },
      update: { role: invite.role },
      create: {
        projectId: invite.projectId,
        userId: args.userId,
        role: invite.role,
        invitedById: invite.invitedById,
      },
    });
    await tx.projectInvite.update({
      where: { id: invite.id },
      data: { status: PROJECT_INVITE_STATUS_ACCEPTED, acceptedAt: new Date() },
    });
    await tx.projectInvite.updateMany({
      where: {
        projectId: invite.projectId,
        email: invite.email,
        status: PROJECT_INVITE_STATUS_PENDING,
        id: { not: invite.id },
      },
      data: { status: PROJECT_INVITE_STATUS_REVOKED },
    });
  });

  return { ok: true, projectId: invite.projectId };
}
