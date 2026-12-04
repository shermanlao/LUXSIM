import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/api-error";
import { prisma } from "@/lib/prisma";
import { PROJECT_INVITE_STATUS_PENDING, PROJECT_INVITE_STATUS_REVOKED } from "@/lib/project-invite";
import { requireProjectInviteManager } from "@/lib/session";

type Params = { params: Promise<{ id: string; inviteId: string }> };

export async function DELETE(_req: Request, { params }: Params) {
  try {
    const { id, inviteId } = await params;
    await requireProjectInviteManager(id);
    const invite = await prisma.projectInvite.findFirst({
      where: { id: inviteId, projectId: id, status: PROJECT_INVITE_STATUS_PENDING },
    });
    if (!invite) return NextResponse.json({ error: "Not found" }, { status: 404 });
    await prisma.projectInvite.update({
      where: { id: invite.id },
      data: { status: PROJECT_INVITE_STATUS_REVOKED },
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return apiErrorResponse(e);
  }
}
