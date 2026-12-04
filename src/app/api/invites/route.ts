import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/api-error";
import { prisma } from "@/lib/prisma";
import { inviteIsPending, projectInvitePath } from "@/lib/project-invite";
import { requireUser } from "@/lib/session";

/** Pending project-edit invites for the signed-in account email. */
export async function GET() {
  try {
    const user = await requireUser();
    const email = user.email.trim().toLowerCase();
    const invites = await prisma.projectInvite.findMany({
      where: { email, status: "pending" },
      orderBy: { createdAt: "desc" },
      include: { project: { select: { id: true, name: true } } },
    });
    const now = new Date();
    return NextResponse.json({
      invites: invites
        .filter((invite) => inviteIsPending(invite, now))
        .map((invite) => ({
          id: invite.id,
          projectId: invite.project.id,
          projectName: invite.project.name,
          expiresAt: invite.expiresAt,
          path: projectInvitePath(invite.token),
        })),
    });
  } catch (e) {
    return apiErrorResponse(e);
  }
}
