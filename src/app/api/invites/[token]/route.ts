import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/api-error";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { alreadyHasProjectEditAccess, emailsMatch, inviteAcceptDecision, inviteIsExpired } from "@/lib/project-invite";

type Params = { params: Promise<{ token: string }> };

export async function GET(_req: Request, { params }: Params) {
  try {
    const { token } = await params;
    const trimmed = token.trim();
    if (!trimmed) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const invite = await prisma.projectInvite.findUnique({
      where: { token: trimmed },
      include: {
        project: { select: { id: true, name: true, orgId: true } },
        invitedBy: { select: { name: true, email: true } },
      },
    });
    if (!invite) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const session = await auth();
    const sessionUser = session?.user?.id
      ? await prisma.user.findUnique({
          where: { id: session.user.id },
          select: { id: true, email: true, disabled: true },
        })
      : null;
    const signedIn = Boolean(sessionUser && !sessionUser.disabled);
    const sessionEmail = signedIn ? sessionUser!.email : null;
    const decision = inviteAcceptDecision({
      invite,
      sessionEmail,
    });

    let alreadyEditor = false;
    if (signedIn && sessionUser) {
      const membership = await prisma.orgMember.findUnique({
        where: { orgId_userId: { orgId: invite.project.orgId, userId: sessionUser.id } },
      });
      const collaborator = await prisma.projectCollaborator.findUnique({
        where: { projectId_userId: { projectId: invite.projectId, userId: sessionUser.id } },
      });
      alreadyEditor = alreadyHasProjectEditAccess({
        isWorkspaceMember: Boolean(membership),
        isProjectCollaborator: Boolean(collaborator),
      });
    }

    return NextResponse.json({
      projectName: invite.project.name,
      projectId: alreadyEditor || decision === "ok" || decision === "accepted" ? invite.projectId : null,
      invitedEmail: invite.email,
      invitedByName: invite.invitedBy.name,
      status: invite.status,
      expiresAt: invite.expiresAt,
      expired: inviteIsExpired(invite.expiresAt),
      signedIn,
      signedInEmail: sessionEmail,
      emailMatches: sessionEmail ? emailsMatch(sessionEmail, invite.email) : false,
      alreadyEditor,
      decision,
    });
  } catch (e) {
    return apiErrorResponse(e);
  }
}
